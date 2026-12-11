/**
 * VUE 4 — TÂCHES SECRÈTES. Les dorées, et ce qu'on sait encore d'elles.
 *
 * ── D'OÙ VIENNENT CES LIGNES AUJOURD'HUI ────────────────────────────────────────────
 *
 * D'une tâche `verb: "tasks"` : elles vivent dans `tasks/{taskId}/result/{chunkId}.rows`,
 * recopiées sans retouche depuis le JSON du daemon (SCHEMA.md §2 ; forme exacte de
 * `scan_tasks()`). L'écran lit donc le dernier résultat abouti — et il AFFICHE de quelle
 * tâche il parle et de quand elle date, sinon personne ne peut juger si ce qu'il regarde
 * est encore vrai.
 *
 * ── D'OÙ ELLES VIENDRONT, ET CE QUI MANQUE (CANA-67) ────────────────────────────────
 *
 * La donnée des dorées déménage vers une collection dédiée, **`secrettasks`**, écrite par
 * le worker — c'est le chantier sœur, côté `lwscout-api`. Avec elle arriveront les deux
 * choses que cet écran demande et que personne ne sait encore rendre :
 *
 *   • la **rareté** — UR★ (dorée étoilée) et UR (dorée) ne sont pas la même prise ;
 *   • le **type**, c'est-à-dire la variante du `cfgId` (1 à 4), qui n'a de sens que sur l'UR.
 *
 * ⚠️ LES DEUX FILTRES SONT DONC PRÉSENTS ET N'ÉCARTENT ENCORE AUCUNE LIGNE, et c'est écrit
 * à l'écran, sous la barre de filtres, en plus du journal. L'alternative aurait été
 * d'inventer une correspondance `cfgId` → type : un filtre qui a l'air de marcher et qui
 * ment est pire qu'un filtre annoncé comme en attente. Le jour où la table tombe, elle
 * s'applique dans `retenues` et l'avertissement disparaît — rien d'autre ne bouge.
 *
 * ── LE PARTAGE N'EST PAS BRANCHÉ, ET IL LE DIT ──────────────────────────────────────
 *
 * Partager une dorée, c'est poster dans le chat du jeu : une tâche `effect: "write"`, et
 * « rejouer n'est pas neutre » (SCHEMA.md §1.5). Le bouton de ligne est donc INERTE et
 * étiqueté « Beta · non branché » (voir `BoutonPartageBeta`). Le parcours en deux temps
 * écrit pour CANA-40 reste au chaud dans `ui/DialoguePartage.tsx` : il reprendra du
 * service avec le chantier d'écriture, pas avant.
 */

import { useMemo, useState } from 'react'
import { age, duree, nombre, position } from '../data/format'
import { useHorloge, useResultatTaches, useTaches } from '../data/hooks'
import type { ChunkResultat, Etat, LigneTacheSecrete } from '../data'
import { useChunksDuLot } from '../moteur/file'
import { requeteTaches } from '../moteur/requetes'
import type { RareteDoree, TypeDoree } from '../moteur/requetes'
import { royaumesDeTags } from '../moteur/royaumes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { BoutonCopier, TeteTableau } from '../ui/BoutonCopier'
import { BoutonPartageBeta } from '../ui/BoutonsLigne'
import { EnteteVue, Flux, Pilule, Vide } from '../ui/Briques'
import { ChampServeurs } from '../ui/ChampServeurs'
import { CaseForcer, LanceurTache } from '../ui/LanceurTache'
import { BandeauProvenance, SuiviFile } from '../ui/SuiviFile'
import { trie, useTri } from '../ui/tableau'

/** Le nom de cette vue, tel que le journal et le suivi de file la nomment. */
const VUE = 'Tâches secrètes'

type Col = 'lvl' | 'owner' | 'pos' | 'end' | 'etat'
const DESC_PAR_DEFAUT: readonly Col[] = ['lvl', 'end']

const TYPES: readonly TypeDoree[] = ['tous', '1', '2', '3', '4']

/** L'état d'une dorée, dans le vocabulaire figé : pillable, épuisée, ou ni l'un ni l'autre. */
function etatDoree(t: LigneTacheSecrete): { libelle: string; ton: 'vert' | 'gris' | 'ambre' } {
  if (t.pillable) return { libelle: 'Pillable', ton: 'vert' }
  if (t.exhausted) return { libelle: 'Épuisée', ton: 'gris' }
  return { libelle: 'Pas pillable', ton: 'ambre' }
}

export function VueTachesSecretes() {
  const maintenant = useHorloge()
  const flux = useResultatTaches()
  const taches = useTaches()
  const tri = useTri<Col>('lvl', DESC_PAR_DEFAUT)
  const [serveurs, setServeurs] = useState<string[]>([])
  const [rarete, setRarete] = useState<RareteDoree>('ur-etoile')
  const [type, setType] = useState<TypeDoree>('tous')
  const [force, setForce] = useState(false)

  /*
    DEUX PROVENANCES POSSIBLES, ET ELLES NE DISENT PAS LA MÊME CHOSE.

    `dernierResultatTaches` suit la dernière tâche `tasks` close de TOUTE la base — c'est
    la bonne réponse à « qu'est-ce qu'on sait des dorées en ce moment ». Le lot, lui, est
    la réponse à MA question, celle que je viens de poser. Quand les deux existent, c'est
    la mienne qui gagne : je l'attendais.
  */
  const { lot, chunks: chunksLot } = useChunksDuLot(VUE)
  const etatAffiche: Etat<ChunkResultat[] | null> =
    chunksLot !== null ? { statut: 'pret', donnees: chunksLot, recuA: lot?.demandeA } : flux
  const affiches = etatAffiche.donnees

  // Les chunks sont ordonnés par `seq` : l'ordre des chunks EST l'ordre des lignes.
  const toutes = useMemo<LigneTacheSecrete[]>(() => {
    const chunks = affiches ?? []
    return [...chunks]
      .sort((a, b) => a.seq - b.seq)
      .flatMap((c) => c.rows as unknown as LigneTacheSecrete[])
  }, [affiches])

  const source = affiches?.[0]
  const tacheSource = taches.donnees.find((t) => t.id === source?.taskId)

  const forge = requeteTaches({ royaumes: royaumesDeTags(serveurs), rarete, type, force })
  useForgeFiltres(VUE, 'relevé des dorées', forge)

  const retenues = useMemo(() => {
    /*
      ⚠️ NI LA RARETÉ NI LE TYPE N'ÉCARTENT ENCORE DE LIGNE.

      La table qui relie un `cfgId` à sa rareté et à sa variante arrive avec `secrettasks`
      (chantier sœur). Tant qu'elle n'est pas écrite, le seul filtre honnête est l'identité.
      C'est ICI que les deux conditions s'ajouteront, et nulle part ailleurs — l'écran est
      déjà câblé jusqu'à cette ligne.
    */
    const cle = (t: LigneTacheSecrete): string | number | null => {
      switch (tri.colonne) {
        case 'lvl':
          return t.lvl
        case 'owner':
          return t.owner_name
        case 'pos':
          return t.x * 10000 + t.y
        case 'end':
          return t.end || null // `end` à 0 = inconnue : elle sort du classement, pas de l'écran
        case 'etat':
          return t.pillable ? 0 : t.exhausted ? 2 : 1
      }
    }
    return trie(toutes, cle, tri.sens)
  }, [toutes, tri.colonne, tri.sens])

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
        titre="Tâches secrètes"
        quoi="Les dorées du dernier relevé. Ce ne sont pas encore des documents d’une collection : ce sont les lignes du résultat d’une tâche `tasks`, recopiées sans retouche — en attendant `secrettasks`."
      />

      <div className="barre-filtres">
        {/* LE JOKER N'EST PERMIS QUE SUR CET ÉCRAN : `/tasks` prend `servers=` au pluriel,
            donc `155X` reste UNE tâche. Sur « Joueurs », il ferait dix `/search`. */}
        <ChampServeurs id="t-srv" tags={serveurs} onChange={setServeurs} joker />
        <div className="champ">
          <label>Rareté</label>
          <div className="segments" role="group" aria-label="Rareté">
            <button
              type="button"
              className="segment"
              aria-pressed={rarete === 'ur-etoile'}
              onClick={() => setRarete('ur-etoile')}
              title="Dorée étoilée — la prise rare."
            >
              UR★
            </button>
            <button
              type="button"
              className="segment"
              aria-pressed={rarete === 'ur'}
              onClick={() => setRarete('ur')}
              title="Dorée — ses quatre variantes se distinguent par le cfgId."
            >
              UR
            </button>
          </div>
        </div>
        {/* LE TYPE N'EXISTE QUE SOUS L'UR. L'afficher grisé sous l'UR★ ferait chercher la
            raison du grisé ; il disparaît, et il revient avec son choix précédent. */}
        {rarete === 'ur' && (
          <div className="champ">
            <label>Type</label>
            <div className="segments" role="group" aria-label="Type de dorée">
              {TYPES.map((v) => (
                <button
                  key={v}
                  type="button"
                  className="segment"
                  aria-pressed={type === v}
                  onClick={() => setType(v)}
                >
                  {v === 'tous' ? 'Tous' : `Type ${v}`}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="pousse actions-recherche">
          {/*
            ⚠️ CE BOUTON RELÈVE, IL NE PARTAGE PAS. `/tasks` sans `dest` ni `send` est une
            LECTURE (`effect: "read"`) : il scanne et rend la liste.
          */}
          <LanceurTache vue={VUE} verbe="tasks" forge={forge} libelle="Relever les dorées" icone="loupe" />
          <CaseForcer force={force} onChange={setForce} />
        </div>
      </div>

      {/* LE FILTRE EN ATTENTE SE DIT SOUS LA BARRE, pas seulement dans le journal : c'est
          là qu'on le lit au moment où on le règle. */}
      <div className="avertissement ambre">
        <strong>Rareté et Type ne filtrent pas encore.</strong> La donnée qui les porte — la
        collection <code>secrettasks</code> et la table <code>cfgId</code> → variante — vient
        du chantier sœur <code>lwscout-api</code>. Tant qu’elle n’est pas écrite, ces deux
        réglages partent au journal avec la requête forgée mais n’écartent aucune ligne du
        tableau. Rien n’est inventé à leur place.
      </div>

      <SuiviFile vue={VUE} sinon="le dernier relevé de la base" />

      <Flux etat={etatAffiche} quoi="Lecture du dernier relevé de tâches...">
        {(chunks) => {
          if (chunks === null || toutes.length === 0) {
            return chunksLot !== null ? (
              <Vide
                ton="ambre"
                titre="Le relevé n’a rapporté aucune dorée"
                quoi={
                  'La tâche a abouti et son résultat est vide : aucune tâche secrète sur les ' +
                  'royaumes scannés.\nCe n’est pas un échec.'
                }
              />
            ) : (
              <Vide
                titre="Aucune tâche secrète relevée"
                quoi={
                  'Aucune tâche `tasks` n’a encore abouti, ou la dernière n’a rien rapporté.\n' +
                  'Lance un relevé avec la loupe — en Live, il entre dans la file et un bot ira ' +
                  'scanner les royaumes.\n' +
                  '⚠️ Cet écran lira bientôt la collection `secrettasks`, écrite par le worker ' +
                  '(chantier lwscout-api) : c’est elle qui portera la rareté UR★ / UR et la ' +
                  'variante du `cfgId`. En attendant, il relit le résultat de la dernière tâche ' +
                  '`tasks`, qui ne porte ni l’une ni l’autre.'
                }
              />
            )
          }
          return (
            <>
              {chunksLot !== null && lot && (
                <BandeauProvenance
                  lot={lot}
                  vue={VUE}
                  lignes={toutes.length}
                  ecartees={0}
                  maintenant={maintenant}
                  sinon="le dernier relevé de la base"
                />
              )}
              <TeteTableau
                compte={`${nombre(retenues.length)} dorée(s) · ${nombre(toutes.filter((t) => t.pillable).length)} pillable(s)`}
              >
                <BoutonCopier
                  quoi="tâche secrète"
                  pluriel="tâches secrètes"
                  entetes={['royaume', 'x', 'y', 'niveau', 'proprietaire', 'uid', 'tag', 'etat', 'fin_epoch_s', 'fin_iso', 'cfg']}
                  lignes={retenues.map((t) => [
                    t.server,
                    t.x,
                    t.y,
                    t.lvl,
                    t.owner_name,
                    t.owner_uid,
                    t.abbr,
                    etatDoree(t).libelle,
                    t.end || null,
                    t.end ? new Date(t.end * 1000).toISOString() : null,
                    t.cfg,
                  ])}
                />
              </TeteTableau>
              <div className="cadre-tableau">
                <table className="donnees">
                  <thead>
                    <tr>
                      <Th c="owner">Propriétaire</Th>
                      <th>Alliance</th>
                      <th className="num">Royaume</th>
                      <Th c="pos" num>
                        Position
                      </Th>
                      <Th c="lvl" num>
                        Niveau
                      </Th>
                      <Th c="etat">État</Th>
                      <Th c="end" num>
                        Terminée
                      </Th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {retenues.map((t, i) => {
                      const e = etatDoree(t)
                      return (
                        <tr key={`${t.server}-${t.x}-${t.y}-${t.uuid ?? i}`}>
                          <td>
                            {t.owner_name ? (
                              <span className="nom">{t.owner_name}</span>
                            ) : (
                              // Le bloc ne portait pas le joueur : on l'écrit, on n'invente pas.
                              <span className="tertiaire">propriétaire inconnu</span>
                            )}
                          </td>
                          <td className="secondaire">
                            {t.abbr ?? <span className="tertiaire">—</span>}
                          </td>
                          <td className="num">{t.server}</td>
                          <td className="num">{position(t.x, t.y)}</td>
                          <td className="num">{t.lvl}</td>
                          <td>
                            <Pilule ton={e.ton}>{e.libelle}</Pilule>
                          </td>
                          <td className="num secondaire">
                            {t.end ? `il y a ${duree(maintenant - t.end * 1000)}` : <span className="tertiaire">inconnue</span>}
                          </td>
                          <td>
                            <BoutonPartageBeta quoi="cette dorée" />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="pied-liste">
                <span>
                  {nombre(retenues.length)} affichée(s) sur {nombre(toutes.length)} relevée(s) ·{' '}
                  {nombre(toutes.filter((t) => t.pillable).length)} pillable(s)
                </span>
                {source && (
                  // DE QUAND DATE CE QU'ON REGARDE. Un relevé de dorées vieux d'une heure
                  // n'a plus grand-chose de vrai ; le taire laisserait croire au temps réel.
                  <span>
                    Relevé {age(source.createdAt, maintenant)}
                    {tacheSource && <> · {tacheSource.command}</>}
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
