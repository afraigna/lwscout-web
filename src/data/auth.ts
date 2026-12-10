/**
 * LA CONNEXION ANONYME — la porte d'entrée du mode Live, lectures comprises.
 *
 * ── POURQUOI UNE AUTHENTIFICATION, ALORS QU'ON NE FAIT QUE LIRE ─────────────────────
 *
 * Parce que les règles le disent. `firestore.rules` ouvre `tasks`, `bots` et `players` à
 * `connecte()`, c'est-à-dire `request.auth != null`. Sans jeton, le mode Live ne lit RIEN
 * — pas même la liste des bots. Une console qui bascule en Live sans se connecter
 * n'afficherait que des `permission-denied`, et on chercherait la panne dans les règles
 * alors qu'elle est ici.
 *
 * ── POURQUOI ANONYME, ET PAS UN COMPTE ──────────────────────────────────────────────
 *
 * Arbitrage de Canard (CANA-62) : `signInAnonymously` au basculement en mode Live. Côté
 * règles, un anonyme est un HUMAIN (`jeton().get('bot', false) != true`), donc il peut
 * lire et créer une tâche — c'est exactement le droit dont la console a besoin, et pas un
 * de plus. Il n'est ni `admin` (pas de rejeu, pas de suppression) ni `bot` (pas de claim,
 * pas de clôture, pas d'écriture dans `players`).
 *
 * ⚠️ `createdBy` porte cet uid anonyme. C'est l'uid **Firebase Auth** du demandeur, pas
 * l'uid de jeu (SCHEMA.md §1.1) — les deux ne se confondent jamais, et celui des Réglages
 * n'a rien à faire ici.
 *
 * ── LE FOURNISSEUR PEUT ÊTRE DÉSACTIVÉ, ET ALORS ON LE DIT ──────────────────────────
 *
 * Le fournisseur « Anonyme » s'active dans la console Firebase, pas dans ce dépôt. Tant
 * qu'il ne l'est pas, le SDK répond `auth/operation-not-allowed` (ou
 * `auth/admin-restricted-operation`). On affiche le code TEL QUEL avec la marche à suivre :
 * masquer ce refus derrière « connexion impossible » ferait chercher un problème de réseau
 * pendant une demi-journée.
 *
 * ── UNE SEULE CONNEXION, MÉMORISÉE — ET REJOUABLE APRÈS UN ÉCHEC ────────────────────
 *
 * `assureConnexion()` rend toujours la MÊME promesse tant qu'elle tient : cinq flux qui
 * s'abonnent en même temps ne déclenchent pas cinq connexions. Un échec, lui, efface la
 * mémoire — sinon activer le fournisseur dans la console n'aurait aucun effet sans
 * recharger la page.
 */

import {
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  type Auth,
} from 'firebase/auth'
import { useSyncExternalStore } from 'react'
import { appFirebase, emulateurAuth, projetFirebase } from './firebase'

/** L'état de la connexion, tel qu'un écran doit le peindre. */
export type EtatAuth =
  | { etat: 'absente' }
  | { etat: 'connexion' }
  | { etat: 'connectee'; uid: string }
  | { etat: 'echec'; code: string; message: string }

let etat: EtatAuth = { etat: 'absente' }
let promesse: Promise<string> | null = null
const abonnes = new Set<() => void>()

function pose(e: EtatAuth) {
  etat = e
  for (const a of abonnes) a()
}

let instance: Auth | null = null

function auth(): Auth {
  if (!instance) {
    instance = getAuth(appFirebase())
    const emu = emulateurAuth()
    if (emu) {
      // `warnings: false` : le bandeau orange que le SDK injecte dans la page masquerait
      // justement les écrans qu'on vient vérifier. L'en-tête du site dit déjà, en toutes
      // lettres, qu'on lit un émulateur — c'est le même avertissement, mieux placé.
      connectAuthEmulator(instance, `http://${emu}`, { disableWarnings: true })
    }
    // Deux onglets, un rechargement : le SDK restaure la session anonyme tout seul. On
    // écoute pour que l'état de l'écran suive, y compris une déconnexion provoquée
    // ailleurs — sans ça, l'écran annoncerait « connecté » sur un jeton mort.
    onAuthStateChanged(instance, (u) => {
      if (u) pose({ etat: 'connectee', uid: u.uid })
      else if (etat.etat === 'connectee') {
        promesse = null
        pose({ etat: 'absente' })
      }
    })
  }
  return instance
}

/**
 * CE QUI A RATÉ, EN FRANÇAIS, AVEC LE CODE ET LA MARCHE À SUIVRE.
 *
 * Le premier cas est celui qu'on rencontrera vraiment le premier jour : le fournisseur
 * anonyme n'est pas activé sur le projet. Il a sa propre phrase et son propre geste.
 */
export function expliqueErreurAuth(e: unknown): { code: string; message: string } {
  const o = typeof e === 'object' && e !== null ? (e as Record<string, unknown>) : {}
  const code = typeof o.code === 'string' ? o.code : ''
  const brut = typeof o.message === 'string' ? o.message : String(e)
  const projet = projetFirebase() ?? '(projet inconnu)'

  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return {
      code,
      message:
        `Le fournisseur « Anonyme » n'est pas activé sur le projet ${projet} (${code}).\n` +
        `Console Firebase → Authentication → Sign-in method → Anonyme → Activer.\n` +
        `Rien à changer côté site : la console réessaiera au prochain basculement en Live.`,
    }
  }
  if (code === 'auth/configuration-not-found') {
    return {
      code,
      message:
        `Authentication n'est pas initialisé sur le projet ${projet} (${code}).\n` +
        `Console Firebase → Authentication → « Commencer », puis active le fournisseur Anonyme.`,
    }
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message:
        `Le service d'authentification est injoignable (${code}). Rien n'est cassé côté ` +
        `site — repasse en Démo pour continuer à travailler, et réessaie quand le réseau revient.`,
    }
  }
  return { code: code || 'auth/inconnu', message: code ? `${code} — ${brut}` : brut }
}

/**
 * CONNECTE, OU REND LA CONNEXION DÉJÀ EN COURS. Rejette avec un message lisible.
 *
 * Tout ce qui touche Firestore en mode Live passe par là — les cinq flux de lecture comme
 * la création d'une tâche. C'est le seul endroit où `signInAnonymously` est appelé.
 */
export function assureConnexion(): Promise<string> {
  if (etat.etat === 'connectee') return Promise.resolve(etat.uid)
  if (promesse) return promesse

  pose({ etat: 'connexion' })
  promesse = signInAnonymously(auth())
    .then((c) => {
      pose({ etat: 'connectee', uid: c.user.uid })
      return c.user.uid
    })
    .catch((e) => {
      const { code, message } = expliqueErreurAuth(e)
      pose({ etat: 'echec', code, message })
      // La mémoire s'efface : activer le fournisseur dans la console doit suffire, sans
      // recharger la page.
      promesse = null
      throw new Error(message)
    })
  return promesse
}

/** L'uid Firebase Auth du demandeur, ou `null`. Hors React. */
export const uidConnecte = (): string | null => (etat.etat === 'connectee' ? etat.uid : null)

function abonne(f: () => void): () => void {
  abonnes.add(f)
  return () => {
    abonnes.delete(f)
  }
}

const lis = () => etat

/** L'état de la connexion, dans React. */
export function useAuth(): EtatAuth {
  return useSyncExternalStore(abonne, lis, lis)
}
