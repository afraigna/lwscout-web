/**
 * LES HOOKS D'ABONNEMENT — le seul chemin par lequel une vue touche à la donnée.
 *
 * Chacun s'abonne au montage et se DÉSABONNE au démontage. Ce n'est pas de la rigueur
 * décorative : avec Firestore derrière, un abonnement oublié continue de facturer des
 * lectures sur un écran que personne ne regarde.
 *
 * ── LA SOURCE EST UNE DÉPENDANCE, DEPUIS LA BASCULE DÉMO/LIVE ───────────────────────
 *
 * `useFlux` a `source` dans son tableau de dépendances : basculer démonte l'abonnement en
 * cours — donc ferme le `onSnapshot` Firestore — et en rouvre un sur l'autre source. Sans
 * cette dépendance, les anciennes écoutes survivraient à la bascule et l'écran mélangerait
 * les deux mondes, en continuant à facturer.
 */

import { useEffect, useState } from 'react'
import { useSourceActive } from './choixSource'
import type { Desabonnement, Ecoute, Etat, SourceDonnees } from './source'
import type { Bot, ChunkResultat, ContratVs, Joueur, Tache } from './types'

function useFlux<T>(
  abonne: (source: SourceDonnees, e: Ecoute<T>) => Desabonnement,
  vide: T,
): Etat<T> {
  const source = useSourceActive()
  const [etat, setEtat] = useState<Etat<T>>({ statut: 'chargement', donnees: vide })
  useEffect(() => {
    // `abonne` et `vide` sont recréés à chaque rendu (une lambda, un `[]`) : les mettre
    // dans les dépendances re-souscrirait en boucle. Seule la SOURCE compte ici.
    return abonne(source, setEtat)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])
  return etat
}

export const useJoueurs = (): Etat<Joueur[]> => useFlux<Joueur[]>((s, e) => s.joueurs(e), [])
export const useBots = (): Etat<Bot[]> => useFlux<Bot[]>((s, e) => s.bots(e), [])
export const useTaches = (): Etat<Tache[]> => useFlux<Tache[]>((s, e) => s.taches(e), [])
export const useResultatTaches = (): Etat<ChunkResultat[] | null> =>
  useFlux<ChunkResultat[] | null>((s, e) => s.dernierResultatTaches(e), null)
export const useSuiviVs = (): Etat<ContratVs | null> =>
  useFlux<ContratVs | null>((s, e) => s.suiviVs(e), null)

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
