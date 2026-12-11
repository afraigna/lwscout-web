/**
 * VUE 1 — ÉTAT DU BOT. L'équivalent web de la pilule d'état de l'APK.
 *
 * CE QUE CET ÉCRAN TRANCHE, ET SUR QUOI IL LE TRANCHE.
 *
 * Un bot est hors-ligne dès que son `lastHeartbeat` a plus de 60 secondes — **quel que
 * soit ce que son champ `status` raconte**. C'est la règle du schéma (§1.3) et elle n'est
 * pas négociable à l'affichage : croire le champ plutôt que le battement afficherait en
 * vert un bot mort, et personne n'irait voir pourquoi la file n'avance plus.
 *
 * Le compte à rebours se recalcule chaque seconde (`useHorloge`). Sans ça, un bot qui
 * cesse de battre pendant qu'on regarde l'écran y resterait vert indéfiniment.
 *
 * `device` et `httpPort` sont affichés en gris, sous la mention « informatif » : le
 * schéma répète qu'aucune décision ne se prend dessus, et les deux ont déjà bougé en une
 * seule session. Seul l'**uid de compte** est stable.
 */

import { age, etatBot, LIBELLE_BOT, LIBELLE_STATUT_TACHE, nombre, SEUIL_HORS_LIGNE_MS } from '../data/format'
import { useBots, useHorloge, useTaches } from '../data/hooks'
import type { Bot } from '../data'
import type { EtatBot } from '../data/format'
import type { Tache } from '../data'
import { Avertissement, EnteteVue, Flux, Pilule, Vide } from '../ui/Briques'
import type { Ton } from '../ui/Briques'

const TON: Record<EtatBot, Ton> = {
  actif: 'vert',
  disponible: 'vert',
  muet: 'rouge',
  'daemon-ko': 'ambre',
}

/** Ce que l'état veut dire, en une phrase. Une pilule seule ne dit pas quoi faire. */
const EXPLICATION: Record<EtatBot, string> = {
  actif: 'Il bat et travaille sur une tâche.',
  disponible: 'Il bat et peut prendre une tâche.',
  muet:
    'Plus de 60 s sans battement de cœur. Le heartbeat tranche, pas le champ `status` : ' +
    'ses tâches encore « en cours » sont des bails expirés.',
  'daemon-ko':
    'Il bat, mais son daemon ne répond pas (`daemonOk: false`) — connexion morte ou ' +
    'gabarits absents. Il ne doit pas prendre de tâche.',
}

function CarteBot({ bot, maintenant, taches }: { bot: Bot; maintenant: number; taches: Tache[] }) {
  const etat = etatBot(bot, maintenant)
  const depuis = maintenant - bot.lastHeartbeat
  const courante = taches.find((t) => t.id === bot.currentTask)

  return (
    <div className="carte">
      <div className="entete-releve" style={{ marginBottom: 10 }}>
        <div>
          <div className="nom" style={{ fontSize: 15 }}>
            {/*
              LE NOM ET LE TAG VIENNENT DU WORKER, ET ILS PEUVENT MANQUER.

              `bots.name` / `bots.tag` sont remplis par le bot lui-même au moment du
              heartbeat (SCHEMA.md §3). Tant que le worker ne les écrit pas — c'est le
              chantier sœur lwscout-api — ils arrivent vides. On affiche alors « — », comme
              partout ailleurs dans la console, et surtout PAS le botId à la place : un
              identifiant technique glissé là où on attend un nom d'alliance se lirait
              comme une donnée de jeu. Le jour où le worker les écrit, ils s'affichent
              sans rien changer ici.
            */}
            {bot.name || <span className="tertiaire">—</span>}{' '}
            <span className="tag">[{bot.tag || '—'}]</span>
          </div>
          <div className="tertiaire" style={{ fontSize: 11 }}>
            botId <code className="num" style={{ fontSize: 11 }}>{bot.botId}</code>
          </div>
        </div>
        <Pilule ton={TON[etat]}>{LIBELLE_BOT[etat]}</Pilule>
      </div>

      <p className="secondaire" style={{ margin: '0 0 12px', fontSize: 11.5 }}>
        {EXPLICATION[etat]}
      </p>

      <dl className="defs">
        <dt>Dernier battement</dt>
        <dd className="texte" style={{ color: etat === 'muet' ? 'var(--err)' : 'var(--txt)' }}>
          {age(bot.lastHeartbeat, maintenant)}
          <span className="tertiaire">
            {' '}
            · seuil {SEUIL_HORS_LIGNE_MS / 1000} s
            {depuis > SEUIL_HORS_LIGNE_MS ? ' — dépassé' : ''}
          </span>
        </dd>

        <dt>Compte (uid)</dt>
        <dd>{bot.uid}</dd>

        <dt>Royaume</dt>
        <dd>{bot.server}</dd>

        <dt>Alliance</dt>
        <dd className="texte">
          {bot.tag || <span className="tertiaire">—</span>}{' '}
          {bot.allianceId ? (
            <span className="tertiaire">· allianceId {bot.allianceId.slice(0, 8)}…</span>
          ) : (
            <span className="tertiaire">· allianceId absent</span>
          )}
        </dd>

        <dt>Tâche en cours</dt>
        <dd className="texte">
          {bot.currentTask ? (
            <>
              <code className="num" style={{ fontSize: 11 }}>{bot.currentTask}</code>
              {courante && (
                <span className="tertiaire"> · {courante.command}</span>
              )}
            </>
          ) : (
            <span className="tertiaire">aucune</span>
          )}
        </dd>

        <dt>Sait faire</dt>
        <dd className="texte">
          {bot.capabilities.length ? bot.capabilities.join(', ') : <span className="tertiaire">rien d’annoncé</span>}
        </dd>

        <dt>Daemon</dt>
        <dd className="texte" style={{ color: bot.daemonOk ? 'var(--acc)' : 'var(--warn)' }}>
          {bot.daemonOk ? 'connexion vivante, gabarits présents' : 'à l’arrêt'}
        </dd>

        <dt>Où regarder</dt>
        <dd className="tertiaire">
          {bot.device} · port {bot.httpPort}
          <span className="texte"> — informatif, réécrit à chaque battement</span>
        </dd>
      </dl>
    </div>
  )
}

export function VueBots() {
  const maintenant = useHorloge()
  const bots = useBots()
  const taches = useTaches()

  return (
    <>
      <EnteteVue
        titre="État du bot"
        quoi="Qui tourne, depuis quand, et sur quoi. Un bot sans battement depuis plus de 60 secondes est hors-ligne à l’affichage, quel que soit son champ `status` — c’est le heartbeat qui tranche."
      />
      <Flux etat={bots} quoi="Lecture de l’état des bots...">
        {(liste) => {
          if (liste.length === 0) {
            return (
              <Vide
                titre="Aucun bot déclaré"
                quoi={
                  'La collection `bots` est vide : aucun daemon ne s’est encore annoncé.\n' +
                  'Ce n’est pas une panne de la console — il n’y a rien à afficher.'
                }
              />
            )
          }
          const muets = liste.filter((b) => maintenant - b.lastHeartbeat > SEUIL_HORS_LIGNE_MS)
          return (
            <>
              {muets.length > 0 && (
                <Avertissement ton="rouge">
                  {muets.length === 1
                    ? `${muets[0].name || muets[0].botId} ne bat plus.`
                    : `${nombre(muets.length)} bots ne battent plus.`}{' '}
                  Leurs tâches encore « en cours » sont des bails expirés : une tâche à effet de bord
                  tombée dans ce cas ne sera <strong>jamais</strong> remise en file automatiquement —
                  un double envoi est un motif visible dans le jeu.
                </Avertissement>
              )}
              <div className="grille-cartes">
                {liste.map((b) => (
                  <CarteBot
                    key={b.botId}
                    bot={b}
                    maintenant={maintenant}
                    taches={taches.statut === 'pret' ? taches.donnees : []}
                  />
                ))}
              </div>
              <FileTaches etat={taches} maintenant={maintenant} />
            </>
          )
        }}
      </Flux>
    </>
  )
}

/**
 * LA FILE, SOUS LES BOTS — parce que « l'état du bot » et « ce qu'il a à faire » se
 * lisent ensemble. Un bot disponible au-dessus d'une file de dix tâches en attente est
 * une information ; séparés sur deux écrans, les deux chiffres ne se parlent pas.
 */
function FileTaches({
  etat,
  maintenant,
}: {
  etat: ReturnType<typeof useTaches>
  maintenant: number
}) {
  return (
    <section style={{ marginTop: 24 }}>
      <h2 style={{ fontSize: 15, margin: '0 0 4px' }}>File de commandes</h2>
      <p className="sous-titre">
        La collection `tasks`. Lecture seule : la console n’écrit rien — écrire ici déclenche une
        action réelle dans le jeu.
      </p>
      <Flux etat={etat} quoi="Lecture de la file...">
        {(taches) => {
          if (taches.length === 0) {
            return <Vide titre="File vide" quoi="Aucune commande n’attend, aucune n’est en cours." />
          }
          const ordre = [...taches].sort((a, b) => b.createdAt - a.createdAt)
          return (
            <div className="cadre-tableau">
              <table className="donnees">
                <thead>
                  <tr>
                    <th>Commande</th>
                    <th>Statut</th>
                    <th>Effet</th>
                    <th>Bot</th>
                    <th className="num">Essais</th>
                    <th>Créée</th>
                    <th>Journal</th>
                  </tr>
                </thead>
                <tbody>
                  {ordre.map((t) => (
                    <LigneTache key={t.id} t={t} maintenant={maintenant} />
                  ))}
                </tbody>
              </table>
            </div>
          )
        }}
      </Flux>
    </section>
  )
}

function LigneTache({ t, maintenant }: { t: Tache; maintenant: number }) {
  const ton: Ton = t.status === 3 ? 'rouge' : t.status === 2 ? 'vert' : t.status === 1 ? 'ambre' : 'gris'
  // `sideEffectStartedAt` sur une tâche en erreur : un message est PEUT-ÊTRE parti dans le
  // jeu. C'est le signal le plus important de la file — il se vérifie DANS LE JEU avant de
  // recréer quoi que ce soit (SCHEMA.md §1.5). Le taire serait la pire des discrétions.
  const peutEtreParti = t.effect === 'write' && t.sideEffectStartedAt !== undefined

  return (
    <tr>
      <td>
        <span className="nom">{t.command}</span>
        {t.note && <span className="tag"> · {t.note}</span>}
      </td>
      <td>
        <Pilule ton={ton}>{LIBELLE_STATUT_TACHE[t.status]}</Pilule>
      </td>
      <td>
        {t.effect === 'write' ? (
          <Pilule ton="ambre" sansPoint>
            écrit dans le jeu
          </Pilule>
        ) : (
          <span className="tertiaire">lecture</span>
        )}
      </td>
      <td className="secondaire">
        {t.claimedByBotId ?? <span className="tertiaire">{t.botId ?? 'n’importe lequel'}</span>}
      </td>
      <td className="num">{t.attempts ?? 0}</td>
      <td className="secondaire">{age(t.createdAt, maintenant)}</td>
      <td className="secondaire" style={{ whiteSpace: 'normal', maxWidth: 420 }}>
        {t.error ? <span style={{ color: 'var(--err)' }}>{t.error}</span> : t.log ?? '—'}
        {peutEtreParti && (
          <div style={{ color: 'var(--warn)', fontSize: 11 }}>
            ⚠ L’envoi avait commencé : un message est peut-être parti dans le jeu. À vérifier dans le
            jeu avant de recréer la tâche — cette tâche-ci ne sera jamais rejouée.
          </div>
        )}
      </td>
    </tr>
  )
}
