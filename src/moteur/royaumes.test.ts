/**
 * LE CHAMP SERVEUR À TAGS — ce qu'un tag vaut, et ce qu'il refuse.
 *
 * Deux choses se jouent ici, et aucune des deux n'est visible à l'écran avant qu'il soit
 * trop tard : un joker mal déplié scannerait les mauvais royaumes, et un joker trop large
 * en scannerait cent. Les deux coûtent des requêtes de jeu et une attente dans la file.
 * Hors ligne, aucun réseau, aucun rendu — de l'arithmétique sur des chaînes.
 */

import { describe, expect, it } from 'vitest'
import { aUnJoker, deplieTag, estTagRefuse, normaliseTag, PLAFOND_JOKER, royaumesDeTags } from './royaumes'

describe('un tag de royaume', () => {
  it('accepte des chiffres, et les garde tels quels', () => {
    expect(normaliseTag('1524', false)).toBe('1524')
    expect(normaliseTag(' 1509 ', false)).toBe('1509')
  })

  it('refuse le joker quand l’écran ne le permet pas', () => {
    // `/search` ne prend qu'UN royaume : `155X` y ferait dix tâches pour une frappe
    // distraite. Le joker est réservé à l'écran des dorées, qui absorbe `servers=`.
    const r = normaliseTag('155X', false)
    expect(estTagRefuse(r)).toBe(true)
    if (estTagRefuse(r)) expect(r.refus).toContain('tâches secrètes')
  })

  it('refuse un joker ailleurs qu’à la fin — `1X24` ne veut rien dire d’évident', () => {
    expect(estTagRefuse(normaliseTag('1X24', true))).toBe(true)
  })

  it('refuse ce qui n’est pas un royaume', () => {
    expect(estTagRefuse(normaliseTag('', false))).toBe(true)
    expect(estTagRefuse(normaliseTag('abc', false))).toBe(true)
    expect(estTagRefuse(normaliseTag('X', true))).toBe(true)
  })
})

describe('le joker X', () => {
  it('déplie `155X` en 1550→1559, dans l’ordre', () => {
    expect(deplieTag('155X')).toEqual([1550, 1551, 1552, 1553, 1554, 1555, 1556, 1557, 1558, 1559])
  })

  it('déplie `15XX` en cent royaumes — le plafond exact, donc accepté', () => {
    const r = deplieTag('15XX')
    expect(r).toHaveLength(PLAFOND_JOKER)
    expect(r[0]).toBe(1500)
    expect(r[PLAFOND_JOKER - 1]).toBe(1599)
  })

  it('refuse `1XXX` : mille royaumes que personne n’a voulus', () => {
    const r = normaliseTag('1XXX', true)
    expect(estTagRefuse(r)).toBe(true)
    // Et `deplieTag` ne les rend pas non plus : un tag qui aurait contourné la saisie ne
    // doit pas pouvoir faire exploser le coût par la porte de derrière.
    expect(deplieTag('1XXX')).toEqual([])
  })

  it('laisse un tag sans joker tranquille', () => {
    expect(deplieTag('1524')).toEqual([1524])
    expect(aUnJoker(['1524', '1509'])).toBe(false)
    expect(aUnJoker(['1524', '155X'])).toBe(true)
  })
})

describe('la liste de tags', () => {
  it('dédoublonne et trie — taper deux fois 1524 ne scanne pas deux fois', () => {
    expect(royaumesDeTags(['1524', '1509', '1524'])).toEqual([1509, 1524])
  })

  it('mélange tags simples et jokers sans se recouper', () => {
    // 1552 est dans `155X` ET tapé à part : il ne compte qu'une fois, sinon le coût
    // annoncé — une ligne `/search` par royaume — serait faux.
    expect(royaumesDeTags(['1552', '155X'])).toHaveLength(10)
  })

  it('rend une liste vide quand rien n’est saisi — la forge prendra son défaut', () => {
    expect(royaumesDeTags([])).toEqual([])
  })
})
