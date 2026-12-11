/**
 * LE BILAN D'UN LOT — « rien n'a été trouvé » et « rien n'a été cherché » ne se confondent plus.
 *
 * ── CE QUE CES TESTS GARDENT (CANA-71) ──────────────────────────────────────────────
 *
 * Constaté en vol le 2026-12-11 : un relevé de dorées sur dix royaumes refusé par le
 * worker — RIEN n'a été scanné — s'affichait « La base est branchée, aucune donnée ». Le
 * message du vide avait recouvert celui de l'échec, et la conclusion qu'on en a tirée
 * (« sur dix serveurs il n'y a rien ») était fausse.
 *
 * `bilanLot` est le point unique où la différence se décide, et c'est lui qui commande le
 * grand message central des six vues qui lancent une tâche. Les deux lignes à tenir sont
 * donc, mot pour mot, celles du ticket :
 *
 *   • un lot clos en ÉCHEC ne produit JAMAIS le message « aucune donnée » (`rienScanne`) ;
 *   • un lot clos à 0 ligne SANS échec le produit (`rienScanne` faux, et le vide reste).
 *
 * Ce sont des fonctions pures sur un `Lot` : aucun Firestore, aucun rendu, aucune horloge.
 */

import { describe, expect, it } from 'vitest'
import { bilanLot, lotAUnResultat, lotFini } from './file'
import type { Lot, TacheEnVol } from './file'
import type { ChunkResultat } from '../data/types'

/** Une tâche en vol, réduite à ce que le bilan regarde. */
function tache(p: Partial<TacheEnVol> & Pick<TacheEnVol, 'etape'>): TacheEnVol {
  return {
    id: 'tache-1',
    demande: { verb: 'tasks', params: {}, command: 'tasks servers=1550 state=all' },
    document: null,
    raison: null,
    botId: null,
    tache: null,
    chunks: null,
    ligneJournal: null,
    ...p,
  }
}

const lot = (taches: TacheEnVol[]): Lot => ({
  vue: 'Tâches secrètes',
  verbe: 'tasks',
  demandeA: 1_700_000_000_000,
  taches,
})

/** Un chunk abouti, vide : la tâche a tourné et n'a rien rendu. */
const chunkVide: ChunkResultat[] = [
  { taskId: 'tache-1', seq: 0, rows: [], count: 0, createdAt: 1_700_000_000_000 },
]

describe('bilanLot — un échec ne se lit jamais comme un vide', () => {
  it('un lot clos en échec dit « rien n’a été scanné », motif compris', () => {
    const refus =
      "state='all' n'est pas servi par le pont local (APK) : son extracteur de taches " +
      'secretes ne rend que les PILLABLES. RIEN n\'a ete scanne.'
    const b = bilanLot(lot([tache({ etape: 'echec', raison: refus })]))

    expect(b.fini).toBe(true)
    expect(b.rienScanne).toBe(true)
    // LE MOTIF PART TEL QUEL : c'est la seule information qui permet de chercher ailleurs.
    expect(b.echecs).toHaveLength(1)
    expect(b.echecs[0].raison).toBe(refus)
    expect(b.echecs[0].refus).toBe(false)
  })

  it('un refus avant écriture est distingué d’une erreur du bot', () => {
    // `refus` = rien n'a été écrit (console ou règles) ; `echec` = le bot a rendu une
    // erreur. Les confondre ferait chercher dans le jeu une commande jamais partie.
    const b = bilanLot(lot([tache({ etape: 'refus', id: null, raison: 'permission-denied' })]))
    expect(b.rienScanne).toBe(true)
    expect(b.echecs[0].refus).toBe(true)
  })

  it('un échec sans motif rendu ne produit pas une case vide', () => {
    const b = bilanLot(lot([tache({ etape: 'echec', raison: null })]))
    expect(b.echecs[0].raison).toBe('le bot n’a pas rendu de motif')
  })

  it('un lot clos à 0 ligne SANS échec est un vrai vide — et il le reste', () => {
    const l = lot([tache({ etape: 'terminee', chunks: chunkVide })])
    expect(lotFini(l)).toBe(true)
    expect(lotAUnResultat(l)).toBe(true)

    const b = bilanLot(l)
    expect(b.echecs).toHaveLength(0)
    // C'EST ICI QUE LE MESSAGE « aucune donnée » GARDE LE DROIT DE S'AFFICHER.
    expect(b.rienScanne).toBe(false)
  })

  it('un lot encore en vol ne conclut rien', () => {
    const b = bilanLot(lot([tache({ etape: 'en-file' }), tache({ etape: 'echec', raison: 'x' })]))
    expect(b.fini).toBe(false)
    // Une tâche a raté, mais une autre tourne encore : conclure « rien n'a été scanné »
    // serait aussi faux que l'inverse.
    expect(b.rienScanne).toBe(false)
    expect(b.echecs).toHaveLength(1)
  })

  it('un lot PARTIEL se peint, et compte ce qui manque', () => {
    // Dix royaumes dont un refusé : le tableau est vrai, mais il ne couvre pas tout. Le
    // bandeau de provenance s'appuie sur `echecs` pour le dire au lieu de laisser croire
    // à un relevé complet.
    const b = bilanLot(
      lot([
        tache({ etape: 'terminee', chunks: chunkVide }),
        tache({ etape: 'echec', raison: 'pas de connexion' }),
      ]),
    )
    expect(b.fini).toBe(true)
    expect(b.rienScanne).toBe(false)
    expect(b.echecs).toHaveLength(1)
  })

  it('aucun lot, aucun échec : le bilan d’un lot abouti est muet', () => {
    const b = bilanLot(lot([tache({ etape: 'terminee', chunks: chunkVide })]))
    expect(b.echecs).toEqual([])
  })
})
