/**
 * ⚠️ MODULE PARQUÉ DEPUIS CANA-67 — PLUS AUCUN ÉCRAN NE L'OUVRE.
 *
 * Le bouton « Partager » des tableaux est devenu INERTE et étiqueté « Beta · non branché »
 * (`ui/BoutonsLigne.tsx`) : Canard a tranché que le partage attendrait son propre chantier
 * d'écriture plutôt que de continuer à proposer un parcours qui n'envoie rien.
 *
 * Ce fichier est GARDÉ, et c'est une décision, pas un oubli : il porte la table de
 * destination de CANA-40 — canal, UID, et le refus explicite du privé sans UID valide —
 * qui a été discutée, écrite et recettée. La réécrire de mémoire le jour du branchement
 * perdrait l'arbitrage le plus important du projet : « un repli silencieux d'un canal vers
 * l'autre est la seule erreur irréversible du partage ». `requetePartageTache` et
 * `choisisExpediteur` restent donc testés et prêts.
 *
 * Il ne compile aucune route vers `tasks` : `requetePartageTache` rend `taches: []`.
 *
 * ────────────────────────────────────────────────────────────────────────────────────
 *
 * LE PARTAGE D'UNE DORÉE — flux en deux temps, et refus explicites. CANA-40, mot pour mot.
 *
 * ── CE N'EST PAS UN BOUTON, C'EST UN PARCOURS ───────────────────────────────────────
 *
 * ⚠️ ET IL RESTE SIMULÉ, MÊME EN LIVE (CANA-62). Les lectures (`search`, `tasks`, `hunt`)
 * entrent désormais dans la vraie file ; le partage, non. Il est à effet de bord — il poste
 * dans le chat du jeu, « rejouer n'est pas neutre » (SCHEMA.md §1.5) — et ce chemin attend
 * sa recette dédiée, même arbitrage que le worker v1. `requetePartageTache` rend d'ailleurs
 * `taches: []` : mécaniquement, il n'y a rien à poser dans `tasks`.
 *
 * « Si une fonction d'écriture est demandée, elle suit le flux en deux temps — chercher,
 * récapituler, envoyer — et jamais un simple bouton. » La recherche a déjà eu lieu : le
 * tableau EST son résultat. Restent donc les deux temps qui comptent ici :
 *   1. **la destination** — canal Alliance ou Privé, et l'UID destinataire ;
 *   2. **le récapitulatif** — la requête exacte, la trame, le coût, puis « Envoyer ».
 * Entre les deux, rien ne part, et le bouton d'envoi dit « simulation » en toutes lettres.
 *
 * ── LE REPLI SILENCIEUX EST LA SEULE ERREUR IRRÉVERSIBLE ────────────────────────────
 *
 * Privé sans UID valide = REFUS. Pas un repli sur l'alliance, pas un message grisé qu'on
 * finit par cliquer quand même : un refus affiché, et rien de forgé. Un message d'alliance
 * est lu par des tiers et ne se rattrape pas ; un privé mal routé part à un inconnu sans
 * aucune erreur visible. Les deux se préviennent ici, pas après.
 *
 * ── L'EXPÉDITEUR NE SE DEVINE JAMAIS ────────────────────────────────────────────────
 *
 * C'est le COMPTE DE LA CONNEXION qui signe, donc un bot vivant du royaume de la dorée.
 * Aucun bot vivant → refus, au lieu de nommer le premier venu : un `roomId` à moitié faux
 * enverrait un privé à quelqu'un d'autre, sans erreur.
 */

import { useEffect, useState } from 'react'
import type { Bot, LigneTacheSecrete } from '../data'
import { SEUIL_HORS_LIGNE_MS } from '../data/format'
import { journalise } from '../moteur/journal'
import { coutLisible, estRefus, requetePartageTache, UID_LONGUEUR } from '../moteur/requetes'
import type { Canal, Partage, Refus } from '../moteur/requetes'

/**
 * LE BOT QUI SIGNERAIT, choisi sur des faits et non sur un ordre d'affichage.
 *
 * Il doit être sur le royaume de la dorée (un partage part de la connexion où elle a été
 * vue), battre depuis moins de 60 s, et porter un daemon en état. Le plus frais l'emporte.
 * Aucun candidat → `null`, et l'appelant refuse.
 */
export function choisisExpediteur(bots: Bot[], royaume: number, maintenant: number): Bot | null {
  const vivants = bots
    .filter((b) => b.server === royaume)
    .filter((b) => maintenant - b.lastHeartbeat <= SEUIL_HORS_LIGNE_MS && b.daemonOk)
    .sort((a, b) => b.lastHeartbeat - a.lastHeartbeat)
  return vivants[0] ?? null
}

type Etape = 'destination' | 'recapitulatif' | 'simule'

export function DialoguePartage({
  tache,
  bots,
  maintenant,
  uidMemorise,
  onFerme,
}: {
  tache: LigneTacheSecrete
  bots: Bot[]
  maintenant: number
  /** L'UID des réglages. Il CIBLE ; il ne signe pas. */
  uidMemorise: string
  onFerme: () => void
}) {
  // Défaut sorti de boîte : ALLIANCE, uid vide (table CANA-40, première ligne).
  const [canal, setCanal] = useState<Canal>('alliance')
  const [uidCible, setUidCible] = useState('')
  const [uidEfface, setUidEfface] = useState(false)
  const [etape, setEtape] = useState<Etape>('destination')
  const [forge, setForge] = useState<Partage | Refus | null>(null)

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFerme()
    }
    window.addEventListener('keydown', surTouche)
    return () => window.removeEventListener('keydown', surTouche)
  }, [onFerme])

  const expediteur = choisisExpediteur(bots, tache.server, maintenant)
  const etiquette = `tâche uuid=${tache.uuid ?? '—'} ${tache.server}/${tache.x}:${tache.y}`

  /** Passer en ALLIANCE EFFACE l'uid — il n'est pas « juste ignoré » (table CANA-40). */
  const choisisCanal = (c: Canal) => {
    setCanal(c)
    if (c === 'alliance' && uidCible.trim()) {
      setUidCible('')
      setUidEfface(true)
    }
    if (c === 'prive') setUidEfface(false)
    setEtape('destination')
    setForge(null)
  }

  const recapitule = () => {
    const f = requetePartageTache({
      tache,
      canal,
      uidCible,
      uidExpediteur: expediteur?.uid ?? null,
    })
    setForge(f)
    setEtape('recapitulatif')
    // UN REFUS SE JOURNALISE AUSSI. C'est même ce qu'on veut retrouver plus tard : savoir
    // qu'un envoi a été tenté et pourquoi il n'est pas parti.
    if (estRefus(f)) {
      journalise({
        vue: 'Tâches secrètes',
        geste: `partage ${etiquette} dest=${canal === 'alliance' ? 'alliance' : uidCible || '∅'}`,
        refus: true,
        notes: [f.refus],
      })
    }
  }

  const simuleEnvoi = () => {
    if (!forge || estRefus(forge)) return
    journalise({
      vue: 'Tâches secrètes',
      geste: `partage ${etiquette} dest=${canal === 'alliance' ? 'alliance' : uidCible}`,
      lignes: [...forge.lignes, forge.trame, `attachmentId = ${forge.attachment}`],
      cout: coutLisible(forge.cout),
      notes: [
        `Expéditeur : ${expediteur?.name} (${expediteur?.botId}) — le compte de la connexion signe, pas un UID saisi.`,
        ...forge.horsContrat,
      ],
    })
    setEtape('simule')
  }

  return (
    <div className="voile" role="presentation" onClick={onFerme}>
      <div
        className="boite"
        role="dialog"
        aria-modal="true"
        aria-label="Partager une tâche secrète"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="boite-tete">
          <h2>Partager une dorée étoilée</h2>
          <span className="pilule ambre sans-point">simulation</span>
        </div>

        <dl className="defs">
          <dt>Dorée</dt>
          <dd className="texte">
            {tache.owner_name ?? 'propriétaire inconnu'}
            {tache.abbr ? ` [${tache.abbr}]` : ''} · niveau {tache.lvl}
          </dd>
          <dt>Position</dt>
          <dd>
            {tache.server} · {tache.x}:{tache.y}
          </dd>
          <dt>uuid</dt>
          <dd>{tache.uuid ?? '—'}</dd>
          <dt>Expéditeur</dt>
          <dd className="texte">
            {expediteur ? (
              <>
                {expediteur.name} <span className="tertiaire">({expediteur.botId})</span>
              </>
            ) : (
              <span style={{ color: 'var(--err)' }}>
                aucun bot vivant sur le royaume {tache.server}
              </span>
            )}
          </dd>
        </dl>

        {etape === 'destination' && (
          <>
            <div className="champ" style={{ marginTop: 14 }}>
              <label>Canal</label>
              <div className="segments" role="group" aria-label="Canal de partage">
                <button
                  type="button"
                  className="segment"
                  aria-pressed={canal === 'alliance'}
                  onClick={() => choisisCanal('alliance')}
                >
                  Alliance
                </button>
                <button
                  type="button"
                  className="segment"
                  aria-pressed={canal === 'prive'}
                  onClick={() => choisisCanal('prive')}
                >
                  Privé
                </button>
              </div>
            </div>

            {canal === 'alliance' ? (
              <p className="aide">
                Le message partira dans le tchat de l’alliance du bot expéditeur et sera lu
                par des tiers. {uidEfface && <strong>L’UID destinataire a été effacé.</strong>}
              </p>
            ) : (
              <>
                <div className="champ" style={{ marginTop: 10 }}>
                  <label htmlFor="p-uid">UID destinataire — la destination</label>
                  <input
                    id="p-uid"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={UID_LONGUEUR}
                    value={uidCible}
                    onChange={(e) => setUidCible(e.target.value.replace(/\D/g, ''))}
                    placeholder={`${UID_LONGUEUR} chiffres exactement`}
                  />
                </div>
                <p className="aide">
                  {UID_LONGUEUR} chiffres exactement. Vide ou invalide&nbsp;: <strong>refus</strong>,
                  et surtout pas un repli sur l’alliance.
                  {uidMemorise && uidMemorise !== uidCible && (
                    <>
                      {' '}
                      <button
                        type="button"
                        className="lien"
                        onClick={() => setUidCible(uidMemorise)}
                      >
                        Utiliser mon UID ({uidMemorise})
                      </button>
                    </>
                  )}
                </p>
              </>
            )}

            <div className="boite-pied">
              <button type="button" className="bouton" onClick={onFerme}>
                Annuler
              </button>
              {/*
                LE BOUTON RESTE ACTIF, MÊME AVEC UN UID INVALIDE — et c'est volontaire.
                Un bouton grisé prévient sans expliquer : on ne sait pas s'il manque un
                chiffre, s'il en reste un de trop, ou si le canal est en cause. Le clic
                mène donc à un REFUS écrit, qui part aussi au journal. C'est la règle du
                projet (un refus s'affiche) et celle de CANA-40 (jamais de repli silencieux).
              */}
              <button type="button" className="bouton primaire" onClick={recapitule}>
                Récapituler
              </button>
            </div>
          </>
        )}

        {etape === 'recapitulatif' && forge && (
          <>
            {estRefus(forge) ? (
              <div className="avertissement rouge" style={{ marginTop: 14 }}>
                {forge.refus}
              </div>
            ) : (
              <>
                <div className="recap">
                  <div className="recap-titre">Ce qui partirait, exactement</div>
                  {forge.lignes.map((l, i) => (
                    <div className="recap-ligne" key={i}>
                      {l}
                    </div>
                  ))}
                  <div className="recap-ligne">{forge.trame}</div>
                  <div className="recap-ligne attachement">attachmentId = {forge.attachment}</div>
                  <div className="recap-cout">→ {coutLisible(forge.cout)}</div>
                  {forge.horsContrat.map((n, i) => (
                    <div className="recap-note" key={i}>
                      ↳ {n}
                    </div>
                  ))}
                </div>
                <p className="aide">
                  Destination&nbsp;:{' '}
                  <strong>
                    {canal === 'alliance'
                      ? `tchat de l’alliance de ${expediteur?.name}`
                      : `privé vers ${uidCible}`}
                  </strong>
                  . « Envoyer » n’enverra RIEN&nbsp;: un partage poste dans le chat du jeu
                  (`effect: "write"`), et ce chemin attend sa recette dédiée — les lectures,
                  elles, entrent déjà dans la vraie file. Seule une ligne de journal sera
                  déposée.
                </p>
              </>
            )}

            <div className="boite-pied">
              <button type="button" className="bouton" onClick={() => setEtape('destination')}>
                Modifier
              </button>
              {!estRefus(forge) && (
                <button type="button" className="bouton primaire" onClick={simuleEnvoi}>
                  Envoyer (simulation)
                </button>
              )}
            </div>
          </>
        )}

        {etape === 'simule' && (
          <>
            <div className="avertissement ambre" style={{ marginTop: 14 }}>
              <strong>Rien n’est parti.</strong> La requête de partage a été écrite dans le
              journal de bas de page, préfixée <code>[SIMULATION]</code>. Aucun message n’a
              été posté dans le jeu, et aucune tâche n’a été créée dans Firestore.
            </div>
            <div className="boite-pied">
              <button type="button" className="bouton primaire" onClick={onFerme}>
                Fermer
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
