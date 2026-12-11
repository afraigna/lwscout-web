/**
 * VUE 2 — JOUEURS / RECHERCHE. Le tableau des joueurs scannés.
 *
 * C'est l'écran qui porte la raison d'être de la déclinaison web : **la densité, le tri
 * et l'export**. Une personne par ligne, jamais de regroupement à déplier — règle héritée
 * du connecteur PC, déjà validée par l'usage.
 *
 * ── AUCUN CHARGEMENT AUTOMATIQUE, DEPUIS LA V3 (CANA-67) ────────────────────────────
 *
 * L'écran n'affiche plus rien à l'ouverture. Ce n'était pas un confort : c'était une
 * ambiguïté. Un tableau rempli dès l'arrivée se lit « voilà le terrain », alors que
 * `players` est l'état courant upserté par TOUS les bots, à des heures quelconques — une
 * ligne peut dater d'hier. La console demandait donc à l'utilisateur de faire la part des
 * choses entre deux relevés qui se ressemblent.
 *
 * Maintenant, l'écran s'ouvre sur un blanc qui dit quoi faire — « Commencez par lancer une
 * recherche » — et ne peint quelque chose qu'APRÈS un geste.
 *
 * ── CE QU'IL PEINT ALORS DÉPEND DU MODE, ET LES DEUX SONT HONNÊTES ──────────────────
 *
 *   • **Live** — le résultat de MA tâche, et lui seul, avec son bandeau de provenance.
 *     Aucun abonnement à `players` n'est ouvert depuis cet écran : pas de geste, pas de
 *     lecture facturée.
 *   • **Démo** — rien n'est créé, donc il n'y a pas de résultat de tâche à peindre. Le
 *     geste simulé pose un marqueur (`marqueSimulation`), et l'écran montre alors les
 *     fixtures via `Tableau`. Sans ça, l'écran Joueurs du site PUBLIÉ — qui est en Démo —
 *     resterait blanc pour toujours, et la démonstration ne démontrerait plus rien.
 *
 * Le bandeau Démo de l'en-tête n'a jamais cessé de dire d'où viennent ces chiffres, et
 * le journal porte la ligne `[SIMULATION]` du geste.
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
import { useBilanLot, useResultatJoueurs, useSimulation } from '../moteur/file'
import type { Lot } from '../moteur/file'
import { requeteRecherche } from '../moteur/requetes'
import { royaumesDeTags } from '../moteur/royaumes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { BoutonCopier, TeteTableau } from '../ui/BoutonCopier'
import { BoutonPartageBeta, BoutonUid } from '../ui/BoutonsLigne'
import { Chargement, EnteteVue, Flux, Vide } from '../ui/Briques'
import { ChampServeurs } from '../ui/ChampServeurs'
import { IconeLoupe } from '../ui/Icones'
import { CaseForcer, LanceurTache } from '../ui/LanceurTache'
import { BandeauProvenance, EchecDeLot, SuiviFile } from '../ui/SuiviFile'
import { contient, trie, useTri } from '../ui/tableau'

/** Le nom de cette vue, tel que le journal et le suivi de file la nomment. */
const VUE = 'Joueurs'
/** Ce que l'écran peint SANS lot — nommé pour le bouton « Revenir à … ». */
const ACCUEIL = 'l’écran d’accueil'

type Col = 'name' | 'tag' | 'server' | 'pos' | 'level' | 'power' | 'shield' | 'updatedAt'

const DESC_PAR_DEFAUT: readonly Col[] = ['level', 'power', 'updatedAt']

/** Les filtres d'écran, passés tels quels au tableau — ils s'appliquent dans les deux modes. */
interface Filtres {
  royaumes: number[]
  nom: string
  alliance: string
  niveauMin: string
}

export function VueJoueurs() {
  const [serveurs, setServeurs] = useState<string[]>([])
  const [nom, setNom] = useState('')
  const [alliance, setAlliance] = useState('')
  const [niveauMin, setNiveauMin] = useState('')
  const [force, setForce] = useState(false)

  const { lot, joueurs: resultat, ecartees } = useResultatJoueurs(VUE)
  const bilan = useBilanLot(VUE)
  const simule = useSimulation(VUE)

  const royaumes = royaumesDeTags(serveurs)
  const filtres: Filtres = { royaumes, nom, alliance, niveauMin }

  // LA REQUÊTE QUE CES FILTRES FORGERAIENT, et son coût. Elle part au journal de bas de
  // page à chaque changement — c'est le miroir de `/search`, pas une invention web.
  const forge = requeteRecherche({
    royaumes,
    nom,
    alliance,
    bouclier: 'tous',
    heuresMax: '',
    niveauMin,
    force,
  })
  useForgeFiltres(VUE, 'recherche', forge)

  return (
    <>
      <EnteteVue
        titre="Joueurs"
        quoi="Le résultat de la recherche que tu lances, une personne par ligne. Les colonnes chiffrées se trient d’un clic ; « Copier » emporte exactement ce qui est à l’écran."
      />

      <div className="barre-filtres">
        <ChampServeurs id="f-srv" tags={serveurs} onChange={setServeurs} />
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
          <label htmlFor="f-nom">Joueur</label>
          <input
            id="f-nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="sous-chaîne du nom"
          />
        </div>
        <div className="champ">
          <label htmlFor="f-lvl">QG mini</label>
          <input
            id="f-lvl"
            inputMode="numeric"
            style={{ width: 88, minWidth: 0 }}
            value={niveauMin}
            onChange={(e) => setNiveauMin(e.target.value.replace(/\D/g, ''))}
            placeholder="niveau"
          />
        </div>
        <div className="pousse actions-recherche">
          {/*
            LE BOUTON QUI FAIT ENTRER LA RECHERCHE DANS LA FILE. Il forge exactement la
            requête que le journal affiche depuis la v2 — même appel, même coût.
          */}
          <LanceurTache vue={VUE} verbe="search" forge={forge} libelle="Lancer la recherche" icone="loupe" />
          <CaseForcer force={force} onChange={setForce} />
        </div>
      </div>

      <SuiviFile vue={VUE} sinon={ACCUEIL} />

      {resultat !== null ? (
        <Tableau
          joueurs={resultat}
          total={resultat.length}
          filtres={filtres}
          lot={lot}
          ecartees={ecartees}
        />
      ) : bilan?.rienScanne ? (
        // UN ÉCHEC N'EST NI UNE ATTENTE NI UN VIDE (CANA-71). Sans ce branchement, un lot
        // clos en échec gardait l'anneau de chargement et sa phrase « dans la file » — une
        // recherche morte qui se lisait comme une recherche en cours, indéfiniment.
        <EchecDeLot bilan={bilan} quoi="La recherche" sinon={ACCUEIL} />
      ) : lot !== null ? (
        <Chargement quoi="La recherche est dans la file — le suivi ci-dessus dit où elle en est..." />
      ) : simule !== null ? (
        // ⚠️ MONTÉ SEULEMENT APRÈS UN GESTE : c'est ce composant qui ouvre l'abonnement, et
        // il n'existe pas tant que personne n'a cliqué. « Aucun chargement auto » est tenu
        // par la structure du rendu, pas par une condition qu'on peut oublier.
        <TableauSimule filtres={filtres} />
      ) : (
        <Vide
          icone={<IconeLoupe taille={30} />}
          titre="Commencez par lancer une recherche"
          quoi={
            'Cet écran ne charge rien tout seul : il peint le résultat de LA recherche que tu ' +
            'lances, et pas l’état courant de `players`, qui mélange les relevés de tous les bots.\n' +
            'Pose un royaume, affine si tu veux, et clique sur la loupe.'
          }
        />
      )}
    </>
  )
}

/**
 * LE TABLEAU EN DÉMO — les fixtures, et seulement après un geste simulé.
 *
 * Il est séparé pour une raison mécanique : `useJoueurs()` ouvre l'abonnement AU MONTAGE.
 * Tant que ce composant n'est pas rendu, aucune lecture n'est demandée à la source — et
 * c'est exactement ce que « aucun chargement automatique » veut dire.
 */
function TableauSimule({ filtres }: { filtres: Filtres }) {
  const flux = useJoueurs()
  return (
    <Flux etat={flux} quoi="Lecture du relevé simulé...">
      {(tous) => <Tableau joueurs={tous} total={tous.length} filtres={filtres} lot={null} ecartees={0} />}
    </Flux>
  )
}

function Tableau({
  joueurs,
  total,
  filtres,
  lot,
  ecartees,
}: {
  joueurs: Joueur[]
  /** Ce que la recherche a rapporté AVANT les filtres d'écran — le pied de liste le dit. */
  total: number
  filtres: Filtres
  lot: Lot | null
  ecartees: number
}) {
  const maintenant = useHorloge()
  const tri = useTri<Col>('power', DESC_PAR_DEFAUT)
  const { royaumes, nom, alliance, niveauMin } = filtres

  const retenus = useMemo(() => {
    const niveau = Number(niveauMin)
    const filtres = joueurs.filter((j) => {
      // Aucun tag saisi = aucun royaume écarté : le champ Serveur CIBLE le scan, il ne
      // masque pas ce qui est revenu.
      if (royaumes.length > 0 && !royaumes.includes(j.server)) return false
      if (!contient(j.name, nom)) return false
      // Le filtre d'alliance accepte le TAG parce que c'est ce qu'un humain tape. Il
      // reste un filtre d'affichage : rien dans la console ne ROUTE sur un tag.
      if (!contient(j.tag, alliance)) return false
      if (niveauMin && (j.level ?? 0) < niveau) return false
      return true
    })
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
  }, [joueurs, royaumes, nom, alliance, niveauMin, tri.colonne, tri.sens])

  const sansPuissance = retenus.filter((j) => j.power === null).length
  const filtreActif = Boolean(nom || alliance || niveauMin || royaumes.length > 0)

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

  if (total === 0) {
    return (
      <Vide
        ton="ambre"
        titre="La recherche n’a rien rapporté"
        quoi={
          'La tâche a abouti et son résultat est vide : aucune base ne correspond aux ' +
          'paramètres envoyés au daemon.\n' +
          'Ce n’est pas un échec — élargis les filtres et relance.'
        }
      />
    )
  }
  if (retenus.length === 0) {
    // LE FILTRE A TOUT ÉCARTÉ, et c'est une situation différente d'un relevé vide : les
    // données sont là, c'est l'affinage qui ne trouve rien. Le dire évite de croire à un
    // chargement raté.
    return (
      <Vide
        ton="ambre"
        titre="Aucun joueur ne correspond"
        quoi={`La recherche a rapporté ${nombre(total)} joueur(s), mais aucun ne passe le filtre.\nEfface les champs ci-dessus pour les revoir tous.`}
      />
    )
  }

  return (
    <>
      {lot && (
        <BandeauProvenance
          lot={lot}
          vue={VUE}
          lignes={total}
          ecartees={ecartees}
          maintenant={maintenant}
          sinon={ACCUEIL}
        />
      )}
      <TeteTableau
        compte={
          filtreActif
            ? `${nombre(retenus.length)} joueur(s) sur ${nombre(total)} rapporté(s)`
            : `${nombre(retenus.length)} joueur(s)`
        }
      >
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
              <Th c="shield">Bouclier</Th>
              <Th c="updatedAt">Relevé</Th>
              <th>Actions</th>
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
                  {/* ALLIANCE VIDE = « — ». « sans alliance » était une phrase dans une
                      colonne large d'un mot : elle poussait le tableau et se lisait comme
                      une valeur. Le tiret est le même signe que partout ailleurs ici pour
                      « rien à montrer » (CANA-67). */}
                  <td className="secondaire">{j.tag ?? <span className="tertiaire">—</span>}</td>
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
                  <td>
                    <span className="rangee" style={{ margin: 0, gap: 6 }}>
                      <BoutonUid uid={j.uid} nom={j.name} />
                      <BoutonPartageBeta quoi="cette base" />
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="pied-liste">
        <span className={filtreActif ? 'filtre-actif' : undefined}>
          {filtreActif
            ? `Filtre actif · ${nombre(retenus.length)} joueur(s) sur ${nombre(total)}`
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
}
