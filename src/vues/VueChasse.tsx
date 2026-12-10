/**
 * VUE 5 — CHASSE. Les QG strictement sans bouclier, et le garde-fou qui va avec.
 *
 * ── CE QU'EST UNE CHASSE, ET CE QU'ELLE N'EST PAS ───────────────────────────────────
 *
 * `/hunt` rend les QG **strictement sans bouclier** — bouclier absent, ou déjà tombé. Une
 * base « protégée, heure inconnue » n'en fait PAS partie : on ne sait pas si elle est
 * ouverte, et une cible incertaine en chasse, c'est une marche perdue. L'écran applique la
 * même règle que `etatBouclier` : seul l'état `tombe` entre ici.
 *
 * ── LE GARDE-FOU CANA-33 VIT À L'ÉCRAN ──────────────────────────────────────────────
 *
 * Sans ALLIANCE ni JOUEUR, rien ne se forge et rien ne s'affiche — exactement l'arbitrage
 * du 2026-11-19 côté APK (« ni l'un ni l'autre : rien ne part, message affiché »). Le
 * moteur, lui, rendrait tout le royaume : c'est son contrat et il ne change pas. Afficher
 * quand même la liste complète ici reviendrait à enseigner un geste que l'APK refuse.
 *
 * ── PAS DE NIVEAU MINI, ET C'EST UN ARBITRAGE ───────────────────────────────────────
 *
 * Il a été RETIRÉ de l'écran de chasse côté APK (« on cherche une alliance ou un joueur,
 * le niveau n'y change rien ») et `/hunt` ne porte de toute façon pas de `lvl`. Ne pas le
 * réintroduire ici sous prétexte que le tableau sait trier dessus.
 */

import { useMemo, useState } from 'react'
import { age, etatBouclier, nombre, position, puissance } from '../data/format'
import { useBots, useHorloge, useJoueurs } from '../data/hooks'
import type { Etat, Joueur } from '../data'
import { useResultatJoueurs } from '../moteur/file'
import { requeteChasse } from '../moteur/requetes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { BoutonCopier } from '../ui/BoutonCopier'
import { EnteteVue, Flux, Vide } from '../ui/Briques'
import { LanceurTache } from '../ui/LanceurTache'
import { BandeauProvenance, SuiviFile } from '../ui/SuiviFile'
import { contient, trie, useTri } from '../ui/tableau'
import { choisisExpediteur } from '../ui/DialoguePartage'

/** Le nom de cette vue, tel que le journal et le suivi de file la nomment. */
const VUE = 'Chasse'

type Col = 'name' | 'tag' | 'server' | 'pos' | 'level' | 'power' | 'updatedAt'
const DESC_PAR_DEFAUT: readonly Col[] = ['level', 'power', 'updatedAt']

export function VueChasse() {
  const maintenant = useHorloge()
  const flux = useJoueurs()
  const bots = useBots()
  const tri = useTri<Col>('level', DESC_PAR_DEFAUT)
  const [alliance, setAlliance] = useState('')
  const [joueur, setJoueur] = useState('')
  const [max, setMax] = useState('')
  const [royaumesExclus, setRoyaumesExclus] = useState<number[]>([])

  /*
    LE RÉSULTAT D'UNE CHASSE SE PEINT DANS CE TABLEAU, et c'est là que le choix de
    `resultat.ts` prend tout son sens : `q_hunt` écarte toute base dont le bouclier est
    encore actif, donc une ligne de résultat EST un constat « sans bouclier ». Sans cette
    traduction, le filtre `etatBouclier === 'tombe'` ci-dessous n'en retiendrait aucune.
  */
  const { lot, joueurs: resultat, ecartees } = useResultatJoueurs(VUE)
  const tous = resultat ?? flux.donnees
  const etatAffiche: Etat<Joueur[]> =
    resultat !== null ? { statut: 'pret', donnees: resultat, recuA: lot?.demandeA } : flux

  const royaumes = useMemo(
    () => [...new Set(tous.map((j) => j.server))].sort((a, b) => a - b),
    [tous],
  )
  const royaumesRetenus = royaumes.filter((r) => !royaumesExclus.includes(r))

  const forge = requeteChasse({ royaumes: royaumesRetenus, alliance, joueur, max })
  useForgeFiltres(VUE, 'chasse', forge)

  const filtreVide = !alliance.trim() && !joueur.trim()

  const cibles = useMemo(() => {
    if (filtreVide) return []
    const sansBouclier = tous.filter(
      (j) =>
        royaumesRetenus.includes(j.server) &&
        // STRICTEMENT sans bouclier : `tombe`, et pas `inconnu`.
        etatBouclier(j, maintenant) === 'tombe' &&
        contient(j.tag, alliance) &&
        contient(j.name, joueur),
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
        case 'updatedAt':
          return j.updatedAt
      }
    }
    return trie(sansBouclier, cle, tri.sens)
  }, [tous, alliance, joueur, filtreVide, maintenant, royaumesExclus, tri.colonne, tri.sens])

  const plafond = Number(max) || 0
  const expediteurs = royaumesRetenus
    .map((r) => choisisExpediteur(bots.donnees, r, maintenant))
    .filter((b): b is NonNullable<typeof b> => b !== null)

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
        titre="Chasse"
        quoi="Les QG strictement sans bouclier — bouclier absent ou déjà tombé. Il faut une alliance OU un joueur pour que quoi que ce soit se forge : c’est le garde-fou CANA-33, et il vit à l’écran, pas dans le moteur."
      />

      <div className="barre-filtres">
        <div className="champ">
          <label htmlFor="c-all">Alliance</label>
          <input
            id="c-all"
            value={alliance}
            onChange={(e) => setAlliance(e.target.value)}
            placeholder="tag — exact, sinon sous-chaîne"
          />
        </div>
        <div className="champ">
          <label htmlFor="c-joueur">Joueur</label>
          <input
            id="c-joueur"
            value={joueur}
            onChange={(e) => setJoueur(e.target.value)}
            placeholder="sous-chaîne du nom"
          />
        </div>
        <div className="champ">
          <label htmlFor="c-max">Nombre max</label>
          <input
            id="c-max"
            inputMode="numeric"
            style={{ width: 96, minWidth: 0 }}
            value={max}
            onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))}
            placeholder="0 = tous"
          />
        </div>
        <div className="champ">
          <label>Royaumes</label>
          <div className="segments" role="group" aria-label="Royaumes chassés">
            {royaumes.map((r) => (
              <button
                key={r}
                type="button"
                className="segment"
                aria-pressed={!royaumesExclus.includes(r)}
                onClick={() =>
                  setRoyaumesExclus((x) =>
                    x.includes(r) ? x.filter((v) => v !== r) : [...x, r],
                  )
                }
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <div className="pousse">
          {/*
            LE GARDE-FOU CANA-33 TIENT JUSQU'ICI. Le bouton reste cliquable — un bouton grisé
            prévient sans expliquer — mais `requeteChasse` rend un REFUS sans alliance ni
            joueur, et le récapitulatif l'affiche au lieu d'un document. Rien n'entre dans la
            file, et le motif est écrit.
          */}
          <LanceurTache vue={VUE} verbe="hunt" forge={forge} libelle="Lancer la chasse" />
          <BoutonCopier
            quoi="cible"
            entetes={['uid', 'nom', 'tag', 'royaume', 'x', 'y', 'niveau', 'puissance', 'vu_a_iso']}
            lignes={cibles.map((j) => [
              j.uid,
              j.name,
              j.tag,
              j.server,
              j.x,
              j.y,
              j.level,
              j.power,
              new Date(j.updatedAt).toISOString(),
            ])}
          />
        </div>
      </div>

      {filtreVide && (
        <div className="avertissement ambre">
          <strong>Rien ne se forge.</strong> Il faut renseigner une ALLIANCE ou un JOUEUR —
          au moins l’un des deux (garde-fou CANA-33, arbitrage du 2026-11-19). Sans filtre,
          `/hunt` rendrait tout le royaume, et ce n’est pas une chasse : c’est un
          recensement. Pour voir le relevé entier, l’écran « Joueurs » est là pour ça.
        </div>
      )}

      <SuiviFile vue={VUE} />

      <Flux etat={etatAffiche} quoi="Lecture des bases sans bouclier...">
        {(tousJoueurs) => {
          if (filtreVide) return null
          if (tousJoueurs.length === 0) {
            return resultat !== null ? (
              <Vide
                ton="ambre"
                titre="La chasse n’a rien rapporté"
                quoi={
                  'La tâche a abouti et son résultat est vide : aucune base sans bouclier ne ' +
                  'correspond aux filtres envoyés au daemon.\nCe n’est pas un échec — c’est une réponse.'
                }
              />
            ) : (
              <Vide
                titre="Aucune base relevée"
                quoi={
                  'La collection `players` est vide : aucun scan n’a encore abouti.\n' +
                  'Lance une chasse avec le bouton ci-dessus — en Live, elle entre dans la file et ' +
                  'un bot ira scanner les royaumes.'
                }
              />
            )
          }
          if (cibles.length === 0) {
            return (
              <Vide
                ton="ambre"
                titre="Aucune cible chassable"
                quoi={
                  `Le relevé compte ${nombre(tousJoueurs.length)} base(s), mais aucune ne cumule ` +
                  '« strictement sans bouclier » et les filtres posés.\n' +
                  'Rappel : une base « protégée, heure inconnue » n’est pas chassable — on ne sait pas si elle est ouverte.'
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
                      <Th c="updatedAt">Relevé</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {cibles.map((j, i) => (
                      <tr
                        key={j.uid}
                        // AU-DELÀ DU PLAFOND, LA LIGNE S'ESTOMPE au lieu de disparaître :
                        // `max=` ne retire pas des cibles de la carte, il limite ce qui
                        // partirait. Les cacher ferait croire qu'elles n'existent pas.
                        style={plafond > 0 && i >= plafond ? { opacity: 0.4 } : undefined}
                      >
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
                          style={j.power === null ? { color: 'var(--off)' } : undefined}
                        >
                          {puissance(j.power)}
                        </td>
                        <td className="secondaire">{age(j.updatedAt, maintenant)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pied-liste">
                <span className="filtre-actif">
                  {nombre(cibles.length)} cible(s) sans bouclier sur{' '}
                  {nombre(tousJoueurs.length)} base(s) relevée(s)
                </span>
                {plafond > 0 && cibles.length > plafond && (
                  <span style={{ color: 'var(--warn)' }}>
                    Plafond `max={plafond}` : {nombre(cibles.length - plafond)} ligne(s)
                    estompée(s) — elles resteraient affichées, elles ne partiraient pas.
                  </span>
                )}
                <span>
                  {/* `/hunt` NE CHARGE PAS LA PUISSANCE. Les valeurs visibles viennent d'un
                      `search` antérieur, conservé dans `players`. Le taire laisserait croire
                      que la chasse les mesure — et la facture serait fausse. */}
                  La puissance affichée vient d’un `search` antérieur : `/hunt` n’en charge
                  aucune (`al.rank` y est cassé).
                </span>
                <span>
                  Expéditeur possible :{' '}
                  {expediteurs.length === 0 ? (
                    <span style={{ color: 'var(--err)' }}>aucun bot vivant sur ces royaumes</span>
                  ) : (
                    expediteurs.map((b) => `${b.name} (${b.server})`).join(', ')
                  )}
                </span>
              </div>
            </>
          )
        }}
      </Flux>
    </>
  )
}
