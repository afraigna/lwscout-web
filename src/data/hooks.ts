/**
 * LES HOOKS D'ABONNEMENT — le seul chemin par lequel une vue touche à la donnée.
 *
 * Chacun s'abonne au montage et se DÉSABONNE au démontage. Ce n'est pas de la rigueur
 * décorative : avec Firestore derrière, un abonnement oublié continue de facturer des
 * lectures sur un écran que personne ne regarde.
 */

import { useEffect, useState } from 'react'
import { source } from './index'
import type { Desabonnement, Ecoute, Etat } from './source'
import type { Bot, ChunkResultat, ContratVs, Joueur, Tache } from './types'

function useFlux<T>(abonne: (e: Ecoute<T>) => Desabonnement, vide: T): Etat<T> {
  const [etat, setEtat] = useState<Etat<T>>({ statut: 'chargement', donnees: vide })
  useEffect(() => {
    // `abonne` est une méthode stable de `source` : la dépendance ne bouge pas, et on
    // ne la met pas dans le tableau pour ne pas re-souscrire à chaque rendu.
    return abonne(setEtat)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return etat
}

export const useJoueurs = (): Etat<Joueur[]> => useFlux<Joueur[]>((e) => source.joueurs(e), [])
export const useBots = (): Etat<Bot[]> => useFlux<Bot[]>((e) => source.bots(e), [])
export const useTaches = (): Etat<Tache[]> => useFlux<Tache[]>((e) => source.taches(e), [])
export const useResultatTaches = (): Etat<ChunkResultat[] | null> =>
  useFlux<ChunkResultat[] | null>((e) => source.dernierResultatTaches(e), null)
export const useSuiviVs = (): Etat<ContratVs | null> =>
  useFlux<ContratVs | null>((e) => source.suiviVs(e), null)

/**
 * L'HORLOGE DE L'ÉCRAN, qui bat toutes les secondes.
 *
 * Les comptes à rebours de bouclier et l'état hors-ligne d'un bot se calculent par
 * rapport à MAINTENANT, pas par rapport à l'instant du chargement. Sans ce battement, un
 * bouclier affiché « dans 1 min » le resterait indéfiniment, et un bot qui cesse de
 * battre resterait vert à l'écran — exactement la panne muette que le projet refuse.
 */
export function useHorloge(periodeMs = 1000): number {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), periodeMs)
    return () => clearInterval(id)
  }, [periodeMs])
  return t
}
