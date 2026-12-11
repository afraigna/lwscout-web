/**
 * LE CHAMP SERVEUR À TAGS — un numéro, Entrée, un tag. Autant qu'on veut.
 *
 * ── CE QU'IL REMPLACE, ET POURQUOI ──────────────────────────────────────────────────
 *
 * Le champ simple ne portait qu'UN royaume, et la liste déroulante ne proposait que ceux
 * déjà présents dans `players` — donc jamais celui qu'on veut scanner pour la première
 * fois. Les tags règlent les deux d'un coup : on tape ce qu'on veut, on en met plusieurs,
 * et chacun se retire d'un clic sans toucher aux autres.
 *
 * ── LE COÛT RESTE ÉCRIT, ET C'EST LA RAISON DU PIED DE CHAMP ────────────────────────
 *
 * Trois tags sur l'écran Joueurs, c'est trois `/search` : `server=` n'en prend qu'un. Le
 * champ dit donc combien de royaumes sont visés dès qu'il y en a plus d'un, et le journal
 * de bas de page écrit les trois lignes. Un multi-royaume silencieux triplerait la
 * facture sans que personne le voie passer.
 *
 * ── LA SAISIE EN COURS COMPTE ───────────────────────────────────────────────────────
 *
 * Taper « 1524 » puis cliquer directement sur la loupe sans appuyer sur Entrée est le
 * geste naturel, et perdre ce royaume-là serait la pire des surprises. Le champ valide
 * donc aussi à la PERTE DU FOCUS — ce qui arrive avant le clic sur le bouton.
 */

import { useState } from 'react'
import { aUnJoker, estTagRefuse, normaliseTag, royaumesDeTags } from '../moteur/royaumes'
import { IconeCroix } from './Icones'

export function ChampServeurs({
  id,
  tags,
  onChange,
  joker = false,
}: {
  id: string
  tags: string[]
  onChange: (t: string[]) => void
  /** Le joker `X` (`155X` = 1550→1559). Réservé aux tâches secrètes — voir `royaumes.ts`. */
  joker?: boolean
}) {
  const [saisie, setSaisie] = useState('')
  const [refus, setRefus] = useState<string | null>(null)

  const ajoute = (brut: string): boolean => {
    if (brut.trim() === '') return true
    const r = normaliseTag(brut, joker)
    if (estTagRefuse(r)) {
      setRefus(r.refus)
      return false
    }
    setRefus(null)
    // Un doublon n'est pas une erreur : c'est une frappe répétée. On l'absorbe en silence
    // plutôt que d'afficher un refus pour un geste sans conséquence.
    if (!tags.includes(r)) onChange([...tags, r])
    return true
  }

  const royaumes = royaumesDeTags(tags)

  return (
    <div className="champ champ-tags">
      <label htmlFor={id}>Serveur</label>
      <div className="tags">
        {tags.map((t) => (
          <span className="tag-royaume" key={t}>
            <span className="num">{t}</span>
            <button
              type="button"
              className="tag-retire"
              aria-label={`Retirer le royaume ${t}`}
              title={`Retirer ${t}`}
              onClick={() => {
                setRefus(null)
                onChange(tags.filter((x) => x !== t))
              }}
            >
              <IconeCroix />
            </button>
          </span>
        ))}
        <input
          id={id}
          className="tags-saisie num"
          inputMode={joker ? 'text' : 'numeric'}
          value={saisie}
          placeholder={tags.length === 0 ? (joker ? '1524, 155X…' : '1524…') : ''}
          onChange={(e) => {
            // Les chiffres, et le X seulement quand le joker est permis. Filtrer à la
            // frappe évite d'écrire un refus pour une touche qui a glissé.
            const net = e.target.value.toUpperCase().replace(joker ? /[^0-9X]/g : /[^0-9]/g, '')
            setSaisie(net)
            if (refus) setRefus(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (ajoute(saisie)) setSaisie('')
              return
            }
            // Retour arrière dans un champ VIDE : on reprend le dernier tag. C'est le
            // geste attendu partout ailleurs, et il évite de viser une croix de 11 px.
            if (e.key === 'Backspace' && saisie === '' && tags.length > 0) {
              onChange(tags.slice(0, -1))
            }
          }}
          onBlur={() => {
            if (ajoute(saisie)) setSaisie('')
          }}
        />
      </div>
      {refus ? (
        <span className="champ-refus">{refus}</span>
      ) : (
        <span className="champ-aide">
          {tags.length === 0
            ? 'Entrée pour ajouter un royaume'
            : royaumes.length > 1
              ? `${royaumes.length} royaumes visés${aUnJoker(tags) ? ' (joker déplié)' : ''}`
              : `royaume ${royaumes[0]}`}
        </span>
      )}
    </div>
  )
}
