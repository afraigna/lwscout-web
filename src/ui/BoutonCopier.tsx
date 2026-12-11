/**
 * LE BOUTON « COPIER » — une icône, en haut à droite du tableau.
 *
 * ── CE QUI A CHANGÉ EN V3, ET POURQUOI ──────────────────────────────────────────────
 *
 * Il vivait au bout de la barre de filtres, avec sa réponse écrite à côté de lui. Il est
 * remonté SUR le tableau qu'il copie : c'est là qu'on le cherche quand on vient de finir
 * de lire, et ça libère la barre de filtres pour ce qui filtre vraiment. Le mot « Copier »
 * reste dans l'`aria-label` et l'infobulle — une icône nue serait une devinette.
 *
 * ── LE RÉSULTAT SE DIT, MAIS PLUS EN PLACE ──────────────────────────────────────────
 *
 * Un message affiché sous le bouton pousserait la première ligne du tableau vers le bas,
 * juste après un clic. Il part donc en toast (`ui/Toast.tsx`) : il se superpose, il ne
 * déplace rien, et il dit aussi l'ÉCHEC — hors contexte sécurisé, le navigateur refuse
 * l'accès au presse-papier, et un bouton qui ne réagit pas invite à réappuyer.
 *
 * Et c'est bien « Copier », pas « Exporter » ni « Partager » : c'est le verbe du
 * connecteur PC pour ce geste exact. « Partager » dit autre chose dans ce projet — il
 * poste dans le jeu.
 */

import { copieTsv } from './tableau'
import { IconeCopier } from './Icones'
import { toast } from './Toast'

export function BoutonCopier({
  entetes,
  lignes,
  quoi,
  pluriel,
}: {
  entetes: string[]
  lignes: (string | number | null)[][]
  /** Ce qu'on copie, au singulier : « joueur », « bouclier », « score ». */
  quoi: string
  /**
   * Le pluriel, quand un `s` collé à la fin ne suffit pas.
   *
   * « tâche secrète » + « s » donne « tâche secrètes » : un accord faux sur un mot du
   * vocabulaire figé du projet, affiché sous tous les tableaux. Les groupes nominaux
   * passent donc leur pluriel en entier.
   */
  pluriel?: string
}) {
  const nom = lignes.length > 1 ? (pluriel ?? `${quoi}s`) : quoi
  return (
    <button
      type="button"
      className="bouton bouton-icone"
      disabled={lignes.length === 0}
      aria-label={`Copier les ${pluriel ?? `${quoi}s`} affichés`}
      title={
        lignes.length === 0
          ? 'Rien à copier : le tableau est vide.'
          : `Copier ${lignes.length} ${nom} au presse-papier, en TSV — exactement ce qui est à l’écran, filtre et tri compris.`
      }
      onClick={async () => {
        const ok = await copieTsv(entetes, lignes)
        if (ok) toast(`${lignes.length} ${nom} copié(s) dans le presse-papier.`)
        else toast("Le navigateur a refusé l’accès au presse-papier — rien n’a été copié.", 'erreur')
      }}
    >
      <IconeCopier />
    </button>
  )
}

/**
 * LA TÊTE DU TABLEAU — le compte à gauche, les gestes à droite.
 *
 * Une barre à part plutôt qu'une ligne de `<thead>` : les gestes ne sont pas des colonnes,
 * et un bouton dans un en-tête triable se cliquerait par erreur en voulant trier.
 */
export function TeteTableau({ compte, children }: { compte?: string; children?: React.ReactNode }) {
  return (
    <div className="tete-tableau">
      {compte ? <span className="tertiaire">{compte}</span> : <span />}
      <span className="rangee" style={{ margin: 0, gap: 6 }}>
        {children}
      </span>
    </div>
  )
}
