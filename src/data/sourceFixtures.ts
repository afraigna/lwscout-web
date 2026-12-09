/**
 * L'IMPLÉMENTATION V1 DE LA SOURCE : des fixtures statiques, servies comme un flux.
 *
 * Elle respecte la forme d'`onSnapshot` à la lettre — un premier état `chargement`, puis
 * un état `pret`, et un désabonnement qui coupe réellement. Ce n'est pas de la mise en
 * scène : c'est ce qui garantit que les vues sont déjà écrites pour du temps réel le jour
 * où `sourceFirestore.ts` prendra la place.
 *
 * LE DÉLAI DE 120 ms N'EST PAS UN EFFET. Sans lui, l'état `chargement` ne serait jamais
 * peint et on ne saurait pas, avant le branchement, s'il s'affiche correctement. Un écran
 * de chargement qu'on n'a jamais vu est un écran qu'on n'a pas écrit.
 */

import { BOTS, JOUEURS, RESULTAT_TACHES, SUIVI_VS, TACHES } from './fixtures'
import type { Desabonnement, Ecoute, SourceDonnees } from './source'
import type { Bot, ChunkResultat, ContratVs, Joueur, Tache } from './types'

const DELAI_MS = 120

/** Sert une valeur figée en deux temps, et se coupe proprement. */
function flux<T>(valeur: T, vide: T, ecoute: Ecoute<T>): Desabonnement {
  let vivant = true
  ecoute({ statut: 'chargement', donnees: vide })
  const minuteur = setTimeout(() => {
    if (!vivant) return
    ecoute({ statut: 'pret', donnees: valeur, recuA: Date.now() })
  }, DELAI_MS)
  return () => {
    vivant = false
    clearTimeout(minuteur)
  }
}

export const sourceFixtures: SourceDonnees = {
  nom: 'fixtures',
  provenance:
    'Jeu de données de démonstration, conforme au contrat Firestore du projet. ' +
    'Aucune connexion au jeu ni à Firebase : rien de ce qui est affiché ne vient du terrain.',
  lectureSeule: true,

  joueurs: (e: Ecoute<Joueur[]>) => flux(JOUEURS, [], e),
  bots: (e: Ecoute<Bot[]>) => flux(BOTS, [], e),
  taches: (e: Ecoute<Tache[]>) => flux(TACHES, [], e),
  dernierResultatTaches: (e: Ecoute<ChunkResultat[] | null>) => flux(RESULTAT_TACHES, null, e),
  suiviVs: (e: Ecoute<ContratVs | null>) => flux(SUIVI_VS, null, e),
}
