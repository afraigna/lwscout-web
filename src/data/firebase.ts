/**
 * L'ACCÈS AU PROJET FIREBASE — initialisé TARD, et jamais en mode Démo.
 *
 * ── POURQUOI LA CONFIG VIENT DE L'ENVIRONNEMENT, ET PAS DU CODE ─────────────────────
 *
 * Une configuration web Firebase n'est pas un secret : elle part dans le bundle de tout
 * site Firebase, elle IDENTIFIE le projet et n'AUTORISE rien — ce sont les règles de
 * sécurité qui autorisent. Elle reste malgré tout hors du dépôt, parce que la consigne du
 * projet est explicite : aucune clé Firebase ni identifiant de projet réel n'est commité.
 * Le dépôt porte donc `.env.example` (les noms des variables, des valeurs factices), et
 * les vraies valeurs vivent dans un `.env.local` ignoré par git — ou dans les variables
 * du job de build pour une publication.
 *
 * Conséquence assumée, et VISIBLE : un build sans ces variables n'a pas de mode Live. Ce
 * n'est pas une panne silencieuse — `configFirebase()` rend `null`, le sélecteur de source
 * des Réglages le dit, et la bascule reste sur Démo.
 *
 * ── `databaseURL` EST VOLONTAIREMENT ABSENT ─────────────────────────────────────────
 *
 * Le projet utilise **Firestore**, pas la Realtime Database. Ajouter `databaseURL` ferait
 * croire à une seconde base, et pointerait vers une base qui n'existe pas.
 *
 * ── L'INITIALISATION EST PARESSEUSE ─────────────────────────────────────────────────
 *
 * Tant que personne n'a basculé sur Live, aucune `FirebaseApp` n'est créée et aucune
 * socket ne s'ouvre. Démarrer le SDK « au cas où » coûterait une connexion à chaque
 * ouverture de la console, pour des écrans qui lisent des fixtures.
 */

import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'

/** Le projet lu en mode Live, pour l'afficher sans exposer le reste de la config. */
export function projetFirebase(): string | null {
  return configFirebase()?.projectId ?? null
}

/**
 * L'ÉMULATEUR FIRESTORE, quand on veut vérifier un état plutôt que l'attendre.
 *
 * `VITE_FIREBASE_EMULATEUR=127.0.0.1:8080` détourne toutes les lectures vers l'émulateur
 * local. C'est ce qui rend VÉRIFIABLES les deux états qu'on ne peut pas provoquer sur le
 * projet réel : une base branchée et vide, et une lecture refusée par des règles données.
 *
 * Il ne s'active JAMAIS tout seul : sans la variable, la console lit le vrai projet. Et
 * quand il est actif, l'en-tête le dit — un écran qui annonce « données réelles » en lisant
 * un émulateur serait le mensonge le plus coûteux de toute cette couche.
 */
export function emulateurFirestore(): string | null {
  const v = import.meta.env.VITE_FIREBASE_EMULATEUR
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

/**
 * L'ÉMULATEUR D'AUTHENTIFICATION — son pendant obligé, depuis que les règles exigent un jeton.
 *
 * `VITE_FIREBASE_AUTH_EMULATEUR=127.0.0.1:9099`. Sans lui, un émulateur Firestore serait
 * inutilisable : ses règles sont celles du contrat, elles exigent `request.auth != null`,
 * et la connexion anonyme partirait vers le VRAI projet — dont le fournisseur peut être
 * désactivé, et dont l'uid n'a rien à faire dans une base de test.
 *
 * C'est ce qui rend la recette complète vérifiable en local, sans toucher au projet réel :
 * une tâche créée, claimée par un faux bot, close avec un résultat.
 */
export function emulateurAuth(): string | null {
  const v = import.meta.env.VITE_FIREBASE_AUTH_EMULATEUR
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

/**
 * La config, ou `null` si ce build n'en porte pas.
 *
 * Les six champs sont exigés ensemble : une config partielle produit des erreurs réseau
 * obscures plutôt qu'un refus net, et c'est précisément ce qu'on ne veut pas.
 */
export function configFirebase(): FirebaseOptions | null {
  const e = import.meta.env
  const champs = {
    apiKey: e.VITE_FIREBASE_API_KEY,
    authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: e.VITE_FIREBASE_PROJECT_ID,
    storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: e.VITE_FIREBASE_APP_ID,
  }
  for (const v of Object.values(champs)) {
    if (typeof v !== 'string' || v.trim() === '') return null
  }
  return champs as FirebaseOptions
}

/** Vrai quand ce build sait se connecter. Le sélecteur de source s'en sert. */
export const firebaseConfigure = (): boolean => configFirebase() !== null

let app: FirebaseApp | null = null
let bd: Firestore | null = null

/**
 * L'APPLICATION FIREBASE, créée au premier besoin et une seule fois.
 *
 * Elle est exportée parce que DEUX modules en ont besoin et qu'ils ne doivent pas en créer
 * deux : `firestore()` ci-dessous, et `auth.ts` pour la connexion anonyme. Deux
 * `initializeApp` sur la même config produiraient deux instances, donc deux jetons, donc
 * des lectures refusées de façon intermittente — le genre de panne qu'on met une journée
 * à nommer.
 */
export function appFirebase(): FirebaseApp {
  const config = configFirebase()
  if (!config) {
    throw new Error(
      'Configuration Firebase absente de ce build : les variables VITE_FIREBASE_* ne sont ' +
        'pas définies. Copie `.env.example` en `.env.local`, renseigne-les, et relance.',
    )
  }
  app = app ?? initializeApp(config)
  return app
}

/**
 * La base, créée au premier besoin et une seule fois.
 *
 * Jette si la config manque : l'appelant est `sourceFirestore`, qui traduit l'échec en
 * état `erreur` lisible à l'écran. Un `null` rendu ici se propagerait en `undefined is
 * not a function` trois appels plus loin.
 */
export function firestore(): Firestore {
  if (bd) return bd
  bd = getFirestore(appFirebase())
  const emu = emulateurFirestore()
  if (emu) {
    const [hote, port] = emu.split(':')
    connectFirestoreEmulator(bd, hote, Number(port) || 8080)
  }
  return bd
}
