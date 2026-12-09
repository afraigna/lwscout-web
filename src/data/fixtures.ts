/**
 * LE JEU DE DONNÉES DE LA V1 — statique, et conforme au contrat Firestore.
 *
 * Chaque document ci-dessous passerait `firestore.rules` tel quel : mêmes noms de champs,
 * mêmes types, mêmes unités que `lwscout-api/firebase/SCHEMA.md`. Les valeurs s'inspirent
 * de `firebase/EXEMPLES.md` (royaume 1524, uid Razor / Caneton) pour qu'on reconnaisse le
 * terrain au premier coup d'œil.
 *
 * ⚠️ CE FICHIER EST LE SEUL À CONNAÎTRE DES VALEURS EN DUR. Il disparaîtra au branchement
 * Firebase ; rien d'autre dans `src/` ne doit l'importer, hors `sourceFixtures.ts`.
 *
 * LES HORODATAGES SONT RELATIFS À L'OUVERTURE DE LA PAGE, et c'est voulu : un bouclier
 * figé au 4 novembre afficherait « tombé il y a 35 jours » sur toutes les lignes, et on ne
 * verrait jamais un compte à rebours fonctionner. Les décalages, eux, sont fixes.
 */

import type { Bot, ChunkResultat, ContratVs, Joueur, LigneTacheSecrete, Tache } from './types'

/** Instant de référence, figé à l'import pour que toute la page soit cohérente. */
const MAINTENANT = Date.now()
const MS = (minutes: number) => MAINTENANT + minutes * 60_000
/** Les boucliers sont en SECONDES epoch (SCHEMA.md §4) — pas en millisecondes. */
const S = (minutes: number) => Math.floor((MAINTENANT + minutes * 60_000) / 1000)

const WRGS = '016c26894efd43b3bcb70f18bfc05696'
const LUCI = '7d1e4a0bb9c84f2f9a6e0c2b5d38f471'
const NOCT = 'c41a9f6e2b7d4e18a05c3f8b9d6e2a74'

// ──────────────────────────────────────────────────────────────────── players

/**
 * Lignes abrégées : seuls les champs variables sont écrits, le reste est complété par
 * `joueur()`. Un tableau de 24 documents complets serait illisible et inventerait des
 * divergences entre lignes là où il n'y en a pas.
 */
type Brouillon = Partial<Joueur> & Pick<Joueur, 'uid' | 'name' | 'x' | 'y'>

function joueur(b: Brouillon): Joueur {
  return {
    tag: null,
    allianceId: null,
    level: null,
    country: 'fr',
    shield: null,
    shielded: null,
    power: null,
    server: 1524,
    updatedAt: MS(-4),
    seenBy: 'razor',
    sourceTaskId: '8aKqz1Lm3pR7vTnX4bQc',
    ...b,
  }
}

export const JOUEURS: Joueur[] = [
  // ── Wrgs, notre alliance. Scan `search` complet : puissance renseignée.
  joueur({ uid: '2093638339001524', name: 'Razor351', tag: 'Wrgs', allianceId: WRGS, x: 612, y: 844, level: 33, shield: S(192), shielded: true, power: 196_000_000 }),
  joueur({ uid: '2093638401001524', name: 'Krommel', tag: 'Wrgs', allianceId: WRGS, x: 604, y: 851, level: 32, shield: S(47), shielded: true, power: 171_400_000 }),
  joueur({ uid: '2093638712001524', name: 'Fenrir', tag: 'Wrgs', allianceId: WRGS, x: 618, y: 839, level: 31, shield: S(12), shielded: true, power: 148_900_000 }),
  joueur({ uid: '2093639004001524', name: 'Bastien', tag: 'Wrgs', allianceId: WRGS, x: 599, y: 860, level: 30, shield: null, shielded: false, power: 122_300_000 }),
  joueur({ uid: '2093639338001524', name: 'Orval', tag: 'Wrgs', allianceId: WRGS, x: 625, y: 833, level: 29, shield: S(-18), shielded: true, power: 98_700_000 }),
  joueur({ uid: '2093639551001524', name: 'Mirko', tag: 'Wrgs', allianceId: WRGS, x: 607, y: 848, level: 28, shield: null, shielded: false, power: 84_050_000 }),

  // ── LuCi, l'alliance adverse du duel.
  joueur({ uid: '2312979772001524', name: 'Caneton', tag: 'LuCi', allianceId: LUCI, x: 433, y: 701, level: 29, shield: S(117), shielded: true, power: 84_000_000 }),
  joueur({ uid: '2312980113001524', name: 'Sylvar', tag: 'LuCi', allianceId: LUCI, x: 441, y: 694, level: 33, shield: S(1_612), shielded: true, power: 204_600_000 }),
  joueur({ uid: '2312980447001524', name: 'Ildris', tag: 'LuCi', allianceId: LUCI, x: 428, y: 712, level: 31, shield: S(5), shielded: true, power: 139_800_000 }),
  joueur({ uid: '2312980889001524', name: 'Pernelle', tag: 'LuCi', allianceId: LUCI, x: 450, y: 688, level: 30, shield: null, shielded: false, power: 110_200_000 }),
  joueur({ uid: '2312981204001524', name: 'Toulec', tag: 'LuCi', allianceId: LUCI, x: 437, y: 705, level: 27, shield: S(-240), shielded: true, power: 71_500_000, updatedAt: MS(-190) }),

  // ── Nocturne, vue de passage sur un autre royaume (lecture cross-serveur).
  joueur({ uid: '1884220031001509', name: 'Halvard', tag: 'Noct', allianceId: NOCT, x: 288, y: 377, level: 32, shield: S(63), shielded: true, power: 183_900_000, server: 1509, seenBy: 'caneton', sourceTaskId: 'Kp4mX2nR8vQc1LtB7wZd' }),
  joueur({ uid: '1884220374001509', name: 'Sorlin', tag: 'Noct', allianceId: NOCT, x: 294, y: 369, level: 30, shield: null, shielded: false, power: 126_400_000, server: 1509, seenBy: 'caneton', sourceTaskId: 'Kp4mX2nR8vQc1LtB7wZd' }),
  joueur({ uid: '1884220698001509', name: 'Vaube', tag: 'Noct', allianceId: NOCT, x: 281, y: 384, level: 28, shield: S(29), shielded: true, power: 92_100_000, server: 1509, seenBy: 'caneton', sourceTaskId: 'Kp4mX2nR8vQc1LtB7wZd' }),

  // ── SANS ALLIANCE, ET VUS PAR `hunt` : PAS DE PUISSANCE.
  //
  // `q_hunt` ne renvoie pas `power` (SCHEMA.md §4, piège d'upsert) : ces lignes portent
  // donc `power: null`, et l'écran doit le DIRE plutôt qu'afficher « 0 ». C'est le cas
  // qui vérifie que la colonne chiffrée sait distinguer « zéro » de « pas mesuré ».
  joueur({ uid: '2093641120001524', name: 'Garik', x: 660, y: 812, level: 26, shielded: false, shield: null, power: null, seenBy: 'razor', sourceTaskId: 'Rt7bN3pL9xKw2mQa5eYc', updatedAt: MS(-12) }),
  joueur({ uid: '2093641477001524', name: 'Lom', x: 673, y: 805, level: 25, shielded: false, shield: null, power: null, seenBy: 'razor', sourceTaskId: 'Rt7bN3pL9xKw2mQa5eYc', updatedAt: MS(-12) }),
  joueur({ uid: '2093641803001524', name: 'Ebbe', x: 651, y: 821, level: 24, shielded: false, shield: null, power: null, seenBy: 'razor', sourceTaskId: 'Rt7bN3pL9xKw2mQa5eYc', updatedAt: MS(-12) }),
  joueur({ uid: '2093642159001524', name: 'Nyssa', x: 668, y: 798, level: 23, shielded: false, shield: null, power: null, country: null, seenBy: 'razor', sourceTaskId: 'Rt7bN3pL9xKw2mQa5eYc', updatedAt: MS(-12) }),

  // ── Relevé ANCIEN : la fraîcheur doit se voir, un chiffre de trois jours aussi.
  joueur({ uid: '2093642488001524', name: 'Drest', tag: 'Wrgs', allianceId: WRGS, x: 588, y: 877, level: 27, shield: S(-3_400), shielded: true, power: 76_900_000, updatedAt: MS(-4_310) }),
  joueur({ uid: '2312981630001524', name: 'Ourcq', tag: 'LuCi', allianceId: LUCI, x: 455, y: 679, level: 26, shield: null, shielded: false, power: 68_200_000, updatedAt: MS(-4_310) }),
]

// ─────────────────────────────────────────────────────────────────────── bots

export const BOTS: Bot[] = [
  {
    botId: 'razor',
    uid: '2093638339001524',
    name: 'Razor351',
    allianceId: WRGS,
    tag: 'Wrgs',
    server: 1524,
    device: '127.0.0.1:5565',
    httpPort: 8779,
    status: 'busy',
    currentTask: 'Rt7bN3pL9xKw2mQa5eYc',
    lastHeartbeat: MS(-0.12), // ~7 s : bat normalement
    capabilities: ['search', 'tasks', 'hunt'],
    daemonOk: true,
  },
  {
    botId: 'caneton',
    uid: '2312979772001524',
    name: 'Caneton',
    allianceId: LUCI,
    tag: 'LuCi',
    server: 1524,
    device: '127.0.0.1:5567',
    httpPort: 8781,
    status: 'idle',
    currentTask: null,
    lastHeartbeat: MS(-0.2),
    capabilities: ['search', 'hunt'], // pas de gabarit de partage : pas de `tasks`
    daemonOk: true,
  },
  {
    // LE BOT MUET. Plus de 60 s sans battement : hors-ligne à l'affichage, quel que soit
    // ce que son champ `status` raconte — c'est le heartbeat qui tranche (SCHEMA.md §1.3).
    botId: 'vigie',
    uid: '2093640012001524',
    name: 'Vigie',
    allianceId: WRGS,
    tag: 'Wrgs',
    server: 1524,
    device: '127.0.0.1:5569',
    httpPort: 8783,
    status: 'idle',
    currentTask: null,
    lastHeartbeat: MS(-23),
    capabilities: ['search', 'tasks', 'hunt'],
    daemonOk: false, // le daemon est mort : il ne doit pas claimer
  },
]

// ────────────────────────────────────────────────────────────────────── tasks

export const TACHES: Tache[] = [
  {
    id: 'Rt7bN3pL9xKw2mQa5eYc',
    command: 'hunt servers=1524 tag=LuCi',
    verb: 'hunt',
    params: { servers: [1524], tag: 'LuCi' },
    effect: 'read',
    sendIntent: false,
    botId: 'razor',
    requireAlliance: null,
    claimKeys: ['bot:razor'],
    createdAt: MS(-13),
    createdBy: 'Hn2pQv8wXzA1bC3dE4fG5hJ6kL7m',
    note: null,
    status: 1,
    claimedAt: MS(-12.9),
    claimedByUid: '2093638339001524',
    claimedByBotId: 'razor',
    workerId: 'razor@DESKTOP-ANTHONY#3f1a',
    attempts: 1,
    startedAt: MS(-12.9),
  },
  {
    id: '8aKqz1Lm3pR7vTnX4bQc',
    command: 'tasks servers=1524 state=pillable lvl=25',
    verb: 'tasks',
    params: { servers: [1524], state: 'pillable', lvl: 25 },
    effect: 'read',
    sendIntent: false,
    botId: null,
    requireAlliance: null,
    claimKeys: ['any'],
    createdAt: MS(-9),
    createdBy: 'Hn2pQv8wXzA1bC3dE4fG5hJ6kL7m',
    note: 'repérage avant la guerre de samedi',
    status: 2,
    claimedAt: MS(-8.9),
    claimedByUid: '2093638339001524',
    claimedByBotId: 'razor',
    workerId: 'razor@DESKTOP-ANTHONY#3f1a',
    attempts: 1,
    startedAt: MS(-8.9),
    finishedAt: MS(-8.1),
    log: '1524 : 7 tâches dorées étoilées, 5 pillables, 4,8 s',
    resultSummary: { mode: 'list', servers: [1524], state: 'pillable', lvl_min: 25, count: 7, pillable: 5 },
    resultChunks: 1,
  },
  {
    id: 'Kp4mX2nR8vQc1LtB7wZd',
    command: 'search server=1509 tag=Noct shield=4',
    verb: 'search',
    params: { server: 1509, tag: 'Noct', shield: 4 },
    effect: 'read',
    sendIntent: false,
    botId: null,
    requireAlliance: null,
    claimKeys: ['any'],
    createdAt: MS(-31),
    createdBy: 'Hn2pQv8wXzA1bC3dE4fG5hJ6kL7m',
    note: null,
    status: 2,
    claimedAt: MS(-30.8),
    claimedByUid: '2312979772001524',
    claimedByBotId: 'caneton',
    workerId: 'caneton@DESKTOP-ANTHONY#b204',
    attempts: 1,
    startedAt: MS(-30.8),
    finishedAt: MS(-30.1),
    log: 'Noct (1509) : 3 bases sous les 4 h, 402,4 M de puissance, 3,1 s',
    resultSummary: { server: 1509, aid: NOCT, tag: 'Noct', shield_max_h: 4, with_power: true, count: 3, total_power: 402_400_000, scan_s: 3.1 },
    resultChunks: 1,
  },
  {
    // LA TÂCHE À EFFET DE BORD TOMBÉE EN ERREUR, avec `sideEffectStartedAt` posé.
    //
    // Le signal le plus important du schéma (§1.5) : un message est PEUT-ÊTRE parti dans
    // le jeu. Elle ne repassera jamais en attente — ni par le balayeur, ni par un admin.
    // L'écran doit le dire, sinon personne n'ira vérifier dans le jeu.
    id: 'Zq9wE1rT4yU7iO2pA5sD',
    command: 'tasks servers=1524 dest=alliance send=1 max=10',
    verb: 'tasks',
    params: { servers: [1524], dest: 'alliance', send: true, max: 10 },
    effect: 'write',
    sendIntent: true,
    botId: 'razor',
    requireAlliance: WRGS,
    claimKeys: ['bot:razor', `alliance:${WRGS}`],
    createdAt: MS(-74),
    createdBy: 'Hn2pQv8wXzA1bC3dE4fG5hJ6kL7m',
    note: 'partage des dorées du matin',
    status: 3,
    claimedAt: MS(-73.8),
    claimedByUid: '2093638339001524',
    claimedByBotId: 'razor',
    workerId: 'razor@DESKTOP-ANTHONY#9c17',
    attempts: 1,
    startedAt: MS(-73.8),
    sideEffectStartedAt: MS(-73.6),
    finishedAt: MS(-72.6),
    error: 'bail expiré — reprise humaine requise',
  },
  {
    id: 'Vb3nM6kJ9hG2fD5sA8qW',
    command: 'search server=1524 shield=0 lvl=25',
    verb: 'search',
    params: { server: 1524, shield: 0, lvl: 25 },
    effect: 'read',
    sendIntent: false,
    botId: null,
    requireAlliance: null,
    claimKeys: ['any'],
    createdAt: MS(-1.4),
    createdBy: 'Hn2pQv8wXzA1bC3dE4fG5hJ6kL7m',
    note: null,
    status: 0,
    attempts: 0,
  },
]

// ───────────────────────── tasks/{taskId}/result/* — les tâches dorées étoilées

/**
 * Les lignes de `q_tasks`, recopiées SANS retouche dans `rows` (SCHEMA.md §2).
 * `cfg` = famille 6000 + niveau sur deux chiffres + variante 01 (`scan_tasks`).
 */
const LIGNES_TACHES: LigneTacheSecrete[] = [
  { server: 1524, x: 612, y: 844, uuid: 884102, cfg: '60003301', fam: '6000', lvl: 33, var: 1, end: S(-12), exhausted: false, pillable: true, owner_uid: '2093638339001524', owner_name: 'Razor351', abbr: 'Wrgs' },
  { server: 1524, x: 441, y: 694, uuid: 884117, cfg: '60003201', fam: '6000', lvl: 32, var: 1, end: S(-38), exhausted: false, pillable: true, owner_uid: '2312980113001524', owner_name: 'Sylvar', abbr: 'LuCi' },
  { server: 1524, x: 604, y: 851, uuid: 884133, cfg: '60003101', fam: '6000', lvl: 31, var: 1, end: S(-67), exhausted: false, pillable: true, owner_uid: '2093638401001524', owner_name: 'Krommel', abbr: 'Wrgs' },
  { server: 1524, x: 428, y: 712, uuid: 884150, cfg: '60002901', fam: '6000', lvl: 29, var: 1, end: S(-94), exhausted: false, pillable: true, owner_uid: '2312980447001524', owner_name: 'Ildris', abbr: 'LuCi' },
  { server: 1524, x: 599, y: 860, uuid: 884168, cfg: '60002801', fam: '6000', lvl: 28, var: 1, end: S(-151), exhausted: false, pillable: true, owner_uid: '2093639004001524', owner_name: 'Bastien', abbr: 'Wrgs' },
  // ── ÉPUISÉE : le champ f4 est là, donc elle n'est plus pillable. Elle reste affichée —
  // disparaître ferait croire à un relevé incomplet.
  { server: 1524, x: 450, y: 688, uuid: 884184, cfg: '60003001', fam: '6000', lvl: 30, var: 1, end: S(-201), exhausted: true, pillable: false, owner_uid: '2312980889001524', owner_name: 'Pernelle', abbr: 'LuCi' },
  // ── PROPRIÉTAIRE INCONNU : le bloc ne portait pas le joueur. `null`, pas « ? » inventé.
  { server: 1524, x: 633, y: 826, uuid: 884199, cfg: '60002701', fam: '6000', lvl: 27, var: 1, end: 0, exhausted: false, pillable: false, owner_uid: null, owner_name: null, abbr: null },
]

export const RESULTAT_TACHES: ChunkResultat[] = [
  {
    taskId: '8aKqz1Lm3pR7vTnX4bQc',
    seq: 0,
    rows: LIGNES_TACHES as unknown as Record<string, unknown>[],
    count: LIGNES_TACHES.length,
    createdAt: MS(-8.1),
  },
]

// ──────────────────────────────────────────────────── Suivi VS (`scores_vs`)

const AL_WRGS = { alliance_id: WRGS, tag: 'Wrgs', nom: 'War Rogues', effectif: 41, total: 0 }
const AL_LUCI = { alliance_id: LUCI, tag: 'LuCi', nom: 'Lux Civitas', effectif: 44, total: 0 }

/** Un joueur du classement, avec `notre` tranché sur l'`alliance_id` — jamais le tag. */
function jv(rang: number, uid: string, nom: string, score: number, cote: 'nous' | 'eux'): import('./types').JoueurVs {
  const a = cote === 'nous' ? AL_WRGS : AL_LUCI
  return {
    rang,
    uid,
    nom,
    score,
    tag: a.tag,
    alliance: a.nom,
    alliance_id: a.alliance_id,
    serveur: 1524,
    notre: cote === 'nous',
  }
}

/** Les scores d'un jour. Le classement est trié par score, tous camps confondus. */
function releve(
  jour: number | null,
  nom: string,
  source: 'jeu' | 'archive',
  ageS: number,
  lignes: [string, string, number, 'nous' | 'eux'][],
): import('./types').ReleveVs {
  const joueurs = [...lignes]
    .sort((a, b) => b[2] - a[2])
    .map((l, i) => jv(i + 1, l[0], l[1], l[2], l[3]))
  const somme = joueurs.reduce((t, j) => t + j.score, 0)
  const parAlliance = (aid: string) => joueurs.filter((j) => j.alliance_id === aid)
  return {
    jour,
    nom,
    source,
    vide: somme <= 0,
    somme,
    effectif: joueurs.length,
    quand: Math.floor(MAINTENANT / 1000) - ageS,
    age: ageS,
    alliances: [
      { ...AL_WRGS, effectif: parAlliance(WRGS).length, total: parAlliance(WRGS).reduce((t, j) => t + j.score, 0) },
      { ...AL_LUCI, effectif: parAlliance(LUCI).length, total: parAlliance(LUCI).reduce((t, j) => t + j.score, 0) },
    ],
    joueurs,
  }
}

/** Un jour jamais relevé : tout à 0, et ce n'est PAS un échec (décision du 2026-12-07). */
function releveVide(jour: number | null, nom: string): import('./types').ReleveVs {
  return { jour, nom, source: '', vide: true, somme: 0, effectif: 0, quand: null, age: null, alliances: [], joueurs: [] }
}

const LUNDI = releve(1, 'lundi', 'archive', 183_600, [
  ['2093638339001524', 'Razor351', 4_812_000, 'nous'],
  ['2093638401001524', 'Krommel', 3_940_500, 'nous'],
  ['2093638712001524', 'Fenrir', 2_118_000, 'nous'],
  ['2093639004001524', 'Bastien', 1_604_200, 'nous'],
  ['2312980113001524', 'Sylvar', 5_221_600, 'eux'],
  ['2312979772001524', 'Caneton', 3_088_900, 'eux'],
  ['2312980447001524', 'Ildris', 2_740_300, 'eux'],
  ['2312980889001524', 'Pernelle', 1_219_400, 'eux'],
])

const MARDI = releve(2, 'mardi', 'archive', 97_200, [
  ['2093638339001524', 'Razor351', 6_402_300, 'nous'],
  ['2093638401001524', 'Krommel', 2_877_100, 'nous'],
  ['2093638712001524', 'Fenrir', 2_655_800, 'nous'],
  ['2093639338001524', 'Orval', 1_902_000, 'nous'],
  ['2093639551001524', 'Mirko', 884_600, 'nous'],
  ['2312980113001524', 'Sylvar', 4_118_900, 'eux'],
  ['2312979772001524', 'Caneton', 3_902_400, 'eux'],
  ['2312980447001524', 'Ildris', 1_477_200, 'eux'],
])

const MERCREDI = releve(3, 'mercredi', 'jeu', 420, [
  ['2093638339001524', 'Razor351', 3_204_700, 'nous'],
  ['2093638401001524', 'Krommel', 2_011_300, 'nous'],
  ['2093638712001524', 'Fenrir', 1_566_900, 'nous'],
  ['2312980113001524', 'Sylvar', 2_980_100, 'eux'],
  ['2312979772001524', 'Caneton', 2_244_800, 'eux'],
  ['2312980889001524', 'Pernelle', 1_033_500, 'eux'],
  ['2312981204001524', 'Toulec', 622_700, 'eux'],
])

/** Le cumul de la semaine, lui aussi un relevé — avec sa propre fraîcheur. */
function cumul(): import('./types').ReleveVs {
  const parUid = new Map<string, import('./types').JoueurVs>()
  for (const r of [LUNDI, MARDI, MERCREDI]) {
    for (const j of r.joueurs) {
      const vu = parUid.get(j.uid)
      if (vu) vu.score += j.score
      else parUid.set(j.uid, { ...j })
    }
  }
  const joueurs = [...parUid.values()].sort((a, b) => b.score - a.score).map((j, i) => ({ ...j, rang: i + 1 }))
  const parAlliance = (aid: string) => joueurs.filter((j) => j.alliance_id === aid)
  return {
    jour: null,
    nom: 'total',
    source: 'jeu',
    vide: false,
    somme: joueurs.reduce((t, j) => t + j.score, 0),
    effectif: joueurs.length,
    quand: Math.floor(MAINTENANT / 1000) - 420,
    age: 420,
    alliances: [
      { ...AL_WRGS, effectif: parAlliance(WRGS).length, total: parAlliance(WRGS).reduce((t, j) => t + j.score, 0) },
      { ...AL_LUCI, effectif: parAlliance(LUCI).length, total: parAlliance(LUCI).reduce((t, j) => t + j.score, 0) },
    ],
    joueurs,
  }
}

export const SUIVI_VS: ContratVs = {
  semaine: '2026-W50',
  annee_iso: 2026,
  numero_semaine: 50,
  royaume: 1524,
  // Mercredi : jeudi, vendredi et samedi n'ont pas été joués. Les jours À VENIR ne sont
  // JAMAIS demandés au jeu — leurs sous-onglets s'ouvrent quand même et expliquent le blanc.
  aujourdhui: 3,
  alliance: { ...AL_WRGS, total: 0 },
  jours: [LUNDI, MARDI, MERCREDI, releveVide(4, 'jeudi'), releveVide(5, 'vendredi'), releveVide(6, 'samedi')],
  total: cumul(),
  cout: { requetes: 4, octets: 118_432, duree: 2.7, archive: 2, ignores: 3 },
  journal: [
    'jours à venir non demandés : jeudi, vendredi, samedi',
    'lundi et mardi relus depuis l’archive locale — zéro requête',
  ],
  avertissement: '',
  erreur: '',
}
