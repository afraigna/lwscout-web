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
 * ── LE GARDE-FOU CANA-33 VIT À L'ÉCRAN, ET IL N'A PAS BOUGÉ ─────────────────────────
 *
 * Sans ALLIANCE ni JOUEUR, rien ne se forge et rien ne s'affiche — exactement l'arbitrage
 * du 2026-11-19 côté APK (« ni l'un ni l'autre : rien ne part, message affiché »). Le
 * moteur, lui, rendrait tout le royaume : c'est son contrat et il ne change pas. Afficher
 * quand même la liste complète ici reviendrait à enseigner un geste que l'APK refuse.
 *
 * ── LECTURE ET STOP, PLUTÔT QU'UNE LOUPE (CANA-67) ──────────────────────────────────
 *
 * La chasse est le seul écran dont le geste a une DURÉE qu'on veut pouvoir interrompre :
 * elle vise plusieurs royaumes et met du temps à revenir. Le triangle vert la lance, le
 * carré rouge arrête le suivi, et chacun se grise quand il n'a rien à faire. ⚠️ « Stop »
 * arrête le SUIVI, pas la tâche : la console ne sait pas annuler ce qui est déjà posé dans
 * `tasks` — c'est écrit dans l'infobulle du bouton, pas sous-entendu.
 *
 * ── « QG MINI » EST REVENU, MAIS IL NE PART PAS DANS LA REQUÊTE ─────────────────────
 *
 * `/hunt` ne porte toujours pas de `lvl` : le filtre s'applique au relevé rendu, et le
 * journal l'écrit dans `horsContrat`. Le dire est tout l'intérêt ; le traduire en un
 * paramètre inventé serait le contraire.
 */

import { useMemo, useState } from 'react'
import { age, etatBouclier, nombre, position, puissance } from '../data/format'
import { useHorloge, useJoueurs } from '../data/hooks'
import type { Etat, Joueur } from '../data'
import { useBilanLot, useResultatJoueurs } from '../moteur/file'
import { requeteChasse } from '../moteur/requetes'
import { royaumesDeTags } from '../moteur/royaumes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { BoutonCopier, TeteTableau } from '../ui/BoutonCopier'
import { BoutonPartageBeta } from '../ui/BoutonsLigne'
import { EnteteVue, Flux, Vide } from '../ui/Briques'
import { ChampServeurs } from '../ui/ChampServeurs'
import { BoutonStop, CaseForcer, LanceurTache } from '../ui/LanceurTache'
import { BandeauProvenance, EchecDeLot, SuiviFile } from '../ui/SuiviFile'
import { contient, trie, useTri } from '../ui/tableau'

/** Le nom de cette vue, tel que le journal et le suivi de file la nomment. */
const VUE = 'Chasse'

type Col = 'name' | 'tag' | 'server' | 'pos' | 'level' | 'power' | 'updatedAt'
const DESC_PAR_DEFAUT: readonly Col[] = ['level', 'power', 'updatedAt']

export function VueChasse() {
  const maintenant = useHorloge()
  const flux = useJoueurs()
  const tri = useTri<Col>('level', DESC_PAR_DEFAUT)
  const [serveurs, setServeurs] = useState<string[]>([])
  const [alliance, setAlliance] = useState('')
  const [joueur, setJoueur] = useState('')
  const [niveauMin, setNiveauMin] = useState('')
  const [force, setForce] = useState(false)

  /*
    LE RÉSULTAT D'UNE CHASSE SE PEINT DANS CE TABLEAU, et c'est là que le choix de
    `resultat.ts` prend tout son sens : `q_hunt` écarte toute base dont le bouclier est
    encore actif, donc une ligne de résultat EST un constat « sans bouclier ». Sans cette
    traduction, le filtre `etatBouclier === 'tombe'` ci-dessous n'en retiendrait aucune.
  */
  const { lot, joueurs: resultat, ecartees } = useResultatJoueurs(VUE)
  const bilan = useBilanLot(VUE)
  const tous = resultat ?? flux.donnees
  const etatAffiche: Etat<Joueur[]> =
    resultat !== null ? { statut: 'pret', donnees: resultat, recuA: lot?.demandeA } : flux

  const royaumes = royaumesDeTags(serveurs)
  const forge = requeteChasse({ royaumes, alliance, joueur, niveauMin, force })
  useForgeFiltres(VUE, 'chasse', forge)

  const filtreVide = !alliance.trim() && !joueur.trim()

  const cibles = useMemo(() => {
    if (filtreVide) return []
    const niveau = Number(niveauMin)
    const sansBouclier = tous.filter(
      (j) =>
        // Aucun tag saisi = aucun royaume écarté : le champ Serveur CIBLE le scan, il ne
        // masque pas ce qui est déjà relevé.
        (royaumes.length === 0 || royaumes.includes(j.server)) &&
        // STRICTEMENT sans bouclier : `tombe`, et pas `inconnu`.
        etatBouclier(j, maintenant) === 'tombe' &&
        contient(j.tag, alliance) &&
        contient(j.name, joueur) &&
        (!niveauMin || (j.level ?? 0) >= niveau),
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
  }, [tous, alliance, joueur, niveauMin, filtreVide, maintenant, royaumes, tri.colonne, tri.sens])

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
        <ChampServeurs id="c-srv" tags={serveurs} onChange={setServeurs} />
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
          <label htmlFor="c-lvl">QG mini</label>
          <input
            id="c-lvl"
            inputMode="numeric"
            style={{ width: 88, minWidth: 0 }}
            value={niveauMin}
            onChange={(e) => setNiveauMin(e.target.value.replace(/\D/g, ''))}
            placeholder="niveau"
          />
        </div>
        <div className="pousse actions-recherche">
          {/*
            LE GARDE-FOU CANA-33 TIENT JUSQU'ICI. Le triangle reste cliquable — un bouton
            grisé prévient sans expliquer — mais `requeteChasse` rend un REFUS sans alliance
            ni joueur, et le récapitulatif l'affiche au lieu d'un document. Rien n'entre dans
            la file, et le motif est écrit.
          */}
          <LanceurTache vue={VUE} verbe="hunt" forge={forge} libelle="Lancer la chasse" icone="lecture" />
          <BoutonStop vue={VUE} />
          <CaseForcer force={force} onChange={setForce} />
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

      {bilan?.rienScanne ? (
        // L'ÉCHEC PREND LA PLACE DU FLUX (CANA-71). Sans ce branchement, la vue retombait
        // en silence sur `players` : on lisait un relevé d'avant la chasse — ou le blanc
        // « la base est branchée, aucune donnée » — comme si la chasse avait répondu.
        <EchecDeLot bilan={bilan} quoi="La chasse" />
      ) : (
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
                  'Lance une chasse avec le triangle vert — en Live, elle entre dans la file et ' +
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
              <TeteTableau
                compte={`${nombre(cibles.length)} cible(s) sans bouclier sur ${nombre(tousJoueurs.length)} base(s) relevée(s)`}
              >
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
              </TeteTableau>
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
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cibles.map((j) => (
                      <tr key={j.uid}>
                        <td>
                          <span className="nom">{j.name}</span>
                          {j.country && <span className="tag"> · {j.country}</span>}
                        </td>
                        <td className="secondaire">{j.tag ?? <span className="tertiaire">—</span>}</td>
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
                        <td>
                          <BoutonPartageBeta quoi="cette cible" />
                        </td>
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
                <span>
                  {/* `/hunt` NE CHARGE PAS LA PUISSANCE. Les valeurs visibles viennent d'un
                      `search` antérieur, conservé dans `players`. Le taire laisserait croire
                      que la chasse les mesure — et la facture serait fausse. */}
                  La puissance affichée vient d’un `search` antérieur : `/hunt` n’en charge
                  aucune (`al.rank` y est cassé).
                </span>
              </div>
            </>
          )
        }}
      </Flux>
      ) /* fin du branchement CANA-71 : l'echec OU le flux, jamais les deux */}
    </>
  )
}
