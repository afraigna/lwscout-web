/**
 * LES ROYAUMES SAISIS À LA MAIN — un champ à TAGS, et ce qu'un tag veut dire.
 *
 * ── POURQUOI DES TAGS, ET PLUS UNE LISTE DÉROULANTE ─────────────────────────────────
 *
 * La liste déroulante ne proposait que les royaumes DÉJÀ vus dans `players`. C'est le
 * serpent qui se mord la queue : le premier scan d'un royaume inconnu — exactement celui
 * qu'on veut lancer — n'était pas proposable. On tape donc le numéro, on valide, et il
 * devient un tag qu'on retire d'un clic. Plusieurs tags = plusieurs royaumes, et le coût
 * suit (`/search` n'en prend qu'UN à la fois).
 *
 * ── LE JOKER `X` N'EXISTE QUE SUR LES TÂCHES SECRÈTES ───────────────────────────────
 *
 * `155X` vaut « 1550 à 1559 » : dix royaumes voisins, qui se scrutent ensemble quand on
 * cherche des dorées. Il est réservé à cet écran parce que `/tasks` accepte `servers=`
 * au pluriel — là où `/search` ferait dix tâches distinctes pour un seul `155X` tapé
 * distraitement. Un joker qui multiplie le coût par dix sans le dire serait un piège ;
 * ici il est cantonné à l'écran qui sait l'absorber, et le coût reste écrit.
 *
 * ⚠️ LE PLAFOND EST DUR, ET IL SE DIT. `1XXX` ferait mille royaumes. On refuse au-delà de
 * `PLAFOND_JOKER` plutôt que de laisser partir une demande que personne n'a voulue.
 */

/** Ce qu'un seul tag a le droit de déplier. `15XX` (100) passe, `1XXX` (1000) non. */
export const PLAFOND_JOKER = 100

/** Un tag refusé, et pourquoi — le motif s'affiche sous le champ, il ne se tait pas. */
export interface TagRefuse {
  refus: string
}

const estRefus = (r: unknown): r is TagRefuse =>
  typeof r === 'object' && r !== null && 'refus' in r

/**
 * NORMALISE CE QU'ON VIENT DE TAPER EN UN TAG, ou dit pourquoi ce n'en est pas un.
 *
 * Sans joker : des chiffres, un à six. Avec joker : des chiffres suivis d'un ou plusieurs
 * `X` — et SEULEMENT à la fin. `1X24` ne veut rien dire d'évident (est-ce 1024 ? 1924 ?),
 * et deviner à la place de l'utilisateur est précisément ce qu'on évite.
 */
export function normaliseTag(saisie: string, joker: boolean): string | TagRefuse {
  const net = saisie.trim().toUpperCase()
  if (net === '') return { refus: 'Royaume vide : tape un numéro, puis Entrée.' }
  if (!joker) {
    if (!/^\d{1,6}$/.test(net)) {
      return {
        refus: `« ${saisie.trim()} » n’est pas un royaume : des chiffres uniquement (le joker X n’existe que sur les tâches secrètes).`,
      }
    }
    return net
  }
  if (!/^\d{1,6}X*$/.test(net) || !/\d/.test(net)) {
    return {
      refus: `« ${saisie.trim()} » n’est pas un royaume : des chiffres, et le joker X seulement à la FIN (ex. 155X = 1550→1559).`,
    }
  }
  const jokers = net.length - net.replace(/X+$/, '').length
  if (10 ** jokers > PLAFOND_JOKER) {
    return {
      refus: `« ${net} » déplierait ${10 ** jokers} royaumes — au-delà des ${PLAFOND_JOKER} autorisés. Précise un chiffre de plus.`,
    }
  }
  return net
}

/**
 * DÉPLIE UN TAG EN ROYAUMES. `155X` → 1550…1559 ; `1524` → [1524].
 *
 * Un tag déjà passé par `normaliseTag` ne peut pas échouer ici ; un tag qui n'y est pas
 * passé rend un tableau vide plutôt qu'une exception — un champ de saisie ne doit pas
 * pouvoir casser l'écran.
 */
export function deplieTag(tag: string): number[] {
  const net = tag.trim().toUpperCase()
  if (!/^\d{1,6}X*$/.test(net) || !/\d/.test(net)) return []
  const jokers = net.length - net.replace(/X+$/, '').length
  if (jokers === 0) return [Number(net)]
  if (10 ** jokers > PLAFOND_JOKER) return []
  const base = Number(net.replace(/X+$/, '')) * 10 ** jokers
  return Array.from({ length: 10 ** jokers }, (_, i) => base + i)
}

/**
 * LES ROYAUMES D'UNE LISTE DE TAGS — dédoublonnés et triés.
 *
 * Trié parce que l'ordre des tags à l'écran est celui de la frappe, et que le coût
 * annoncé — une ligne `/search` par royaume — se relit mieux en ordre croissant. Les
 * doublons disparaissent : taper `1524` deux fois ne scanne pas deux fois.
 */
export function royaumesDeTags(tags: string[]): number[] {
  return [...new Set(tags.flatMap(deplieTag))].sort((a, b) => a - b)
}

/** Vrai quand au moins un tag porte un joker : le pied du champ le dit alors en clair. */
export const aUnJoker = (tags: string[]): boolean => tags.some((t) => /X/i.test(t))

export { estRefus as estTagRefuse }
