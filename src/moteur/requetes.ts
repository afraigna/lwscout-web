/**
 * LA FORGE DES REQUÊTES — ce que chaque geste de l'écran DÉCLENCHERAIT.
 *
 * ── POURQUOI CE FICHIER EXISTE ──────────────────────────────────────────────────────
 *
 * La console est en lecture seule et rien n'est branché. Mais un filtre qui ne montre pas
 * ce qu'il coûte laisse croire qu'il est gratuit, et un bouton qui ne montre pas ce qu'il
 * enverrait laisse croire qu'il n'envoie rien. Ce module traduit chaque état d'écran en
 * la requête EXACTE du contrat moteur — celle qui partira au daemon le jour du
 * branchement. La zone de journal l'affiche telle quelle : elle EST la spécification
 * vivante de ce branchement.
 *
 * ── LA SOURCE, ET ELLE N'EST PAS CE FICHIER ─────────────────────────────────────────
 *
 * Endpoints, paramètres et sémantique viennent de `lwscout-api/interceptor/daemon.py`
 * (bloc `HELP` et `epilog` de l'argparse) et de `lwscout-api/CLAUDE.md`. Rien n'est
 * inventé ici. Quand l'écran sait faire quelque chose que le moteur ne porte PAS — un
 * filtre qui n'a pas de paramètre, un partage ciblé qui n'a pas de `only=` — ça ne se
 * bricole pas : ça se dit, dans `horsContrat`, et ça remonte.
 *
 * ── LE COÛT SE CHIFFRE, IL NE SE CACHE PAS (esprit CANA-37) ─────────────────────────
 *
 * Les nombres ci-dessous sont MESURÉS dans le code du daemon, pas estimés au doigt mouillé :
 *
 *   • `_scan_once()` fait UNE injection `world.get.block` par royaume — le serveur répond
 *     ensuite en flux. Un scan de royaume coûte donc **1 requête de jeu**, pas N.
 *     (+1 si le scan revient vide et déclenche un `recover()` : ce cas n'est pas compté,
 *     et c'est écrit plutôt que moyenné.)
 *   • `inject_alrank()` fait UNE injection `al.rank` par alliance ciblée. `/search` ne la
 *     fait que si une alliance est visée (`tag`/`aid`) et que `power` n'est pas coupé.
 *   • `/hunt` ne charge JAMAIS la puissance — `al.rank` y est cassé et son échec
 *     déclencherait un recovery. Zéro `al.rank`, c'est le contrat, pas une optimisation.
 *   • Un partage forgé = UNE requête de jeu (`hero.dispatch.share.chat` ou `al.msg`),
 *     et `from=cache` n'en rescanne aucune.
 */

import type { LigneTacheSecrete, VerbeTache } from '../data'

/** Le royaume que le daemon prend quand `server` est absent (`daemon.py`, `g('server', 1509)`). */
export const ROYAUME_DEFAUT = 1509

/**
 * UNE TÂCHE PRÊTE À ENTRER DANS LA FILE — la même forge, mais au format du contrat.
 *
 * ── POURQUOI ELLE NAÎT ICI, ET PAS DANS UN MODULE À PART ────────────────────────────
 *
 * La ligne `/search?server=1509&tag=LuCi` affichée dans le journal et le document écrit
 * dans `tasks` disent LA MÊME CHOSE. Les forger à deux endroits, c'est garantir qu'ils
 * divergeront : l'écran montrerait une requête et le bot en exécuterait une autre, sans
 * la moindre erreur visible. Les deux sortent donc du même appel.
 *
 * ── `params` EST LA FORME NORMALISÉE, ET C'EST ELLE QUE LE BOT LIT ──────────────────
 *
 * SCHEMA.md §1.1 : « le bot lit `params`, pas `command` ». Les valeurs numériques y sont
 * des NOMBRES (`{server: 1509, shield: 4}`), pas les chaînes que l'écran manipule — un
 * `"4"` obligerait le bot à parser, et un bug de parseur changerait le sens d'une commande
 * déjà validée par un humain. `command` reste la source de vérité TEXTUELLE, lisible.
 *
 * ⚠️ Aucune clé `from` ni `only` : elles s'appuient sur la mémoire du PROCESSUS daemon, et
 * dans une file la tâche qui liste et celle qui envoie peuvent être prises par deux bots
 * différents. Les règles les refusent à la source (`firestore.rules`, SCHEMA.md §6).
 */
export interface DemandeTache {
  verb: VerbeTache
  /** La forme normalisée, celle que le bot exécute. */
  params: Record<string, unknown>
  /** La même chose en clair, pour un humain : `search server=1509 tag=LuCi`. */
  command: string
}

/** Garde les valeurs utiles, et SEULEMENT elles — mais `0` en est une (`shield=0`). */
function normalise(
  paires: [string, string | number | boolean | number[] | null | undefined][],
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of paires) {
    if (v === null || v === undefined) continue
    // `force: false` n'est PAS `force: true` omis : c'est le comportement par défaut du
    // worker. On ne pose la clé que quand elle dit quelque chose, pour que l'absence du
    // drapeau dans `params` se lise « cache autorisé » sans ambiguïté.
    if (typeof v === 'boolean') {
      if (v) out[k] = true
      continue
    }
    if (Array.isArray(v)) {
      if (v.length > 0) out[k] = v
      continue
    }
    if (typeof v === 'string') {
      const t = v.trim()
      if (t !== '') out[k] = t
      continue
    }
    // `shield: 0` dit « sans bouclier » : le laisser tomber comme une valeur vide
    // transformerait le filtre le plus utile de la console en absence de filtre.
    if (Number.isFinite(v)) out[k] = v
  }
  return out
}

/** `search server=1509 tag=LuCi` — l'ordre des clés est celui de l'aide du daemon. */
const commandeLisible = (verb: VerbeTache, params: Record<string, unknown>): string =>
  [verb, ...Object.entries(params).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`)].join(
    ' ',
  )

/** Un entier lu dans un champ de saisie, ou `undefined` si le champ est vide. */
const entier = (v: string): number | undefined => {
  if (v.trim() === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

function demande(verb: VerbeTache, params: Record<string, unknown>): DemandeTache {
  return { verb, params, command: commandeLisible(verb, params) }
}

/** Le coût d'un geste, en requêtes de jeu, avec son détail — jamais un nombre nu. */
export interface Cout {
  requetes: number
  detail: string
}

/**
 * Une requête forgée, prête à être lue.
 *
 * `lignes` est un tableau parce que certains gestes en coûtent plusieurs : `/search` ne
 * prend qu'UN royaume (`server=`), donc regarder trois royaumes à l'écran, c'est trois
 * requêtes. Les masquer derrière une ligne unique aurait caché un coût qui triple.
 */
export interface Requete {
  lignes: string[]
  cout: Cout
  /** Ce que l'écran fait et que le moteur ne porte pas. Jamais rempli par confort. */
  horsContrat: string[]
  /**
   * CE QUI ENTRERAIT DANS LA FILE — une entrée par ligne forgée, et dans le même ordre.
   *
   * Vide ⟺ ce geste ne crée AUCUNE tâche. C'est le cas du partage : il est à effet de
   * bord (`effect: "write"`), et la console ne le pose pas dans `tasks` en v1. Un tableau
   * vide est donc une décision lisible, pas un oubli.
   */
  taches: DemandeTache[]
}

/** Un geste qui ne forge RIEN, et pourquoi. Le refus s'affiche, il ne se tait pas. */
export interface Refus {
  refus: string
}

export type Forge = Requete | Refus

export const estRefus = <R extends Requete>(f: R | Refus): f is Refus => 'refus' in f

/** `a=b&c=d`, en sautant les valeurs vides — l'ordre est celui de l'aide du daemon. */
function parametres(paires: [string, string | number | boolean | null | undefined][]): string {
  const utiles = paires.filter(
    ([, v]) => v !== null && v !== undefined && v !== false && String(v) !== '',
  )
  return utiles.map(([k, v]) => `${k}=${v}`).join('&')
}

/** « 1 requête de jeu », « 3 requêtes de jeu ». */
const compte = (n: number) => `${n} requête${n > 1 ? 's' : ''} de jeu`

// ──────────────────────────────────────────── le drapeau « forcer la recherche »

/**
 * FORCER LA RECHERCHE — « ne regarde pas le cache de la base » (CANA-67).
 *
 * Décoché, le worker a le droit de répondre depuis un relevé récent : la tâche revient
 * presque tout de suite et ne coûte AUCUNE requête de jeu. Coché, elle part avec
 * `params.force: true` et le royaume est rescanné pour de bon.
 *
 * ⚠️ LA CASE CHANGE LE COÛT, PAS SEULEMENT LA FRAÎCHEUR. C'est pour ça que le coût annoncé
 * sans le drapeau est un PLAFOND — « au plus », pas « exactement » — et que la case est à
 * côté du bouton plutôt que perdue dans les filtres : elle décide de ce qui part sur le
 * terrain. Le journal de bas de page écrit le drapeau sur chaque ligne forgée.
 */
export interface AvecForce {
  /** Coché ⟹ `force: true` dans `params`, et `force=true` sur la ligne lisible. */
  force: boolean
}

/** Ce que le drapeau change, dit en toutes lettres sous la requête forgée. */
function noteForce(force: boolean): string {
  return force
    ? '« Forcer la recherche » est COCHÉ : la tâche part avec `force: true` — le worker ne ' +
        'regarde pas le cache de la base et rescanne le royaume. Le coût ci-dessus sera payé.'
    : '« Forcer la recherche » est décoché : le worker peut répondre depuis un relevé récent ' +
        'du cache, pour zéro requête de jeu. Le coût ci-dessus est donc un PLAFOND, pas une facture.'
}

// ──────────────────────────────────────────────────────── /search — la recherche

/**
 * Les trois états du filtre de bouclier, et le troisième n'existe pas côté moteur.
 *
 * `/search?shield=N` veut dire « au plus N h de bouclier restant, sans-bouclier inclus ».
 * « sans bouclier » est donc exactement `shield=0`. « avec bouclier » est son complément,
 * et le complément n'est PAS un paramètre : il se calcule à l'écran. C'est écrit dans
 * `horsContrat` plutôt que traduit en un `shield=` approximatif qui mentirait.
 */
export type FiltreBouclier = 'tous' | 'avec' | 'sans'

export interface FiltresRecherche extends AvecForce {
  /** Les royaumes saisis en tags. Plusieurs = autant de requêtes : `/search` n'en prend qu'un. */
  royaumes: number[]
  nom: string
  /** Le tag d'alliance, tel qu'un humain le tape. Le daemon le résout en `aid`. */
  alliance: string
  bouclier: FiltreBouclier
  /** `shield=N` : heures restantes au plus. Vide = pas de filtre de durée. */
  heuresMax: string
  /** `lvl=N` : niveau de QG au moins. */
  niveauMin: string
}

/**
 * LA FORGE DE `/search`, PARTAGÉE PAR « JOUEURS » ET « BOUCLIERS ».
 *
 * Depuis la v3 les deux écrans portent le même jeu de filtres — serveur, alliance, joueur,
 * bouclier, « tombe dans », QG mini — et donc la même requête. Deux fonctions auraient
 * divergé au premier paramètre ajouté, et l'écran des boucliers aurait fini par demander
 * autre chose que ce qu'il affiche. Ce qui change entre les deux, c'est la MISE EN PAGE du
 * résultat, pas la question posée au moteur.
 */
export function requeteRecherche(f: FiltresRecherche): Requete {
  const royaumes = f.royaumes.length ? f.royaumes : [ROYAUME_DEFAUT]
  // « sans bouclier » EST `shield=0` ; une durée max n'a de sens que sur les protégées.
  const shield = f.bouclier === 'sans' ? '0' : f.heuresMax
  const lignes = royaumes.map(
    (s) =>
      `/search?` +
      parametres([
        ['server', s],
        ['name', f.nom],
        ['tag', f.alliance],
        ['shield', shield],
        ['lvl', f.niveauMin],
        ['force', f.force],
      ]),
  )

  // La puissance ne se charge QUE si une alliance est ciblée (`al.rank` est par alliance).
  const alrank = f.alliance ? royaumes.length : 0
  const requetes = royaumes.length + alrank

  const horsContrat: string[] = [noteForce(f.force)]
  if (f.bouclier === 'avec') {
    horsContrat.push(
      '« Avec bouclier » n’a PAS de paramètre moteur : `/search` ne porte que `shield=N` ' +
        '(≤ N h restantes, sans-bouclier inclus). Le filtre est appliqué à l’écran, sur le relevé.',
    )
  }
  if (royaumes.length > 1) {
    horsContrat.push(
      `\`/search\` ne prend qu’UN royaume (\`server=\`) : regarder ${royaumes.length} royaumes coûte ${royaumes.length} scans.`,
    )
  }

  return {
    lignes,
    cout: {
      requetes,
      detail:
        `${royaumes.length} scan(s) de carte (\`world.get.block\`, bloc 100)` +
        (alrank ? ` + ${alrank} classement(s) d’alliance (\`al.rank\`, pour la puissance)` : ''),
    },
    horsContrat,
    // UNE TÂCHE PAR ROYAUME, parce que `/search` n'en prend qu'un (`server=`). Grouper
    // trois royaumes dans une seule tâche produirait une commande que le daemon ne sait
    // pas exécuter — et l'erreur n'arriverait qu'au bout de la file.
    taches: royaumes.map((s) =>
      demande(
        'search',
        normalise([
          ['server', s],
          ['name', f.nom],
          ['tag', f.alliance],
          ['shield', shield === '' ? undefined : Number(shield)],
          ['lvl', entier(f.niveauMin)],
          ['force', f.force],
        ]),
      ),
    ),
  }
}

// ────────────────────────────────────────────────────── /tasks — tâches secrètes

/**
 * LA RARETÉ ET LE TYPE D'UNE DORÉE — ce que l'écran demande, et ce qui manque encore.
 *
 * ⚠️ AUCUN DES DEUX N'A DE PARAMÈTRE MOTEUR AUJOURD'HUI, et la table qui relie un `cfgId`
 * à son type n'est pas écrite : elle arrive avec la collection `secrettasks` du chantier
 * sœur (lwscout-api). Les deux filtres sont donc des filtres d'ÉCRAN, et tant que la table
 * n'est pas là ils n'écartent aucune ligne — c'est écrit dans `horsContrat`, sous la
 * requête forgée, et répété dans l'état vide de la vue. Inventer une correspondance
 * `cfgId` → type aurait produit un filtre qui a l'air de marcher et qui ment.
 */
export type RareteDoree = 'ur-etoile' | 'ur'
export type TypeDoree = 'tous' | '1' | '2' | '3' | '4'

/**
 * L'ÉTAT DEMANDÉ AU MOTEUR — le seul des trois réglages de cet écran qui en soit un.
 *
 * `state` est au contrat (SCHEMA.md §2, `/tasks`) et ne vaut que `pillable` ou `all` ;
 * « épuisée » n'est pas une valeur, c'est ce que `all` ajoute à `pillable`.
 *
 * ⚠️ `all` N'EST PAS SERVI PAR TOUS LES BOTS, et c'est ce qui a coûté CANA-71 : le pont
 * local de l'APK refuse la tâche — « son extracteur ne rend que les PILLABLES » — et RIEN
 * n'est scanné. Le daemon PC, lui, le sert. On demande donc par défaut ce qui marche
 * partout ; on ne retire pas la capacité, parce qu'elle existe vraiment sur PC.
 */
export type EtatDoree = 'pillable' | 'all'

export interface FiltresTaches extends AvecForce {
  royaumes: number[]
  rarete: RareteDoree
  /** Les variantes du `cfgId`. N'a de sens que sur l'UR dorée — ignoré sur l'UR★. */
  type: TypeDoree
  /** `pillable` par défaut : le seul état que TOUS les bots savent servir. */
  etat: EtatDoree
}

export function requeteTaches(f: FiltresTaches): Requete {
  const royaumes = f.royaumes.length ? f.royaumes : [ROYAUME_DEFAUT]
  // `/tasks` accepte PLUSIEURS royaumes d'un coup (`servers=`), contrairement à `/search`.
  const ligne =
    `/tasks?` +
    parametres([
      ['servers', royaumes.join(',')],
      ['state', f.etat],
      ['force', f.force],
    ])

  const horsContrat: string[] = [
    noteForce(f.force),
    '⚠️ `/tasks` ne porte NI rareté NI type : « UR★ / UR » et « Type 1-4 » sont des filtres ' +
      'd’écran. La donnée qui les porte vient de la collection `secrettasks` et de la table ' +
      '`cfgId` → type du chantier sœur (lwscout-api) ; tant qu’elles ne sont pas là, ces deux ' +
      'filtres n’écartent aucune ligne, et l’écran le dit.',
  ]
  if (f.etat === 'all') {
    // ON FORGE CE QUI A ÉTÉ DEMANDÉ, ET ON ANNONCE LE RISQUE. Le daemon PC sert `all` ;
    // le pont de l'APK le REFUSE et ne scanne rien (CANA-71, fond traité dans CANA-70).
    // Le site ne peut pas savoir d'avance quel bot prendra la tâche — `bots.capabilities`
    // porte les verbes, pas les états — donc il le dit au lieu de le deviner.
    horsContrat.push(
      '⚠️ `state=all` dépend DU BOT qui exécute : le daemon PC le sert, le pont local de ' +
        'l’APK le REFUSE et rien n’est alors scanné. `state=pillable` est servi partout — ' +
        'c’est le défaut de cet écran, et c’est ce qui intéresse (les dorées pillables).',
    )
  }
  if (royaumes.length > 1) {
    horsContrat.push(
      `\`/tasks\` prend \`servers=\` au pluriel : UNE tâche pour ${royaumes.length} royaumes, mais ${royaumes.length} scans de carte.`,
    )
  }

  return {
    lignes: [ligne],
    cout: {
      requetes: royaumes.length,
      detail: `${royaumes.length} scan(s) de carte, un par royaume — aucune puissance chargée`,
    },
    horsContrat,
    // UNE SEULE TÂCHE, même pour dix royaumes : `/tasks` prend `servers=` au pluriel.
    // Le coût, lui, reste de un scan par royaume — c'est la ligne de coût qui le dit.
    taches: [
      demande(
        'tasks',
        normalise([
          ['servers', royaumes],
          ['state', f.etat],
          ['force', f.force],
        ]),
      ),
    ],
  }
}

// ──────────────────────────────────────────────────────────────── /hunt — chasse

export interface FiltresChasse extends AvecForce {
  royaumes: number[]
  /** Tag d'alliance : le tag EXACT est tenté d'abord, puis repli en sous-chaîne. */
  alliance: string
  /** Nom de joueur, en sous-chaîne, accents et casse ignorés (le `_norm` du projet). */
  joueur: string
  /** Niveau de QG au moins. Filtre d'ÉCRAN : `/hunt` ne porte pas de `lvl`. */
  niveauMin: string
}

/**
 * LE GARDE-FOU CANA-33 VIT ICI, et pas dans le moteur.
 *
 * `/hunt` sans filtre rend tout le royaume : c'est son contrat, et il ne change pas. C'est
 * l'ÉCRAN qui refuse de partir quand ALLIANCE et JOUEUR sont vides — exactement
 * l'arbitrage du 2026-11-19 côté APK (`lanceRecherche()`), repris ici mot pour mot. Le
 * refus s'affiche ; il ne se traduit pas par une requête au rabais.
 *
 * ⚠️ « QG mini » est revenu à l'écran en v3 (CANA-67) mais PAS dans la requête : `/hunt` ne
 * porte toujours pas `lvl`. Il filtre le relevé rendu, et `horsContrat` le dit.
 */
export function requeteChasse(f: FiltresChasse): Forge {
  if (!f.alliance.trim() && !f.joueur.trim()) {
    return {
      refus:
        'Chasse refusée : il faut une ALLIANCE ou un JOUEUR (garde-fou CANA-33). ' +
        'Sans filtre, `/hunt` rendrait tout le royaume — rien n’est forgé.',
    }
  }
  const royaumes = f.royaumes.length ? f.royaumes : [ROYAUME_DEFAUT]
  const ligne =
    `/hunt?` +
    parametres([
      ['servers', royaumes.join(',')],
      ['tag', f.alliance.trim()],
      ['name', f.joueur.trim()],
      ['force', f.force],
    ])

  const horsContrat: string[] = [noteForce(f.force)]
  if (f.alliance.trim() && f.joueur.trim()) {
    horsContrat.push(
      'Les deux filtres se CUMULENT (ET) : le résultat est l’intersection, pas l’union ' +
        '— recette en vol CANA-33, « Wrgs » + « bi » → 4 cibles.',
    )
  }
  if (f.niveauMin.trim()) {
    horsContrat.push(
      '`/hunt` ne porte AUCUN `lvl` : « QG mini » est appliqué à l’écran, sur le relevé rendu. ' +
        'Le scan, lui, ramène toutes les bases sans bouclier des royaumes visés.',
    )
  }
  if (f.alliance.trim()) {
    horsContrat.push(
      '`tag=` tente le tag EXACT d’abord, puis se replie en SOUS-CHAÎNE (`exact_tag=false` ' +
        'dans la réponse). L’écran, lui, filtre toujours en sous-chaîne : les deux peuvent diverger.',
    )
  }

  return {
    lignes: [ligne],
    cout: {
      requetes: royaumes.length,
      detail:
        `${royaumes.length} scan(s) de carte, un par royaume — ` +
        '**aucun** `al.rank` : `/hunt` ne charge pas la puissance (contrat, pas oubli)',
    },
    horsContrat,
    taches: [
      demande(
        'hunt',
        normalise([
          ['servers', royaumes],
          ['tag', f.alliance.trim()],
          ['name', f.joueur.trim()],
          ['force', f.force],
        ]),
      ),
    ],
  }
}

// ──────────────────────────────────────── partage d'une tâche secrète — CANA-40

export type Canal = 'alliance' | 'prive'

/** 16 chiffres EXACTEMENT (`lwbridge.uid_valide`, longueur mesurée sur 10 `comptes.json`). */
export const UID_LONGUEUR = 16
export const uidValide = (uid: string): boolean => new RegExp(`^\\d{${UID_LONGUEUR}}$`).test(uid)

export interface DemandePartage {
  tache: LigneTacheSecrete
  canal: Canal
  /** L'uid destinataire, en privé. Vide en alliance — EFFACÉ, pas juste ignoré. */
  uidCible: string
  /** Le bot qui signe : c'est le COMPTE DE LA CONNEXION, jamais un uid saisi. */
  uidExpediteur: string | null
}

export interface Partage extends Requete {
  /** La trame forgée, en clair : `hero.dispatch.share.chat (type=1)`. */
  trame: string
  /** Le `attachmentId`, JSON en clair, tel que le gabarit le porte. */
  attachment: string
}

/**
 * LA DESTINATION, SELON LA TABLE DE CANA-40 — recopiée, pas réinterprétée.
 *
 * | UID      | canal    | destination                                  |
 * |----------|----------|----------------------------------------------|
 * | vide     | Alliance | Alliance — le défaut sorti de boîte          |
 * | valide   | Privé    | message privé au SEUL uid saisi              |
 * | valide   | Alliance | Alliance, et l'uid est **effacé**            |
 * | invalide | Privé    | **REFUS** — surtout pas un repli sur l'alliance |
 *
 * « Un repli silencieux d'un canal vers l'autre est la seule erreur irréversible du
 * partage » : un message d'alliance est lu par des tiers et ne se rattrape pas. D'où le
 * refus explicite plutôt qu'un canal de secours.
 */
export function requetePartageTache(d: DemandePartage): Partage | Refus {
  if (d.canal === 'prive' && !uidValide(d.uidCible)) {
    return {
      refus:
        d.uidCible.trim() === ''
          ? 'Partage refusé : canal PRIVÉ sans UID destinataire. Rien n’est forgé, et surtout ' +
            'pas un repli sur l’alliance — un message d’alliance est lu par des tiers et ne se rattrape pas.'
          : `Partage refusé : « ${d.uidCible} » n’est pas un UID valide (${UID_LONGUEUR} chiffres exactement). ` +
            'Un UID invalide n’atteint jamais le moteur.',
    }
  }
  if (!d.uidExpediteur) {
    return {
      refus:
        'Partage refusé : aucun bot vivant ne peut signer ce partage. L’uid de l’expéditeur ne se ' +
        'DEVINE JAMAIS — c’est le compte de la connexion. En cas de doute, le moteur refuse plutôt que de deviner.',
    }
  }

  const t = d.tache
  const dest = d.canal === 'alliance' ? 'alliance' : d.uidCible
  // `from=cache` : on envoie EXACTEMENT la liste déjà affichée, sans re-scanner. C'est le
  // flux en deux temps du projet — chercher, récapituler, envoyer — et le daemon le tient
  // (une entrée de cache ne sert qu'à UN seul envoi).
  const ligne =
    `/tasks?` +
    parametres([
      ['servers', t.server],
      ['state', 'pillable'],
      ['dest', dest],
      ['max', 1],
      ['send', 1],
      ['from', 'cache'],
    ])

  const trame =
    d.canal === 'alliance'
      ? 'hero.dispatch.share.chat (type=1, ALLIANCE — `roomId` RETIRÉ, compteur SFSObject décrémenté)'
      : `hero.dispatch.share.chat (type=2, PRIVÉ — roomId = custom_${d.uidExpediteur}_${d.uidCible}_v2)`

  // Le `attachmentId` du gabarit, clé pour clé (`lwscout-api/CLAUDE.md`, « Partage natif »).
  const attachment = JSON.stringify({
    uname: t.owner_name,
    worldType: 0,
    uuid: t.uuid,
    cfgId: t.cfg,
    posType: 22,
    oname: 'Secret Task',
    x: t.x,
    worldId: 0,
    y: t.y,
    sid: t.server,
    abbr: t.abbr,
    dispatch: 1,
  })

  const horsContrat = [
    '⚠️ `/tasks` ne porte PAS de paramètre `only=` (seul `/hunt` en a) : partager UNE dorée ' +
      'précise n’est pas exprimable aujourd’hui. `max=1` partage la PREMIÈRE de la liste en ' +
      'cache, pas forcément celle de la ligne cliquée. À trancher côté daemon — signalé, pas contourné.',
  ]
  if (d.canal === 'alliance' && d.uidCible.trim()) {
    horsContrat.push(
      'Canal ALLIANCE : l’UID destinataire est EFFACÉ, pas simplement ignoré (table CANA-40).',
    )
  }

  return {
    lignes: [ligne],
    cout: {
      requetes: 1,
      detail:
        '1 forge de message (`hero.dispatch.share.chat`) — `from=cache` ne RESCANNE rien, ' +
        'et une entrée de cache ne sert qu’à UN seul envoi (anti-rejeu, 15 min de TTL)',
    },
    trame,
    attachment,
    horsContrat,
    // ⚠️ AUCUNE TÂCHE. Un partage est à effet de bord (`effect: "write"`, `sendIntent`
    // vrai) : il poste réellement dans le chat du jeu, et « rejouer n'est pas neutre »
    // (SCHEMA.md §1.5). Le chemin d'écriture attend sa recette dédiée — même arbitrage
    // que le worker v1. Le partage reste donc une SIMULATION, en Démo comme en Live, et
    // ce tableau vide est ce qui l'empêche mécaniquement d'entrer dans la file.
    taches: [],
  }
}

// ────────────────────────────── identification de l'utilisateur par son UID (v2)

/**
 * « Le bot fera une recherche sur la map, il va déterminer son alliance. »
 *
 * ⚠️ AUCUN ENDPOINT NE CHERCHE PAR UID. `/search` filtre sur `name`, `tag`/`aid`, `shield`
 * et `lvl` — pas sur `uid`. La requête honnête est donc un RECENSEMENT du royaume, puis un
 * rapprochement de l'uid à l'écran, sur les lignes rendues. C'est plus cher qu'un filtre
 * serveur, et c'est dit ici plutôt que maquillé en `uid=`.
 */
export function requeteIdentification(uid: string, royaume: number): Forge {
  if (!uidValide(uid)) {
    return {
      refus: `UID invalide : ${UID_LONGUEUR} chiffres exactement sont attendus. Rien n’est forgé.`,
    }
  }
  return {
    lignes: [`/search?server=${royaume}`],
    cout: {
      requetes: 1,
      detail:
        '1 scan de carte (`world.get.block`) — recensement complet du royaume, ' +
        'pas de `al.rank` tant qu’aucune alliance n’est ciblée',
    },
    horsContrat: [
      '`/search` ne porte pas de filtre `uid=` : le recensement revient entier et l’uid est ' +
        'rapproché à l’écran, sur `rows[].uid`. Un filtre serveur par uid n’existe pas aujourd’hui.',
    ],
    taches: [demande('search', normalise([['server', royaume]]))],
  }
}

/** Le coût d'une forge, en une ligne lisible : « ~2 requêtes de jeu (1 scan + 1 al.rank) ». */
export const coutLisible = (c: Cout): string => `~${compte(c.requetes)} (${c.detail})`
