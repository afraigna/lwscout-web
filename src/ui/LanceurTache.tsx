/**
 * LE LANCEUR — le bouton qui fait entrer une commande dans la vraie file, et son
 * récapitulatif.
 *
 * ── DEUX MODES, UN SEUL BOUTON, ET IL NE MENT NI DANS L'UN NI DANS L'AUTRE ──────────
 *
 *   • **Démo** — rien n'est créé. Le bouton dit « (simulation) », le récapitulatif montre
 *     la requête forgée, et l'envoi dépose une ligne `[SIMULATION]` dans le journal. C'est
 *     le comportement d'avant CANA-62, inchangé.
 *   • **Live** — le bouton crée une tâche RÉELLE dans `tasks`. Le récapitulatif montre le
 *     document champ pour champ, tel que les règles le verront, avant la moindre écriture.
 *
 * ── POURQUOI UN RÉCAPITULATIF, POUR UNE SIMPLE LECTURE ──────────────────────────────
 *
 * Parce qu'une tâche `read` n'est pas gratuite : elle fait scanner un royaume à un bot, et
 * ça se compte en requêtes de jeu. La règle du projet — « chercher, récapituler, envoyer,
 * jamais un simple bouton » — vaut d'abord pour l'écriture, mais ce qui la justifie vaut
 * ici aussi : on ne déclenche pas une action sur le terrain sans l'avoir vue écrite.
 *
 * Ce qu'il n'est PAS : un parcours pour le partage. Le partage est à effet de bord, il
 * garde son propre dialogue et reste une simulation (voir `DialoguePartage`).
 *
 * ── LE BOUTON RESTE CLIQUABLE MÊME QUAND RIEN NE SE FORGERA ─────────────────────────
 *
 * Même arbitrage que le partage : un bouton grisé prévient sans expliquer. Le clic mène à
 * un refus ÉCRIT — « il faut une alliance ou un joueur » — qui part aussi au journal.
 */

import { useEffect, useState } from 'react'
import { useBots, useHorloge } from '../data/hooks'
import { useAuth } from '../data/auth'
import { useModeSource } from '../data'
import { SEUIL_HORS_LIGNE_MS } from '../data/format'
import type { Bot, VerbeTache } from '../data'
import { construisTache, RefusDeFile } from '../data/fileAttente'
import type { DocumentTache } from '../data/fileAttente'
import { journalise } from '../moteur/journal'
import { lanceLot } from '../moteur/file'
import { coutLisible, estRefus } from '../moteur/requetes'
import type { Forge } from '../moteur/requetes'

/** Un bot capable de servir ce verbe MAINTENANT : il bat, son daemon répond, il sait faire. */
export function botsCapables(bots: Bot[], verbe: VerbeTache, maintenant: number): Bot[] {
  return bots.filter(
    (b) =>
      maintenant - b.lastHeartbeat <= SEUIL_HORS_LIGNE_MS &&
      b.daemonOk &&
      // `capabilities` vide = un bot qui n'annonce rien. On ne l'exclut pas : le schéma
      // en fait une déclaration du bot, pas une autorisation, et un bot d'avant ce champ
      // sait très bien exécuter un `search`.
      (b.capabilities.length === 0 || b.capabilities.includes(verbe)),
  )
}

export function LanceurTache({
  vue,
  verbe,
  forge,
  libelle,
}: {
  vue: string
  verbe: VerbeTache
  forge: Forge
  /** « Lancer la recherche », « Lancer la chasse »… — le geste, pas le verbe technique. */
  libelle: string
}) {
  const live = useModeSource() === 'firestore'
  const [ouvert, setOuvert] = useState(false)

  return (
    <>
      <button
        type="button"
        className="bouton primaire"
        onClick={() => setOuvert(true)}
        title={
          live
            ? 'Crée une tâche réelle dans la file : un bot ira scanner le jeu.'
            : 'Mode Démo : le récapitulatif s’affiche, rien n’est créé.'
        }
      >
        {libelle}
        {!live && <span className="tertiaire"> (simulation)</span>}
      </button>
      {ouvert && (
        <DialogueFile
          vue={vue}
          verbe={verbe}
          forge={forge}
          libelle={libelle}
          onFerme={() => setOuvert(false)}
        />
      )}
    </>
  )
}

type Etape = 'recapitulatif' | 'envoye' | 'simule'

function DialogueFile({
  vue,
  verbe,
  forge,
  libelle,
  onFerme,
}: {
  vue: string
  verbe: VerbeTache
  forge: Forge
  libelle: string
  onFerme: () => void
}) {
  const live = useModeSource() === 'firestore'
  const auth = useAuth()
  const maintenant = useHorloge(5000)
  const bots = useBots()
  const [etape, setEtape] = useState<Etape>('recapitulatif')
  const [envoiEnCours, setEnvoi] = useState(false)

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFerme()
    }
    window.addEventListener('keydown', surTouche)
    return () => window.removeEventListener('keydown', surTouche)
  }, [onFerme])

  // `null` quand le geste ne forge RIEN — la chasse sans alliance ni joueur, par exemple.
  const requete = estRefus(forge) ? null : forge
  const refus = estRefus(forge) ? forge.refus : null
  const dispo = botsCapables(bots.donnees, verbe, maintenant)

  // LE DOCUMENT EXACT, CONSTRUIT PAR LE MÊME CODE QUE L'ENVOI. Le construire ici avec une
  // autre fonction produirait un récapitulatif qui ressemble à ce qui part sans l'être.
  let documents: DocumentTache[] = []
  let refusDeForme: string | null = null
  if (requete) {
    try {
      documents = requete.taches.map((d) => construisTache(d))
    } catch (e) {
      refusDeForme = e instanceof RefusDeFile ? e.motif : String(e)
    }
  }

  const envoie = async () => {
    if (!requete) return
    if (!live) {
      journalise({
        vue,
        geste: `${verbe} — ${libelle.toLowerCase()}`,
        lignes: requete.lignes,
        cout: coutLisible(requete.cout),
        notes: [
          'Mode Démo : AUCUNE tâche n’a été créée dans `tasks`, et aucun bot n’a rien à faire. ' +
            'Bascule en Live dans les Réglages pour que ce geste entre réellement dans la file.',
          ...requete.horsContrat,
        ],
      })
      setEtape('simule')
      return
    }
    setEnvoi(true)
    await lanceLot(vue, verbe, requete)
    setEnvoi(false)
    setEtape('envoye')
  }

  return (
    <div className="voile" role="presentation" onClick={onFerme}>
      <div
        className="boite"
        role="dialog"
        aria-modal="true"
        aria-label={libelle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="boite-tete">
          <h2>{libelle}</h2>
          <span className={`pilule ${live ? 'vert' : 'ambre'} sans-point`}>
            {live ? 'file réelle' : 'simulation'}
          </span>
        </div>

        {etape === 'recapitulatif' && (
          <>
            {!requete || refusDeForme ? (
              <div className="avertissement rouge" style={{ marginTop: 14 }}>
                {refus ?? refusDeForme}
              </div>
            ) : (
              <>
                <div className="recap">
                  <div className="recap-titre">
                    {live
                      ? `Ce qui sera écrit dans \`tasks\` — ${documents.length} document(s), champ pour champ`
                      : 'Ce qui partirait au daemon, exactement'}
                  </div>
                  {live ? (
                    documents.map((d, i) => <Document key={i} d={d} rang={i} total={documents.length} />)
                  ) : (
                    requete.lignes.map((l, i) => (
                      <div className="recap-ligne" key={i}>
                        {l}
                      </div>
                    ))
                  )}
                  <div className="recap-cout">→ {coutLisible(requete.cout)}</div>
                  {requete.horsContrat.map((n, i) => (
                    <div className="recap-note" key={i}>
                      ↳ {n}
                    </div>
                  ))}
                </div>

                {live ? (
                  <>
                    <EtatConnexion auth={auth} />
                    <DisponibiliteBots dispo={dispo} total={bots.donnees.length} verbe={verbe} />
                    <p className="aide">
                      « Envoyer » écrit {documents.length} document(s) dans <code>tasks</code>.
                      Un bot vivant la prendra, scannera le royaume dans le jeu, et déposera
                      son résultat&nbsp;: c’est <strong>une action réelle sur le terrain</strong>,
                      pas un affichage. Aucun message n’est posté dans le chat —{' '}
                      <code>effect: "read"</code>, <code>sendIntent: false</code>.
                    </p>
                  </>
                ) : (
                  <p className="aide">
                    Mode <strong>Démo</strong>&nbsp;: « Envoyer » n’écrira RIEN. Seule une ligne{' '}
                    <code>[SIMULATION]</code> sera déposée dans le journal. Pour que ce geste
                    entre dans la vraie file, bascule la source en Live dans les Réglages.
                  </p>
                )}
              </>
            )}

            <div className="boite-pied">
              <button type="button" className="bouton" onClick={onFerme}>
                Annuler
              </button>
              {requete && !refusDeForme && (
                <button
                  type="button"
                  className="bouton primaire"
                  disabled={envoiEnCours}
                  onClick={envoie}
                >
                  {envoiEnCours
                    ? 'Écriture…'
                    : live
                      ? `Envoyer dans la file (${documents.length})`
                      : 'Envoyer (simulation)'}
                </button>
              )}
            </div>
          </>
        )}

        {etape === 'envoye' && (
          <>
            <div className="avertissement ambre" style={{ marginTop: 14 }}>
              <strong>C’est parti dans la file.</strong> Le suivi s’affiche sous les filtres
              de cet écran, et le journal du bas de page porte une ligne{' '}
              <code>[FILE]</code> par tâche, qui se met à jour jusqu’au résultat. Tu peux
              changer d’onglet&nbsp;: le suivi survit.
            </div>
            <div className="boite-pied">
              <button type="button" className="bouton primaire" onClick={onFerme}>
                Fermer
              </button>
            </div>
          </>
        )}

        {etape === 'simule' && (
          <>
            <div className="avertissement ambre" style={{ marginTop: 14 }}>
              <strong>Rien n’est parti.</strong> La requête a été écrite dans le journal de
              bas de page, préfixée <code>[SIMULATION]</code>. Aucune tâche n’a été créée
              dans Firestore et aucun bot n’a rien à exécuter.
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

/** Le document, champ pour champ — c'est la forme que les règles vérifient. */
function Document({ d, rang, total }: { d: DocumentTache; rang: number; total: number }) {
  return (
    <>
      {total > 1 && (
        <div className="recap-note" style={{ marginTop: rang ? 10 : 0 }}>
          tâche {rang + 1} / {total}
        </div>
      )}
      <div className="recap-ligne">command : {d.command}</div>
      <div className="recap-ligne">verb : {d.verb}</div>
      <div className="recap-ligne">params : {JSON.stringify(d.params)}</div>
      <div className="recap-ligne">
        effect : {d.effect} · sendIntent : {String(d.sendIntent)}
      </div>
      <div className="recap-ligne">
        botId : null · requireAlliance : null · claimKeys : {JSON.stringify(d.claimKeys)}
      </div>
      <div className="recap-ligne">status : {d.status} (en attente)</div>
      <div className="recap-ligne attachement">
        createdAt : serverTimestamp() · createdBy : l’uid anonyme de cette session · note :{' '}
        {d.note === null ? 'null' : d.note}
      </div>
    </>
  )
}

/**
 * L'ÉTAT DE LA CONNEXION, DIT AVANT L'ENVOI.
 *
 * Sans jeton, la création sera refusée — et la lecture l'est déjà. Le cas qu'on
 * rencontrera vraiment, c'est le fournisseur « Anonyme » pas encore activé dans la
 * console : son message porte le geste à faire, et il s'affiche ICI plutôt qu'après un
 * clic qui échoue.
 */
function EtatConnexion({ auth }: { auth: ReturnType<typeof useAuth> }) {
  if (auth.etat === 'echec') {
    return (
      <div className="avertissement rouge" style={{ whiteSpace: 'pre-line' }}>
        <strong>Connexion refusée.</strong>
        {'\n'}
        {auth.message}
      </div>
    )
  }
  if (auth.etat === 'connectee') {
    return (
      <p className="aide">
        Connecté en anonyme — <code>createdBy</code> vaudra{' '}
        <span className="num" style={{ fontSize: 11 }}>
          {auth.uid}
        </span>
        . C’est l’uid <strong>Firebase Auth</strong> du demandeur, pas ton UID de jeu.
      </p>
    )
  }
  return (
    <p className="aide">
      Connexion anonyme en cours — elle se fait au premier accès Live, et la tâche attendra
      qu’elle aboutisse.
    </p>
  )
}

/**
 * Y A-T-IL QUELQU'UN POUR L'EXÉCUTER ?
 *
 * Une tâche sans bot vivant reste en file indéfiniment, sans la moindre erreur : c'est la
 * panne muette que cet avertissement existe pour empêcher. On le dit AVANT l'envoi, pas
 * après trois minutes d'attente.
 */
function DisponibiliteBots({
  dispo,
  total,
  verbe,
}: {
  dispo: Bot[]
  total: number
  verbe: VerbeTache
}) {
  if (dispo.length > 0) {
    return (
      <p className="aide">
        {dispo.length} bot(s) prêt(s) à la prendre sur {total}&nbsp;:{' '}
        {dispo.map((b) => `${b.name} (${b.botId}, royaume ${b.server})`).join(', ')}.
      </p>
    )
  }
  return (
    <div className="avertissement ambre">
      <strong>Aucun bot ne peut l’exécuter en ce moment.</strong> Sur {total} bot(s) connu(s),
      aucun ne bat depuis moins de 60 s avec un daemon en état et la capacité{' '}
      <code>{verbe}</code>. La tâche sera bien créée et restera <strong>en file</strong>{' '}
      jusqu’à ce qu’un bot se réveille — rien ne se perd, mais rien ne revient non plus tant
      que c’est le cas.
    </div>
  )
}
