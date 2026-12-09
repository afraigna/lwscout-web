/**
 * LES BRIQUES D'INTERFACE PARTAGÉES PAR LES CINQ VUES.
 *
 * Chaque composant est spécifié une fois ici et décliné dans les vues — pas l'inverse.
 * Elles ne connaissent NI la source de données NI le schéma : on leur donne quoi peindre,
 * elles le peignent. C'est ce qui fait qu'un changement de source ne les touche pas.
 */

import type { ReactNode } from 'react'
import type { Etat } from '../data'

export type Ton = 'vert' | 'ambre' | 'rouge' | 'gris'

export function Pilule({ ton, children, sansPoint }: { ton: Ton; children: ReactNode; sansPoint?: boolean }) {
  return <span className={`pilule ${ton}${sansPoint ? ' sans-point' : ''}`}>{children}</span>
}

/**
 * LE BLANC EXPLIQUÉ — la règle du projet, appliquée partout.
 *
 * « Un blanc expliqué vaut mieux qu'un tableau vide muet. » Un écran sans données doit
 * dire LAQUELLE des trois situations il vit : rien n'a encore été relevé, le filtre a
 * tout écarté, ou le chargement a raté. Les trois n'appellent pas le même geste, et les
 * confondre fait chercher une panne là où il n'y en a pas.
 */
export function Vide({
  titre,
  quoi,
  ton = 'gris',
}: {
  titre: string
  quoi: string
  ton?: Ton
}) {
  const classe = ton === 'rouge' ? 'vide rouge' : ton === 'ambre' ? 'vide ambre' : 'vide'
  return (
    <div className={classe}>
      <div className="vide-titre">{titre}</div>
      <div className="vide-quoi">{quoi}</div>
    </div>
  )
}

export function Chargement({ quoi }: { quoi: string }) {
  return (
    <div className="chargement">
      <span className="anneau" aria-hidden />
      <span>{quoi}</span>
    </div>
  )
}

export function Avertissement({ ton, children }: { ton: 'ambre' | 'rouge'; children: ReactNode }) {
  return (
    <div className={`avertissement ${ton}`} role="status">
      {children}
    </div>
  )
}

/**
 * LE GARDE-FOU DES TROIS ÉTATS D'UN FLUX.
 *
 * Toute vue passe par là avant de peindre : « ça charge », « ça a raté » et « c'est
 * arrivé » sont traités une fois, au même endroit, pour que les cinq écrans se comportent
 * pareil. Un échec n'efface pas ce qui était affiché — on garde `donnees`.
 */
export function Flux<T>({
  etat,
  quoi,
  children,
}: {
  etat: Etat<T>
  quoi: string
  children: (donnees: T) => ReactNode
}) {
  if (etat.statut === 'chargement') return <Chargement quoi={quoi} />
  if (etat.statut === 'erreur') {
    return (
      <Vide
        ton="rouge"
        titre="Lecture impossible"
        quoi={etat.erreur ?? 'Échec inattendu de la source de données.'}
      />
    )
  }
  return <>{children(etat.donnees)}</>
}

/** Un en-tête de vue : le titre, ce qu'on y lit, et ce qu'on n'y fait pas. */
export function EnteteVue({
  titre,
  quoi,
  droite,
}: {
  titre: string
  quoi: string
  droite?: ReactNode
}) {
  return (
    <>
      <div className="titre-vue">
        <h1>{titre}</h1>
        {droite}
      </div>
      <p className="sous-titre">{quoi}</p>
    </>
  )
}
