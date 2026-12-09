/**
 * LE TRI ET LA COPIE — ce que le web apporte et que l'Android ne fait pas.
 *
 * La déclinaison web sert « la densité, le tri et l'export » : ces deux outils sont donc
 * ici, partagés par les quatre vues en tableau.
 */

import { useState } from 'react'

export type Sens = 'asc' | 'desc'

export interface Tri<C extends string> {
  colonne: C
  sens: Sens
  /** Un clic sur la colonne courante inverse le sens ; sur une autre, on repart de son défaut. */
  bascule: (c: C) => void
  fleche: (c: C) => string
}

/**
 * `defautsDesc` liste les colonnes dont le premier clic doit trier DÉCROISSANT.
 * Une puissance, un score ou un niveau se regardent par le haut ; un nom, par le début.
 * Repartir systématiquement en croissant obligerait à deux clics sur toutes les colonnes
 * chiffrées, qui sont justement celles qu'on vient trier.
 */
export function useTri<C extends string>(initiale: C, defautsDesc: readonly C[]): Tri<C> {
  const [colonne, setColonne] = useState<C>(initiale)
  const [sens, setSens] = useState<Sens>(defautsDesc.includes(initiale) ? 'desc' : 'asc')

  return {
    colonne,
    sens,
    bascule: (c: C) => {
      if (c === colonne) setSens(sens === 'asc' ? 'desc' : 'asc')
      else {
        setColonne(c)
        setSens(defautsDesc.includes(c) ? 'desc' : 'asc')
      }
    },
    fleche: (c: C) => (c !== colonne ? '' : sens === 'asc' ? '▲' : '▼'),
  }
}

/**
 * TRIE UNE LISTE SANS JAMAIS ÉCARTER DE LIGNE.
 *
 * ⚠️ `null` VA TOUJOURS EN BAS, dans les deux sens. Une puissance non mesurée n'est ni
 * la plus grande ni la plus petite : la pousser en tête d'un tri croissant en ferait le
 * joueur le plus faible du royaume, ce qui est faux (SCHEMA.md §4). Le tri la range à
 * part ; il ne la supprime pas — ce serait une troncature silencieuse.
 */
export function trie<T>(lignes: T[], cle: (l: T) => string | number | null, sens: Sens): T[] {
  const signe = sens === 'asc' ? 1 : -1
  return [...lignes].sort((a, b) => {
    const va = cle(a)
    const vb = cle(b)
    if (va === null && vb === null) return 0
    if (va === null) return 1
    if (vb === null) return -1
    if (typeof va === 'string' || typeof vb === 'string') {
      return signe * String(va).localeCompare(String(vb), 'fr', { sensitivity: 'base' })
    }
    return signe * (va - vb)
  })
}

/** Petit confort de lecture pour les filtres : insensible à la casse et aux accents. */
export function contient(texte: string | null | undefined, aiguille: string): boolean {
  if (!aiguille) return true
  if (!texte) return false
  const net = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  return net(texte).includes(net(aiguille))
}

/**
 * COPIE EN TSV — ce qui se colle tel quel dans un tableur.
 *
 * Règle WYSIWYG héritée du connecteur PC : **ce qui part est exactement ce qu'on
 * regarde**, filtre et tri compris. Un contenu qui diffère de l'écran ne se vérifie plus.
 *
 * ⚠️ LES NOMBRES PARTENT BRUTS, sans les espaces de milliers que l'écran affiche.
 * « 196 000 000 » collé dans un tableur donne du TEXTE : plus de somme, plus de tri.
 * L'écran sépare pour LIRE ; le presse-papier n'écrit pas pour être lu.
 *
 * Et c'est bien « Copier », pas « Exporter » ni « Partager » : c'est le verbe du
 * connecteur PC pour ce geste exact, et deux mots pour un même geste obligeraient à
 * apprendre deux outils. « Partager » dit autre chose dans ce projet — il poste dans le
 * jeu, et le site n'envoie rien.
 */
export async function copieTsv(entetes: string[], lignes: (string | number | null)[][]): Promise<boolean> {
  const cellule = (v: string | number | null) =>
    v === null || v === undefined ? '' : String(v).replace(/[\t\r\n]+/g, ' ')
  const tsv = [entetes.join('\t'), ...lignes.map((l) => l.map(cellule).join('\t'))].join('\n')
  try {
    await navigator.clipboard.writeText(tsv)
    return true
  } catch {
    return false
  }
}
