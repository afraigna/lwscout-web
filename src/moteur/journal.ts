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
 * ── L'ÉTIQUETTE [SIMULATION] N'EST PAS DÉCORATIVE ───────────────────────────────────
 *
 * Tant que rien n'est branché, chaque ligne la porte. Personne ne doit pouvoir lire ce
 * panneau et croire qu'un message est parti dans le jeu. Le jour où une source réelle
 * prendra la place des fixtures, c'est ICI qu'on change l'étiquette — un seul endroit, et
 * il est commenté pour ça.
 */

import { useSyncExternalStore } from 'react'

/** L'étiquette portée par chaque ligne tant que RIEN n'est branché. Un seul site. */
export const ETIQUETTE = 'SIMULATION'

export interface LigneJournal {
  id: number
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
}

/**
 * DÉPOSE UNE LIGNE. Les plus récentes en tête : c'est ce qu'on vient lire.
 *
 * Deux gestes identiques d'affilée ne produisent qu'une ligne. Sans ça, cocher puis
 * décocher un filtre, ou revenir sur une vue, remplirait le journal de doublons et ferait
 * perdre de vue le geste qu'on cherche.
 */
export function journalise(e: Entree): void {
  const nouvelle: LigneJournal = {
    id: suivant++,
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
    precedente.lignes.join('\n') === nouvelle.lignes.join('\n') &&
    precedente.refus === nouvelle.refus
  ) {
    suivant-- // la ligne n'a pas existé : on ne consomme pas son numéro
    return
  }
  lignes = [nouvelle, ...lignes].slice(0, PLAFOND)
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
