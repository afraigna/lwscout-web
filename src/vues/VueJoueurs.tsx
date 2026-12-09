/**
 * VUE 2 — JOUEURS / RECHERCHE. Le tableau des joueurs scannés.
 *
 * C'est l'écran qui porte la raison d'être de la déclinaison web : **la densité, le tri
 * et l'export**. Une personne par ligne, jamais de regroupement à déplier — règle héritée
 * du connecteur PC, déjà validée par l'usage.
 *
 * ⚠️ LA PUISSANCE NON MESURÉE S'ÉCRIT « — », JAMAIS « 0 ».
 * `q_hunt` ne renvoie pas de puissance (SCHEMA.md §4). Afficher 0 ferait du joueur le
 * plus faible du royaume quelqu'un qu'on n'a simplement jamais mesuré, et le tri le
 * rangerait au mauvais bout. Le pied de liste compte d'ailleurs ces lignes à voix haute.
 */

import { useMemo, useState } from 'react'
import { age, etatBouclier, heureChute, nombre, position, puissance } from '../data/format'
import { useHorloge, useJoueurs } from '../data/hooks'
import type { Joueur } from '../data'
import { BoutonCopier } from '../ui/BoutonCopier'
import { EnteteVue, Flux, Vide } from '../ui/Briques'
import { contient, trie, useTri } from '../ui/tableau'

type Col = 'name' | 'tag' | 'server' | 'pos' | 'level' | 'power' | 'shield' | 'updatedAt'

const DESC_PAR_DEFAUT: readonly Col[] = ['level', 'power', 'updatedAt']

export function VueJoueurs() {
  const maintenant = useHorloge()
  const flux = useJoueurs()
  const tri = useTri<Col>('power', DESC_PAR_DEFAUT)
  const [nom, setNom] = useState('')
  const [alliance, setAlliance] = useState('')
  const [royaume, setRoyaume] = useState('')

  const tous = flux.donnees
  const royaumes = useMemo(
    () => [...new Set(tous.map((j) => j.server))].sort((a, b) => a - b),
    [tous],
  )

  const retenus = useMemo(() => {
    const filtres = tous.filter(
      (j) =>
        contient(j.name, nom) &&
        // Le filtre d'alliance accepte le TAG parce que c'est ce qu'un humain tape. Il
        // reste un filtre d'affichage : rien dans la console ne ROUTE sur un tag.
        contient(j.tag, alliance) &&
        (royaume === '' || String(j.server) === royaume),
    )
    const cle = (j: Joueur): string | number | null => {
      switch (tri.colonne) {
        case 'name':
          return j.name
        case 'tag':
          return j.tag
        case 'server':
          return j.server
        case 'pos':
          return j.x * 10000 + j.y
        case 'level':
          return j.level
        case 'power':
          return j.power
        case 'shield':
          return j.shield
        case 'updatedAt':
          return j.updatedAt
      }
    }
    return trie(filtres, cle, tri.sens)
  }, [tous, nom, alliance, royaume, tri.colonne, tri.sens])

  const sansPuissance = retenus.filter((j) => j.power === null).length
  const filtre = Boolean(nom || alliance || royaume)

  const Th = ({ c, children, num }: { c: Col; children: string; num?: boolean }) => (
    <th
      className={`triable${num ? ' num' : ''}`}
      onClick={() => tri.bascule(c)}
      aria-sort={tri.colonne === c ? (tri.sens === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {children}
      <span className="fleche">{tri.fleche(c)}</span>
    </th>
  )

  return (
    <>
      <EnteteVue
        titre="Joueurs"
        quoi="La collection `players` : l’état courant le plus frais de chaque joueur vu, un par ligne. Les colonnes chiffrées se trient d’un clic ; « Copier » emporte exactement ce qui est à l’écran."
      />

      <div className="barre-filtres">
        <div className="champ">
          <label htmlFor="f-nom">Joueur</label>
          <input
            id="f-nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="sous-chaîne du nom"
          />
        </div>
        <div className="champ">
          <label htmlFor="f-all">Alliance</label>
          <input
            id="f-all"
            value={alliance}
            onChange={(e) => setAlliance(e.target.value)}
            placeholder="tag, sous-chaîne"
          />
        </div>
        <div className="champ">
          <label htmlFor="f-roy">Royaume</label>
          <select id="f-roy" value={royaume} onChange={(e) => setRoyaume(e.target.value)}>
            <option value="">tous</option>
            {royaumes.map((s) => (
              <option key={s} value={String(s)}>
                {s}
              </option>
            ))}
          </select>
        </div>
        {filtre && (
          <button
            type="button"
            className="bouton"
            onClick={() => {
              setNom('')
              setAlliance('')
              setRoyaume('')
            }}
          >
            Tout afficher
          </button>
        )}
        <div className="pousse">
          <BoutonCopier
            quoi="joueur"
            entetes={['uid', 'nom', 'tag', 'royaume', 'x', 'y', 'niveau', 'puissance', 'bouclier_epoch_s', 'vu_a_iso', 'vu_par']}
            lignes={retenus.map((j) => [
              j.uid,
              j.name,
              j.tag,
              j.server,
              j.x,
              j.y,
              j.level,
              j.power, // brut : un tableur doit pouvoir sommer
              j.shield,
              new Date(j.updatedAt).toISOString(),
              j.seenBy,
            ])}
          />
        </div>
      </div>

      <Flux etat={flux} quoi="Lecture des joueurs...">
        {(tousJoueurs) => {
          if (tousJoueurs.length === 0) {
            return (
              <Vide
                titre="Aucun joueur relevé"
                quoi={
                  'La collection `players` est vide : aucun scan n’a encore abouti.\n' +
                  'Lance une tâche `search` ou `hunt` depuis le connecteur — la console lit, elle ne commande pas.'
                }
              />
            )
          }
          if (retenus.length === 0) {
            // LE FILTRE A TOUT ÉCARTÉ, et c'est une situation différente d'un relevé vide :
            // les données sont là, c'est la recherche qui ne trouve rien. Le dire évite de
            // croire à un chargement raté.
            return (
              <Vide
                ton="ambre"
                titre="Aucun joueur ne correspond"
                quoi={`Le relevé compte ${nombre(tousJoueurs.length)} joueur(s), mais aucun ne passe le filtre.\nEfface les champs ci-dessus pour les revoir tous.`}
              />
            )
          }
          return (
            <>
              <div className="cadre-tableau">
                <table className="donnees">
                  <thead>
                    <tr>
                      <Th c="name">Joueur</Th>
                      <Th c="tag">Alliance</Th>
                      <Th c="server" num>
                        Royaume
                      </Th>
                      <Th c="pos" num>
                        Position
                      </Th>
                      <Th c="level" num>
                        QG
                      </Th>
                      <Th c="power" num>
                        Puissance
                      </Th>
                      <Th c="shield">Bouclier</Th>
                      <Th c="updatedAt">Relevé</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {retenus.map((j) => {
                      const etat = etatBouclier(j, maintenant)
                      return (
                        <tr key={j.uid}>
                          <td>
                            <span className="nom">{j.name}</span>
                            {j.country && <span className="tag"> · {j.country}</span>}
                          </td>
                          <td className="secondaire">
                            {j.tag ?? <span className="tertiaire">sans alliance</span>}
                          </td>
                          <td className="num">{j.server}</td>
                          <td className="num">{position(j.x, j.y)}</td>
                          <td className="num">{j.level ?? '—'}</td>
                          <td
                            className="num"
                            title={j.power === null ? 'Puissance non mesurée — `hunt` n’en renvoie pas' : nombre(j.power)}
                            style={j.power === null ? { color: 'var(--off)' } : undefined}
                          >
                            {puissance(j.power)}
                          </td>
                          <td
                            className="secondaire"
                            style={{
                              color:
                                etat === 'protege'
                                  ? 'var(--protege)'
                                  : etat === 'imminent'
                                    ? 'var(--imminent)'
                                    : etat === 'tombe'
                                      ? 'var(--tombe)'
                                      : 'var(--inconnu)',
                            }}
                          >
                            {j.shield !== null
                              ? heureChute(j.shield, maintenant)
                              : etat === 'tombe'
                                ? 'sans bouclier'
                                : 'heure inconnue'}
                          </td>
                          <td className="secondaire">
                            {age(j.updatedAt, maintenant)}
                            <span className="tertiaire"> · {j.seenBy}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="pied-liste">
                <span className={filtre ? 'filtre-actif' : undefined}>
                  {filtre
                    ? `Filtre actif · ${nombre(retenus.length)} joueur(s) sur ${nombre(tousJoueurs.length)}`
                    : `${nombre(retenus.length)} joueur(s)`}
                </span>
                {sansPuissance > 0 && (
                  <span>
                    {nombre(sansPuissance)} ligne(s) sans puissance mesurée — `hunt` n’en renvoie pas.
                    « — » n’est pas zéro.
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
