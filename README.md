# LWScout Web

Console web de LWScout — l'affichage des données du bot (joueurs, boucliers, tâches secrètes,
scores VS).

**État v1 : affichage seul, FAKE DATA.** Aucun branchement Firebase/API pour l'instant — mais la
fake data est MOULÉE sur le contrat Firestore du projet principal
(`lwscout-api/firebase/SCHEMA.md`, source unique) : brancher le réel plus tard doit être un
changement de source de données, pas une réécriture.

Direction artistique : skill `lwscout-design-system` (partagée APK + web React).

Dépôt frère : https://github.com/afraigna/lwscout-api (privé).

---

## Lancer le site en local

Prérequis : Node 18 ou plus récent (vérifié sur Node 22). PowerShell côté PC.

```powershell
npm install
npm run dev
```

Puis ouvrir **http://localhost:5173** — le port par défaut de Vite, fixé dans `vite.config.ts`.

Les autres commandes :

| commande | ce qu'elle fait |
|---|---|
| `npm run dev` | serveur de développement, rechargement à chaud |
| `npm run build` | vérification TypeScript puis build de production dans `dist/` |
| `npm run preview` | sert le `dist/` déjà construit, pour vérifier le build |

### Sous Multica

Le dépôt déclare son serveur de dev dans `.multica/environments.toml` :

```powershell
multica env start dev
```

Le daemon le supervise, garde son journal, l'arrête au bout de 24 h et l'affiche dans la barre
latérale de l'issue. Il lui attribue son propre port (`$MULTICA_PORT`) — l'URL exacte est celle
que la commande renvoie, pas forcément 5173.

---

## Structure

```
src/
  data/           ← LA COUCHE SOURCE. C'est elle, et elle seule, que le chantier Firebase remplace.
    types.ts        les types, moulés sur SCHEMA.md (+ le contrat `scores_vs` du Suivi VS)
    source.ts       l'interface `SourceDonnees` — des abonnements, pas des promesses
    fixtures.ts     le jeu de données v1, conforme au contrat (seul fichier à valeurs en dur)
    sourceFixtures.ts  l'implémentation v1
    index.ts        LE CHOIX de l'implémentation — une ligne
    hooks.ts        `useJoueurs`, `useBots`, `useTaches`, `useSuiviVs`, `useHorloge`
    format.ts       les formats d'affichage et les états sémantiques
  ui/             briques partagées : pilules, états vides expliqués, tri, copie TSV
  vues/           les cinq écrans
  theme.css       la charte — palette reprise telle quelle de l'APK
```

### Brancher Firebase, plus tard

1. écrire `src/data/sourceFirestore.ts` qui implémente `SourceDonnees` (abonnements
   `onSnapshot`, `Timestamp.toMillis()` au passage, `shield` laissé en **secondes**) ;
2. remplacer la ligne `export const source = ...` dans `src/data/index.ts`.

Rien d'autre ne change : aucun fichier de `src/vues/` ni de `src/ui/` ne connaît la source.

> ⚠️ **Dépendance bloquante.** Les règles de sécurité Firestore ne sont pas écrites à ce jour.
> Le site ne doit pas être exposé sans elles, et on ne les contourne pas en ouvrant largement les
> permissions pour débloquer le développement.

---

## Ce que le site ne fait pas, et pourquoi

- **Il n'écrit rien.** Écrire dans `tasks` déclenche une action réelle dans le jeu. Aucun bouton
  « envoyer » ni « partager » en v1.
- **Le jour où une écriture arrivera**, elle suivra le flux en deux temps — *chercher,
  récapituler, envoyer* — jamais un simple bouton.
- **Aucune authentification en v1** : elle viendra avec les règles de sécurité, pas avant.
