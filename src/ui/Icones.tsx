/**
 * LES ICÔNES — du SVG en ligne, pas une police ni un paquet.
 *
 * ── POURQUOI EN LIGNE ───────────────────────────────────────────────────────────────
 *
 * Une police d'icônes, c'est un téléchargement de plus avant que l'écran s'affiche, et
 * une dépendance à mettre à jour dans six mois. Ces sept formes tiennent en une page de
 * `path`, héritent de `currentColor` — donc de la couleur du bouton qui les porte, états
 * sémantiques compris — et se redimensionnent sans flou. Même arbitrage que le reste du
 * site : la solution qui livre vite et qui se relit.
 *
 * ── ELLES NE PARLENT PAS TOUTES SEULES ──────────────────────────────────────────────
 *
 * Une icône nue est une devinette. Chaque bouton qui en porte une garde donc un
 * `aria-label` et un `title` en toutes lettres : le pictogramme sert la densité, le mot
 * sert la compréhension. Les icônes elles-mêmes sont `aria-hidden` — le lecteur d'écran
 * lit le bouton, pas le dessin.
 */

const COMMUN = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

export function IconeLoupe({ taille = 16 }: { taille?: number }) {
  return (
    <svg {...COMMUN} width={taille} height={taille}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </svg>
  )
}

/**
 * LA TÊTE DE ROBOT — l'état des bots, dans la barre, sur les sept écrans.
 *
 * Elle est PLEINE (`fill`) et pas en trait : c'est la seule icône de la barre dont la
 * couleur porte une information — rouge tout éteint, ambre partiel, vert tout va bien —
 * et une forme pleine la rend lisible du coin de l'œil. Les yeux restent en creux pour
 * qu'elle se lise encore à 16 px.
 */
export function IconeRobot({ taille = 20 }: { taille?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={taille} height={taille} aria-hidden focusable="false">
      <path
        d="M12 1.5a1 1 0 0 1 1 1V4h3.5A3.5 3.5 0 0 1 20 7.5v7a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 14.5v-7A3.5 3.5 0 0 1 7.5 4H11V2.5a1 1 0 0 1 1-1Z"
        fill="currentColor"
      />
      <circle cx="9.25" cy="10.5" r="1.6" fill="var(--card)" />
      <circle cx="14.75" cy="10.5" r="1.6" fill="var(--card)" />
      <path d="M9.5 14.75h5" stroke="var(--card)" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M2.75 9.5v3M21.25 9.5v3M8.5 18v3M15.5 18v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function IconeRoue({ taille = 18 }: { taille?: number }) {
  return (
    <svg {...COMMUN} width={taille} height={taille}>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 14.5a1.6 1.6 0 0 0 .32 1.77l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.6 1.6 0 0 0-1.77-.32 1.6 1.6 0 0 0-.97 1.47V21a2 2 0 1 1-4 0v-.11a1.6 1.6 0 0 0-1.05-1.47 1.6 1.6 0 0 0-1.77.32l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.6 1.6 0 0 0 .32-1.77 1.6 1.6 0 0 0-1.47-.97H3a2 2 0 1 1 0-4h.11a1.6 1.6 0 0 0 1.47-1.05 1.6 1.6 0 0 0-.32-1.77l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.6 1.6 0 0 0 1.77.32H9a1.6 1.6 0 0 0 .97-1.47V3a2 2 0 1 1 4 0v.11a1.6 1.6 0 0 0 .97 1.47 1.6 1.6 0 0 0 1.77-.32l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.6 1.6 0 0 0-.32 1.77V9a1.6 1.6 0 0 0 1.47.97H21a2 2 0 1 1 0 4h-.11a1.6 1.6 0 0 0-1.47.97Z" />
    </svg>
  )
}

export function IconeCopier({ taille = 16 }: { taille?: number }) {
  return (
    <svg {...COMMUN} width={taille} height={taille}>
      <rect x="9" y="9" width="11" height="11" rx="2.2" />
      <path d="M5.5 15H4.8A1.8 1.8 0 0 1 3 13.2V5.8C3 4.8 3.8 4 4.8 4h7.4C13.2 4 14 4.8 14 5.8v.7" />
    </svg>
  )
}

export function IconePartager({ taille = 14 }: { taille?: number }) {
  return (
    <svg {...COMMUN} width={taille} height={taille}>
      <circle cx="18" cy="5.5" r="2.7" />
      <circle cx="6" cy="12" r="2.7" />
      <circle cx="18" cy="18.5" r="2.7" />
      <path d="M8.4 10.7l7.2-3.9M8.4 13.3l7.2 3.9" />
    </svg>
  )
}

/** Le triangle de LECTURE : plein, vert par la classe du bouton qui le porte. */
export function IconeLecture({ taille = 14 }: { taille?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={taille} height={taille} aria-hidden focusable="false">
      <path d="M7 4.6a1 1 0 0 1 1.52-.85l10 7.4a1 1 0 0 1 0 1.7l-10 7.4A1 1 0 0 1 7 19.4Z" fill="currentColor" />
    </svg>
  )
}

/** Le carré de STOP : plein, rouge par la classe du bouton qui le porte. */
export function IconeStop({ taille = 14 }: { taille?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={taille} height={taille} aria-hidden focusable="false">
      <rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor" />
    </svg>
  )
}

/** La croix qui retire un tag de royaume. Petite : elle ne dispute pas l'œil au numéro. */
export function IconeCroix({ taille = 11 }: { taille?: number }) {
  return (
    <svg {...COMMUN} width={taille} height={taille} strokeWidth={2.4}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}
