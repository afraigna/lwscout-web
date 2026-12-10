/**
 * LA RELECTURE D'UN RÉSULTAT DE TÂCHE — et les deux pièges qu'elle doit tenir.
 *
 * Les lignes de `tasks/{id}/result` sont le JSON du daemon recopié SANS retouche : les
 * clés ne sont pas celles de `players`, et elles changent avec le verbe. Les deux fautes
 * possibles ne se verraient jamais à l'écran — elles se liraient comme des faits :
 *
 *   • `aid` → `allianceId`. C'est la clé qui ROUTE un partage. La manquer enverrait des
 *     messages à des inconnus, sans la moindre erreur visible.
 *   • une clé absente comblée par `0` ou `false`. Une puissance jamais mesurée affichée
 *     « 0 » fait du joueur le plus faible du royaume quelqu'un qu'on n'a pas pesé.
 *
 * Et l'exception assumée : pour `hunt`, `shielded` vaut `false` — c'est la MESURE, pas un
 * défaut. Ce test est là pour qu'on ne « corrige » pas ce choix sans lire pourquoi.
 */

import { describe, expect, it } from 'vitest'
import { enJoueurDeResultat, joueursDeChunks } from './resultat'
import type { ChunkResultat } from './types'

const CTX = {
  verbe: 'search' as const,
  royaume: 1509,
  taskId: 't-1',
  parBot: 'razor',
  mesureA: 1_700_000_000_000,
}

describe('une ligne de résultat relue comme un joueur', () => {
  it('traduit `aid` en `allianceId` — la clé qui route, jamais le tag', () => {
    const j = enJoueurDeResultat(
      { uid: '2093638339001524', name: 'Razor351', tag: 'Wrgs', aid: '016c…5696' },
      CTX,
    )
    expect(j?.allianceId).toBe('016c…5696')
    expect(j?.tag).toBe('Wrgs')
  })

  it('laisse `null` ce que la ligne ne porte pas — jamais `0`', () => {
    const j = enJoueurDeResultat({ uid: '1' }, CTX)
    expect(j?.power).toBeNull()
    expect(j?.level).toBeNull()
    expect(j?.shield).toBeNull()
    // `search` sans mesure de bouclier : on ne sait pas. `null` n'est pas `false`.
    expect(j?.shielded).toBeNull()
  })

  it('garde `shield` en SECONDES — heure de chute absolue, pas une durée', () => {
    const j = enJoueurDeResultat({ uid: '1', shield: 1_762_345_678, shielded: true }, CTX)
    expect(j?.shield).toBe(1_762_345_678)
    expect(j?.shielded).toBe(true)
  })

  it('prend le royaume de la DEMANDE quand la ligne ne le porte pas (`search`)', () => {
    expect(enJoueurDeResultat({ uid: '1' }, CTX)?.server).toBe(1509)
    // `hunt`, lui, met `server` sur chaque ligne : c'est elle qui gagne.
    expect(enJoueurDeResultat({ uid: '1', server: 1524 }, CTX)?.server).toBe(1524)
  })

  it('pose `shielded: false` sur une ligne de `hunt` — c’est la mesure, pas un défaut', () => {
    // `q_hunt` écarte toute base dont le bouclier est encore actif : la présence de la
    // ligne EST le constat. La laisser à `null` afficherait « heure inconnue » sur des
    // bases dont on sait qu'elles sont ouvertes — et l'écran Chasse n'en montrerait aucune.
    const j = enJoueurDeResultat({ uid: '1' }, { ...CTX, verbe: 'hunt' })
    expect(j?.shielded).toBe(false)
  })

  it('relie la ligne à sa tâche et au bot qui l’a mesurée', () => {
    const j = enJoueurDeResultat({ uid: '1' }, CTX)
    expect(j?.sourceTaskId).toBe('t-1')
    expect(j?.seenBy).toBe('razor')
    expect(j?.updatedAt).toBe(1_700_000_000_000)
  })

  it('écarte une ligne sans uid plutôt que de lui inventer une identité', () => {
    expect(enJoueurDeResultat({ name: 'sans uid' }, CTX)).toBeNull()
    expect(enJoueurDeResultat('pas un objet', CTX)).toBeNull()
  })
})

describe('les chunks mis bout à bout', () => {
  const chunk = (seq: number, rows: Record<string, unknown>[]): ChunkResultat => ({
    taskId: 't-1',
    seq,
    rows,
    count: rows.length,
    createdAt: 0,
  })

  it('respecte l’ordre des `seq` — le daemon a déjà trié ses lignes', () => {
    // Un `onSnapshot` n'est pas tenu de rendre les documents dans l'ordre de leur id :
    // les mélanger perdrait un tri qui a coûté un scan.
    const r = joueursDeChunks([chunk(1, [{ uid: 'b' }]), chunk(0, [{ uid: 'a' }])], CTX)
    expect(r.joueurs.map((j) => j.uid)).toEqual(['a', 'b'])
  })

  it('compte les lignes écartées au lieu de les perdre en silence', () => {
    const r = joueursDeChunks([chunk(0, [{ uid: 'a' }, { name: 'orphelin' }])], CTX)
    expect(r.joueurs).toHaveLength(1)
    expect(r.ecartees).toBe(1)
  })
})
