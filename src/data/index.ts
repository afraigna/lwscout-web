/**
 * LE CHOIX DE L'IMPLÉMENTATION — une ligne, un seul endroit.
 *
 * ── CE QUE LE CHANTIER FIREBASE A FAIT ──────────────────────────────────────────────
 *
 *   1. `src/data/sourceFirestore.ts` implémente `SourceDonnees` en abonnements
 *      `onSnapshot` (`Timestamp.toMillis()` au passage, `shield` laissé en secondes) ;
 *   2. le choix n'est plus figé à la compilation : il devient une **bascule
 *      d'exécution**, dans `choixSource.ts`.
 *
 * Et c'est tout. Aucun fichier de `src/vues/` ni de `src/ui/` n'a changé de forme : ils ne
 * connaissent que les types de `types.ts` et les hooks de `hooks.ts`.
 *
 * ── OÙ EST PASSÉE LA LIGNE DU DÉFAUT ────────────────────────────────────────────────
 *
 * Elle est dans `choixSource.ts` : `export const MODE_DEFAUT: ModeSource = 'fixtures'`.
 * Toujours une ligne, toujours un seul endroit — mais elle ne décide plus que du mode
 * d'OUVERTURE, parce qu'un utilisateur peut maintenant basculer en Live depuis les
 * Réglages. Le défaut reste la démonstration tant que la base est vide : une base branchée
 * sans données donne cinq écrans blancs, ce qui montre moins qu'une démonstration.
 *
 * ⚠️ DÉPENDANCE BLOQUANTE AVANT TOUTE MISE EN LIGNE : les règles de sécurité Firestore.
 * Le mode Live lit une base dont les règles ne sont pas encore déployées — il se heurtera
 * à `permission-denied`, et l'écran le DIT tel quel. On ne contourne pas la question en
 * ouvrant largement les permissions pour débloquer le développement ; c'est précisément
 * pour ça que la console reste en lecture seule et que le défaut reste les fixtures.
 */

export * from './choixSource'
export * from './source'
export * from './types'
