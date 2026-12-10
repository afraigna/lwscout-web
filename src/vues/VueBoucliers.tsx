/**
 * VUE 3 — BOUCLIERS. Les bases protégées, et l'heure à laquelle elles tombent.
 *
 * ── LA RÈGLE D'AFFICHAGE, HÉRITÉE DU CONNECTEUR PC ──────────────────────────────────
 *
 * Un bouclier s'affiche en **heure de chute ABSOLUE** — c'est elle qui est durable — ET
 * en temps restant, **date incluse au-delà de 24 h**. Un compte à rebours seul ne se
 * note pas et ne se compare pas d'un relevé à l'autre ; une heure seule, à 14:30, ne dit
 * pas quel jour.
 *
 * ── CE QUE LE TRI PAR DÉFAUT DIT ────────────────────────────────────────────────────
 *
 * Trié par heure de chute croissante : **les premiers tombent les premiers**. C'est
 * exactement l'index `players (server, shielded, shield)` du schéma, et c'est la seule
 * question qu'on pose à cet écran.
 *
 * ── DEUX PIÈGES DU SCHÉMA, TENUS ICI ────────────────────────────────────────────────
 *
 * `shield` est une heure ABSOLUE en secondes epoch, pas une durée. Et `shield` absent ne
 * veut PAS dire `shielded: false` : les deux viennent toujours du même relevé, donc un
 * joueur protégé sans heure connue s'affiche « heure inconnue », jamais « sans bouclier ».
 */

import { useMemo, useState } from 'react'
import { age, duree, etatBouclier, heureChute, LIBELLE_BOUCLIER, nombre, position, puissance } from '../data/format'
import type { EtatBouclier } from '../data/format'
import { useHorloge, useJoueurs } from '../data/hooks'
import type { Etat, Joueur } from '../data'
import { useResultatJoueurs } from '../moteur/file'
import { requeteBoucliers } from '../moteur/requetes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { BoutonCopier } from '../ui/BoutonCopier'
import { EnteteVue, Flux, Pilule, Vide } from '../ui/Briques'
import type { Ton } from '../ui/Briques'
import { LanceurTache } from '../ui/LanceurTache'
import { BandeauProvenance, SuiviFile } from '../ui/SuiviFile'
import { contient } from '../ui/tableau'
import type { Sens } from '../ui/tableau'

/** Le nom de cette vue, tel que le journal et le suivi de file la nomment. */
const VUE = 'Boucliers'

const TON: Record<EtatBouclier, Ton> = {
  protege: 'vert',
  imminent: 'ambre',
  tombe: 'rouge',
  inconnu: 'gris',
}

type Portee = 'protegees' | 'toutes'

export function VueBoucliers() {
  const maintenant = useHorloge()
  const flux = useJoueurs()
  const [portee, setPortee] = useState<Portee>('protegees')
  const [alliance, setAlliance] = useState('')
  /**
   * LE SENS DU TRI PAR HEURE DE CHUTE.
   *
   * Croissant par défaut : les premiers tombent les premiers, c'est la question qu'on pose
   * à cet écran. Décroissant répond à l'autre, plus rare mais réelle : « qui est tranquille
   * le plus longtemps ? ». Les heures inconnues restent en bas DANS LES DEUX SENS — elles
   * ne sont ni plus tôt ni plus tard, elles sont hors du classement.
   */
  const [sensChute, setSensChute] = useState<Sens>('asc')

  // Le résultat de MA tâche prend la place de `players` tant qu'il est là — voir
  // `useResultatJoueurs` et le bandeau de provenance.
  const { lot, joueurs: resultat, ecartees } = useResultatJoueurs(VUE)
  const tous = resultat ?? flux.donnees
  const etatAffiche: Etat<Joueur[]> =
    resultat !== null ? { statut: 'pret', donnees: resultat, recuA: lot?.demandeA } : flux

  const royaumes = useMemo(
    () => [...new Set(tous.map((j) => j.server))].sort((a, b) => a - b),
    [tous],
  )

  const forge = requeteBoucliers({ royaumes, alliance, portee })
  useForgeFiltres(VUE, 'boucliers', forge)

  const lignes = useMemo(() => {
    const avecEtat = tous
      .map((j) => ({ j, etat: etatBouclier(j, maintenant) }))
      .filter(({ j }) => contient(j.tag, alliance))
    // « Protégées » garde aussi `inconnu` : un joueur marqué protégé dont on ignore
    // l'heure de chute EST une base protégée. L'écarter en ferait une base libre à
    // l'écran, ce qui est le contraire de ce que le relevé dit.
    const retenues =
      portee === 'toutes' ? avecEtat : avecEtat.filter(({ etat }) => etat !== 'tombe')
    const signe = sensChute === 'asc' ? 1 : -1
    return retenues.sort((a, b) => {
      // Les heures connues d'abord ; les inconnues en bas — elles ne sont ni plus tôt ni
      // plus tard, elles sont hors du classement, et le sens du tri n'y change rien.
      if (a.j.shield === null && b.j.shield === null) return a.j.name.localeCompare(b.j.name, 'fr')
      if (a.j.shield === null) return 1
      if (b.j.shield === null) return -1
      return signe * (a.j.shield - b.j.shield)
    })
  }, [tous, portee, alliance, sensChute, maintenant])

  const imminents = lignes.filter(({ etat }) => etat === 'imminent').length

  return (
    <>
      <EnteteVue
        titre="Boucliers"
        quoi="Les bases protégées, les premières à tomber en tête. L’heure de chute est absolue — c’est elle qui est durable ; le temps restant est à côté, et la date apparaît au-delà de 24 h."
      />

      <div className="barre-filtres">
        <div className="segments" role="group" aria-label="Portée">
          <button
            type="button"
            className="segment"
            aria-pressed={portee === 'protegees'}
            onClick={() => setPortee('protegees')}
          >
            Encore protégées
          </button>
          <button
            type="button"
            className="segment"
            aria-pressed={portee === 'toutes'}
            onClick={() => setPortee('toutes')}
          >
            Toutes les bases
          </button>
        </div>
        <div className="champ">
          <label htmlFor="b-all">Alliance</label>
          <input
            id="b-all"
            value={alliance}
            onChange={(e) => setAlliance(e.target.value)}
            placeholder="tag, sous-chaîne"
          />
        </div>
        <div className="pousse">
          {/*
            `/search` SANS `shield=` : cet écran TRIE un relevé, il ne demande pas au moteur
            de filtrer. Ajouter `shield=N` à la tâche changerait la commande demandée pour un
            geste d'affichage, et le relevé rendu ne serait plus celui qu'on croit lire.
          */}
          <LanceurTache vue={VUE} verbe="search" forge={forge} libelle="Relever les boucliers" />
          <BoutonCopier
            quoi="bouclier"
            entetes={['uid', 'nom', 'tag', 'royaume', 'x', 'y', 'niveau', 'puissance', 'etat', 'chute_epoch_s', 'chute_iso']}
            lignes={lignes.map(({ j, etat }) => [
              j.uid,
              j.name,
              j.tag,
              j.server,
              j.x,
              j.y,
              j.level,
              j.power,
              LIBELLE_BOUCLIER[etat],
              j.shield,
              j.shield === null ? null : new Date(j.shield * 1000).toISOString(),
            ])}
          />
        </div>
      </div>

      <SuiviFile vue={VUE} />

      <Flux etat={etatAffiche} quoi="Lecture des boucliers...">
        {(tousJoueurs) => {
          if (tousJoueurs.length === 0) {
            return resultat !== null ? (
              <Vide
                ton="ambre"
                titre="Le relevé n’a rien rapporté"
                quoi={
                  'La tâche a abouti et son résultat est vide : le royaume scanné n’a rendu ' +
                  'aucune base pour ces paramètres.\nCe n’est pas un échec.'
                }
              />
            ) : (
              <Vide
                titre="Aucune base relevée"
                quoi={
                  'La collection `players` est vide : aucun scan n’a encore abouti.\n' +
                  'Les boucliers se lisent dans les relevés de joueurs, il n’y a pas de collection dédiée.'
                }
              />
            )
          }
          if (lignes.length === 0) {
            return (
              <Vide
                ton="ambre"
                titre={portee === 'protegees' ? 'Aucune base protégée' : 'Aucune base ne correspond'}
                quoi={
                  portee === 'protegees'
                    ? `Sur ${nombre(tousJoueurs.length)} base(s) relevée(s), aucune n’est encore sous bouclier.\nBascule sur « Toutes les bases » pour voir celles qui sont tombées.`
                    : `Le relevé compte ${nombre(tousJoueurs.length)} base(s), mais aucune ne passe le filtre d’alliance.`
                }
              />
            )
          }
          return (
            <>
              {resultat !== null && lot && (
                <BandeauProvenance
                  lot={lot}
                  vue={VUE}
                  lignes={resultat.length}
                  ecartees={ecartees}
                  maintenant={maintenant}
                />
              )}
              <div className="cadre-tableau">
                <table className="donnees">
                  <thead>
                    <tr>
                      <th>Joueur</th>
                      <th>Alliance</th>
                      <th className="num">Royaume</th>
                      <th className="num">Position</th>
                      <th className="num">QG</th>
                      <th className="num">Puissance</th>
                      <th>État</th>
                      <th
                        className="triable num"
                        onClick={() => setSensChute(sensChute === 'asc' ? 'desc' : 'asc')}
                        aria-sort={sensChute === 'asc' ? 'ascending' : 'descending'}
                        title="Trier par heure de chute"
                      >
                        Chute
                        <span className="fleche">{sensChute === 'asc' ? '▲' : '▼'}</span>
                      </th>
                      <th className="num">Restant</th>
                      <th>Relevé</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map(({ j, etat }) => {
                      const reste = j.shield === null ? null : j.shield * 1000 - maintenant
                      return (
                        <tr key={j.uid}>
                          <td>
                            <span className="nom">{j.name}</span>
                          </td>
                          <td className="secondaire">
                            {j.tag ?? <span className="tertiaire">sans alliance</span>}
                          </td>
                          <td className="num">{j.server}</td>
                          <td className="num">{position(j.x, j.y)}</td>
                          <td className="num">{j.level ?? '—'}</td>
                          <td className="num" style={j.power === null ? { color: 'var(--off)' } : undefined}>
                            {puissance(j.power)}
                          </td>
                          <td>
                            <Pilule ton={TON[etat]}>{LIBELLE_BOUCLIER[etat]}</Pilule>
                          </td>
                          <td className="num">
                            {j.shield === null ? (
                              <span className="tertiaire">inconnue</span>
                            ) : (
                              heureChute(j.shield, maintenant)
                            )}
                          </td>
                          <td
                            className="num"
                            style={{
                              color:
                                reste === null
                                  ? 'var(--off)'
                                  : reste <= 0
                                    ? 'var(--err)'
                                    : reste <= 3_600_000
                                      ? 'var(--warn)'
                                      : 'var(--txt)',
                            }}
                          >
                            {reste === null ? '—' : reste <= 0 ? `tombé ${duree(-reste)}` : duree(reste)}
                          </td>
                          <td className="secondaire">{age(j.updatedAt, maintenant)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="pied-liste">
                <span>
                  {nombre(lignes.length)} base(s) affichée(s) sur {nombre(tousJoueurs.length)} relevée(s)
                </span>
                {imminents > 0 && (
                  <span style={{ color: 'var(--warn)' }}>
                    {nombre(imminents)} bouclier(s) tombent dans l’heure.
                  </span>
                )}
              </div>
            </>
          )
        }}
      </Flux>
    </>
  )
}
