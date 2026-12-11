/**
 * LES GESTES D'UNE LIGNE DE TABLEAU — copier un uid, et le partage qui n'est pas branché.
 *
 * Ils restent PLATS et petits : dans un tableau dense, la donnée prime, et un bouton plein
 * par ligne ferait un mur de vert qui mangerait les chiffres qu'on vient lire. Même
 * arbitrage que `Ui.boutonPlat` dans l'APK.
 */

import { IconePartager } from './Icones'
import { copieEtDis } from './Toast'

/**
 * « UID » — l'identifiant de jeu d'une ligne, au presse-papier.
 *
 * ── POURQUOI UN BOUTON, ET PAS UNE COLONNE ──────────────────────────────────────────
 *
 * Un uid fait seize chiffres : affiché en colonne, il pousserait tout le tableau vers la
 * droite pour une valeur qu'on ne LIT jamais — on la recopie, pour la coller ailleurs.
 * Le bouton la donne en un clic, le toast confirme laquelle est partie, et la densité est
 * préservée. L'uid part aussi dans la copie TSV du tableau, en première colonne.
 *
 * ⚠️ C'est l'uid de JEU du joueur scanné, pas l'uid Firebase Auth de la session : les deux
 * se ressemblent dans un presse-papier et ne servent à rien l'un pour l'autre.
 */
export function BoutonUid({ uid, nom }: { uid: string; nom: string }) {
  return (
    <button
      type="button"
      className="bouton bouton-ligne"
      title={`Copier l’UID de jeu de ${nom} (${uid}) au presse-papier.`}
      onClick={() => void copieEtDis(uid, `UID de ${nom}`)}
    >
      UID
    </button>
  )
}

/**
 * « PARTAGER » — présent, étiqueté, et INERTE. C'est une décision, pas un oubli.
 *
 * ── CE QUE CE BOUTON DIT, ET CE QU'IL NE FAIT PAS ───────────────────────────────────
 *
 * Partager, c'est poster dans le chat du jeu : une tâche `effect: "write"`, `sendIntent`
 * vrai, et « rejouer n'est pas neutre » (SCHEMA.md §1.5). Le chemin d'écriture attend son
 * propre chantier et sa propre recette — la console ne pose que des tâches de LECTURE,
 * et `construisTache` le refuse mécaniquement.
 *
 * Alors pourquoi l'afficher ? Parce que la place du geste est une information : on voit
 * où il arrivera, par ligne, et l'étiquette dit en toutes lettres qu'il n'est pas branché.
 * Un bouton absent aurait laissé croire que le partage n'est pas prévu ; un bouton actif
 * aurait laissé croire qu'il envoie. Désactivé + étiqueté, il ne ment dans aucun sens.
 */
export function BoutonPartageBeta({ quoi }: { quoi: string }) {
  return (
    <span
      className="partage-beta"
      title={`Partager ${quoi} posterait un message dans le chat du jeu (\`effect: "write"\`). Ce chemin n’est pas branché : il attend son chantier et sa recette. Rien ne part.`}
    >
      <button type="button" className="bouton bouton-ligne" disabled>
        <IconePartager /> Partager
      </button>
      <span className="etiquette-beta">Beta · non branché</span>
    </span>
  )
}
