/**
 * LE CHOIX DE L'IMPLÉMENTATION — une ligne, un seul endroit.
 *
 * ── CE QUE LE CHANTIER FIREBASE AURA À FAIRE ────────────────────────────────────────
 *
 *   1. écrire `src/data/sourceFirestore.ts` qui implémente `SourceDonnees` (abonnements
 *      `onSnapshot`, `Timestamp.toMillis()` au passage, `shield` laissé en secondes) ;
 *   2. remplacer la ligne `export const source = ...` ci-dessous.
 *
 * Et c'est tout. Aucun fichier de `src/vues/` ni de `src/ui/` ne change : ils ne
 * connaissent que les types de `types.ts` et les hooks de `hooks.ts`.
 *
 * ⚠️ DÉPENDANCE BLOQUANTE AVANT TOUTE MISE EN LIGNE : les règles de sécurité Firestore.
 * Elles ne sont pas écrites à ce jour, et le site ne doit pas être exposé sans elles. On
 * ne les contourne pas non plus en ouvrant largement les permissions pour débloquer le
 * développement — c'est précisément pour ça que la v1 tourne sur des fixtures.
 */

import { sourceFixtures } from './sourceFixtures'
import type { SourceDonnees } from './source'

export const source: SourceDonnees = sourceFixtures

export * from './source'
export * from './types'
