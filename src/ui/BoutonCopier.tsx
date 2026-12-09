/**
 * LE BOUTON « COPIER » — action secondaire, donc bouton PLAT.
 *
 * Un bouton plein, ici, se disputerait l'œil avec les chiffres, qui sont ce qu'on vient
 * lire. Même arbitrage que `Ui.boutonPlat` dans l'APK.
 *
 * LE RÉSULTAT SE DIT. Un bouton qui ne réagit pas invite à réappuyer ; on annonce donc le
 * nombre de lignes copiées, ET l'échec quand le navigateur refuse l'accès au
 * presse-papier (ça arrive hors contexte sécurisé).
 */

import { useEffect, useState } from 'react'
import { copieTsv } from './tableau'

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
  const [dit, setDit] = useState('')

  useEffect(() => {
    if (!dit) return
    const id = setTimeout(() => setDit(''), 3200)
    return () => clearTimeout(id)
  }, [dit])

  return (
    <span className="rangee" style={{ margin: 0, gap: 8 }}>
      <button
        type="button"
        className="bouton"
        disabled={lignes.length === 0}
        onClick={async () => {
          const ok = await copieTsv(entetes, lignes)
          setDit(
            ok
              ? `${lignes.length} ligne(s) copiée(s) dans le presse-papier.`
              : "Le navigateur a refusé l'accès au presse-papier — rien n'a été copié.",
          )
        }}
      >
        Copier
      </button>
      {dit && (
        <span className="tertiaire" role="status">
          {dit}
        </span>
      )}
      {!dit && lignes.length > 0 && (
        <span className="tertiaire">
          {lignes.length} {lignes.length > 1 ? (pluriel ?? `${quoi}s`) : quoi} à l’écran
        </span>
      )}
    </span>
  )
}
