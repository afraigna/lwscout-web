/**
 * LE MÊME JEU DE VÉRIFICATIONS POUR LES DEUX IMPLÉMENTATIONS DE LA SOURCE.
 *
 * ── POURQUOI UN SEUL FICHIER, ET PAS UN PAR SOURCE ──────────────────────────────────
 *
 * `SourceDonnees` est un contrat. Deux fichiers de tests séparés deviendraient deux
 * contrats qui divergent sans prévenir — et le jour où les fixtures et Firestore ne se
 * comportent plus pareil, la bascule Démo/Live ferait mentir un écran sur deux. La suite
 * `contratDeSource()` est donc exécutée telle quelle sur les deux, et ce qui ne vaut que
 * pour Firestore (traduction des champs, erreurs) est testé à part, en dessous.
 *
 * ── AUCUN APPEL RÉSEAU, ET C'EST VÉRIFIABLE ─────────────────────────────────────────
 *
 * `firebase/firestore` et `./firebase` sont remplacés par des doublures : aucun SDK n'est
 * initialisé, aucune socket ne s'ouvre, et les instantanés sont poussés à la main. Un test
 * qui a besoin du vrai Firestore est un test qui échoue le jour où le Wi-Fi tombe.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Desabonnement, Ecoute, Etat, SourceDonnees } from './source'

// ───────────────────────────────────────────────── la doublure du SDK Firestore

interface Ecoutant {
  chemin: string
  suivant: (snap: unknown) => void
  echec: (e: unknown) => void
  coupee: boolean
}

/** Toutes les écoutes ouvertes par la doublure. Le test les pilote à la main. */
const ecoutes: Ecoutant[] = []

interface Ref {
  chemin: string
}

vi.mock('./firebase', () => ({
  firestore: () => ({ faux: true }),
  appFirebase: () => ({ faux: true }),
  projetFirebase: () => 'projet-de-test',
  firebaseConfigure: () => true,
}))

/**
 * LA CONNEXION EST UNE DOUBLURE QUI ABOUTIT TOUT DE SUITE.
 *
 * Depuis CANA-62, chaque flux attend `assureConnexion()` avant d'ouvrir son `onSnapshot` :
 * sans jeton, les règles refusent même les lectures. La doublure rend une promesse déjà
 * résolue — les écoutes s'ouvrent donc à la première micro-tâche, et les tests, qui
 * attendent un `setTimeout(0)` (une macro-tâche), les trouvent en place.
 */
vi.mock('./auth', () => ({
  assureConnexion: () => Promise.resolve('uid-anonyme-de-test'),
  uidConnecte: () => 'uid-anonyme-de-test',
}))

vi.mock('firebase/firestore', () => ({
  collection: (_bd: unknown, ...segments: string[]): Ref => ({ chemin: segments.join('/') }),
  query: (base: Ref, ..._c: unknown[]): Ref => base,
  where: (...a: unknown[]) => ({ type: 'where', a }),
  orderBy: (...a: unknown[]) => ({ type: 'orderBy', a }),
  limit: (...a: unknown[]) => ({ type: 'limit', a }),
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

/** Un instantané Firestore réduit à ce que la source en lit vraiment. */
function snapshot(docs: { id: string; data: Record<string, unknown> }[]) {
  return { size: docs.length, docs: docs.map((d) => ({ id: d.id, data: () => d.data })) }
}

const ouverte = (chemin: string) => ecoutes.find((e) => e.chemin === chemin && !e.coupee)

function emet(chemin: string, docs: { id: string; data: Record<string, unknown> }[]) {
  const e = ouverte(chemin)
  if (!e) throw new Error(`aucune écoute ouverte sur « ${chemin} »`)
  e.suivant(snapshot(docs))
}

function echoue(chemin: string, erreur: unknown) {
  const e = ouverte(chemin)
  if (!e) throw new Error(`aucune écoute ouverte sur « ${chemin} »`)
  e.echec(erreur)
}

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Les sources sont importées APRÈS les `vi.mock` — `vi.mock` est hissé, mais l'import
// dynamique rend la dépendance explicite plutôt que de reposer sur ce hissage.
const { sourceFixtures } = await import('./sourceFixtures')
const { enBot, enChunk, enJoueur, enTache, expliqueErreur, sourceFirestore } = await import(
  './sourceFirestore'
)

beforeEach(() => {
  ecoutes.length = 0
})

afterEach(() => {
  // Un test qui laisse une écoute ouverte pollue le suivant — et en vrai, il facture.
  for (const e of ecoutes) e.coupee = true
  ecoutes.length = 0
})

// ────────────────────────────────────────── le contrat, identique pour les deux

/** Enregistre tous les états reçus par un abonnement. */
function espion<T>(): { etats: Etat<T>[]; ecoute: Ecoute<T> } {
  const etats: Etat<T>[] = []
  return { etats, ecoute: (e) => etats.push(e) }
}

type Flux = keyof Pick<
  SourceDonnees,
  'joueurs' | 'bots' | 'taches' | 'dernierResultatTaches' | 'suiviVs'
>

const FLUX: Flux[] = ['joueurs', 'bots', 'taches', 'dernierResultatTaches', 'suiviVs']

/**
 * CE QUE TOUTE SOURCE DOIT TENIR, quelle que soit son implémentation.
 *
 * `remplis` sert à amener la source à l'état `pret` : les fixtures y vont seules après
 * leur délai, Firestore attend qu'un instantané arrive.
 */
function contratDeSource(
  nom: string,
  source: SourceDonnees,
  remplis: (flux: Flux) => Promise<void>,
) {
  describe(`contrat SourceDonnees — ${nom}`, () => {
    it('se déclare en lecture seule et se nomme', () => {
      expect(source.lectureSeule).toBe(true)
      expect(source.nom).not.toBe('')
      expect(source.provenance.length).toBeGreaterThan(20)
    })

    for (const flux of FLUX) {
      describe(flux, () => {
        it('émet « chargement » avant toute donnée', () => {
          const { etats, ecoute } = espion()
          const coupe = source[flux](ecoute as never)
          expect(etats[0]?.statut).toBe('chargement')
          coupe()
        })

        it('atteint « pret » et renseigne `recuA`', async () => {
          const { etats, ecoute } = espion()
          const coupe = source[flux](ecoute as never)
          await remplis(flux)
          const dernier = etats[etats.length - 1]
          expect(dernier.statut).toBe('pret')
          expect(typeof dernier.recuA).toBe('number')
          coupe()
        })

        it('le désabonnement coupe réellement : plus aucun état après', async () => {
          const { etats, ecoute } = espion()
          const coupe = source[flux](ecoute as never)
          await remplis(flux)
          const apres = etats.length
          coupe()
          // Tout ce qui pourrait encore pousser un état : un instantané de plus côté
          // Firestore, le minuteur côté fixtures.
          for (const e of ecoutes) if (!e.coupee) e.suivant(snapshot([]))
          await attendre(200)
          expect(etats.length).toBe(apres)
        })

        it('se désabonner deux fois ne jette pas', async () => {
          const coupe = source[flux](espion().ecoute as never)
          await remplis(flux)
          expect(() => {
            coupe()
            coupe()
          }).not.toThrow()
        })
      })
    }

    it('rend des tableaux pour les collections, et `null` quand il n’y a rien', async () => {
      const j = espion()
      const couperJ = source.joueurs(j.ecoute as never)
      await remplis('joueurs')
      expect(Array.isArray(j.etats[j.etats.length - 1].donnees)).toBe(true)
      couperJ()

      const b = espion()
      const couperB = source.bots(b.ecoute as never)
      await remplis('bots')
      expect(Array.isArray(b.etats[b.etats.length - 1].donnees)).toBe(true)
      couperB()
    })
  })
}

// ── les fixtures : elles arrivent seules, après leur délai de 120 ms
contratDeSource('fixtures', sourceFixtures, async () => {
  await attendre(200)
})

// ── Firestore : rien n'arrive tant qu'on n'a pas poussé un instantané
const CHEMINS: Record<Flux, string | null> = {
  joueurs: 'players',
  bots: 'bots',
  taches: 'tasks',
  dernierResultatTaches: 'tasks',
  suiviVs: null,
}

contratDeSource('firestore', sourceFirestore, async (flux) => {
  const chemin = CHEMINS[flux]
  if (chemin === null) {
    // Le Suivi VS ne lit aucune collection : il rend `pret` + `null` au micro-report.
    await attendre(10)
    return
  }
  await attendre(0)
  emet(chemin, [])
  await attendre(10)
})

// ─────────────────────────────────── ce qui ne vaut que pour l'adaptateur Firestore

describe('sourceFirestore — traduction des documents', () => {
  const ts = (ms: number) => ({ toMillis: () => ms })

  it('convertit les timestamps en millisecondes', () => {
    const j = enJoueur('209', { updatedAt: ts(1_700_000_000_000) })
    expect(j.updatedAt).toBe(1_700_000_000_000)
    const b = enBot('razor', { lastHeartbeat: ts(1_700_000_000_000) })
    expect(b.lastHeartbeat).toBe(1_700_000_000_000)
  })

  it('laisse `shield` en SECONDES — c’est une heure de chute absolue, pas une durée', () => {
    const j = enJoueur('209', { shield: 1_762_345_678, shielded: true })
    expect(j.shield).toBe(1_762_345_678)
    expect(j.shielded).toBe(true)
  })

  it('ne transforme pas une puissance absente en zéro', () => {
    expect(enJoueur('209', {}).power).toBeNull()
    expect(enJoueur('209', { power: 196_000_000 }).power).toBe(196_000_000)
  })

  it('`shield` absent ne vaut pas `shielded: false`', () => {
    const j = enJoueur('209', {})
    expect(j.shield).toBeNull()
    expect(j.shielded).toBeNull()
  })

  it('prend le doc id comme uid / botId quand le champ manque', () => {
    expect(enJoueur('2093638339001524', {}).uid).toBe('2093638339001524')
    expect(enBot('razor', {}).botId).toBe('razor')
  })

  it('un statut de bot inconnu vaut « offline », jamais « idle »', () => {
    expect(enBot('razor', { status: 'zombie' }).status).toBe('offline')
    expect(enBot('razor', {}).status).toBe('offline')
    expect(enBot('razor', { status: 'busy' }).status).toBe('busy')
  })

  it('laisse absents les champs du bot que le document ne porte pas', () => {
    const t = enTache('abc', { command: 'search server=1524', verb: 'search', status: 0 })
    expect('claimedAt' in t).toBe(false)
    expect('attempts' in t).toBe(false)
    // La SEULE PRÉSENCE de ce champ dit « un message est peut-être parti » : lui donner
    // une valeur par défaut effacerait le signal (SCHEMA.md §1.2).
    expect('sideEffectStartedAt' in t).toBe(false)
  })

  it('pose les champs du bot quand ils existent', () => {
    const t = enTache('abc', {
      command: 'tasks servers=[1524] dest=alliance send=1',
      verb: 'tasks',
      effect: 'write',
      status: 1,
      attempts: 2,
      sideEffectStartedAt: ts(1_700_000_000_000),
      claimedByBotId: 'razor',
    })
    expect(t.effect).toBe('write')
    expect(t.sendIntent).toBe(true)
    expect(t.attempts).toBe(2)
    expect(t.sideEffectStartedAt).toBe(1_700_000_000_000)
    expect(t.claimedByBotId).toBe('razor')
  })

  it('tout ce qui n’est pas explicitement `write` est une lecture', () => {
    expect(enTache('a', {}).effect).toBe('read')
    expect(enTache('a', { effect: 'readonly' }).effect).toBe('read')
  })

  it('un chunk sans `seq` prend son rang du doc id', () => {
    const c = enChunk('tache-1', '3', { rows: [{ uid: '1' }] })
    expect(c.seq).toBe(3)
    expect(c.count).toBe(1)
    expect(c.taskId).toBe('tache-1')
  })

  it('recopie les lignes d’un chunk sans retouche', () => {
    const ligne = { server: 1524, x: 612, y: 844, inconnu: 'gardé tel quel' }
    expect(enChunk('t', '0', { rows: [ligne], count: 1 }).rows[0]).toEqual(ligne)
  })
})

describe('sourceFirestore — les erreurs sont dites, pas avalées', () => {
  it('nomme un refus des règles de sécurité', () => {
    const m = expliqueErreur({ code: 'permission-denied', message: 'Missing permissions' })
    expect(m).toContain('permission-denied')
    expect(m).toContain('règles de sécurité')
  })

  it('nomme un index manquant et garde le message du SDK (il porte le lien)', () => {
    const m = expliqueErreur({ code: 'failed-precondition', message: 'create it here: https://…' })
    expect(m).toContain('Index')
    expect(m).toContain('https://…')
  })

  it('nomme le hors-ligne', () => {
    expect(expliqueErreur({ code: 'unavailable', message: 'offline' })).toContain('hors-ligne')
  })

  it('remonte un échec de lecture jusqu’à l’état du flux', async () => {
    const { etats, ecoute } = espion()
    const coupe = sourceFirestore.joueurs(ecoute as never)
    await attendre(0)
    echoue('players', { code: 'permission-denied', message: 'Missing permissions' })
    const dernier = etats[etats.length - 1]
    expect(dernier.statut).toBe('erreur')
    expect(dernier.erreur).toContain('permission-denied')
    // Un échec n'efface pas ce qu'on affichait : `donnees` reste défini.
    expect(dernier.donnees).toEqual([])
    coupe()
  })
})

describe('sourceFirestore — une seule écoute pour N abonnés', () => {
  it('mutualise le flux et ne ferme qu’au départ du dernier', async () => {
    const a = espion()
    const b = espion()
    const couperA = sourceFirestore.bots(a.ecoute as never)
    const couperB = sourceFirestore.bots(b.ecoute as never)
    await attendre(0)

    expect(ecoutes.filter((e) => e.chemin === 'bots' && !e.coupee).length).toBe(1)

    emet('bots', [{ id: 'razor', data: { name: 'Razor351', status: 'idle' } }])
    expect(a.etats[a.etats.length - 1].statut).toBe('pret')
    expect(b.etats[b.etats.length - 1].statut).toBe('pret')

    couperA()
    expect(ouverte('bots')).toBeDefined() // B écoute encore : on ne coupe pas

    couperB()
    expect(ouverte('bots')).toBeUndefined() // le dernier parti ferme l'écoute
  })

  it('sert immédiatement le dernier état connu à un abonné tardif', async () => {
    const a = espion()
    const couperA = sourceFirestore.bots(a.ecoute as never)
    await attendre(0)
    emet('bots', [{ id: 'razor', data: { name: 'Razor351' } }])

    const b = espion()
    const couperB = sourceFirestore.bots(b.ecoute as never)
    // Pas de retour à « chargement » : la donnée est déjà là.
    expect(b.etats[0].statut).toBe('pret')

    couperA()
    couperB()
  })
})

describe('sourceFirestore — le dernier résultat de tâches', () => {
  it('suit la dernière tâche `verb: "tasks"` terminée et lit ses chunks', async () => {
    const { etats, ecoute } = espion()
    const coupe = sourceFirestore.dernierResultatTaches(ecoute as never)
    await attendre(0)

    emet('tasks', [
      // La plus récente n'est pas un `tasks` : elle ne doit pas être retenue.
      { id: 't-hunt', data: { verb: 'hunt', status: 2, resultChunks: 1 } },
      { id: 't-tasks', data: { verb: 'tasks', status: 2, resultChunks: 2 } },
    ])

    emet('tasks/t-tasks/result', [
      { id: '0', data: { seq: 0, rows: [{ uuid: 1 }], count: 1 } },
      { id: '1', data: { seq: 1, rows: [{ uuid: 2 }], count: 1 } },
    ])

    const dernier = etats[etats.length - 1]
    expect(dernier.statut).toBe('pret')
    expect((dernier.donnees as unknown[]).length).toBe(2)
    coupe()
  })

  it('rend `null` quand aucune tâche `tasks` n’a abouti', async () => {
    const { etats, ecoute } = espion()
    const coupe = sourceFirestore.dernierResultatTaches(ecoute as never)
    await attendre(0)
    emet('tasks', [{ id: 't-hunt', data: { verb: 'hunt', status: 2, resultChunks: 1 } }])
    expect(etats[etats.length - 1].donnees).toBeNull()
    expect(etats[etats.length - 1].statut).toBe('pret')
    coupe()
  })

  it('ferme l’écoute des chunks en même temps que celle des tâches', async () => {
    const coupe = sourceFirestore.dernierResultatTaches(espion().ecoute as never)
    await attendre(0)
    emet('tasks', [{ id: 't-tasks', data: { verb: 'tasks', status: 2, resultChunks: 1 } }])
    expect(ouverte('tasks/t-tasks/result')).toBeDefined()
    coupe()
    expect(ouverte('tasks/t-tasks/result')).toBeUndefined()
    expect(ouverte('tasks')).toBeUndefined()
  })
})
