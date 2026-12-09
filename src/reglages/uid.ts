/**
 * L'UID DE L'UTILISATEUR — ce qu'il identifie, ce qu'il cible, et ce qu'il ne signe pas.
 *
 * ── LA DISTINCTION DU PROJET, TENUE ICI ─────────────────────────────────────────────
 *
 * Un uid saisi est une DÉCLARATION ; une signature exige une CONSTATATION (CANA-52).
 * Celui-ci sert à deux choses, et à deux seulement :
 *   1. **identifier** — le retrouver dans le relevé de la carte pour lire son alliance ;
 *   2. **cibler** — recevoir un partage en privé.
 * Il ne SIGNE rien : l'expéditeur d'un message reste le compte de la connexion du bot,
 * auto-détecté, jamais un uid tapé au clavier.
 *
 * ── LA MÉMOIRE EST LOCALE, ET C'EST SUFFISANT EN V1 ─────────────────────────────────
 *
 * `localStorage`, pas un document Firestore : la console est en lecture seule et il n'y a
 * pas encore d'authentification. Le jour où il y en aura une, cet uid aura sa place à côté
 * du compte — pas avant. Un réglage qui suit le navigateur est honnête tant que rien ne
 * suit l'utilisateur.
 */

import { useCallback, useEffect, useState } from 'react'
import type { Bot, Joueur } from '../data'
import { SEUIL_HORS_LIGNE_MS } from '../data/format'
import { UID_LONGUEUR, uidValide } from '../moteur/requetes'

const CLE = 'lwscout.uid'

export { UID_LONGUEUR, uidValide }

/**
 * LES QUATRE DERNIERS CHIFFRES SONT LE ROYAUME D'ORIGINE, et il peut différer de celui
 * où le compte joue (CANA-40). Ce n'est **ni un refus ni un avertissement** : c'est une
 * aide à la saisie du royaume à scanner, rien de plus.
 */
export function royaumeDOrigine(uid: string): number | null {
  if (!uidValide(uid)) return null
  const n = Number(uid.slice(-4))
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Lit la mémoire. Un stockage refusé (navigation privée stricte) rend `''`, pas une erreur. */
export function lisUid(): string {
  try {
    return window.localStorage.getItem(CLE) ?? ''
  } catch {
    return ''
  }
}

/** Le hook de lecture/écriture. L'uid invalide n'est JAMAIS mémorisé — deux portes, un juge. */
export function useUid(): {
  uid: string
  memorise: (v: string) => boolean
  efface: () => void
} {
  const [uid, setUid] = useState<string>(lisUid)

  // Deux onglets ouverts sur la console ne doivent pas afficher deux uid différents.
  useEffect(() => {
    const surStockage = (e: StorageEvent) => {
      if (e.key === CLE) setUid(e.newValue ?? '')
    }
    window.addEventListener('storage', surStockage)
    return () => window.removeEventListener('storage', surStockage)
  }, [])

  const memorise = useCallback((v: string) => {
    if (!uidValide(v)) return false
    try {
      window.localStorage.setItem(CLE, v)
    } catch {
      // Stockage refusé : l'uid vaut pour la session, et l'écran le dit.
    }
    setUid(v)
    return true
  }, [])

  const efface = useCallback(() => {
    try {
      window.localStorage.removeItem(CLE)
    } catch {
      /* rien à effacer si rien n'a pu être écrit */
    }
    setUid('')
  }, [])

  return { uid, memorise, efface }
}

// ──────────────────────────────────────────────── l'indicateur d'alliance (CANA-57)

export interface BotDeLAlliance {
  botId: string
  nom: string
  tag: string
  /** Vrai si le battement a moins de 60 s. L'appartenance est un fait ; le battement, un autre. */
  vivant: boolean
  /** Âge du dernier battement, en ms. */
  silence: number
}

export type Indicateur =
  | { etat: 'vide' }
  | { etat: 'invalide' }
  | { etat: 'introuvable'; royaume: number }
  | { etat: 'sans-alliance'; joueur: Joueur }
  | { etat: 'dans-alliance'; joueur: Joueur; bot: BotDeLAlliance }
  | { etat: 'hors-alliance'; joueur: Joueur }

/**
 * CE QUE L'ÉCRAN PEUT CONCLURE DU RELEVÉ, ET RIEN DE PLUS.
 *
 * ⚠️ L'ALLIANCE SE LIT SUR `allianceId`, JAMAIS SUR LE TAG. Un tag se répète d'un royaume à
 * l'autre et se change en une minute : router un message sur un tag, c'est l'envoyer à des
 * inconnus qui portent les mêmes quatre lettres. Le tag ne sert qu'à l'affichage.
 *
 * ⚠️ UID NON TROUVÉ ≠ UID SANS ALLIANCE. Le relevé peut simplement ne pas couvrir sa base.
 * On le dit (« non trouvé au dernier scan ») plutôt que d'afficher un indicateur gris qui
 * se lirait « le bot n'est pas dans ton alliance ».
 */
export function indicateurAlliance(
  uid: string,
  royaume: number,
  joueurs: Joueur[],
  bots: Bot[],
  maintenant: number,
): Indicateur {
  if (!uid) return { etat: 'vide' }
  if (!uidValide(uid)) return { etat: 'invalide' }

  const joueur = joueurs.find((j) => j.uid === uid && j.server === royaume)
  if (!joueur) return { etat: 'introuvable', royaume }
  if (!joueur.allianceId) return { etat: 'sans-alliance', joueur }

  const candidats = bots.filter((b) => b.allianceId === joueur.allianceId)
  if (candidats.length === 0) return { etat: 'hors-alliance', joueur }

  // Plusieurs bots dans la même alliance : celui qui bat encore passe devant. Annoncer un
  // bot muet comme le porteur du partage ferait attendre un message qui ne partira pas.
  const trie = [...candidats].sort((a, b) => b.lastHeartbeat - a.lastHeartbeat)
  const b = trie[0]
  const silence = maintenant - b.lastHeartbeat
  return {
    etat: 'dans-alliance',
    joueur,
    bot: {
      botId: b.botId,
      nom: b.name,
      tag: b.tag,
      vivant: silence <= SEUIL_HORS_LIGNE_MS,
      silence,
    },
  }
}
