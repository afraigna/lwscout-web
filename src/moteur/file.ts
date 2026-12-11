/**
 * LE SUIVI DE LA FILE — ce que l'écran sait de ses propres tâches, de la demande au résultat.
 *
 * ── CE QU'IL EST ────────────────────────────────────────────────────────────────────
 *
 * Un magasin hors React, comme `journal.ts` et `choixSource.ts`, et pour la même raison :
 * plusieurs vues écrivent, plusieurs composants lisent, et le suivi doit SURVIVRE à un
 * changement d'onglet. Une tâche lancée depuis « Joueurs » met dix à trente secondes à
 * revenir ; si son suivi mourait au démontage de la vue, aller voir l'état des bots
 * pendant l'attente perdrait le résultat.
 *
 * ── UN LOT PAR VUE, ET IL REMPLACE LE PRÉCÉDENT ─────────────────────────────────────
 *
 * Une vue n'a qu'une question en cours. Relancer coupe le suivi du lot précédent — donc
 * ses `onSnapshot` — et en ouvre autant sur le nouveau. Garder les deux afficherait un
 * mélange de deux relevés sans qu'on puisse dire lequel est lequel, et continuerait de
 * facturer une tâche que plus personne ne regarde.
 *
 * ── POURQUOI UN LOT, ET PAS UNE TÂCHE ───────────────────────────────────────────────
 *
 * `/search` ne prend qu'UN royaume. Regarder trois royaumes, c'est trois tâches, qui
 * reviendront dans le désordre et peut-être par des bots différents. Le lot est ce qui
 * permet de le dire — « 2 terminées sur 3 » — au lieu d'afficher un résultat partiel comme
 * s'il était complet.
 *
 * ── LE JOURNAL SUIT, IL NE DOUBLE PAS ───────────────────────────────────────────────
 *
 * Chaque tâche a UNE ligne de journal, étiquetée `FILE`, qui se met à jour en place :
 * `en file` → `prise par <botId>` → `terminée (N résultats)` / `échec (raison)`. Quatre
 * lignes empilées laisseraient les trois premières à l'écran alors qu'elles sont périmées.
 */

import { useMemo, useSyncExternalStore } from 'react'
import { creeTache, RefusDeFile, suisTache } from '../data/fileAttente'
import type { DocumentTache } from '../data/fileAttente'
import { joueursDeChunks } from '../data/resultat'
import { expliqueErreur } from '../data/sourceFirestore'
import type { Desabonnement } from '../data/source'
import type { ChunkResultat, Joueur, Tache, VerbeTache } from '../data/types'
import { ETIQUETTE_FILE, journalise, majJournal } from './journal'
import { coutLisible } from './requetes'
import type { DemandeTache, Requete } from './requetes'

/**
 * OÙ EN EST UNE TÂCHE, DU POINT DE VUE DE L'ÉCRAN.
 *
 * `refus` n'est pas `echec` : le premier dit « rien n'a été écrit » (la console ou les
 * règles ont dit non), le second dit « la tâche a tourné et le bot a rendu une erreur ».
 * Les confondre ferait chercher dans le jeu une commande qui n'est jamais partie.
 */
export type Etape = 'creation' | 'en-file' | 'prise' | 'terminee' | 'echec' | 'refus'

export interface TacheEnVol {
  /** `null` tant que l'écriture n'a pas abouti — et pour toujours si elle a été refusée. */
  id: string | null
  demande: DemandeTache
  /** Le document EXACT qui a été écrit. `null` si le refus est venu avant l'écriture. */
  document: DocumentTache | null
  etape: Etape
  /** La raison d'un refus ou d'un échec, affichée telle quelle, code compris. */
  raison: string | null
  /** Le bot qui l'exécute, dès qu'elle est prise. */
  botId: string | null
  tache: Tache | null
  /** `null` = pas encore lu. `[]` = lu, et la tâche n'a rien rapporté. */
  chunks: ChunkResultat[] | null
  ligneJournal: number | null
}

export interface Lot {
  vue: string
  verbe: VerbeTache
  /** ms epoch — quand le lot a été demandé depuis l'écran. Sert à dire l'attente. */
  demandeA: number
  taches: TacheEnVol[]
}

/** Vrai quand plus rien ne bougera sans un nouveau geste. */
export const lotFini = (l: Lot): boolean =>
  l.taches.every((t) => t.etape === 'terminee' || t.etape === 'echec' || t.etape === 'refus')

/** Les chunks de toutes les tâches abouties du lot, dans l'ordre des tâches. */
export function chunksDuLot(l: Lot): ChunkResultat[] {
  return l.taches.flatMap((t) => t.chunks ?? [])
}

/** Vrai dès qu'une tâche du lot a rendu quelque chose à peindre. */
export const lotAUnResultat = (l: Lot): boolean => l.taches.some((t) => t.chunks !== null)

/**
 * ── UN ÉCHEC N'EST PAS UN VIDE, ET LE BILAN EST CE QUI PERMET DE LES SÉPARER (CANA-71)
 *
 * Constaté en vol le 2026-12-11 : un relevé de dorées sur dix royaumes refusé par le
 * worker — RIEN n'a été scanné — s'affichait « La base est branchée, aucune donnée ». Le
 * message du vide avait recouvert celui de l'échec, et la conclusion qu'on en tirait
 * (« sur dix serveurs il n'y a rien ») était fausse.
 *
 * La cause est mécanique : sans résultat, chaque vue retombait sur son flux habituel, et
 * un flux vide se dit « vide ». Le bilan rend la différence LISIBLE au rendu :
 *
 *   • `rienScanne` — le lot est clos, au moins une tâche a échoué, et AUCUNE n'a rendu de
 *     résultat. Le bot n'a rien cherché : la vue doit dire l'échec, jamais le vide.
 *   • `echecs` non vide avec un résultat quand même — un lot partiel (plusieurs royaumes,
 *     un seul refusé) : le tableau se peint, et le bandeau de provenance dit ce qui manque.
 *   • `echecs` vide et lot clos — un vrai vide : la tâche a abouti sur 0 ligne.
 *
 * Les motifs sont recopiés TELS QUELS, code compris : c'est la seule information qui
 * permet de chercher la cause ailleurs (ici, `state=all` refusé par le pont APK).
 */
export interface EchecTache {
  commande: string
  raison: string
  /** `true` = rien n'a été écrit (console ou règles) ; `false` = le bot a rendu une erreur. */
  refus: boolean
}

export interface BilanLot {
  fini: boolean
  echecs: EchecTache[]
  /** Clos, au moins un échec, et aucune tâche n'a rendu de résultat : rien n'a été scanné. */
  rienScanne: boolean
}

export function bilanLot(l: Lot): BilanLot {
  const fini = lotFini(l)
  const echecs = l.taches
    .filter((t) => t.etape === 'echec' || t.etape === 'refus')
    .map((t) => ({
      commande: t.demande.command,
      raison:
        t.raison ??
        (t.etape === 'refus' ? 'motif inconnu' : 'le bot n’a pas rendu de motif'),
      refus: t.etape === 'refus',
    }))
  return { fini, echecs, rienScanne: fini && echecs.length > 0 && !lotAUnResultat(l) }
}

// ───────────────────────────────────────────────────────────────── le magasin

let lots: Record<string, Lot> = {}
const coupures: Record<string, Desabonnement[]> = {}
const abonnes = new Set<() => void>()

function emet() {
  for (const a of abonnes) a()
}

function poseLot(vue: string, l: Lot) {
  lots = { ...lots, [vue]: l }
  emet()
}

/** Remplace UNE tâche d'un lot sans toucher aux autres. */
function majTache(vue: string, index: number, patch: Partial<TacheEnVol>) {
  const lot = lots[vue]
  if (!lot) return
  const taches = [...lot.taches]
  const avant = taches[index]
  if (!avant) return
  taches[index] = { ...avant, ...patch }
  poseLot(vue, { ...lot, taches })
}

/**
 * COUPE LE SUIVI D'UNE VUE ET OUBLIE SON LOT.
 *
 * Appelé quand on relance, et quand l'utilisateur referme le bandeau de résultat pour
 * revenir à `players`. Les `onSnapshot` se ferment ici, et nulle part ailleurs : un
 * abonnement qui survit à son lot facture une lecture que plus aucun écran ne montre.
 */
export function oublieLot(vue: string): void {
  for (const c of coupures[vue] ?? []) c()
  delete coupures[vue]
  // Le marqueur de simulation part AVEC le lot : « Revenir à l'écran d'accueil » doit
  // rendre l'écran au blanc qui dit quoi faire, dans les deux modes.
  const avaitSimulation = vue in simulations
  if (avaitSimulation) {
    const s = { ...simulations }
    delete s[vue]
    simulations = s
  }
  if (!(vue in lots)) {
    if (avaitSimulation) emet()
    return
  }
  const copie = { ...lots }
  delete copie[vue]
  lots = copie
  emet()
}

/*
 * ── LA RECHERCHE SIMULÉE, EN DÉMO ───────────────────────────────────────────────────
 *
 * En Live, « est-ce que j'ai lancé une recherche ? » se lit dans le lot : il existe, donc
 * oui. En Démo, aucune tâche n'est créée — c'est tout l'intérêt du mode — et il n'y a donc
 * rien à regarder. Sans marqueur, l'écran Joueurs, qui ne charge plus rien tout seul,
 * resterait blanc POUR TOUJOURS sur le site publié : la démonstration ne démontrerait plus
 * rien, et c'est elle qu'on met en ligne.
 *
 * Ce marqueur dit exactement une chose : « un geste de recherche a eu lieu sur cet écran,
 * et il était simulé ». Il ne contient aucune donnée et n'en fabrique aucune — la vue
 * peint alors le flux de la source, avec le bandeau Démo de l'en-tête qui n'a jamais
 * cessé de dire d'où viennent les chiffres.
 */
let simulations: Record<string, number> = {}

/** Pose le marqueur. Appelé par le récapitulatif quand l'envoi est une simulation. */
export function marqueSimulation(vue: string): void {
  simulations = { ...simulations, [vue]: Date.now() }
  emet()
}

/** L'instant du dernier geste simulé sur cette vue, ou `null` s'il n'y en a pas eu. */
export function useSimulation(vue: string): number | null {
  const lis = () => simulations[vue] ?? null
  return useSyncExternalStore(abonne, lis, lis)
}

/** Coupe TOUT — utile à la bascule Démo/Live et aux tests, qui ne doivent rien se léguer. */
export function oublieTout(): void {
  for (const vue of Object.keys(simulations)) oublieLot(vue)
  for (const vue of Object.keys(lots)) oublieLot(vue)
  for (const vue of Object.keys(coupures)) oublieLot(vue)
}

// ──────────────────────────────────────────────── ce que la ligne de journal dit

function etatEnMots(t: TacheEnVol): string {
  const ref = t.id ? `tasks/${t.id}` : 'aucune tâche créée'
  switch (t.etape) {
    case 'creation':
      return `${ref} · création…`
    case 'en-file':
      return `${ref} · en file — aucun bot ne l’a encore prise`
    case 'prise':
      return `${ref} · prise par ${t.botId ?? '(bot inconnu)'}`
    case 'terminee': {
      const n = (t.chunks ?? []).reduce((s, c) => s + c.rows.length, 0)
      return `${ref} · terminée (${n} résultat${n > 1 ? 's' : ''})`
    }
    case 'echec':
      return `${ref} · échec — ${t.raison ?? 'raison non rendue par le bot'}`
    case 'refus':
      return `${ref} · refusée — ${t.raison ?? 'motif inconnu'}`
  }
}

// ───────────────────────────────────────────────────────── le lancement d'un lot

/**
 * LANCE UN LOT : crée les tâches, journalise, et s'abonne à chacune.
 *
 * Les créations sont SÉQUENTIELLES, à dessein. `createdAt` est posé par le serveur et
 * l'ordre de la file en dépend (SCHEMA.md §1.1) ; trois `addDoc` en parallèle rendraient
 * l'ordre des trois royaumes aléatoire, pour zéro gain à cette échelle.
 *
 * Une création refusée n'arrête PAS les suivantes : si le royaume 1509 part et que le 1524
 * est refusé, on veut le premier résultat ET le motif du second. Tout abandonner au
 * premier refus donnerait un écran vide sans explication.
 */
export async function lanceLot(
  vue: string,
  verbe: VerbeTache,
  forge: Requete,
  note: string | null = null,
): Promise<void> {
  oublieLot(vue)

  const demandeA = Date.now()
  const depart: Lot = {
    vue,
    verbe,
    demandeA,
    taches: forge.taches.map((d) => ({
      id: null,
      demande: d,
      document: null,
      etape: 'creation' as Etape,
      raison: null,
      botId: null,
      tache: null,
      chunks: null,
      ligneJournal: null,
    })),
  }
  poseLot(vue, depart)
  coupures[vue] = []

  const cout =
    forge.taches.length > 1
      ? `lot de ${forge.taches.length} tâches · ${coutLisible(forge.cout)}`
      : coutLisible(forge.cout)

  for (let i = 0; i < forge.taches.length; i++) {
    const d = forge.taches[i]
    // La vue a pu être relancée ou oubliée pendant l'écriture précédente : on ne crée pas
    // une tâche pour un lot que plus personne n'attend.
    if (lots[vue]?.demandeA !== demandeA) return

    try {
      const { id, doc } = await creeTache(d, note)
      if (lots[vue]?.demandeA !== demandeA) return

      const ligne = journalise({
        etiquette: ETIQUETTE_FILE,
        vue,
        geste: `${verbe} → file d’attente`,
        lignes: [d.command, `tasks/${id} · en file — aucun bot ne l’a encore prise`],
        cout,
        notes: [
          'tâche RÉELLE : `effect: "read"`, `sendIntent: false` — elle déclenche un scan ' +
            'dans le jeu, elle ne poste aucun message.',
          ...forge.horsContrat,
        ],
      })
      majTache(vue, i, { id, document: doc, etape: 'en-file', ligneJournal: ligne })
      coupures[vue]?.push(abonneTache(vue, i, id, demandeA))
    } catch (e) {
      const raison = e instanceof RefusDeFile ? e.motif : expliqueErreur(e)
      if (lots[vue]?.demandeA !== demandeA) return
      const ligne = journalise({
        etiquette: ETIQUETTE_FILE,
        vue,
        geste: `${verbe} → file d’attente`,
        lignes: [d.command],
        refus: true,
        notes: [raison],
      })
      majTache(vue, i, { etape: 'refus', raison, ligneJournal: ligne })
    }
  }
}

/**
 * S'ABONNE À UNE TÂCHE ET TRADUIT SON DOCUMENT EN ÉTAPE D'ÉCRAN.
 *
 * `demandeA` sert de garde : un instantané qui arrive après une relance appartient à un
 * lot révolu et ne doit pas repeindre l'écran courant.
 */
function abonneTache(vue: string, index: number, id: string, demandeA: number): Desabonnement {
  return suisTache(id, (e) => {
    if (lots[vue]?.demandeA !== demandeA) return

    if (e.erreur) {
      majTache(vue, index, { etape: 'echec', raison: e.erreur })
      majLigne(vue, index)
      return
    }
    const t = e.tache
    if (!t) return

    const etape: Etape =
      t.status === 0 ? 'en-file' : t.status === 1 ? 'prise' : t.status === 2 ? 'terminee' : 'echec'

    majTache(vue, index, {
      tache: t,
      etape,
      botId: t.claimedByBotId ?? null,
      // `error` du bot quand il y en a une ; `log` ne la remplace pas.
      raison: etape === 'echec' ? (t.error ?? 'le bot n’a pas rendu de motif') : null,
      chunks: e.chunks,
    })
    majLigne(vue, index)
  })
}

/** Réécrit la ligne de journal de cette tâche à partir de son état courant. */
function majLigne(vue: string, index: number) {
  const t = lots[vue]?.taches[index]
  if (!t || t.ligneJournal === null) return
  majJournal(t.ligneJournal, {
    lignes: [t.demande.command, etatEnMots(t)],
    refus: t.etape === 'refus',
  })
}

// ───────────────────────────────────────────────────────────────── côté React

function abonne(f: () => void): () => void {
  abonnes.add(f)
  return () => {
    abonnes.delete(f)
  }
}

/** Le lot de cette vue, ou `null`. Re-rend à chaque changement d'étape. */
export function useLot(vue: string): Lot | null {
  const lis = () => lots[vue] ?? null
  return useSyncExternalStore(abonne, lis, lis)
}

/**
 * LE BILAN DU LOT DE CETTE VUE, ou `null` s'il n'y a pas de lot.
 *
 * Toute vue qui lance une tâche le lit AVANT de peindre son flux : c'est lui qui décide si
 * le grand message central dit l'échec ou le vide (CANA-71).
 */
export function useBilanLot(vue: string): BilanLot | null {
  const lot = useLot(vue)
  return useMemo(() => (lot ? bilanLot(lot) : null), [lot])
}

/**
 * LE RÉSULTAT DU LOT, RELU COMME DES JOUEURS — ce que la vue peint à la place de `players`.
 *
 * `joueurs === null` veut dire « rien à peindre d'ici » : pas de lot, ou aucune tâche
 * encore close. L'écran retombe alors sur son flux habituel, et le bandeau de provenance
 * ne s'affiche pas. Les trois cas sont distincts, et c'est ce qui permet de ne jamais
 * afficher un relevé en laissant croire qu'il vient d'ailleurs.
 *
 * ── LE ROYAUME VIENT DE LA DEMANDE, PAS DE LA LIGNE ─────────────────────────────────
 *
 * Les lignes d'un `search` ne portent pas `server` : il est dans l'en-tête de la réponse
 * du daemon, que le bot ne recopie pas dans les chunks. On le reprend donc du `params` de
 * LA tâche qui a produit ces lignes — c'est pour ça que la conversion se fait tâche par
 * tâche, et pas sur les chunks mis bout à bout.
 */
export function useResultatJoueurs(vue: string): {
  lot: Lot | null
  joueurs: Joueur[] | null
  ecartees: number
} {
  const lot = useLot(vue)
  return useMemo(() => {
    if (!lot || !lotAUnResultat(lot)) return { lot, joueurs: null, ecartees: 0 }
    const joueurs: Joueur[] = []
    const vus = new Set<string>()
    let ecartees = 0
    for (const t of lot.taches) {
      if (!t.chunks || !t.id) continue
      const r = joueursDeChunks(t.chunks, {
        verbe: lot.verbe,
        royaume: typeof t.demande.params.server === 'number' ? t.demande.params.server : null,
        taskId: t.id,
        parBot: t.botId ?? '',
        // La mesure date de la CLÔTURE de la tâche, pas de l'instant où on la regarde.
        mesureA: t.tache?.finishedAt ?? lot.demandeA,
      })
      for (const j of r.joueurs) {
        // `players` est indexée par uid seul (SCHEMA.md §4) : deux royaumes qui renvoient
        // le même joueur sont le même document. On garde la première occurrence — le
        // daemon a déjà trié ses lignes — plutôt que d'afficher deux fois la même base.
        if (vus.has(j.uid)) continue
        vus.add(j.uid)
        joueurs.push(j)
      }
      ecartees += r.ecartees
    }
    return { lot, joueurs, ecartees }
  }, [lot])
}

/**
 * LES CHUNKS DU LOT, OU `null` — pour l'écran des dorées, qui ne lit pas des joueurs.
 *
 * `null` veut dire « rien à peindre d'ici » : l'écran retombe alors sur son flux habituel,
 * `dernierResultatTaches`, qui suit la dernière tâche `tasks` close de toute la base.
 */
export function useChunksDuLot(vue: string): { lot: Lot | null; chunks: ChunkResultat[] | null } {
  const lot = useLot(vue)
  return useMemo(() => {
    if (!lot || !lotAUnResultat(lot)) return { lot, chunks: null }
    return { lot, chunks: chunksDuLot(lot) }
  }, [lot])
}
