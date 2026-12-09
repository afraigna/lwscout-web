# LWScout Web

Console web de LWScout — l'affichage des données du bot (joueurs, boucliers, tâches secrètes,
scores VS).

**État v2 : console simulée, FAKE DATA.** Aucun branchement Firebase/API, aucun appel réseau —
mais la fake data est MOULÉE sur le contrat Firestore du projet principal
(`lwscout-api/firebase/SCHEMA.md`, source unique) : brancher le réel plus tard doit être un
changement de source de données, pas une réécriture.

Ce qui change avec la v2 : **chaque geste montre ce qu'il déclencherait.** Les filtres forgent la
requête du contrat moteur réel (`/search`, `/tasks`, `/hunt`), le **journal de bas de page**
l'écrit avec son coût en requêtes de jeu, le partage d'une dorée suit le parcours en deux temps,
et les réglages portent l'UID du joueur avec son indicateur d'alliance. Tout porte l'étiquette
`[SIMULATION]` : rien ne part.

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
  moteur/         LA FORGE. Ce qu'un geste d'écran déclencherait sur le daemon — rien n'est envoyé.
    requetes.ts     `/search`, `/tasks`, `/hunt` et le partage, paramètre pour paramètre,
                    avec le COÛT en requêtes de jeu et ce que le moteur ne porte PAS
    journal.ts      le magasin des lignes de journal (`[SIMULATION]`)
    useForgeFiltres.ts  dépose une ligne quand les filtres d'une vue changent
  reglages/
    uid.ts          l'UID du joueur : validation 16 chiffres, mémoire locale, indicateur d'alliance
  ui/             briques partagées : pilules, états vides expliqués, tri, copie TSV,
                  zone de journal, boîte de partage
  vues/           les sept écrans
  theme.css       la charte — palette reprise telle quelle de l'APK
```

### Le journal des requêtes

Panneau persistant en bas de page, repliable. Chaque changement de filtre et chaque action y
dépose la requête telle qu'elle partirait, son coût chiffré, et **ce que l'écran fait que le
moteur ne porte pas** (un filtre sans paramètre, un partage ciblé sans `only=`). Les refus
s'y écrivent aussi — le garde-fou CANA-33, un UID invalide, un privé sans destinataire.

Les coûts sont MESURÉS dans `lwscout-api/interceptor/daemon.py`, pas estimés : `_scan_once()`
= une injection `world.get.block` par royaume, `inject_alrank()` = une `al.rank` par alliance,
`/hunt` n'en charge aucune.

C'est la **spécification vivante du futur branchement** : ce qui s'écrit dans ce panneau est ce
qu'il faudra envoyer.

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

- **Il n'écrit rien, et il n'appelle rien.** Écrire dans `tasks` déclenche une action réelle dans
  le jeu. Le bouton « Partager » d'une dorée ouvre un parcours qui s'arrête à une ligne de
  journal `[SIMULATION]` — et il le dit en toutes lettres, sur le bouton comme dans la boîte.
- **Le flux en deux temps est déjà là** — *destination, récapitulatif, envoi* — parce qu'il est
  plus facile de le tenir dès le début que de l'ajouter après coup.
- **Un refus ne se replie jamais.** Privé sans UID valide = refus affiché, pas un basculement
  silencieux vers l'alliance : un message d'alliance est lu par des tiers et ne se rattrape pas.
- **L'UID des réglages identifie et cible ; il ne signe pas.** L'expéditeur d'un message reste le
  compte de la connexion du bot. Il est mémorisé dans `localStorage`, pas dans Firestore.
- **Aucune authentification en v2** : elle viendra avec les règles de sécurité, pas avant.
