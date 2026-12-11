/**
 * LES BRIQUES D'INTERFACE PARTAGÉES PAR LES CINQ VUES.
 *
 * Chaque composant est spécifié une fois ici et décliné dans les vues — pas l'inverse.
 * Elles ne connaissent NI la source de données NI le schéma : on leur donne quoi peindre,
 * elles le peignent. C'est ce qui fait qu'un changement de source ne les touche pas.
 */

import type { ReactNode } from 'react'
import { useModeSource } from '../data'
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
  icone,
}: {
  titre: string
  quoi: string
  ton?: Ton
  /**
   * Un pictogramme au-dessus du titre — la loupe de « Commencez par lancer une recherche ».
   *
   * Il ne remplace jamais le texte : un écran vide doit se comprendre sans décoder un
   * dessin. Il dit juste, avant la lecture, DE QUEL blanc il s’agit — un écran qui attend
   * un geste n’a pas la même allure qu’un relevé qui n’a rien rapporté.
   */
  icone?: ReactNode
}) {
  const classe = ton === 'rouge' ? 'vide rouge' : ton === 'ambre' ? 'vide ambre' : 'vide'
  return (
    <div className={classe}>
      {icone && <div className="vide-icone" aria-hidden>{icone}</div>}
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

/** Ce qu'une collection Firestore vide rend : un tableau sans ligne, ou `null`. */
const fluxVide = (d: unknown): boolean => d === null || (Array.isArray(d) && d.length === 0)

/**
 * LE GARDE-FOU DES QUATRE ÉTATS D'UN FLUX.
 *
 * Toute vue passe par là avant de peindre : « ça charge », « ça a raté », « la base est
 * branchée et vide » et « c'est arrivé » sont traités une fois, au même endroit, pour que
 * les sept écrans se comportent pareil. Un échec n'efface pas ce qui était affiché — on
 * garde `donnees`.
 *
 * ── LE QUATRIÈME ÉTAT EXISTE DEPUIS LA BASCULE LIVE ─────────────────────────────────
 *
 * En Démo, les fixtures ne sont jamais vides : ce cas ne s'y présente pas, et rien ne
 * change pour cette source. En Live, une collection vide est la situation NORMALE tant que
 * le worker bot n'a pas écrit — et un tableau vide muet se lirait « la console est
 * cassée ». On le dit donc en toutes lettres, et on dit aussi quoi faire.
 *
 * ⚠️ Ne concerne QUE le flux brut rendu vide par la source. Un filtre qui n'a rien gardé
 * est un autre cas, traité dans chaque vue, avec son propre message — les confondre
 * enverrait chercher une panne là où il y a juste une case cochée.
 *
 * Cette brique connaît donc le MODE de la source, pas son schéma : elle ne sait toujours
 * ni ce qu'est un joueur, ni ce qu'est un bouclier.
 */
export function Flux<T>({
  etat,
  quoi,
  titreVide,
  quoiVide,
  children,
}: {
  etat: Etat<T>
  quoi: string
  /** Remplace le blanc expliqué par défaut quand le flux Live est vide. */
  titreVide?: string
  quoiVide?: string
  children: (donnees: T) => ReactNode
}) {
  const mode = useModeSource()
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
  if (mode === 'firestore' && fluxVide(etat.donnees)) {
    return (
      <Vide
        ton="ambre"
        titre={titreVide ?? 'La base est branchée, aucune donnée'}
        quoi={
          quoiVide ??
          'Le projet Firestore répond — il n’a simplement rien à montrer sur ce flux : le ' +
            'worker bot n’a pas encore écrit.\n' +
            'Rien n’est cassé côté console. Repasse en Démo dans les Réglages pour revoir ' +
            'les écrans remplis.'
        }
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
