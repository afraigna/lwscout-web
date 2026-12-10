/**
 * LE RÉSULTAT D'UNE TÂCHE, RELU COMME DES JOUEURS — « la réponse renvoyée au client ».
 *
 * ── D'OÙ VIENNENT CES LIGNES ────────────────────────────────────────────────────────
 *
 * Des chunks de `tasks/{id}/result`, où le bot a recopié le JSON du daemon **sans
 * retouche** (SCHEMA.md §2). Ce ne sont donc PAS des documents `players` : les clés ne
 * sont pas les mêmes (`aid` et non `allianceId`), certaines manquent selon le verbe, et
 * il n'y a ni `updatedAt`, ni `seenBy`, ni `sourceTaskId` — ces trois-là, c'est le worker
 * qui les pose en upsertant `players`.
 *
 * Ce module fait la seule traduction qui manque pour que les vues EXISTANTES peignent ce
 * résultat sans changer d'une ligne. Rien d'autre : ni filtre, ni tri, ni complétion.
 *
 * ── LES DEUX FORMES, ET CE QUE CHACUNE NE DIT PAS ───────────────────────────────────
 *
 *   • `search` (`q_search`) → `{uid, name, tag, aid, x, y, level, country, shielded,
 *     shield, remaining, remaining_h, power}`. Pas de `server` dans la ligne : il est dans
 *     l'en-tête de la réponse, donc on le prend des `params` de la tâche.
 *   • `hunt` (`q_hunt`) → `{server, uid, uuid, name, tag, aid, x, y, level, country}`.
 *     **Ni bouclier ni puissance** : `al.rank` est cassé et `/hunt` ne le charge jamais.
 *
 * ⚠️ UNE CLÉ ABSENTE RESTE ABSENTE — `null`, jamais `0` ni `false`. C'est le piège
 * d'upsert du schéma (§4), et il vaut autant à l'affichage : une puissance jamais mesurée
 * affichée « 0 » ferait du joueur le plus faible du royaume quelqu'un qu'on n'a pas pesé.
 *
 * ⚠️ SAUF UNE, ET ELLE EST ARGUMENTÉE : pour `hunt`, `shielded` vaut **false**. Ce n'est
 * pas une valeur par défaut, c'est la MESURE : `q_hunt` écarte toute base dont le bouclier
 * est encore actif (« le filtre : AUCUN bouclier actif »). La présence d'une ligne dans
 * un résultat de chasse EST le constat « pas de bouclier ». La laisser à `null` ferait
 * afficher « heure inconnue » sur des bases dont on sait justement qu'elles sont ouvertes,
 * et l'écran Chasse, qui ne retient que l'état `tombe`, n'afficherait rien du tout.
 */

import type { ChunkResultat, Joueur, VerbeTache } from './types'

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const txt = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const nb = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

/** Le contexte que la LIGNE ne porte pas, et qu'on ne doit pas inventer. */
export interface ContexteResultat {
  verbe: VerbeTache
  /** Le royaume demandé, quand la ligne ne le porte pas (cas de `search`). */
  royaume: number | null
  /** L'id de la tâche : il relie l'état affiché à son historique complet. */
  taskId: string
  /** Le bot qui a exécuté. `''` tant que la tâche n'a pas été prise. */
  parBot: string
  /** Quand la mesure a été rendue, en ms epoch — l'`updatedAt` de cette lecture. */
  mesureA: number
}

/**
 * UNE LIGNE DE RÉSULTAT → UN `Joueur`. `null` si elle ne porte pas d'uid.
 *
 * Sans uid, la ligne n'identifie personne : elle ne peut ni se trier, ni se dédoublonner,
 * ni servir de clé React. On la laisse tomber en la comptant plutôt que de lui fabriquer
 * un identifiant qui n'existe nulle part ailleurs.
 */
export function enJoueurDeResultat(ligne: unknown, c: ContexteResultat): Joueur | null {
  if (!estObjet(ligne)) return null
  const uid = txt(ligne.uid) ?? (typeof ligne.uid === 'number' ? String(ligne.uid) : null)
  if (!uid) return null

  return {
    uid,
    name: txt(ligne.name) ?? '(sans nom)',
    tag: txt(ligne.tag),
    // `aid` côté daemon, `allianceId` côté schéma : c'est la SEULE clé qui change de nom,
    // et c'est celle qui route. Se tromper ici enverrait des messages à des inconnus.
    allianceId: txt(ligne.aid),
    x: nb(ligne.x) ?? 0,
    y: nb(ligne.y) ?? 0,
    level: nb(ligne.level),
    country: txt(ligne.country),
    // SECONDES epoch, heure de chute absolue — recopiée telle quelle (SCHEMA.md §4).
    shield: nb(ligne.shield),
    shielded: bool(ligne.shielded) ?? (c.verbe === 'hunt' ? false : null),
    power: nb(ligne.power),
    server: nb(ligne.server) ?? c.royaume ?? 0,
    updatedAt: c.mesureA,
    seenBy: c.parBot,
    sourceTaskId: c.taskId,
  }
}

/**
 * TOUS LES CHUNKS D'UNE TÂCHE → LA LISTE DE JOUEURS QU'ELLE A RAPPORTÉE.
 *
 * L'ordre des chunks EST l'ordre des lignes (SCHEMA.md §2) : on trie sur `seq` avant
 * d'aplatir, parce qu'un `onSnapshot` n'est pas tenu de rendre les documents dans l'ordre
 * de leur id, et que le daemon a déjà trié ses lignes (par bouclier, par puissance ou par
 * niveau selon le cas). Les mélanger perdrait un tri qui a coûté un scan.
 *
 * Rend aussi le nombre de lignes ÉCARTÉES : une ligne sans uid qui disparaît en silence
 * ferait un compte faux, et personne ne saurait où chercher.
 */
export function joueursDeChunks(
  chunks: ChunkResultat[],
  c: ContexteResultat,
): { joueurs: Joueur[]; ecartees: number } {
  const joueurs: Joueur[] = []
  let ecartees = 0
  for (const chunk of [...chunks].sort((a, b) => a.seq - b.seq)) {
    for (const ligne of chunk.rows) {
      const j = enJoueurDeResultat(ligne, c)
      if (j) joueurs.push(j)
      else ecartees++
    }
  }
  return { joueurs, ecartees }
}
