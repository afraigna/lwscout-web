/// <reference types="vite/client" />

/**
 * LES VARIABLES DE CONFIGURATION FIREBASE, DÉCLARÉES ICI ET NULLE PART AILLEURS.
 *
 * Déclarées `string | undefined` à dessein : un build sans `.env.local` est un cas NORMAL
 * (c'est celui du dépôt propre), et le typage doit obliger `firebase.ts` à le gérer plutôt
 * que de laisser passer un `apiKey: undefined` jusqu'au SDK.
 */
interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  /** `127.0.0.1:8080` pour lire l'émulateur local au lieu du vrai projet. Jamais en prod. */
  readonly VITE_FIREBASE_EMULATEUR?: string
  /**
   * `127.0.0.1:9099` — l'émulateur d'authentification, pendant obligé du précédent.
   *
   * Les règles du contrat exigent un jeton (`connecte()`) : sans émulateur d'auth, la
   * connexion anonyme partirait vers le VRAI projet pour lire une base de test. Jamais en prod.
   */
  readonly VITE_FIREBASE_AUTH_EMULATEUR?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
