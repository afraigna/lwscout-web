/**
 * LA FILE D'ATTENTE RÉELLE — le seul fichier du site qui ÉCRIT dans Firestore.
 *
 * ── LE WORKFLOW, MOT POUR MOT ───────────────────────────────────────────────────────
 *
 * « Quand une fonction est utilisée, elle envoie une requête en base de données, elle
 * rentre dans une file d'attente. Quand la réponse est prête elle est renvoyée au client
 * et affichée. » (Canard, 2026-12-10.) Ce module tient les deux bouts : `creeTache` pose
 * la commande dans `tasks`, `suisTache` écoute son document jusqu'à la clôture puis lit
 * ses chunks de résultat. Entre les deux, c'est le worker qui travaille, et on ne fait
 * que regarder.
 *
 * ── POURQUOI IL EST SÉPARÉ DE `sourceFirestore.ts` ──────────────────────────────────
 *
 * `sourceFirestore` implémente `SourceDonnees`, qui n'a aucune méthode d'écriture et n'en
 * aura pas : sa liste d'imports est la preuve, en trois secondes, qu'il ne peut rien
 * écrire. Mélanger `addDoc` dedans ferait perdre cette preuve. L'écriture a donc son
 * fichier, et il tient en une page.
 *
 * ── CE QU'IL S'INTERDIT, ET IL LE VÉRIFIE LUI-MÊME ──────────────────────────────────
 *
 * **Seules les tâches `effect: "read"` passent.** Une tâche `write` poste réellement dans
 * le chat du jeu : « rejouer n'est pas neutre » (SCHEMA.md §1.5), et ce chemin attend sa
 * recette dédiée. Le refus est posé ICI, pas seulement dans l'écran qui appelle : un
 * garde-fou qui vit dans l'interface se contourne en ajoutant un bouton.
 *
 * Les règles de sécurité refuseraient de toute façon `from` et `only` (mémoire du
 * PROCESSUS daemon, SCHEMA.md §6). On les refuse aussi ici — pour que le message soit
 * lisible, plutôt qu'un `permission-denied` nu trois secondes plus tard.
 *
 * ── CE QUI EST ÉCRIT, ET PAR QUI ────────────────────────────────────────────────────
 *
 * Exactement les douze champs du demandeur (SCHEMA.md §1.1), et rien d'autre : les règles
 * les vérifient un par un (`formeValide()`), `createdAt` doit valoir `request.time` — donc
 * `serverTimestamp()`, jamais l'horloge du client — et `createdBy` doit être l'uid du
 * jeton. Tout ce que le BOT écrit (`status` au-delà de 0, `claimedAt`, `resultChunks`…)
 * est absent, et c'est ce qui rend la tâche claimable.
 */

import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore'
import { assureConnexion } from './auth'
import { firestore } from './firebase'
import { enChunk, enTache, expliqueErreur } from './sourceFirestore'
import type { Desabonnement } from './source'
import type { ChunkResultat, Tache } from './types'
import type { DemandeTache } from '../moteur/requetes'

/** Les trois verbes, et le seul effet que la console sait poser en v1. */
const VERBES_LECTURE = ['search', 'tasks', 'hunt'] as const

/** Ce que les règles refusent à la source — on le refuse avant, avec un motif lisible. */
const CLES_INTERDITES = ['from', 'only', 'send', 'dest'] as const

/**
 * Une tâche refusée AVANT toute écriture, et pourquoi.
 *
 * C'est une erreur typée plutôt qu'un `Error` nu : l'écran distingue « la console a
 * refusé » (elle sait pourquoi, et c'est définitif) de « Firestore a refusé » (un code à
 * afficher tel quel, qui peut changer avec les règles).
 */
export class RefusDeFile extends Error {
  readonly motif: string
  constructor(motif: string) {
    super(motif)
    this.name = 'RefusDeFile'
    this.motif = motif
  }
}

/**
 * LE DOCUMENT QUI SERA ÉCRIT, champ pour champ — montré à l'écran avant l'envoi.
 *
 * `createdAt` et `createdBy` n'y sont pas : le premier est posé par le SERVEUR, le second
 * par le jeton. Les afficher comme des valeurs choisies par le site serait mentir sur qui
 * décide — et c'est précisément ce que les règles vérifient.
 */
export interface DocumentTache {
  command: string
  verb: DemandeTache['verb']
  params: Record<string, unknown>
  effect: 'read'
  sendIntent: false
  botId: null
  requireAlliance: null
  claimKeys: ['any']
  status: 0
  note: string | null
}

/**
 * CONSTRUIT LE DOCUMENT, ET REFUSE TOUT CE QUI N'EST PAS UNE LECTURE.
 *
 * Séparé de l'écriture pour une raison simple : l'écran de récapitulatif doit pouvoir
 * MONTRER ce qui partira sans rien écrire, et un test doit pouvoir le vérifier champ pour
 * champ sans Firestore.
 *
 * ── LE CIBLAGE EST LIBRE, ET C'EST UN ARBITRAGE ─────────────────────────────────────
 *
 * `botId: null`, `requireAlliance: null`, donc `claimKeys: ["any"]` : n'importe quel bot
 * vivant peut prendre la tâche. Le routage par alliance n'est OBLIGATOIRE que pour
 * `params.dest == "alliance"` (SCHEMA.md §1.4), et une lecture n'a pas de `dest`. Imposer
 * une alliance ici laisserait la tâche en file dès que le bot de cette alliance dort,
 * pour une lecture que n'importe quel bot sait faire.
 */
export function construisTache(d: DemandeTache, note: string | null = null): DocumentTache {
  if (!(VERBES_LECTURE as readonly string[]).includes(d.verb)) {
    throw new RefusDeFile(
      `Verbe « ${d.verb} » inconnu : la console ne sait poser que ${VERBES_LECTURE.join(', ')}.`,
    )
  }
  for (const cle of CLES_INTERDITES) {
    if (cle in d.params) {
      throw new RefusDeFile(
        `Paramètre « ${cle} » refusé : la console ne crée que des tâches de LECTURE ` +
          `(\`effect: "read"\`, \`sendIntent: false\`). \`send\`/\`dest\` posteraient dans le ` +
          `chat du jeu ; \`from\`/\`only\` s'appuient sur la mémoire du processus daemon, que ` +
          `deux bots d'une même file ne partagent pas (SCHEMA.md §6). Rien n'a été écrit.`,
      )
    }
  }
  if (d.command.trim() === '' || d.command.length > 500) {
    throw new RefusDeFile(
      `\`command\` doit faire entre 1 et 500 caractères (ici ${d.command.length}). Rien n'a été écrit.`,
    )
  }
  return {
    command: d.command,
    verb: d.verb,
    params: d.params,
    // Les deux vont ENSEMBLE : les règles vérifient `(effect == 'write') == sendIntent`.
    effect: 'read',
    sendIntent: false,
    botId: null,
    requireAlliance: null,
    claimKeys: ['any'],
    // Une tâche naît TOUJOURS en attente. Les règles l'exigent, et pour cause : une tâche
    // posée en `running` qu'aucun bot n'exécute reste bloquée pour toujours.
    status: 0,
    note,
  }
}

/**
 * ÉCRIT LA TÂCHE DANS `tasks` ET REND SON ID.
 *
 * Se connecte d'abord — en anonyme (voir `auth.ts`) : sans jeton, la création est refusée,
 * et la lecture aussi. L'erreur remonte TELLE QUELLE à l'appelant, qui l'affiche avec son
 * code : un champ refusé par les règles est une information, pas un incident à maquiller.
 */
export async function creeTache(
  d: DemandeTache,
  note: string | null = null,
): Promise<{ id: string; doc: DocumentTache; createdBy: string }> {
  const document = construisTache(d, note)
  const uid = await assureConnexion()
  const ref = await addDoc(collection(firestore(), 'tasks'), {
    ...document,
    // L'ORDRE DE LA FILE EN DÉPEND : horodatage SERVEUR, jamais l'horloge du client.
    createdAt: serverTimestamp(),
    // L'uid **Firebase Auth** du demandeur, pas l'uid de jeu (SCHEMA.md §1.1).
    createdBy: uid,
  })
  return { id: ref.id, doc: document, createdBy: uid }
}

/** Ce que le suivi d'une tâche rend à chaque changement. */
export interface EtatTacheSuivie {
  tache: Tache | null
  /** Les chunks de `result/`, une fois la tâche terminée. `null` = pas encore lus. */
  chunks: ChunkResultat[] | null
  /** Renseigné quand la LECTURE échoue — à ne pas confondre avec `tache.error`. */
  erreur: string | null
}

/**
 * SUIT UNE TÂCHE JUSQU'À SA RÉPONSE — deux écoutes chaînées, et la seconde n'existe
 * qu'une fois la première close.
 *
 * `tasks/{id}` d'abord : le statut, le bot qui l'a prise, le log, l'erreur. Puis, dès que
 * la tâche est `done` AVEC des chunks, `tasks/{id}/result` : c'est « la réponse renvoyée
 * au client » du workflow. Lire les chunks plus tôt serait lire une sous-collection vide
 * et facturer pour rien.
 *
 * ⚠️ `resultChunks === 0` n'est pas un échec : la tâche a abouti et n'a rien trouvé. On
 * rend alors un tableau VIDE, pas `null` — « zéro ligne » et « pas encore lu » ne se
 * peignent pas pareil.
 *
 * Le désabonnement coupe les DEUX écoutes. Une sous-collection oubliée continue de
 * facturer sur un écran que personne ne regarde.
 */
export function suisTache(id: string, ecoute: (e: EtatTacheSuivie) => void): Desabonnement {
  let couperChunks: Desabonnement | null = null
  let chunksOuverts = false
  let dernier: EtatTacheSuivie = { tache: null, chunks: null, erreur: null }
  let coupe = false

  const pousse = (patch: Partial<EtatTacheSuivie>) => {
    if (coupe) return
    dernier = { ...dernier, ...patch }
    ecoute(dernier)
  }

  const couperTache = onSnapshot(
    doc(firestore(), 'tasks', id),
    (snap) => {
      const donnees = snap.data()
      if (!donnees) {
        // La tâche a disparu (ménage d'admin) : on le dit, on ne boucle pas en attente.
        pousse({ erreur: `La tâche tasks/${id} n'existe plus dans la base.` })
        return
      }
      const t = enTache(snap.id, donnees)
      pousse({ tache: t })

      if (t.status !== 2) return
      if ((t.resultChunks ?? 0) === 0) {
        pousse({ chunks: [] })
        return
      }
      if (chunksOuverts) return
      chunksOuverts = true
      couperChunks = onSnapshot(
        query(collection(firestore(), 'tasks', id, 'result'), orderBy('seq')),
        (chunks) => pousse({ chunks: chunks.docs.map((c) => enChunk(id, c.id, c.data())) }),
        (e) => pousse({ erreur: expliqueErreur(e) }),
      )
    },
    (e) => pousse({ erreur: expliqueErreur(e) }),
  )

  return () => {
    if (coupe) return
    coupe = true
    couperChunks?.()
    couperChunks = null
    couperTache()
  }
}
