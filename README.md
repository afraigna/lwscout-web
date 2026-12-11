# LWScout Web

Console web de LWScout — l'affichage des données du bot (joueurs, boucliers, tâches secrètes,
scores VS).

**État v3 : deux sources, au choix, dans les Réglages.** La console sait désormais lire
Firestore pour de vrai (`onSnapshot`), mais elle **s'ouvre toujours sur la démonstration** : une
base branchée mais vide donne cinq écrans blancs, ce qui montre moins qu'un jeu de fixtures. La
bascule **Démo / Live** est dans les Réglages, l'en-tête porte un badge **DÉMO** ou **LIVE**, et
le journal du bas note chaque abonnement.

Les fixtures restent MOULÉES sur le contrat Firestore du projet principal
(`lwscout-api/firebase/SCHEMA.md`, source unique) : les deux sources rendent exactement les mêmes
types, et c'est vérifié par le même jeu de tests.

**La console est en LECTURE SEULE dans les deux modes.** Écrire dans `tasks` déclenche une action
réelle dans le jeu ; tant que les règles de sécurité Firestore ne sont pas déployées et validées,
rien ne s'écrit.

### Ce qui change avec la v3 d'interface (CANA-67)

- **La barre a maigri** : plus de soulignés, plus de compteurs dans les onglets. « État du bot »
  et « Réglages » sont passés à droite en icônes — une **tête de robot** dont la couleur porte
  l'état (rouge tout éteint, ambre partiel, vert tout va bien) et une **roue dentée**.
- **Un patron commun aux quatre écrans de recherche** : champ **Serveur à tags** (un numéro,
  Entrée, un tag ; plusieurs royaumes ; joker `X` sur les seules tâches secrètes), **loupe** qui
  lance et tourne pendant l'attente, case **« Forcer la recherche »** (`params.force: true`),
  **Copier** en icône au-dessus du tableau, et des gestes **par ligne**.
- **« Joueurs » ne charge plus rien tout seul** : il s'ouvre sur un blanc qui dit quoi faire, et
  ne peint que ce qu'une recherche a rapporté. La chasse troque la loupe contre **Lecture /
  Stop**, chacun grisé selon l'état.
- **« Partager » est inerte et étiqueté « Beta · non branché »** : le chemin d'écriture attend son
  chantier. Le bouton **UID** d'une ligne de joueur copie l'uid de jeu au presse-papier.

Ce qui change avec la v2 : **chaque geste montre ce qu'il déclencherait.** Les filtres forgent la
requête du contrat moteur réel (`/search`, `/tasks`, `/hunt`), le **journal de bas de page**
l'écrit avec son coût en requêtes de jeu,
et les réglages portent l'UID du joueur avec son indicateur d'alliance. Une requête forgée porte
l'étiquette `[SIMULATION]` — rien ne part, dans les deux modes. Une lecture Firestore réelle porte
`[LIVE]`, parce qu'elle, elle coûte.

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
| `npm test` | le contrat `SourceDonnees`, joué sur les DEUX implémentations (Firestore mocké, aucun réseau) |

### Activer le mode Live en local

La configuration Firebase **n'est pas dans le dépôt** — consigne du projet : aucune clé Firebase
ni identifiant de projet réel n'est commité. Elle n'est pourtant pas un secret (elle part dans le
bundle de tout site Firebase, elle identifie le projet et n'autorise rien : ce sont les règles qui
autorisent), mais elle reste dehors.

```powershell
Copy-Item .env.example .env.local   # puis renseigner les six valeurs du projet
npm run dev
```

Sans `.env.local`, le build réussit et le sélecteur « Firestore (live) » est désactivé — l'écran
des Réglages dit pourquoi. Ce n'est pas une panne silencieuse.

Pour vérifier les états qu'on ne peut pas provoquer sur le projet réel (base vide, règles
données), `VITE_FIREBASE_EMULATEUR=127.0.0.1:8080` détourne les lectures vers l'émulateur local ;
le bandeau de l'en-tête l'annonce alors en toutes lettres.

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
    sourceFixtures.ts  l'implémentation Démo
    firebase.ts     la config (hors dépôt) et l'init paresseuse du SDK
    sourceFirestore.ts  l'implémentation Live : `onSnapshot`, un seul par flux, N abonnés
    source.test.ts  le MÊME contrat joué sur les deux implémentations
    choixSource.ts  LA BASCULE Démo/Live — `MODE_DEFAUT` tient en une ligne
    index.ts        le baril d'exports de la couche
    hooks.ts        `useJoueurs`, `useBots`, `useTaches`, `useSuiviVs`, `useHorloge`
    format.ts       les formats d'affichage et les états sémantiques
  moteur/         LA FORGE. Ce qu'un geste d'écran déclencherait sur le daemon — rien n'est envoyé.
    requetes.ts     `/search`, `/tasks`, `/hunt` et le partage, paramètre pour paramètre,
                    avec le COÛT en requêtes de jeu et ce que le moteur ne porte PAS
    journal.ts      le magasin des lignes de journal (`[SIMULATION]`)
    file.ts         le suivi d'un lot de tâches réelles, et le marqueur de geste simulé
    royaumes.ts     les tags de royaume : validation, joker `X`, dépliage et son plafond
    royaumes.test.ts  ce qu'un tag vaut et ce qu'il refuse — hors ligne
    useForgeFiltres.ts  dépose une ligne quand les filtres d'une vue changent
  reglages/
    uid.ts          l'UID du joueur : validation 16 chiffres, mémoire locale, indicateur d'alliance
  ui/             briques partagées : pilules, états vides expliqués, tri, copie TSV, journal
    Icones.tsx      les pictogrammes, en SVG inline — ni police ni paquet
    ChampServeurs.tsx  le champ Serveur à tags, partagé par les quatre écrans de recherche
    LanceurTache.tsx   la loupe / le triangle, la case « Forcer », le carré Stop, le récapitulatif
    BoutonsLigne.tsx   les gestes d'une ligne : UID, et le partage non branché
    Toast.tsx       les accusés de réception — ils se superposent, ils ne poussent rien
    DialoguePartage.tsx  ⚠️ PARQUÉ : plus aucun écran ne l'ouvre, il garde la table CANA-40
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

### Le branchement Firestore

`sourceFirestore.ts` implémente `SourceDonnees` en abonnements `onSnapshot`. Ce qui est traduit au
passage, et rien d'autre : les `Timestamp` deviennent des **millisecondes**, `shield` reste en
**secondes** (c'est une heure de chute absolue, pas une durée), et une clé absente du document
reste absente de l'objet — `sideEffectStartedAt` dit « un message est peut-être parti » par sa
seule présence.

Un `onSnapshot` par flux, quel que soit le nombre d'écrans : les sept onglets affichent un
compteur, sans mutualisation le même `players` serait écouté quinze fois. Le dernier abonné qui
part ferme l'écoute, et le journal le note.

Aucun fichier de `src/vues/` ni de `src/ui/` ne connaît la source : la bascule n'a changé aucun
écran.

> ⚠️ **Dépendances bloquantes avant toute exposition.**
> 1. **Les règles de sécurité Firestore ne sont pas déployées.** En mode Live, la lecture est
>    refusée (`permission-denied`) et l'écran le dit tel quel, avec le code. On ne contourne pas
>    la question en ouvrant largement les permissions pour débloquer le développement.
> 2. **Il n'y a pas d'authentification côté client.** Les règles écrites dans
>    `lwscout-api/firebase/firestore.rules` exigent `request.auth != null` sur TOUTES les
>    lectures : même déployées, la console ne lira rien tant que Firebase Auth n'est pas branché.

---

## Ce que le site ne fait pas, et pourquoi

- **Il n'écrit QUE des tâches de lecture.** `construisTache` refuse tout le reste à la source :
  `effect: "read"`, `sendIntent: false`, et `send` / `dest` / `from` / `only` sont rejetés avec un
  motif lisible. Le drapeau `force` passe, lui : il ne poste rien et ne s'appuie sur aucune
  mémoire de processus daemon.
- **« Partager » ne part pas, et le bouton le dit.** Depuis la v3 il est INERTE et porte
  l'étiquette « Beta · non branché » : poster dans le chat du jeu est à effet de bord, et ce
  chemin attend son chantier. Le parcours en deux temps écrit pour CANA-40 reste au chaud dans
  `ui/DialoguePartage.tsx`.
- **Le flux en deux temps est déjà là** — *destination, récapitulatif, envoi* — parce qu'il est
  plus facile de le tenir dès le début que de l'ajouter après coup.
- **Un refus ne se replie jamais.** Privé sans UID valide = refus affiché, pas un basculement
  silencieux vers l'alliance : un message d'alliance est lu par des tiers et ne se rattrape pas.
- **L'UID des réglages identifie et cible ; il ne signe pas.** L'expéditeur d'un message reste le
  compte de la connexion du bot. Il est mémorisé dans `localStorage`, pas dans Firestore.
- **Aucune authentification à ce jour** : elle viendra avec les règles de sécurité, pas avant —
  et elle est la condition pour que le mode Live lise quoi que ce soit.
- **Le mode Live ne promet pas des données, il promet une lecture directe.** Base vide, lecture
  refusée, hors-ligne : les trois sont dits à l'écran, avec le code d'erreur quand il y en a un.
