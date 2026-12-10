/**
 * LE JOURNAL DES REQUÊTES — la pièce maîtresse de la v2.
 *
 * ── CE QU'IL EST ────────────────────────────────────────────────────────────────────
 *
 * Un magasin minuscule, hors React, qu'une vue alimente et qu'un seul panneau lit. Chaque
 * changement de filtre et chaque action y dépose la requête qui SERAIT forgée, au format
 * du contrat moteur réel. Le panneau de bas d'écran l'affiche en monospace, avec l'heure
 * et le coût.
 *
 * ── POURQUOI UN MAGASIN DE MODULE, ET PAS UN CONTEXTE REACT ─────────────────────────
 *
 * Six vues écrivent, un panneau lit. Un contexte obligerait à envelopper l'application et
 * à passer un `dispatch` dans chaque composant ; `useSyncExternalStore` fait le travail en
 * vingt lignes et garde les vues indépendantes de l'existence du journal. Une dépendance
 * de moins à défaire le jour où le journal devient autre chose.
 *
 * ── L'ÉTIQUETTE N'EST PAS DÉCORATIVE, ET ELLE EST DÉSORMAIS PAR LIGNE ───────────────
 *
 * Chaque ligne porte la sienne. Personne ne doit pouvoir lire ce panneau et croire qu'un
 * message est parti dans le jeu — mais depuis la bascule Démo/Live, toutes les lignes ne
 * racontent plus la même chose :
 *
 *   • `SIMULATION` — une requête FORGÉE, montrée telle qu'elle partirait au daemon.
 *     Rien n'est envoyé, ni en Démo ni en Live : la console est en lecture seule, elle
 *     n'écrit pas dans `tasks`. C'est l'étiquette par défaut, et elle le reste.
 *   • `DÉMO` — un abonnement servi par les fixtures. Aucun réseau.
 *   • `LIVE` — une LECTURE RÉELLE de Firestore : un `onSnapshot` s'est ouvert, a rendu
 *     des documents, ou s'est fermé. Facturée, et donc dite.
 *   • `FILE` — une TÂCHE RÉELLEMENT CRÉÉE dans `tasks`. Elle est entrée dans la file, un
 *     bot va l'exécuter sur le terrain, et la ligne suit son statut jusqu'au résultat.
 *     C'est la seule étiquette derrière laquelle quelque chose se passe vraiment.
 *
 * Confondre les quatre ferait exactement le mal que ce panneau existe pour empêcher : lire
 * `hero.dispatch.share.chat` et croire qu'un message est parti, lire un abonnement
 * Firestore et croire qu'il est gratuit, ou lire une tâche en file et croire qu'elle est
 * simulée.
 */

import { useSyncExternalStore } from 'react'

/** L'étiquette par défaut : une requête forgée, jamais envoyée. */
export const ETIQUETTE = 'SIMULATION'
/** Un abonnement servi par les fixtures — aucun réseau. */
export const ETIQUETTE_DEMO = 'DÉMO'
/** Une lecture réelle de Firestore — elle coûte, donc elle se dit. */
export const ETIQUETTE_LIVE = 'LIVE'
/**
 * Une tâche RÉELLEMENT créée dans `tasks` — elle est entrée dans la file d'attente.
 *
 * C'est l'étiquette la plus lourde du panneau : la ligne qui la porte n'est pas une
 * requête forgée, c'est un document écrit dans Firestore qu'un bot va exécuter sur le
 * terrain. Elle se distingue donc de `SIMULATION` (rien n'est parti) ET de `LIVE` (une
 * lecture). Une ligne `FILE` se met à jour en place au fil du statut de sa tâche — voir
 * `majJournal`.
 */
export const ETIQUETTE_FILE = 'FILE'

export interface LigneJournal {
  id: number
  /** `SIMULATION` (défaut), `DÉMO` ou `LIVE` — voir l'en-tête du fichier. */
  etiquette: string
  /** ms epoch — l'heure s'affiche, elle ne se déduit pas d'un rang dans la liste. */
  a: number
  /** D'où vient le geste : « Joueurs », « Chasse », « Réglages »… */
  vue: string
  /** Ce qui a changé, en clair : « filtre », « partage alliance », « identification ». */
  geste: string
  /** Les requêtes forgées, telles qu'elles partiraient. Vide si c'est un refus. */
  lignes: string[]
  /** Le coût, déjà mis en mots. `null` quand rien n'est forgé. */
  cout: string | null
  /** Ce que l'écran fait et que le moteur ne porte pas. */
  notes: string[]
  /** Vrai = rien n'a été forgé, et le motif est dans `geste`/`notes`. */
  refus: boolean
}

/**
 * LE PLAFOND, ET POURQUOI IL EST BAS.
 *
 * Un journal qui garde tout finit par peser plus que les données qu'il commente. 200
 * lignes couvrent largement une session de lecture, et la troncature se VOIT (le pied du
 * panneau l'annonce) — une coupe silencieuse ferait croire à un historique complet.
 */
const PLAFOND = 200

let lignes: LigneJournal[] = []
let suivant = 1
const abonnes = new Set<() => void>()

function emet() {
  for (const a of abonnes) a()
}

export interface Entree {
  vue: string
  geste: string
  lignes?: string[]
  cout?: string | null
  notes?: string[]
  refus?: boolean
  /** Par défaut `SIMULATION`. Seule la couche `data` pose `DÉMO` ou `LIVE`. */
  etiquette?: string
}

/**
 * DÉPOSE UNE LIGNE, ET REND SON NUMÉRO. Les plus récentes en tête : c'est ce qu'on vient lire.
 *
 * Deux gestes identiques d'affilée ne produisent qu'une ligne. Sans ça, cocher puis
 * décocher un filtre, ou revenir sur une vue, remplirait le journal de doublons et ferait
 * perdre de vue le geste qu'on cherche. Dans ce cas, le numéro rendu est celui de la ligne
 * DÉJÀ présente : l'appelant qui voudra la mettre à jour vise la bonne.
 *
 * Le numéro sert au suivi d'une tâche réelle (`majJournal`) ; tous les autres appelants
 * l'ignorent sans dommage.
 */
export function journalise(e: Entree): number {
  const nouvelle: LigneJournal = {
    id: suivant++,
    etiquette: e.etiquette ?? ETIQUETTE,
    a: Date.now(),
    vue: e.vue,
    geste: e.geste,
    lignes: e.lignes ?? [],
    cout: e.cout ?? null,
    notes: e.notes ?? [],
    refus: e.refus ?? false,
  }
  const precedente = lignes[0]
  if (
    precedente &&
    precedente.vue === nouvelle.vue &&
    precedente.geste === nouvelle.geste &&
    precedente.etiquette === nouvelle.etiquette &&
    precedente.lignes.join('\n') === nouvelle.lignes.join('\n') &&
    precedente.refus === nouvelle.refus
  ) {
    suivant-- // la ligne n'a pas existé : on ne consomme pas son numéro
    return precedente.id
  }
  lignes = [nouvelle, ...lignes].slice(0, PLAFOND)
  emet()
  return nouvelle.id
}

/**
 * MET À JOUR UNE LIGNE EXISTANTE, EN PLACE — réservé au suivi d'une tâche réelle.
 *
 * ── POURQUOI UNE LIGNE QUI BOUGE, ET PAS QUATRE LIGNES DE PLUS ──────────────────────
 *
 * Une tâche traverse quatre états — en file, prise, terminée ou en échec. Les déposer en
 * quatre lignes séparées remplirait le panneau de bruit et, surtout, laisserait les trois
 * premières à l'écran alors qu'elles sont PÉRIMÉES : on lirait « en file » au-dessus de
 * « terminée » et on ne saurait plus laquelle est vraie. La ligne garde donc son numéro,
 * son heure de dépôt et sa place, et c'est son contenu qui suit la réalité.
 *
 * L'heure affichée reste celle de la CRÉATION de la tâche : c'est l'instant qui compte
 * pour savoir depuis quand elle attend. La durée écoulée se lit dans le suivi de la vue.
 *
 * Une ligne retirée par le plafond ne revient pas : la mise à jour est alors sans effet,
 * silencieusement — c'est la bonne issue, le panneau annonce déjà sa troncature.
 */
export function majJournal(id: number, patch: Partial<Omit<LigneJournal, 'id' | 'a'>>): void {
  const i = lignes.findIndex((l) => l.id === id)
  if (i === -1) return
  const copie = [...lignes]
  copie[i] = { ...copie[i], ...patch }
  lignes = copie
  emet()
}

export function videJournal(): void {
  lignes = []
  emet()
}

/** Vrai quand le journal a été rogné par le plafond — ça se dit, ça ne se devine pas. */
export const PLAFOND_JOURNAL = PLAFOND

function abonne(f: () => void): () => void {
  abonnes.add(f)
  return () => {
    abonnes.delete(f)
  }
}

const lis = () => lignes

export function useJournal(): LigneJournal[] {
  return useSyncExternalStore(abonne, lis, lis)
}
