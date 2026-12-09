/**
 * LES TYPES DE LA DONNÉE, MOULÉS SUR LE CONTRAT FIRESTORE.
 *
 * Source unique : `lwscout-api/firebase/SCHEMA.md`. Un champ qui n'est pas dans ce
 * document n'a pas sa place ici — si un écran en a besoin, c'est SCHEMA.md qu'on
 * modifie d'abord, pas ce fichier.
 *
 * Les timestamps Firestore sont représentés en **millisecondes epoch** (`number`).
 * C'est le seul écart de forme assumé avec le schéma, et il est local à la couche
 * `data` : l'adaptateur Firestore appellera `.toMillis()` au passage. Les composants
 * ne manipulent donc jamais un objet `Timestamp` propriétaire.
 *
 * ⚠️ `shield` est l'exception, et le schéma la souligne : c'est une heure de chute
 * ABSOLUE en **secondes** epoch, telle que le daemon la rend, pas une durée. On la
 * garde en secondes pour qu'elle reste identique des deux côtés du branchement.
 */

// ───────────────────────────────────────────────────── players (SCHEMA.md §4)

/** L'état courant le plus frais d'un joueur vu. Doc id = `uid`. */
export interface Joueur {
  uid: string
  name: string
  tag: string | null
  allianceId: string | null
  /** Déjà en coordonnées de jeu (`game_xy`) — aucune correction à refaire. */
  x: number
  y: number
  level: number | null
  country: string | null
  /** Heure de chute ABSOLUE, en secondes epoch. `null` = pas de mesure. */
  shield: number | null
  /** Vrai au moment du scan. `shield` absent ne vaut PAS `shielded: false`. */
  shielded: boolean | null
  /** Absent de `hunt` : ne jamais écraser une puissance connue par `null`. */
  power: number | null
  /** Le royaume où la base a été VUE, pas forcément celui d'origine. */
  server: number
  updatedAt: number
  seenBy: string
  sourceTaskId: string
}

// ───────────────────────────────────────────────────────── bots (SCHEMA.md §3)

export type StatutBot = 'idle' | 'busy' | 'offline'

/** Un bot, son identité et son battement de cœur. Doc id = `botId`. */
export interface Bot {
  /** Slug stable, immuable. */
  botId: string
  /** L'uid de compte — l'identité vraie, la clé d'autorité. Immuable. */
  uid: string
  name: string
  allianceId: string
  /** Affichage seulement. JAMAIS une clé de routage. */
  tag: string
  server: number
  /** Informatif, réécrit à chaque battement. Aucune décision ne se prend dessus. */
  device: string
  httpPort: number
  status: StatutBot
  currentTask: string | null
  /** Réécrit toutes les ~15 s. Plus de 60 s sans battement = hors-ligne. */
  lastHeartbeat: number
  capabilities: string[]
  /** Recopie de `q_status().ok` : connexion vivante ET gabarits présents. */
  daemonOk: boolean
}

// ──────────────────────────────────────────────────────── tasks (SCHEMA.md §1)

/** 0 waiting · 1 running · 2 done · 3 error. */
export type StatutTache = 0 | 1 | 2 | 3
export type VerbeTache = 'search' | 'tasks' | 'hunt'
/** `write` ⟺ la commande poste réellement dans le chat du jeu. */
export type EffetTache = 'read' | 'write'

/** Une commande à exécuter une fois. Doc id auto-généré. */
export interface Tache {
  id: string
  command: string
  verb: VerbeTache
  params: Record<string, unknown>
  effect: EffetTache
  sendIntent: boolean
  botId: string | null
  requireAlliance: string | null
  /** Filtre d'index, JAMAIS une autorisation (SCHEMA.md §1.6). */
  claimKeys: string[]
  createdAt: number
  /** uid Firebase Auth du demandeur humain, pas l'uid de jeu. */
  createdBy: string
  note: string | null

  status: StatutTache
  claimedAt?: number
  claimedByUid?: string
  claimedByBotId?: string
  /** Le PROCESSUS qui exécute, pas le compte : distingue « worker relancé » de « bot mort ». */
  workerId?: string
  attempts?: number
  /** Posé AVANT l'envoi : sa présence seule dit « un message est peut-être parti ». */
  sideEffectStartedAt?: number
  startedAt?: number
  finishedAt?: number
  log?: string
  error?: string | null
  /** En-tête du résultat, recopié tel quel depuis le JSON du daemon. */
  resultSummary?: Record<string, unknown>
  /** Nombre de documents dans `result/`. 0 = rien à lire. */
  resultChunks?: number
}

/** Un chunk de `tasks/{taskId}/result/{chunkId}` — 400 lignes par document. */
export interface ChunkResultat {
  taskId: string
  seq: number
  /** Lignes du JSON du daemon, recopiées SANS retouche. */
  rows: Record<string, unknown>[]
  count: number
  createdAt: number
}

/**
 * Une ligne de `q_tasks` — une tâche secrète dorée étoilée.
 *
 * Forme exacte de `scan_tasks()` (`interceptor/daemon.py`), recopiée sans retouche
 * dans `rows`. Ce n'est PAS une collection Firestore : ça vit dans les chunks de
 * résultat d'une tâche `verb: "tasks"`.
 */
export interface LigneTacheSecrete {
  server: number
  x: number
  y: number
  uuid: number | null
  cfg: string
  fam: string
  lvl: number
  var: number
  /** Fin de la tâche, en secondes epoch. 0 = inconnue. */
  end: number
  /** Épuisée (champ f4 présent). */
  exhausted: boolean
  pillable: boolean
  owner_uid: string | null
  owner_name: string | null
  /** Le tag du propriétaire. */
  abbr: string | null
}

// ─────────────────────────────────────────────── Suivi VS (contrat `scores_vs`)
//
// ⚠️ CE BLOC N'EST PAS DANS SCHEMA.md — et c'est signalé, pas contourné.
//
// Le Suivi VS ne vient d'AUCUNE collection Firestore : c'est le contrat moteur
// `scores_vs` du daemon (`lwbridge.py::_vs_contrat`, vérifié par
// `interceptor/tests/test_ecran_vs.py::CLES_CONTRAT`), celui que l'APK consomme déjà
// (CANA-44/48/54/55). Les types ci-dessous le recopient CLÉ POUR CLÉ pour que l'écran
// web dise exactement la même chose que l'écran Android.
//
// Tant que le schéma Firestore ne porte pas ces scores, la source réelle de cet écran
// reste ouverte — c'est la question posée dans le rapport de CANA-56. Ce qui est
// certain : on n'invente pas de champ hors contrat, ni ici ni là-bas.

/** Une alliance du duel, telle que le contrat la rend. */
export interface AllianceVs {
  /** Ce qui IDENTIFIE. Jamais le tag — il se répète d'un royaume à l'autre. */
  alliance_id: string
  /** Affichage seulement. */
  tag: string
  nom: string
  effectif: number
  total: number
  source_uid?: string | null
}

export interface JoueurVs {
  rang: number
  uid: string
  nom: string
  score: number
  tag: string
  alliance: string
  alliance_id: string
  serveur: number
  /** true / false / **null** — et null n'est pas false : « on ne sait pas ». */
  notre: boolean | null
}

export type SourceReleve = 'jeu' | 'archive' | ''

/** Le relevé d'un jour, ou le cumul de la semaine. */
export interface ReleveVs {
  /** 1..6 pour lundi→samedi, `null` sur le cumul. */
  jour: number | null
  nom: string
  source: SourceReleve
  /** Vrai = aucun relevé, tout à 0. Un jour vide n'est PAS un échec. */
  vide: boolean
  somme: number
  effectif: number
  /** Horodatage du relevé, en secondes epoch. */
  quand: number | null
  /** Âge du relevé en secondes. `null` = inconnu. */
  age: number | null
  alliances: AllianceVs[]
  joueurs: JoueurVs[]
}

export interface CoutVs {
  requetes: number
  octets: number
  duree: number
  archive: number
  ignores: number
}

/** Le contrat `scores_vs` complet (clés de `CLES_CONTRAT`). */
export interface ContratVs {
  semaine: string
  annee_iso: number
  numero_semaine: number
  royaume: number
  /** Le jour du duel selon l'heure du SERVEUR, jamais l'horloge du client. 1..6. */
  aujourdhui: number
  /** Notre alliance, ou `null` = le contrat ne sait pas laquelle est la nôtre. */
  alliance: AllianceVs | null
  /** Toujours six entrées : lundi → samedi. */
  jours: ReleveVs[]
  total: ReleveVs
  cout: CoutVs
  /** Ce qui n'a PAS été demandé, écrit noir sur blanc. */
  journal: string[]
  avertissement: string
  /** Non vide = RIEN n'a pu être servi, ni le jeu ni l'archive. */
  erreur: string
}
