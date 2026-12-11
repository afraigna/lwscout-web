/**
 * LA FILE D'ATTENTE, VÉRIFIÉE HORS LIGNE — aucune écriture ne part vers un vrai projet.
 *
 * ── CE QUE CES TESTS GARDENT ────────────────────────────────────────────────────────
 *
 *   1. **Le document est conforme au contrat, champ pour champ.** C'est la seule chose
 *      que les règles vérifieront, et un champ en trop est un refus net
 *      (`keys().hasOnly(...)`). Une faute ici ne se voit qu'en production, sous la forme
 *      d'un `permission-denied` qui ne dit pas lequel des douze champs est en cause.
 *   2. **Un verbe à effet de bord ne crée JAMAIS de tâche.** Un partage poste dans le
 *      chat du jeu ; « rejouer n'est pas neutre » (SCHEMA.md §1.5). Le garde-fou est
 *      testé des deux côtés : la forge ne propose rien, et la file refuse quand même.
 *   3. **Le suivi se désabonne vraiment.** Deux écoutes chaînées — la tâche, puis ses
 *      chunks — et toutes deux doivent se fermer. Une sous-collection oubliée facture sur
 *      un écran que personne ne regarde.
 *
 * Firestore est une doublure : aucun SDK n'est initialisé, aucune socket ne s'ouvre, et
 * les instantanés sont poussés à la main.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Desabonnement } from './source'

// ───────────────────────────────────────────────── la doublure du SDK Firestore

interface Ecoutant {
  chemin: string
  suivant: (snap: unknown) => void
  echec: (e: unknown) => void
  coupee: boolean
}

const ecoutes: Ecoutant[] = []
/** Tout ce qui a été « écrit », pour le relire champ par champ. */
const ecrits: { chemin: string; donnees: Record<string, unknown> }[] = []

interface Ref {
  chemin: string
}

vi.mock('./firebase', () => ({
  firestore: () => ({ faux: true }),
  appFirebase: () => ({ faux: true }),
  projetFirebase: () => 'projet-de-test',
  firebaseConfigure: () => true,
}))

vi.mock('./auth', () => ({
  assureConnexion: () => Promise.resolve('uid-anonyme-de-test'),
  uidConnecte: () => 'uid-anonyme-de-test',
}))

/** Le marqueur que le SDK pose à la place d'une date : les règles exigent `request.time`. */
const SENTINELLE_SERVEUR = { __sentinelle: 'serverTimestamp' }

vi.mock('firebase/firestore', () => ({
  collection: (_bd: unknown, ...segments: string[]): Ref => ({ chemin: segments.join('/') }),
  doc: (_bd: unknown, ...segments: string[]): Ref => ({ chemin: segments.join('/') }),
  query: (base: Ref, ..._c: unknown[]): Ref => base,
  where: (...a: unknown[]) => ({ type: 'where', a }),
  orderBy: (...a: unknown[]) => ({ type: 'orderBy', a }),
  limit: (...a: unknown[]) => ({ type: 'limit', a }),
  serverTimestamp: () => SENTINELLE_SERVEUR,
  addDoc: async (ref: Ref, donnees: Record<string, unknown>) => {
    ecrits.push({ chemin: ref.chemin, donnees })
    return { id: `tache-${ecrits.length}` }
  },
  onSnapshot: (
    ref: Ref,
    suivant: (snap: unknown) => void,
    echec: (e: unknown) => void,
  ): Desabonnement => {
    const e: Ecoutant = { chemin: ref.chemin, suivant, echec, coupee: false }
    ecoutes.push(e)
    return () => {
      e.coupee = true
    }
  },
}))

const { construisTache, creeTache, RefusDeFile, suisTache } = await import('./fileAttente')
const { requeteChasse, requeteRecherche, requeteTaches, requetePartageTache } = await import('../moteur/requetes')

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms))
const ouverte = (chemin: string) => ecoutes.find((e) => e.chemin === chemin && !e.coupee)

/** Un instantané de document, réduit à ce que la file en lit. */
function docSnap(id: string, data: Record<string, unknown> | null) {
  return { id, data: () => data ?? undefined }
}

function emetDoc(chemin: string, id: string, data: Record<string, unknown> | null) {
  const e = ouverte(chemin)
  if (!e) throw new Error(`aucune écoute ouverte sur « ${chemin} »`)
  e.suivant(docSnap(id, data))
}

function emetCollection(chemin: string, docs: { id: string; data: Record<string, unknown> }[]) {
  const e = ouverte(chemin)
  if (!e) throw new Error(`aucune écoute ouverte sur « ${chemin} »`)
  e.suivant({ size: docs.length, docs: docs.map((d) => ({ id: d.id, data: () => d.data })) })
}

beforeEach(() => {
  ecoutes.length = 0
  ecrits.length = 0
})

afterEach(() => {
  for (const e of ecoutes) e.coupee = true
  ecoutes.length = 0
})

// ───────────────────────────── 1. le document est conforme au contrat (§1.1)

describe('la tâche créée est conforme au contrat, champ pour champ', () => {
  const forge = requeteRecherche({
    royaumes: [1509],
    nom: 'bi',
    alliance: 'LuCi',
    bouclier: 'tous',
    heuresMax: '4',
    niveauMin: '30',
    force: false,
  })

  it('ne forge qu’une tâche par royaume, et `search` n’en prend qu’un', () => {
    expect(forge.taches).toHaveLength(1)
    expect(forge.taches[0].verb).toBe('search')
  })

  it('normalise `params` en NOMBRES — le bot lit `params`, pas `command`', () => {
    // `"4"` obligerait le bot à parser, et un bug de parseur changerait le sens d'une
    // commande déjà validée par un humain (SCHEMA.md §1.1).
    expect(forge.taches[0].params).toEqual({
      server: 1509,
      name: 'bi',
      tag: 'LuCi',
      shield: 4,
      lvl: 30,
    })
  })

  it('rend une `command` lisible, et c’est la même requête que le journal affiche', () => {
    expect(forge.taches[0].command).toBe('search server=1509 name=bi tag=LuCi shield=4 lvl=30')
  })

  it('garde `shield=0` — « sans bouclier » EST un filtre, pas une absence de filtre', () => {
    const sans = requeteRecherche({
      royaumes: [1509],
      nom: '',
      alliance: '',
      bouclier: 'sans',
      heuresMax: '',
      niveauMin: '',
      force: false,
    })
    expect(sans.taches[0].params).toEqual({ server: 1509, shield: 0 })
  })

  it('pose les douze champs du demandeur, et AUCUN autre', () => {
    const d = construisTache(forge.taches[0])
    // `hasOnly` côté règles : un champ en trop fait échouer la création entière.
    expect(Object.keys(d).sort()).toEqual(
      [
        'botId',
        'claimKeys',
        'command',
        'effect',
        'note',
        'params',
        'requireAlliance',
        'sendIntent',
        'status',
        'verb',
      ].sort(),
    )
    expect(d.effect).toBe('read')
    expect(d.sendIntent).toBe(false)
    // Ciblage libre ⟹ exactement `['any']`, et jamais 'any' avec autre chose (§1.6).
    expect(d.botId).toBeNull()
    expect(d.requireAlliance).toBeNull()
    expect(d.claimKeys).toEqual(['any'])
    // Une tâche naît TOUJOURS en attente : les règles refusent tout le reste.
    expect(d.status).toBe(0)
    expect(d.note).toBeNull()
  })

  it('écrit `createdAt` en horodatage SERVEUR et `createdBy` avec l’uid du jeton', async () => {
    const { id } = await creeTache(forge.taches[0])
    expect(id).toBe('tache-1')
    expect(ecrits).toHaveLength(1)
    expect(ecrits[0].chemin).toBe('tasks')
    // `createdAt == request.time` côté règles : l'horloge du client n'a pas voix au
    // chapitre, et l'ordre de la file en dépend.
    expect(ecrits[0].donnees.createdAt).toBe(SENTINELLE_SERVEUR)
    expect(ecrits[0].donnees.createdBy).toBe('uid-anonyme-de-test')
    expect(ecrits[0].donnees.status).toBe(0)
  })

  it('refuse une `command` vide ou plus longue que 500 caractères', () => {
    expect(() => construisTache({ verb: 'search', params: {}, command: '' })).toThrow(RefusDeFile)
    expect(() =>
      construisTache({ verb: 'search', params: {}, command: 'x'.repeat(501) }),
    ).toThrow(RefusDeFile)
  })
})

// ───────────────────────────── 2. un verbe à effet de bord ne crée jamais de tâche

describe('un geste d’écriture ne crée JAMAIS de tâche', () => {
  const dorée = {
    server: 1509,
    x: 612,
    y: 844,
    uuid: 1,
    cfg: 'c',
    fam: 'f',
    lvl: 30,
    var: 0,
    end: 0,
    exhausted: false,
    pillable: true,
    owner_uid: '2093638339001524',
    owner_name: 'Razor351',
    abbr: 'Wrgs',
  }

  it('le partage ne propose aucune tâche — mécaniquement, il n’y a rien à poser', () => {
    const f = requetePartageTache({
      tache: dorée,
      canal: 'alliance',
      uidCible: '',
      uidExpediteur: '2093638339001524',
    })
    expect('refus' in f).toBe(false)
    if ('refus' in f) return
    // La forge rend bien une requête complète (trame, coût, attachment)… et zéro tâche.
    expect(f.trame).toContain('hero.dispatch.share.chat')
    expect(f.taches).toEqual([])
  })

  it('la file refuse `send` / `dest` même si on les lui présente', async () => {
    // Ceinture ET bretelles : le garde-fou ne vit pas que dans l'écran, sinon il se
    // contourne en ajoutant un bouton.
    for (const params of [{ send: 1 }, { dest: 'alliance' }, { from: 'cache' }, { only: ['1'] }]) {
      expect(() => construisTache({ verb: 'tasks', params, command: 'tasks' })).toThrow(
        RefusDeFile,
      )
      await expect(creeTache({ verb: 'tasks', params, command: 'tasks' })).rejects.toThrow(
        RefusDeFile,
      )
    }
    expect(ecrits).toHaveLength(0)
  })

  it('la chasse sans alliance ni joueur ne forge rien du tout (garde-fou CANA-33)', () => {
    const f = requeteChasse({ royaumes: [1509], alliance: '', joueur: '', niveauMin: '', force: false })
    expect('refus' in f).toBe(true)
  })
})

// ───────────────────────────── 3. le suivi se désabonne à la fermeture

describe('le suivi d’une tâche', () => {
  it('passe de la tâche à ses chunks, puis coupe LES DEUX écoutes', async () => {
    const vus: unknown[] = []
    const couper = suisTache('t-1', (e) => vus.push(e))
    await attendre(0)

    emetDoc('tasks/t-1', 't-1', { verb: 'search', status: 1, claimedByBotId: 'razor' })
    // Tant que la tâche n'est pas close, on n'ouvre pas la sous-collection : elle serait
    // vide, et la lecture serait facturée pour rien.
    expect(ouverte('tasks/t-1/result')).toBeUndefined()

    emetDoc('tasks/t-1', 't-1', { verb: 'search', status: 2, resultChunks: 1 })
    expect(ouverte('tasks/t-1/result')).toBeDefined()

    emetCollection('tasks/t-1/result', [{ id: '0', data: { seq: 0, rows: [{ uid: '1' }] } }])

    couper()
    expect(ouverte('tasks/t-1')).toBeUndefined()
    expect(ouverte('tasks/t-1/result')).toBeUndefined()
  })

  it('rend un tableau VIDE quand la tâche aboutit sans rien rapporter', async () => {
    const vus: { chunks: unknown }[] = []
    const couper = suisTache('t-2', (e) => vus.push(e))
    await attendre(0)
    emetDoc('tasks/t-2', 't-2', { verb: 'hunt', status: 2, resultChunks: 0 })
    // `[]` et `null` ne se peignent pas pareil : « zéro ligne » n'est pas « pas encore lu ».
    expect(vus[vus.length - 1].chunks).toEqual([])
    couper()
  })

  it('se désabonner deux fois ne jette pas', async () => {
    const couper = suisTache('t-3', () => {})
    await attendre(0)
    expect(() => {
      couper()
      couper()
    }).not.toThrow()
  })
})

// ───────────────────────── 4. le drapeau « forcer la recherche » (CANA-67)

/**
 * CE QUE CES TESTS GARDENT, ET POURQUOI ÇA VAUT UN BLOC À PART.
 *
 * `force` est le premier paramètre de la console qui change ce que la tâche COÛTE sur le
 * terrain, pas ce qu'on affiche. Décoché, le worker a le droit de répondre depuis son
 * cache : zéro requête de jeu. Coché, le royaume est rescanné pour de bon.
 *
 * Deux fautes sont donc possibles, et toutes deux muettes :
 *
 *   • poser `force: false` dans `params` — un booléen explicite là où le contrat dit
 *     « absent = comportement par défaut » ferait écrire au worker une valeur qu'il
 *     n'attend pas, et les règles vérifient la forme du document champ pour champ ;
 *   • oublier le drapeau dans la ligne LISIBLE — le journal afficherait alors une requête
 *     qui n'est pas celle qui part, et c'est exactement ce que la zone de log existe pour
 *     empêcher.
 */
describe('le drapeau « forcer la recherche »', () => {
  const avec = (force: boolean) =>
    requeteRecherche({
      royaumes: [1524],
      nom: '',
      alliance: '',
      bouclier: 'tous',
      heuresMax: '',
      niveauMin: '',
      force,
    })

  it('coché : `params.force` vaut VRAI, exactement comme le contrat le demande', () => {
    expect(avec(true).taches[0].params).toEqual({ server: 1524, force: true })
  })

  it('décoché : la clé est ABSENTE, pas `false`', () => {
    // « Absent » se lit « cache autorisé » sans ambiguïté ; un `false` explicite serait un
    // treizième champ à faire accepter par les règles pour dire la même chose.
    expect(avec(false).taches[0].params).toEqual({ server: 1524 })
    expect('force' in avec(false).taches[0].params).toBe(false)
  })

  it('écrit le drapeau dans la ligne que le journal affiche', () => {
    expect(avec(true).lignes[0]).toBe('/search?server=1524&force=true')
    expect(avec(false).lignes[0]).toBe('/search?server=1524')
  })

  it('dit en toutes lettres ce que le drapeau change, dans les deux sens', () => {
    // Le coût annoncé sans le drapeau est un PLAFOND, pas une facture : le taire
    // laisserait croire qu'une recherche en cache coûte un scan.
    expect(avec(true).horsContrat[0]).toContain('ne regarde pas le cache')
    expect(avec(false).horsContrat[0]).toContain('PLAFOND')
  })

  it('suit les trois verbes, pas seulement `search`', () => {
    const chasse = requeteChasse({
      royaumes: [1524],
      alliance: 'LuCi',
      joueur: '',
      niveauMin: '',
      force: true,
    })
    const dorees = requeteTaches({
      royaumes: [1550, 1551],
      rarete: 'ur',
      type: '2',
      etat: 'pillable',
      force: true,
    })
    expect('refus' in chasse).toBe(false)
    if (!('refus' in chasse)) expect(chasse.taches[0].params.force).toBe(true)
    expect(dorees.taches[0].params.force).toBe(true)
  })

  it('la console accepte `force` — ce n’est pas une clé interdite', () => {
    // `from`, `only`, `send` et `dest` sont refusés à la source ; `force` ne s'appuie sur
    // aucune mémoire de processus et ne poste rien dans le jeu : il passe.
    const d = construisTache(avec(true).taches[0])
    expect(d.params).toEqual({ server: 1524, force: true })
    expect(d.effect).toBe('read')
    expect(d.sendIntent).toBe(false)
  })

  it('« Type 1-4 » et la rareté ne partent PAS dans la requête — ils attendent `secrettasks`', () => {
    // Les deux filtres existent à l'écran mais aucun paramètre moteur ne les porte. Les
    // glisser dans `params` inventerait un contrat que le worker ne sait pas lire.
    const dorees = requeteTaches({
      royaumes: [1550],
      rarete: 'ur',
      type: '3',
      etat: 'pillable',
      force: false,
    })
    expect(dorees.taches[0].params).toEqual({ servers: [1550], state: 'pillable' })
    expect(dorees.horsContrat.join(' ')).toContain('secrettasks')
  })

  /*
    ── CANA-71 : ON NE FORGE PLUS UNE COMMANDE VOUÉE AU REFUS ────────────────────────

    L'écran envoyait `state=all` en dur. Le pont local de l'APK le refuse — son extracteur
    ne rend que les pillables — et un relevé sur dix royaumes est reparti sans que RIEN ne
    soit scanné. Le défaut demande donc ce que tous les bots savent servir.

    `all` N'EST PAS SUPPRIMÉ pour autant : le daemon PC le sert vraiment, et câbler en dur
    l'hypothèse inverse retirerait une capacité réelle. Il part donc avec son avertissement.
  */
  it('demande `state=pillable` par défaut — l’état servi par TOUS les bots', () => {
    const d = requeteTaches({
      royaumes: [1550],
      rarete: 'ur-etoile',
      type: 'tous',
      etat: 'pillable',
      force: false,
    })
    expect(d.taches[0].params.state).toBe('pillable')
    expect(d.lignes[0]).toContain('state=pillable')
    // Aucun avertissement de dépendance au bot : il n'y a rien à annoncer.
    expect(d.horsContrat.join(' ')).not.toContain('REFUSE')
  })

  it('`state=all` reste possible, et il annonce qu’il dépend du bot qui exécute', () => {
    const d = requeteTaches({
      royaumes: [1550, 1551],
      rarete: 'ur-etoile',
      type: 'tous',
      etat: 'all',
      force: false,
    })
    expect(d.taches[0].params.state).toBe('all')
    const notes = d.horsContrat.join(' ')
    expect(notes).toContain('dépend DU BOT')
    expect(notes).toContain('REFUSE')
  })
})
