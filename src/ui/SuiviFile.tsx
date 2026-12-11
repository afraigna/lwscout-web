/**
 * LE SUIVI D'UN LOT, SOUS LES FILTRES DE LA VUE — et le bandeau de provenance qui va avec.
 *
 * ── CE QU'IL RÉPOND, ET C'EST TOUT CE QU'ON VEUT SAVOIR PENDANT L'ATTENTE ───────────
 *
 *   « Est-ce qu'elle est partie ? » — l'id de la tâche, écrit.
 *   « Est-ce que quelqu'un l'a prise ? » — le botId, ou le temps d'attente s'il n'y a
 *     personne, avec la raison probable.
 *   « Est-ce que ce que je regarde vient de MA tâche ou de `players` ? » — le bandeau le
 *     dit en toutes lettres, et il ne se ferme qu'en revenant explicitement à `players`.
 *
 * ── LE TEMPS D'ATTENTE EST AFFICHÉ, PAS DEVINÉ ──────────────────────────────────────
 *
 * Une tâche qui reste en file ne produit AUCUNE erreur : c'est son fonctionnement normal.
 * Sans compteur, on ne distingue pas « ça arrive » de « plus personne ne travaille ». Le
 * compteur tourne donc, et au-delà d'un moment l'écran dit ce qu'il en pense — sans
 * inventer un échec qui n'a pas eu lieu.
 */

import { age, duree } from '../data/format'
import { useBots, useHorloge } from '../data/hooks'
import { SEUIL_HORS_LIGNE_MS } from '../data/format'
import { chunksDuLot, lotFini, oublieLot, useLot } from '../moteur/file'
import type { BilanLot, Lot, TacheEnVol } from '../moteur/file'
import { Pilule, Vide } from './Briques'
import type { Ton } from './Briques'

/** Au-delà, une tâche qui n'a pas bougé mérite une phrase, pas juste un compteur. */
const ATTENTE_LONGUE_MS = 45_000

const TON: Record<TacheEnVol['etape'], Ton> = {
  creation: 'gris',
  'en-file': 'ambre',
  prise: 'vert',
  terminee: 'vert',
  echec: 'rouge',
  refus: 'rouge',
}

const LIBELLE: Record<TacheEnVol['etape'], string> = {
  creation: 'Création…',
  'en-file': 'En file',
  prise: 'Prise',
  terminee: 'Terminée',
  echec: 'Échec',
  refus: 'Refusée',
}

export function SuiviFile({ vue, sinon = '`players`' }: { vue: string; sinon?: string }) {
  const lot = useLot(vue)
  const maintenant = useHorloge()
  const bots = useBots()
  if (!lot) return null

  const vivants = bots.donnees.filter(
    (b) => maintenant - b.lastHeartbeat <= SEUIL_HORS_LIGNE_MS,
  ).length
  const fini = lotFini(lot)
  const lignes = chunksDuLot(lot).reduce((s, c) => s + c.rows.length, 0)

  return (
    <div className="suivi-file">
      <div className="suivi-tete">
        <strong>File d’attente</strong>
        <span className="tertiaire">
          {lot.verbe} · demandé {age(lot.demandeA, maintenant)}
        </span>
        <span className="pousse" />
        {fini && (
          <span className="tertiaire">
            {lignes} ligne(s) rapportée(s) au total
          </span>
        )}
        {/*
          ON NE FERME PAS UN SUIVI EN COURS SANS LE DIRE. Le bouton coupe les abonnements
          et rend l'écran à `players` : c'est un geste, pas une croix décorative.
        */}
        <button
          type="button"
          className="bouton"
          onClick={() => oublieLot(vue)}
          title={
            fini
              ? `Oublie ce résultat et revient à ${sinon}.`
              : 'Arrête de suivre ces tâches. Elles continuent d’exister dans la file — c’est le suivi qui s’arrête, pas la tâche.'
          }
        >
          {fini ? `Revenir à ${sinon}` : 'Arrêter le suivi'}
        </button>
      </div>

      <ol className="suivi-liste">
        {lot.taches.map((t, i) => (
          <LigneSuivi key={i} t={t} lot={lot} maintenant={maintenant} botsVivants={vivants} />
        ))}
      </ol>
    </div>
  )
}

function LigneSuivi({
  t,
  lot,
  maintenant,
  botsVivants,
}: {
  t: TacheEnVol
  lot: Lot
  maintenant: number
  botsVivants: number
}) {
  const attente = maintenant - lot.demandeA
  const n = (t.chunks ?? []).reduce((s, c) => s + c.rows.length, 0)

  return (
    <li className="suivi-ligne">
      <Pilule ton={TON[t.etape]}>{LIBELLE[t.etape]}</Pilule>
      <span className="suivi-commande">{t.demande.command}</span>
      <span className="tertiaire suivi-id">{t.id ? `tasks/${t.id}` : '—'}</span>

      {t.etape === 'en-file' && (
        <span className="suivi-mot">
          en attente depuis {duree(attente)}
          {attente > ATTENTE_LONGUE_MS && (
            <>
              {' — '}
              {botsVivants === 0
                ? 'aucun bot ne bat depuis moins de 60 s : personne ne peut la prendre. Elle reste en file, elle n’est pas perdue.'
                : 'un bot bat, mais aucun ne l’a prise : il est peut-être occupé par une autre tâche.'}
            </>
          )}
        </span>
      )}

      {t.etape === 'prise' && (
        <span className="suivi-mot">
          exécutée par <strong>{t.botId ?? '(bot inconnu)'}</strong>
          {t.tache?.startedAt ? ` · démarrée ${age(t.tache.startedAt, maintenant)}` : ''}
        </span>
      )}

      {t.etape === 'terminee' && (
        <span className="suivi-mot">
          {n} ligne(s) rapportée(s)
          {t.tache?.finishedAt ? ` · ${age(t.tache.finishedAt, maintenant)}` : ''}
          {t.tache?.log ? ` · ${t.tache.log}` : ''}
          {t.chunks !== null && n === 0 && (
            <>
              {' — '}la tâche a abouti et n’a rien trouvé. Ce n’est pas un échec.
            </>
          )}
        </span>
      )}

      {(t.etape === 'echec' || t.etape === 'refus') && (
        // LE MOTIF TEL QUEL, code compris. Le reformuler ferait perdre la seule
        // information qui permet de le chercher ailleurs.
        <span className="suivi-mot erreur">{t.raison}</span>
      )}
    </li>
  )
}

/**
 * LE GRAND MESSAGE D'UN LOT QUI N'A RIEN SCANNÉ — et qui ne doit JAMAIS se lire « vide ».
 *
 * ── CE QU'IL CORRIGE (CANA-71) ──────────────────────────────────────────────────────
 *
 * Un relevé de dorées sur dix royaumes refusé par le worker affichait, en grand et au
 * centre, « La base est branchée, aucune donnée » : le message du VIDE avait recouvert
 * celui de l'ÉCHEC, pourtant juste au-dessus, en rouge, dans le suivi de file. On en a
 * conclu qu'il n'y avait rien sur dix serveurs. Il n'y avait rien de CHERCHÉ.
 *
 * Il prend donc la place du flux chaque fois que `bilanLot().rienScanne` est vrai, dans
 * toutes les vues qui lancent une tâche. « Le bot n'a rien trouvé » et « le bot n'a rien
 * cherché » ne se peignent plus jamais pareil.
 *
 * ── LE MOTIF PART TEL QUEL ──────────────────────────────────────────────────────────
 *
 * Code compris, et avec le geste quand le worker en donne un — le refus de `state=all`
 * dit lui-même « relancer avec state=pillable, ou confier cette tâche à un bot PC ».
 * Reformuler perdrait la seule information qui permet de chercher la cause ailleurs ;
 * inventer un geste à la place du worker serait pire.
 */
export function EchecDeLot({
  bilan,
  quoi,
  sinon = '`players`',
}: {
  bilan: BilanLot
  /** Le sujet, tel que l'écran le nomme : « La recherche », « Le relevé des dorées ». */
  quoi: string
  /** Ce que l'écran peindrait sans ce lot — pour dire ce que « Revenir à … » rend. */
  sinon?: string
}) {
  const motifs = bilan.echecs
    .map((e) => `${e.refus ? 'Refusée avant l’envoi' : 'Échec du bot'} · ${e.commande}\n${e.raison}`)
    .join('\n\n')

  return (
    <Vide
      ton="rouge"
      titre={`${quoi} a échoué — rien n’a été scanné`}
      quoi={
        `${motifs}\n\n` +
        'Ce n’est pas un relevé vide : aucune donnée n’a été lue dans le jeu, et rien ne ' +
        'permet de dire ce qu’il y avait sur les royaumes visés.\n' +
        `Corrige puis relance — ou « Revenir à ${sinon} » dans le suivi ci-dessus pour ` +
        'reprendre ce que la base sait déjà.'
      }
    />
  )
}

/**
 * LE BANDEAU DE PROVENANCE DU TABLEAU — « ce que tu lis vient de TA tâche, pas de `players` ».
 *
 * Il ne s'affiche que quand le tableau peint effectivement un résultat de tâche. Sans lui,
 * deux relevés de la même console — l'état courant upserté par tous les bots, et la
 * réponse d'une commande qu'on vient de lancer — se liraient pareil, et on finirait par
 * décider sur le mauvais.
 */
export function BandeauProvenance({
  lot,
  lignes,
  ecartees,
  maintenant,
  vue,
  sinon = '`players`',
}: {
  lot: Lot
  lignes: number
  ecartees: number
  maintenant: number
  vue: string
  /** Ce que l'écran peindrait SANS ce lot — nommé, pas sous-entendu. */
  sinon?: string
}) {
  const finies = lot.taches.filter((t) => t.etape === 'terminee').length
  const total = lot.taches.length
  const commandes = [...new Set(lot.taches.map((t) => t.demande.command))]
  // UN LOT PARTIEL LE DIT ICI (CANA-71). Dix royaumes dont deux refusés rendent un tableau
  // qui a l'air complet : sans ce compte, on lirait « il n'y a rien là-bas » alors que
  // personne n'y a regardé. Le détail reste tâche par tâche dans le suivi, au-dessus.
  const rates = lot.taches.filter((t) => t.etape === 'echec' || t.etape === 'refus').length

  return (
    <div className="bandeau-provenance">
      <div>
        <strong>Résultat de tâche</strong> — ce tableau peint la réponse de{' '}
        <code>{commandes.join(' · ')}</code>, pas {sinon}. {lignes} ligne(s)
        {finies < total && <> · {finies}/{total} tâches terminées</>}
        {lot.taches[0]?.tache?.finishedAt && (
          <> · relevé {age(lot.taches[0].tache.finishedAt, maintenant)}</>
        )}
        {ecartees > 0 && (
          <>
            {' '}
            · <span style={{ color: 'var(--warn)' }}>{ecartees} ligne(s) sans uid écartée(s)</span>
          </>
        )}
        {rates > 0 && (
          <>
            {' '}
            ·{' '}
            <span style={{ color: 'var(--err)' }}>
              {rates} tâche(s) en échec — ce tableau ne couvre pas ce qu’elles devaient scanner
            </span>
          </>
        )}
      </div>
      <button type="button" className="bouton" onClick={() => oublieLot(vue)}>
        Revenir à {sinon}
      </button>
    </div>
  )
}
