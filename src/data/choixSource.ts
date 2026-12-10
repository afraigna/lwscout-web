/**
 * LA BASCULE DÉMO / LIVE — un interrupteur d'exécution, mémorisé par navigateur.
 *
 * ── POURQUOI LE DÉFAUT RESTE « DÉMO », ALORS QUE LA BASE EXISTE ─────────────────────
 *
 * Une base branchée mais vide donne cinq écrans blancs — c'est PIRE qu'une démonstration,
 * parce que ça ne montre rien et que ça n'explique rien. Tant que le worker bot n'a pas
 * écrit, la console s'ouvre donc sur les fixtures, et le passage en Live est un geste
 * délibéré, visible dans l'en-tête, qu'on peut défaire en un clic.
 *
 * ── POURQUOI UN MAGASIN DE MODULE, ET PAS UN CONTEXTE REACT ─────────────────────────
 *
 * Même raison que `moteur/journal.ts` : sept vues lisent, un écran écrit.
 * `useSyncExternalStore` fait le travail sans envelopper l'application ni passer un
 * `dispatch` dans chaque composant — et surtout, la source reste lisible HORS React
 * (`sourceActive()`), ce dont les hooks d'abonnement ont besoin.
 *
 * ── CHANGER DE MODE COUPE TOUT ET REBRANCHE TOUT ────────────────────────────────────
 *
 * Les hooks de `hooks.ts` ont ce magasin en dépendance : une bascule démonte chaque
 * abonnement en cours (donc ferme les `onSnapshot` Firestore, donc arrête de facturer) et
 * en rouvre autant sur l'autre source. C'est le seul comportement honnête — laisser vivre
 * les anciens abonnements afficherait un mélange des deux mondes.
 */

import { useSyncExternalStore } from 'react'
import { assureConnexion } from './auth'
import { firebaseConfigure, projetFirebase } from './firebase'
import { oublieTout } from '../moteur/file'
import { sourceFirestore } from './sourceFirestore'
import { sourceFixtures } from './sourceFixtures'
import { ETIQUETTE_DEMO, ETIQUETTE_LIVE, journalise } from '../moteur/journal'
import type { SourceDonnees } from './source'

export type ModeSource = 'fixtures' | 'firestore'

const CLE = 'lwscout.source'

/** Le défaut du projet, en une ligne et un seul endroit. Voir l'en-tête. */
export const MODE_DEFAUT: ModeSource = 'fixtures'

const SOURCES: Record<ModeSource, SourceDonnees> = {
  fixtures: sourceFixtures,
  firestore: sourceFirestore,
}

/**
 * Lit la mémoire du navigateur. Un stockage refusé rend le défaut, pas une erreur.
 *
 * Un mode `firestore` mémorisé par un build QUI N'A PLUS LA CONFIG retombe sur Démo : on
 * ne garde pas un réglage qui ne peut plus rien servir, et l'écran de Réglages le dit.
 */
function lisMode(): ModeSource {
  try {
    const v = window.localStorage.getItem(CLE)
    if (v === 'firestore') return firebaseConfigure() ? 'firestore' : MODE_DEFAUT
    if (v === 'fixtures') return 'fixtures'
  } catch {
    /* navigation privée stricte : le défaut vaut pour la session */
  }
  return MODE_DEFAUT
}

let mode: ModeSource = lisMode()
const abonnes = new Set<() => void>()

function abonne(f: () => void): () => void {
  abonnes.add(f)
  return () => {
    abonnes.delete(f)
  }
}

const lisModeCourant = () => mode

/** Le mode actif, hors React. */
export const modeSource = (): ModeSource => mode

/** La source active, hors React — c'est ce que `hooks.ts` interroge. */
export const sourceActive = (): SourceDonnees => SOURCES[mode]

/** Vrai en mode Live. Utilisé pour expliquer un blanc plutôt que de le laisser muet. */
export const estLive = (): boolean => mode === 'firestore'

/**
 * BASCULE, ET ÉCRIT DANS LE JOURNAL CE QUI VIENT DE CHANGER.
 *
 * Le journal est l'endroit où l'on vérifie ce que la console fait vraiment : une bascule
 * qui n'y laisserait pas de trace rendrait incompréhensible la rafale de (dés)abonnements
 * qui la suit immédiatement.
 */
export function choisisMode(m: ModeSource): void {
  if (m === mode) return
  if (m === 'firestore' && !firebaseConfigure()) return
  mode = m
  // UN LOT DE TÂCHES APPARTIENT À UN MONDE. Garder le suivi d'une tâche Firestore après
  // un retour en Démo afficherait un résultat réel au-dessus d'un bandeau « données de
  // démonstration », et laisserait ses `onSnapshot` ouverts.
  oublieTout()
  if (m === 'firestore') {
    // On se connecte DÈS LA BASCULE, pas au premier abonnement : l'écran de Réglages doit
    // pouvoir dire tout de suite si le fournisseur anonyme est désactivé, plutôt que de
    // laisser découvrir le refus flux par flux. Un échec est déjà raconté par `auth.ts`.
    void assureConnexion().catch(() => {})
  }
  try {
    window.localStorage.setItem(CLE, m)
  } catch {
    /* le choix vaut pour la session */
  }
  journalise({
    etiquette: m === 'firestore' ? ETIQUETTE_LIVE : ETIQUETTE_DEMO,
    vue: 'Réglages',
    geste:
      m === 'firestore'
        ? `source active → Firestore (live) · projet ${projetFirebase() ?? '?'}`
        : 'source active → démonstration (fixtures)',
    notes:
      m === 'firestore'
        ? [
            'connexion anonyme (signInAnonymously) : sans jeton, les règles refusent même les lectures',
            'les abonnements en cours sont coupés et rouverts sur Firestore',
            'les boutons « Lancer » créent désormais de VRAIES tâches `effect: "read"` dans la file',
            'le partage reste une SIMULATION : il poste dans le chat du jeu, et ce chemin attend sa recette',
          ]
        : [
            'les écoutes Firestore sont fermées — plus aucune lecture n’est facturée',
            'le suivi des tâches en file est oublié ; les tâches déjà créées, elles, restent dans la base',
            'les chiffres affichés redeviennent des fixtures, pas l’état du terrain',
          ],
  })
  for (const a of abonnes) a()
}

/** Le mode actif, dans React. Re-rend à chaque bascule. */
export function useModeSource(): ModeSource {
  return useSyncExternalStore(abonne, lisModeCourant, lisModeCourant)
}

/** La source active, dans React. */
export function useSourceActive(): SourceDonnees {
  return SOURCES[useModeSource()]
}
