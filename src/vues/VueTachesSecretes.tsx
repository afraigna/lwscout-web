/**
 * VUE 4 — TÂCHES SECRÈTES. Les dorées étoilées, et lesquelles sont pillables.
 *
 * ── D'OÙ VIENNENT CES LIGNES, ET POURQUOI CE N'EST PAS UNE COLLECTION ───────────────
 *
 * Il n'existe PAS de collection Firestore « tâches secrètes ». Ces lignes sont le
 * résultat d'une tâche `verb: "tasks"` : elles vivent dans
 * `tasks/{taskId}/result/{chunkId}.rows`, recopiées sans retouche depuis le JSON du
 * daemon (SCHEMA.md §2 ; forme exacte de `scan_tasks()`). L'écran lit donc le dernier
 * résultat abouti — et il AFFICHE de quelle tâche il parle et de quand elle date, sinon
 * personne ne peut juger si ce qu'il regarde est encore vrai.
 *
 * ── LE PARTAGE EST UN PARCOURS SIMULÉ, PAS UN BOUTON QUI ENVOIE ─────────────────────
 *
 * Partager une dorée, c'est poster dans le chat du jeu : une tâche `effect: "write"`.
 * Tant que les règles de sécurité Firestore ne sont pas écrites, la console n'écrit RIEN.
 * Le bouton de ligne ouvre donc le parcours en deux temps — destination, récapitulatif,
 * puis un « envoi » qui dépose une ligne `[SIMULATION]` dans le journal et rien d'autre.
 * Il dit « simulation » en toutes lettres : un bouton qui a l'air d'envoyer et n'envoie
 * pas est pire qu'un bouton absent.
 *
 * ⚠️ Le bouton n'apparaît QUE sur les dorées pillables. Sur une épuisée, il n'y a rien à
 * partager : afficher un bouton grisé ferait chercher la raison du grisé.
 */

import { useMemo, useState } from 'react'
import { age, duree, nombre, position } from '../data/format'
import { useBots, useHorloge, useResultatTaches, useTaches } from '../data/hooks'
import type { LigneTacheSecrete } from '../data'
import { requeteTaches } from '../moteur/requetes'
import type { EtatTachesEcran } from '../moteur/requetes'
import { useForgeFiltres } from '../moteur/useForgeFiltres'
import { useUid } from '../reglages/uid'
import { BoutonCopier } from '../ui/BoutonCopier'
import { EnteteVue, Flux, Pilule, Vide } from '../ui/Briques'
import { DialoguePartage } from '../ui/DialoguePartage'
import { contient, trie, useTri } from '../ui/tableau'

type Col = 'lvl' | 'owner' | 'pos' | 'end' | 'etat'
const DESC_PAR_DEFAUT: readonly Col[] = ['lvl', 'end']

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
  const bots = useBots()
  const { uid } = useUid()
  const tri = useTri<Col>('lvl', DESC_PAR_DEFAUT)
  const [etat, setEtat] = useState<EtatTachesEcran>('pillables')
  const [proprio, setProprio] = useState('')
  const [alliance, setAlliance] = useState('')
  const [niveauMin, setNiveauMin] = useState('')
  /** La dorée dont on ouvre le parcours de partage. `null` = aucune boîte à l'écran. */
  const [aPartager, setAPartager] = useState<LigneTacheSecrete | null>(null)

  // Les chunks sont ordonnés par `seq` : l'ordre des chunks EST l'ordre des lignes.
  const toutes = useMemo<LigneTacheSecrete[]>(() => {
    const chunks = flux.donnees ?? []
    return [...chunks]
      .sort((a, b) => a.seq - b.seq)
      .flatMap((c) => c.rows as unknown as LigneTacheSecrete[])
  }, [flux.donnees])

  const source = flux.donnees?.[0]
  const tacheSource = taches.donnees.find((t) => t.id === source?.taskId)

  const royaumes = useMemo(
    () => [...new Set(toutes.map((t) => t.server))].sort((a, b) => a - b),
    [toutes],
  )

  useForgeFiltres(
    'Tâches secrètes',
    'relevé des dorées',
    requeteTaches({ royaumes, etat, proprio: proprio || alliance, niveauMin }),
  )

  const retenues = useMemo(() => {
    const niveau = Number(niveauMin)
    const filtrees = toutes.filter((t) => {
      // « Épuisée » N'EST PAS « pas pillable ». Le champ `exhausted` dit que la tâche a
      // été vidée ; une dorée peut n'être ni pillable ni épuisée (elle tourne encore).
      // Les trois états restent distincts, comme dans le vocabulaire du projet.
      if (etat === 'pillables' && !t.pillable) return false
      if (etat === 'epuisees' && !t.exhausted) return false
      if (!contient(t.owner_name, proprio)) return false
      if (!contient(t.abbr, alliance)) return false
      if (niveauMin && t.lvl < niveau) return false
      return true
    })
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
    return trie(filtrees, cle, tri.sens)
  }, [toutes, etat, proprio, alliance, niveauMin, tri.colonne, tri.sens])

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
        quoi="Les dorées étoilées du dernier relevé, les pillables d’abord. Ce ne sont pas des documents d’une collection : ce sont les lignes du résultat d’une tâche `tasks`, recopiées sans retouche."
      />

      <div className="barre-filtres">
        <div className="segments" role="group" aria-label="État">
          <button
            type="button"
            className="segment"
            aria-pressed={etat === 'pillables'}
            onClick={() => setEtat('pillables')}
          >
            Pillables
          </button>
          <button
            type="button"
            className="segment"
            aria-pressed={etat === 'epuisees'}
            onClick={() => setEtat('epuisees')}
          >
            Épuisées
          </button>
          <button
            type="button"
            className="segment"
            aria-pressed={etat === 'toutes'}
            onClick={() => setEtat('toutes')}
          >
            Toutes
          </button>
        </div>
        <div className="champ">
          <label htmlFor="t-prop">Propriétaire</label>
          <input
            id="t-prop"
            value={proprio}
            onChange={(e) => setProprio(e.target.value)}
            placeholder="nom du joueur"
          />
        </div>
        <div className="champ">
          <label htmlFor="t-all">Alliance du propriétaire</label>
          <input
            id="t-all"
            value={alliance}
            onChange={(e) => setAlliance(e.target.value)}
            placeholder="tag, sous-chaîne"
          />
        </div>
        <div className="champ">
          <label htmlFor="t-lvl">Niveau mini</label>
          <input
            id="t-lvl"
            inputMode="numeric"
            style={{ width: 88, minWidth: 0 }}
            value={niveauMin}
            onChange={(e) => setNiveauMin(e.target.value.replace(/\D/g, ''))}
            placeholder="niveau"
          />
        </div>
        <div className="pousse">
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
        </div>
      </div>

      <Flux etat={flux} quoi="Lecture du dernier relevé de tâches...">
        {(chunks) => {
          if (chunks === null || toutes.length === 0) {
            return (
              <Vide
                titre="Aucune tâche secrète relevée"
                quoi={
                  'Aucune tâche `tasks` n’a encore abouti, ou la dernière n’a rien rapporté.\n' +
                  'Cet écran lit le résultat d’une commande — il n’en déclenche aucune : la console est en lecture seule.'
                }
              />
            )
          }
          if (retenues.length === 0) {
            return (
              <Vide
                ton="ambre"
                titre={
                  etat === 'pillables'
                    ? 'Aucune dorée pillable'
                    : etat === 'epuisees'
                      ? 'Aucune dorée épuisée'
                      : 'Aucune tâche ne correspond'
                }
                quoi={
                  etat === 'pillables'
                    ? `Le relevé compte ${nombre(toutes.length)} dorée(s) étoilée(s), mais aucune n’est pillable en ce moment.\nBascule sur « Toutes » pour voir les épuisées et les autres.`
                    : etat === 'epuisees'
                      ? `Le relevé compte ${nombre(toutes.length)} dorée(s), mais aucune n’est épuisée.\n« Épuisée » est un filtre d’écran : \`/tasks\` ne connaît que \`state=pillable|all\`.`
                      : `Le relevé compte ${nombre(toutes.length)} dorée(s), mais aucune ne passe les filtres posés.`
                }
              />
            )
          }
          return (
            <>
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
                      <th>Partage</th>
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
                            {/*
                              RIEN SUR UNE DORÉE NON PILLABLE. Il n'y a pas de partage à
                              proposer, et un bouton grisé ferait chercher la raison du grisé.
                            */}
                            {t.pillable && (
                              <button
                                type="button"
                                className="bouton bouton-ligne"
                                onClick={() => setAPartager(t)}
                              >
                                Partager <span className="tertiaire">(simulation)</span>
                              </button>
                            )}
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
                <span>
                  « Partager » ouvre un récapitulatif et n’envoie rien : la console est en
                  lecture seule tant que les règles de sécurité Firestore ne sont pas écrites.
                </span>
              </div>
            </>
          )
        }}
      </Flux>

      {aPartager && (
        <DialoguePartage
          tache={aPartager}
          bots={bots.donnees}
          maintenant={maintenant}
          uidMemorise={uid}
          onFerme={() => setAPartager(null)}
        />
      )}
    </>
  )
}
