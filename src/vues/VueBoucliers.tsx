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
 * ── LES FILTRES SONT CEUX DE « JOUEURS », ET C'EST VOULU (CANA-67) ──────────────────
 *
 * Serveur, alliance, joueur, bouclier, « tombe dans », QG mini : le même patron sur les
 * quatre écrans de recherche, donc la même forge (`requeteRecherche`). « Encore protégées
 * / Toutes les bases » a disparu : c'était un troisième vocabulaire pour dire ce que le
 * segment **Bouclier** dit déjà, et deux mots pour un même geste obligent à apprendre
 * deux outils.
 *
 * ⚠️ « AVEC » N'EST PAS « PAS SANS », et la règle est celle de toute la console : une base
 * dont on ignore tout (`shielded: null`) n'est ni l'une ni l'autre, et les deux filtres
 * l'écartent. Elle reste visible sur « Tous », où son état s'écrit « inconnu ». Deux
 * définitions de « protégée » selon l'écran feraient apparaître des cibles qui n'en sont pas.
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
import { useBilanLot, useResultatJoueurs } from '../moteur/file'
import { requeteRecherche } from '../moteur/requetes'
import type { FiltreBouclier } from '../moteur/requetes'
import { royaumesDeTags } from '../moteur/royaumes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { BoutonCopier, TeteTableau } from '../ui/BoutonCopier'
import { BoutonPartageBeta } from '../ui/BoutonsLigne'
import { EnteteVue, Flux, Pilule, Vide } from '../ui/Briques'
import { ChampServeurs } from '../ui/ChampServeurs'
import type { Ton } from '../ui/Briques'
import { CaseForcer, LanceurTache } from '../ui/LanceurTache'
import { BandeauProvenance, EchecDeLot, SuiviFile } from '../ui/SuiviFile'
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

export function VueBoucliers() {
  const maintenant = useHorloge()
  const flux = useJoueurs()
  const [serveurs, setServeurs] = useState<string[]>([])
  const [alliance, setAlliance] = useState('')
  const [nom, setNom] = useState('')
  const [bouclier, setBouclier] = useState<FiltreBouclier>('avec')
  const [heuresMax, setHeuresMax] = useState('')
  const [niveauMin, setNiveauMin] = useState('')
  const [force, setForce] = useState(false)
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
  const bilan = useBilanLot(VUE)
  const tous = resultat ?? flux.donnees
  const etatAffiche: Etat<Joueur[]> =
    resultat !== null ? { statut: 'pret', donnees: resultat, recuA: lot?.demandeA } : flux

  const forge = requeteRecherche({
    royaumes: royaumesDeTags(serveurs),
    nom,
    alliance,
    bouclier,
    heuresMax,
    niveauMin,
    force,
  })
  useForgeFiltres(VUE, 'boucliers', forge)

  const lignes = useMemo(() => {
    const seuilH = Number(heuresMax)
    const niveau = Number(niveauMin)
    const retenues = tous
      .map((j) => ({ j, etat: etatBouclier(j, maintenant) }))
      .filter(({ j, etat }) => {
        if (!contient(j.tag, alliance)) return false
        if (!contient(j.name, nom)) return false
        if (niveauMin && (j.level ?? 0) < niveau) return false
        if (bouclier === 'sans' && etat !== 'tombe') return false
        if (bouclier === 'avec' && etat !== 'protege' && etat !== 'imminent') return false
        // `shield=N` côté moteur : au plus N heures de bouclier restant. À l'écran, même
        // règle, sur les seules bases dont l'heure de chute est connue.
        if (heuresMax && bouclier !== 'sans') {
          if (j.shield === null) return false
          if ((j.shield * 1000 - maintenant) / 3_600_000 > seuilH) return false
        }
        return true
      })
    const signe = sensChute === 'asc' ? 1 : -1
    return retenues.sort((a, b) => {
      // Les heures connues d'abord ; les inconnues en bas — elles ne sont ni plus tôt ni
      // plus tard, elles sont hors du classement, et le sens du tri n'y change rien.
      if (a.j.shield === null && b.j.shield === null) return a.j.name.localeCompare(b.j.name, 'fr')
      if (a.j.shield === null) return 1
      if (b.j.shield === null) return -1
      return signe * (a.j.shield - b.j.shield)
    })
  }, [tous, alliance, nom, bouclier, heuresMax, niveauMin, sensChute, maintenant])

  const imminents = lignes.filter(({ etat }) => etat === 'imminent').length

  return (
    <>
      <EnteteVue
        titre="Boucliers"
        quoi="Les bases protégées, les premières à tomber en tête. L’heure de chute est absolue — c’est elle qui est durable ; le temps restant est à côté, et la date apparaît au-delà de 24 h."
      />

      <div className="barre-filtres">
        <ChampServeurs id="b-srv" tags={serveurs} onChange={setServeurs} />
        <div className="champ">
          <label htmlFor="b-all">Alliance</label>
          <input
            id="b-all"
            value={alliance}
            onChange={(e) => setAlliance(e.target.value)}
            placeholder="tag, sous-chaîne"
          />
        </div>
        <div className="champ">
          <label htmlFor="b-nom">Joueur</label>
          <input
            id="b-nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="sous-chaîne du nom"
          />
        </div>
        <div className="champ">
          <label>Bouclier</label>
          <div className="segments" role="group" aria-label="Bouclier">
            {(['tous', 'avec', 'sans'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className="segment"
                aria-pressed={bouclier === v}
                onClick={() => setBouclier(v)}
              >
                {v === 'tous' ? 'Tous' : v === 'avec' ? 'Avec' : 'Sans'}
              </button>
            ))}
          </div>
        </div>
        <div className="champ">
          <label htmlFor="b-h">Tombe dans ≤</label>
          <input
            id="b-h"
            inputMode="numeric"
            style={{ width: 88, minWidth: 0 }}
            // `shield=N` n'a pas de sens avec « Sans bouclier » : celui-ci EST `shield=0`.
            disabled={bouclier === 'sans'}
            value={bouclier === 'sans' ? '' : heuresMax}
            onChange={(e) => setHeuresMax(e.target.value.replace(/\D/g, ''))}
            placeholder="h"
          />
        </div>
        <div className="champ">
          <label htmlFor="b-lvl">QG mini</label>
          <input
            id="b-lvl"
            inputMode="numeric"
            style={{ width: 88, minWidth: 0 }}
            value={niveauMin}
            onChange={(e) => setNiveauMin(e.target.value.replace(/\D/g, ''))}
            placeholder="niveau"
          />
        </div>
        <div className="pousse actions-recherche">
          <LanceurTache vue={VUE} verbe="search" forge={forge} libelle="Relever les boucliers" icone="loupe" />
          <CaseForcer force={force} onChange={setForce} />
        </div>
      </div>

      <SuiviFile vue={VUE} />

      {bilan?.rienScanne ? (
        // L'ÉCHEC PREND LA PLACE DU FLUX (CANA-71) : un relevé raté ne doit pas repeindre
        // `players` sans le dire — les heures de chute affichées dateraient d'un autre scan.
        <EchecDeLot bilan={bilan} quoi="Le relevé des boucliers" />
      ) : (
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
                titre={bouclier === 'avec' ? 'Aucune base protégée' : 'Aucune base ne correspond'}
                quoi={
                  bouclier === 'avec'
                    ? `Sur ${nombre(tousJoueurs.length)} base(s) relevée(s), aucune n’est encore sous bouclier pour ces filtres.\nBascule sur « Tous » pour voir aussi celles qui sont tombées et celles dont l’état est inconnu.`
                    : `Le relevé compte ${nombre(tousJoueurs.length)} base(s), mais aucune ne passe les filtres posés.`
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
              <TeteTableau
                compte={`${nombre(lignes.length)} base(s) affichée(s) sur ${nombre(tousJoueurs.length)} relevée(s)`}
              >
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
              </TeteTableau>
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
                      <th>Actions</th>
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
                          <td className="secondaire">{j.tag ?? <span className="tertiaire">—</span>}</td>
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
                          <td>
                            <BoutonPartageBeta quoi="ce bouclier" />
                          </td>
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
      ) /* fin du branchement CANA-71 : l'echec OU le flux, jamais les deux */}
    </>
  )
}
