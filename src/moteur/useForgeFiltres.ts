/**
 * LE PONT ENTRE UN ÉTAT DE FILTRE ET LE JOURNAL.
 *
 * Chaque vue calcule sa forge (`requeteRecherche`, `requeteChasse`, …) et la passe ici.
 * Quand elle change, une ligne part au journal. Les vues n'appellent donc jamais
 * `journalise` elles-mêmes pour leurs filtres : une seule règle de dépôt, au même endroit,
 * pour les six écrans.
 *
 * ── LES 400 ms NE SONT PAS UN CONFORT D'AFFICHAGE ───────────────────────────────────
 *
 * Taper « bi » dans un champ de nom produit deux états — « b » puis « bi ». Les journaliser
 * tous les deux noierait le geste réel sous ses brouillons, et ferait croire à deux scans
 * là où l'utilisateur n'en a voulu qu'un. On attend qu'il s'arrête de taper : c'est aussi
 * le moment où la requête partirait vraiment.
 *
 * ⚠️ LE PREMIER ÉTAT NE SE JOURNALISE PAS. Ouvrir une vue n'est pas un geste de filtre :
 * si l'arrivée déposait une ligne, le journal annoncerait un scan que personne n'a demandé.
 * La vue dépose sa ligne d'ouverture elle-même si elle le veut, avec son propre libellé.
 */

import { useEffect, useRef } from 'react'
import { journalise } from './journal'
import { coutLisible, estRefus } from './requetes'
import type { Forge } from './requetes'

const DELAI_MS = 400

export function useForgeFiltres(vue: string, geste: string, forge: Forge): void {
  const empreinte = estRefus(forge)
    ? `refus:${forge.refus}`
    : `req:${forge.lignes.join('|')}|${forge.cout.requetes}`
  const precedente = useRef<string | null>(null)
  // La forge est recalculée à chaque rendu ; seule son empreinte décide du dépôt, mais
  // c'est bien l'objet le plus frais qu'on journalise.
  const derniere = useRef<Forge>(forge)
  derniere.current = forge

  useEffect(() => {
    if (precedente.current === null) {
      // Premier passage : on mémorise sans déposer. L'ouverture d'une vue n'est pas un geste.
      precedente.current = empreinte
      return
    }
    if (precedente.current === empreinte) return

    const id = setTimeout(() => {
      precedente.current = empreinte
      const f = derniere.current
      if (estRefus(f)) {
        journalise({ vue, geste, refus: true, notes: [f.refus] })
        return
      }
      journalise({
        vue,
        geste,
        lignes: f.lignes,
        cout: coutLisible(f.cout),
        notes: f.horsContrat,
      })
    }, DELAI_MS)
    return () => clearTimeout(id)
  }, [empreinte, vue, geste])
}
