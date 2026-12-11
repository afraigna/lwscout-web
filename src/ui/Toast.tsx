/**
 * LES TOASTS — la réponse courte d'un geste de ligne, sans déplacer le tableau.
 *
 * ── POURQUOI ILS EXISTENT MAINTENANT ────────────────────────────────────────────────
 *
 * « Copier » vivait sous les filtres et pouvait écrire sa réponse à côté de lui. Depuis
 * la v3, les gestes sont DANS le tableau — l'uid d'une ligne, la copie en icône en haut à
 * droite — et un message affiché en place y pousserait les lignes vers le bas : on perdrait
 * des yeux celle qu'on vient de cliquer. Le toast se superpose, il ne déplace rien.
 *
 * ── UN MAGASIN DE MODULE, COMME LE JOURNAL ET LA FILE ───────────────────────────────
 *
 * Plusieurs vues déposent, un seul composant lit, et `toast()` doit être appelable depuis
 * un `onClick` sans passer de contexte. Vingt lignes de `useSyncExternalStore`, et aucune
 * vue n'a besoin de savoir que les toasts existent pour fonctionner.
 *
 * ⚠️ UN TOAST N'EST JAMAIS LE SEUL ENDROIT OÙ UNE INFORMATION VIT. Il disparaît tout seul :
 * tout ce qui doit pouvoir se relire — une requête forgée, une tâche en file, un refus —
 * va au journal de bas de page. Le toast accuse réception, il n'archive pas.
 */

import { useSyncExternalStore } from 'react'

export type TonToast = 'ok' | 'erreur'

export interface Toast {
  id: number
  texte: string
  ton: TonToast
}

/** Assez pour lire, assez court pour ne pas traîner sur l'écran suivant. */
const DUREE_MS = 3000

let liste: Toast[] = []
let suivant = 1
const abonnes = new Set<() => void>()

function emet() {
  for (const a of abonnes) a()
}

export function toast(texte: string, ton: TonToast = 'ok'): void {
  const t: Toast = { id: suivant++, texte, ton }
  liste = [...liste, t]
  emet()
  setTimeout(() => {
    liste = liste.filter((x) => x.id !== t.id)
    emet()
  }, DUREE_MS)
}

/** Les tests et la bascule de source ne doivent rien se léguer. */
export function videToasts(): void {
  liste = []
  emet()
}

function abonne(f: () => void): () => void {
  abonnes.add(f)
  return () => {
    abonnes.delete(f)
  }
}

const lis = () => liste

export function Toasts() {
  const toasts = useSyncExternalStore(abonne, lis, lis)
  // Rien à l'écran tant qu'il n'y a rien à dire : pas de conteneur vide qui intercepterait
  // les clics sur le coin bas de la page.
  if (toasts.length === 0) return null
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.ton === 'erreur' ? ' erreur' : ''}`}>
          {t.texte}
        </div>
      ))}
    </div>
  )
}

/**
 * COPIE UN TEXTE COURT ET ACCUSE RÉCEPTION — le geste « UID » des lignes de joueurs.
 *
 * L'échec se dit aussi : hors contexte sécurisé, le navigateur refuse l'accès au
 * presse-papier, et un bouton qui ne réagit pas invite à réappuyer.
 */
export async function copieEtDis(valeur: string, quoi: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(valeur)
    toast(`${quoi} copié : ${valeur}`)
  } catch {
    toast(`Le navigateur a refusé l’accès au presse-papier — ${quoi} n’a pas été copié.`, 'erreur')
  }
}

