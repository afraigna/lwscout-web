/**
 * LES FORMATS D'AFFICHAGE, au même endroit pour les cinq vues.
 *
 * Le vocabulaire est celui figé par la skill `lwscout-design-system` : *bouclier*, *tâche
 * secrète*, *dorée étoilée*, *pillable*, *épuisée*, *royaume*, *alliance*, *QG*, *bot*.
 * Un même objet n'a qu'un seul nom à l'écran.
 */

import type { Bot, Joueur } from './types'

/** Plus de 60 s sans battement = hors-ligne (SCHEMA.md §1.3). */
export const SEUIL_HORS_LIGNE_MS = 60_000

const NOMBRE = new Intl.NumberFormat('fr-FR')

/** « 1 386 029 664 » — on lit par tranches, on ne compte pas les chiffres. */
export const nombre = (n: number): string => NOMBRE.format(n)

/**
 * La puissance en court, pour une colonne.
 *
 * ⚠️ `null` N'EST PAS ZÉRO. `q_hunt` ne renvoie pas de puissance : afficher « 0 » pour
 * un joueur jamais mesuré par un `search` en ferait un poids plume à l'écran, et c'est
 * faux (SCHEMA.md §4, piège d'upsert). On écrit « non mesurée ».
 */
export function puissance(p: number | null): string {
  if (p === null) return '—'
  if (p >= 1_000_000_000) return (p / 1_000_000_000).toFixed(2).replace('.', ',') + ' Md'
  if (p >= 1_000_000) return (p / 1_000_000).toFixed(1).replace('.', ',') + ' M'
  if (p >= 1_000) return (p / 1_000).toFixed(1).replace('.', ',') + ' k'
  return nombre(p)
}

/** Une durée en clair : « 3 h 12 », « 47 min », « 12 s ». */
export function duree(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h < 24) return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
  const j = Math.floor(h / 24)
  return `${j} j ${h % 24} h`
}

/** L'âge d'une mesure. Un chiffre sans sa fraîcheur ne se vérifie pas. */
export function age(tsMs: number | null | undefined, maintenant: number): string {
  if (!tsMs) return 'jamais'
  const d = maintenant - tsMs
  if (d < 90_000) return "à l'instant"
  return `il y a ${duree(d)}`
}

const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const DATE_HEURE = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * L'HEURE DE CHUTE D'UN BOUCLIER, EN ABSOLU.
 *
 * Règle héritée du connecteur PC : on affiche l'heure de chute absolue — c'est elle qui
 * est durable — et le temps restant à côté. **La date est incluse au-delà de 24 h**,
 * sinon « 14:30 » ne dit pas quel jour.
 *
 * `shield` est en SECONDES epoch (SCHEMA.md §4).
 */
export function heureChute(shieldS: number, maintenant: number): string {
  const ms = shieldS * 1000
  const loin = Math.abs(ms - maintenant) > 86_400_000
  return (loin ? DATE_HEURE : HEURE).format(new Date(ms))
}

export type EtatBouclier = 'protege' | 'imminent' | 'tombe' | 'inconnu'

/**
 * L'ÉTAT SÉMANTIQUE D'UN BOUCLIER.
 *
 * `shielded` sans `shield` reste « protégé, heure inconnue » : les deux viennent toujours
 * du même relevé, et l'absence de l'un ne permet pas de conclure sur l'autre. Un bouclier
 * dont l'heure de chute est passée est `tombe` — le relevé date, il ne ment pas.
 */
export function etatBouclier(j: Joueur, maintenant: number): EtatBouclier {
  if (!j.shielded) return j.shielded === null ? 'inconnu' : 'tombe'
  if (j.shield === null) return 'inconnu'
  const reste = j.shield * 1000 - maintenant
  if (reste <= 0) return 'tombe'
  return reste <= 3_600_000 ? 'imminent' : 'protege'
}

export const LIBELLE_BOUCLIER: Record<EtatBouclier, string> = {
  protege: 'Protégé',
  imminent: 'Tombe bientôt',
  tombe: 'Tombé',
  inconnu: 'Heure inconnue',
}

/**
 * L'ÉTAT D'UN BOT, et c'est le HEARTBEAT qui tranche.
 *
 * Un bot dont le champ `status` dit « idle » mais qui n'a pas battu depuis plus de 60 s
 * est hors-ligne, point. Croire le champ plutôt que le battement, c'est afficher en vert
 * un bot mort — la panne muette que le schéma décrit (§1.3).
 */
export type EtatBot = 'actif' | 'disponible' | 'muet' | 'daemon-ko'

export function etatBot(b: Bot, maintenant: number): EtatBot {
  if (maintenant - b.lastHeartbeat > SEUIL_HORS_LIGNE_MS) return 'muet'
  if (!b.daemonOk) return 'daemon-ko'
  return b.status === 'busy' ? 'actif' : 'disponible'
}

export const LIBELLE_BOT: Record<EtatBot, string> = {
  actif: 'En tâche',
  disponible: 'Disponible',
  muet: 'Hors-ligne',
  'daemon-ko': 'Daemon à l’arrêt',
}

/** Le statut d'une tâche, en mots du projet. */
export const LIBELLE_STATUT_TACHE = ['En attente', 'En cours', 'Terminée', 'En erreur'] as const

/** Les coordonnées, en tabulaire. Déjà en coordonnées de jeu, rien à corriger. */
export const position = (x: number, y: number): string => `${x}:${y}`
