/**
 * VUE 6 — RÉGLAGES. Ton UID, et ce que le bot pourrait en faire.
 *
 * ── LE SCÉNARIO, TEL QUE CANARD L'A POSÉ ────────────────────────────────────────────
 *
 * « En fonction de cet UID le bot fera une recherche sur la map, il va déterminer son
 * alliance, on va mettre un indicateur comme quoi les messages partiront ou non via le bot
 * dans le tchat alliance (si le bot est présent dans l'alliance de l'utilisateur). »
 *
 * En v1, le « scan de la carte » est simulé : l'uid est rapproché des fixtures, et la
 * requête qui SERAIT forgée part au journal. Trois résultats possibles, et trois seulement :
 *   🟢 un bot est dans ton alliance → les partages alliance arrivent dans TON tchat ;
 *   ⚪ aucun bot dans ton alliance → ils partent dans le tchat du bot, pas le tien ;
 *   ∅  uid non trouvé au dernier scan → on le DIT, on n'invente pas d'indicateur.
 *
 * ── L'INDICATEUR NE S'AFFICHE PAS AVANT LE SCAN ─────────────────────────────────────
 *
 * Il tient à une mesure, pas à une saisie. Tant que le scan n'a pas été lancé — et tant
 * qu'on a changé d'uid ou de royaume depuis — il n'y a rien à montrer. Un indicateur qui
 * apparaît à la frappe laisserait croire que le site sait déjà ce que seul un relevé peut
 * dire.
 *
 * ── CET UID IDENTIFIE ET CIBLE ; IL NE SIGNE PAS ────────────────────────────────────
 *
 * Il sert à se retrouver sur la carte et à recevoir un privé. L'expéditeur d'un message
 * reste le compte de la connexion du bot, auto-détecté. Un uid saisi est une déclaration ;
 * une signature exige une constatation (CANA-52).
 */

import { useMemo, useState } from 'react'
import { duree, nombre, position } from '../data/format'
import { useBots, useHorloge, useJoueurs } from '../data/hooks'
import { choisisMode, useModeSource, useSourceActive, type ModeSource } from '../data'
import { firebaseConfigure, projetFirebase } from '../data/firebase'
import { journalise } from '../moteur/journal'
import { coutLisible, estRefus, requeteIdentification, ROYAUME_DEFAUT } from '../moteur/requetes'
import { indicateurAlliance, royaumeDOrigine, UID_LONGUEUR, uidValide, useUid } from '../reglages/uid'
import { EnteteVue, Pilule, Vide } from '../ui/Briques'

export function VueReglages() {
  const mode = useModeSource()
  const maintenant = useHorloge(5000)
  const joueurs = useJoueurs()
  const bots = useBots()
  const { uid, memorise, efface } = useUid()

  const [saisie, setSaisie] = useState(uid)
  const [dit, setDit] = useState<{ ton: 'ambre' | 'rouge' | 'vert'; texte: string } | null>(null)
  const [royaumeChoisi, setRoyaumeChoisi] = useState<number | null>(null)
  /** L'empreinte du scan simulé : `uid@royaume`. Différente de l'actuelle = plus d'indicateur. */
  const [scanne, setScanne] = useState<string | null>(null)

  const royaumes = useMemo(
    () => [...new Set(joueurs.donnees.map((j) => j.server))].sort((a, b) => a - b),
    [joueurs.donnees],
  )
  const origine = royaumeDOrigine(uid)
  const royaume =
    royaumeChoisi ??
    (origine && royaumes.includes(origine) ? origine : (royaumes[0] ?? ROYAUME_DEFAUT))

  const empreinte = `${uid}@${royaume}`
  const indicateur = indicateurAlliance(uid, royaume, joueurs.donnees, bots.donnees, maintenant)

  const enregistre = () => {
    const forge = requeteIdentification(saisie, royaume)
    if (estRefus(forge)) {
      // UN UID INVALIDE N'ATTEINT JAMAIS LE MOTEUR — et le refus se journalise, parce que
      // savoir qu'un envoi a été tenté et refusé vaut mieux que de ne rien trouver.
      journalise({
        vue: 'Réglages',
        geste: `enregistrement UID « ${saisie || '∅'} »`,
        refus: true,
        notes: [forge.refus],
      })
      setDit({
        ton: 'rouge',
        texte: `${UID_LONGUEUR} chiffres exactement sont attendus — « ${saisie || '(vide)'} » en compte ${saisie.length}. Rien n’a été mémorisé.`,
      })
      return
    }
    memorise(saisie)
    setScanne(null)
    setDit({ ton: 'vert', texte: 'UID mémorisé dans ce navigateur. Lance le scan pour lire ton alliance.' })
  }

  const lanceScan = () => {
    const forge = requeteIdentification(uid, royaume)
    if (estRefus(forge)) return
    journalise({
      vue: 'Réglages',
      geste: `identification UID ${uid} sur le royaume ${royaume}`,
      lignes: forge.lignes,
      cout: coutLisible(forge.cout),
      notes: forge.horsContrat,
    })
    setScanne(empreinte)
  }

  const scanAJour = scanne === empreinte

  return (
    <>
      <EnteteVue
        titre="Réglages"
        quoi="Ton UID de jeu : il sert à te retrouver sur la carte (donc à lire ton alliance) et à recevoir un partage en privé. Il ne signe rien — l’expéditeur d’un message reste le compte du bot."
      />

      <div className="grille-reglages">
        <CarteSource mode={mode} />

        <section className="carte">
          <h2 className="carte-titre">UID — l’identité et la cible</h2>

          <div className="champ" style={{ maxWidth: 260 }}>
            <label htmlFor="r-uid">Ton UID de jeu</label>
            <input
              id="r-uid"
              inputMode="numeric"
              autoComplete="off"
              maxLength={UID_LONGUEUR}
              className="saisie-uid"
              value={saisie}
              onChange={(e) => {
                // CLAVIER GUIDÉ : seuls les chiffres entrent, et jamais plus de 16. Laisser
                // taper n'importe quoi pour le refuser ensuite, c'est faire perdre la saisie.
                setSaisie(e.target.value.replace(/\D/g, '').slice(0, UID_LONGUEUR))
                setDit(null)
              }}
              placeholder={`${UID_LONGUEUR} chiffres`}
              aria-describedby="r-uid-aide"
            />
          </div>
          <p className="aide" id="r-uid-aide">
            <span className={uidValide(saisie) ? 'ok' : saisie ? 'ko' : undefined}>
              {saisie.length}/{UID_LONGUEUR} chiffres
            </span>
            {' · '}
            Les 4 derniers chiffres sont le <strong>royaume d’origine</strong> du compte ; il
            peut différer de celui où tu joues. Ce n’est ni un refus ni un avertissement.
          </p>

          <div className="rangee">
            <button
              type="button"
              className="bouton primaire"
              disabled={saisie === uid && uidValide(saisie)}
              onClick={enregistre}
            >
              Enregistrer
            </button>
            {uid && (
              <button
                type="button"
                className="bouton"
                onClick={() => {
                  efface()
                  setSaisie('')
                  setScanne(null)
                  setDit({ ton: 'ambre', texte: 'UID effacé. Plus rien n’est mémorisé dans ce navigateur.' })
                }}
              >
                Effacer
              </button>
            )}
            {uid && (
              <span className="tertiaire">
                mémorisé : <span className="num" style={{ fontSize: 12 }}>{uid}</span>
              </span>
            )}
          </div>

          {dit && (
            <div
              className={`avertissement ${dit.ton === 'vert' ? 'ambre' : dit.ton}`}
              style={dit.ton === 'vert' ? { color: 'var(--acc)', borderColor: 'rgba(61,220,132,.3)', background: 'rgba(61,220,132,.07)' } : undefined}
            >
              {dit.texte}
            </div>
          )}

          <p className="aide">
            Mémorisé dans ce navigateur (`localStorage`), pas dans Firestore : il n’y a pas
            encore d’authentification, et un réglage qui suit le navigateur est honnête tant
            que rien ne suit l’utilisateur.
          </p>

          {mode === 'fixtures' && (
            <p className="aide">
              Jeu de démonstration — trois UID pour voir les trois cas :{' '}
              <button type="button" className="lien" onClick={() => setSaisie('2093638401001524')}>
                2093638401001524
              </button>{' '}
              (bot dans l’alliance),{' '}
              <button type="button" className="lien" onClick={() => setSaisie('1884220031001509')}>
                1884220031001509
              </button>{' '}
              (aucun bot),{' '}
              <button type="button" className="lien" onClick={() => setSaisie('9999999999999999')}>
                9999999999999999
              </button>{' '}
              (introuvable).
            </p>
          )}
        </section>

        <section className="carte">
          <h2 className="carte-titre">Identification sur la carte</h2>

          {!uid ? (
            <Vide
              titre="Aucun UID mémorisé"
              quoi={
                'Sans UID, le bot n’a rien à chercher sur la carte, et l’alliance ne se devine pas.\n' +
                'Enregistre-le à gauche : rien ne part du site pour autant.'
              }
            />
          ) : (
            <>
              <div className="champ" style={{ maxWidth: 200 }}>
                <label htmlFor="r-roy">Royaume à scanner</label>
                <select
                  id="r-roy"
                  value={String(royaume)}
                  onChange={(e) => {
                    setRoyaumeChoisi(Number(e.target.value))
                    setScanne(null)
                  }}
                >
                  {royaumes.map((r) => (
                    <option key={r} value={String(r)}>
                      {r}
                      {r === origine ? ' — royaume d’origine de ton UID' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rangee">
                <button type="button" className="bouton primaire" onClick={lanceScan}>
                  Lancer le scan (simulation)
                </button>
                {scanAJour && <span className="pilule ambre sans-point">simulation</span>}
              </div>

              {!scanAJour ? (
                <p className="aide">
                  Aucun indicateur tant que le scan n’a pas tourné. Il tient à une mesure, pas
                  à une saisie — et changer d’UID ou de royaume le remet à zéro.
                </p>
              ) : (
                <IndicateurAlliance indicateur={indicateur} />
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}

/**
 * LE SÉLECTEUR DE SOURCE — le réglage le plus lourd de conséquences de l'écran.
 *
 * ── POURQUOI IL EST EN PREMIER, ET POURQUOI IL DIT AUTANT ───────────────────────────
 *
 * Tous les chiffres des six autres écrans en dépendent. Un sélecteur discret en bas de
 * page laisserait quelqu'un lire une liste de boucliers de démonstration en croyant
 * préparer une attaque — c'est précisément la panne que le bandeau de provenance existe
 * pour empêcher, et un interrupteur mérite le même soin que le bandeau qu'il commande.
 *
 * ── CE QUE LE MODE LIVE NE PROMET PAS ───────────────────────────────────────────────
 *
 * Il promet une lecture directe, pas des données. Tant que le worker bot n'a pas écrit, la
 * base est vide et les écrans sont blancs — expliqués, mais blancs. Et tant que les règles
 * de sécurité ne sont pas déployées, la lecture peut être refusée : l'écran l'écrit alors
 * mot pour mot, avec le code d'erreur. Les deux cas sont annoncés ICI, avant la bascule.
 */
function CarteSource({ mode }: { mode: ModeSource }) {
  const source = useSourceActive()
  const configure = firebaseConfigure()
  const projet = projetFirebase()
  const live = mode === 'firestore'

  return (
    <section className="carte">
      <h2 className="carte-titre">Source de données</h2>

      <div className="champ">
        <label htmlFor="r-source">Ce que les écrans affichent</label>
        <div className="segments" role="group" aria-label="Source de données" id="r-source">
          <button
            type="button"
            className="segment"
            aria-pressed={!live}
            onClick={() => choisisMode('fixtures')}
          >
            Démo (fixtures)
          </button>
          <button
            type="button"
            className="segment"
            aria-pressed={live}
            disabled={!configure}
            title={
              configure
                ? undefined
                : 'Ce build n’embarque pas de configuration Firebase — voir ci-dessous.'
            }
            onClick={() => choisisMode('firestore')}
          >
            Firestore (live)
          </button>
        </div>
      </div>

      <div className="rangee">
        <Pilule ton={live ? 'vert' : 'gris'}>{live ? 'LIVE' : 'DÉMO'}</Pilule>
        <span className="tertiaire">
          source : <span className="num" style={{ fontSize: 12 }}>{source.nom}</span> · lecture seule
        </span>
      </div>

      <p className="aide">{source.provenance}</p>

      {!configure ? (
        /*
          UNE CONFIGURATION ABSENTE SE DIT, elle ne se devine pas par un bouton qui ne
          réagit pas. Les valeurs ne sont pas dans le dépôt — consigne du projet : aucune
          clé Firebase ni identifiant de projet réel n'est commité.
        */
        <div className="avertissement ambre">
          <strong>Ce build n’a pas de configuration Firebase.</strong> Les variables{' '}
          <code>VITE_FIREBASE_*</code> ne sont pas définies, donc le mode Live est
          indisponible ici. Copie <code>.env.example</code> en <code>.env.local</code>,
          renseigne les six valeurs du projet, et relance — rien de tout cela n’est versionné.
        </div>
      ) : live ? (
        <div className="avertissement ambre">
          Lecture en direct du projet <code>{projet}</code>. Deux choses peuvent arriver, et
          les deux sont normales aujourd’hui : la base est <strong>vide</strong> tant que le
          worker bot n’a pas écrit, et la lecture peut être{' '}
          <strong>refusée&nbsp;(permission-denied)</strong> tant que les règles de sécurité
          Firestore ne sont pas déployées. Dans les deux cas l’écran le dit — il ne reste pas
          blanc et muet.
        </div>
      ) : (
        <p className="aide">
          Le mode Live lira le projet <code>{projet}</code> en abonnement temps réel. Le défaut
          reste la démonstration : une base branchée mais vide montre moins qu’un jeu de
          fixtures, et la bascule doit être un geste conscient.
        </p>
      )}

      <p className="aide">
        Mémorisé dans ce navigateur (`localStorage`), comme l’UID. Basculer coupe les
        abonnements en cours et en rouvre autant sur l’autre source — le journal du bas
        d’écran en garde la trace, étiquetée <code>LIVE</code> ou <code>DÉMO</code>.
      </p>

      <Pilule ton="gris">lecture seule dans les deux modes — rien n’est écrit dans `tasks`</Pilule>
    </section>
  )
}

function IndicateurAlliance({
  indicateur,
}: {
  indicateur: ReturnType<typeof indicateurAlliance>
}) {
  if (indicateur.etat === 'vide' || indicateur.etat === 'invalide') return null

  if (indicateur.etat === 'introuvable') {
    return (
      <div className="indicateur neutre">
        <div className="indicateur-tete">
          <span aria-hidden>∅</span> Non trouvé au dernier scan
        </div>
        <p>
          Ton UID n’apparaît pas dans le relevé du royaume {indicateur.royaume}. Ça ne veut
          pas dire « sans alliance » : le relevé peut simplement ne pas couvrir ta base.
          Aucun indicateur n’est affiché — il serait inventé.
        </p>
      </div>
    )
  }

  const j = indicateur.joueur

  if (indicateur.etat === 'sans-alliance') {
    return (
      <div className="indicateur gris">
        <div className="indicateur-tete">
          <span aria-hidden>⚪</span> Tu n’es dans aucune alliance au dernier relevé
        </div>
        <p>
          <strong>{j.name}</strong> · QG {j.level ?? '—'} · {position(j.x, j.y)} · royaume{' '}
          {j.server} — aucun `allianceId`. Les partages alliance partiraient dans le tchat du
          bot, pas le tien. Le privé vers ton UID reste possible.
        </p>
      </div>
    )
  }

  if (indicateur.etat === 'hors-alliance') {
    return (
      <div className="indicateur gris">
        <div className="indicateur-tete">
          <span aria-hidden>⚪</span> Le bot n’est pas dans ton alliance
        </div>
        <p>
          <strong>{j.name}</strong> {j.tag ? `[${j.tag}]` : ''} · QG {j.level ?? '—'} ·{' '}
          {position(j.x, j.y)} · royaume {j.server}. Les partages alliance partiront dans le
          tchat <em>du bot</em>, pas le tien. <strong>Le privé vers ton UID reste possible.</strong>
        </p>
        <p className="tertiaire">
          Comparaison faite sur `allianceId`, jamais sur le tag : un tag se répète d’un
          royaume à l’autre et se change en une minute.
        </p>
      </div>
    )
  }

  const b = indicateur.bot
  return (
    <div className="indicateur vert">
      <div className="indicateur-tete">
        <span aria-hidden>🟢</span> Les partages alliance arriveront dans TON tchat
      </div>
      <p>
        Le bot <strong>{b.nom}</strong> <span className="tertiaire">({b.botId})</span> est dans
        ton alliance <strong>{b.tag}</strong>. Ton QG au dernier relevé :{' '}
        <strong>{j.name}</strong> · QG {j.level ?? '—'} · {position(j.x, j.y)} · royaume{' '}
        {j.server} · puissance {j.power === null ? 'non mesurée' : nombre(j.power)}.
      </p>
      {!b.vivant && (
        <p style={{ color: 'var(--warn)' }}>
          ⚠️ Ce bot ne bat plus depuis {duree(b.silence)} : il est dans ton alliance, mais il
          ne posterait rien en l’état. L’appartenance est un fait ; le battement en est un
          autre, et ils ne se remplacent pas.
        </p>
      )}
      <p className="tertiaire">
        Alliance déterminée par `allianceId` ({j.allianceId?.slice(0, 8)}…), jamais par le tag.
      </p>
      <Pilule ton="gris">lecture seule — rien n’est envoyé</Pilule>
    </div>
  )
}
