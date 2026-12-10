/**
 * LA ZONE DE JOURNAL — ce que chaque geste déclencherait, en bas de chaque écran.
 *
 * ── POURQUOI ELLE EST PERSISTANTE ET PAS DANS UN ONGLET ─────────────────────────────
 *
 * Un journal qu'il faut aller chercher n'est pas consulté. Celui-ci reste collé au bas de
 * la page, repliable mais jamais fermable : la question « qu'est-ce que ce filtre coûte ? »
 * se pose pendant qu'on manipule le filtre, pas après. Replié, il garde son compteur et sa
 * dernière ligne — de quoi voir qu'il s'est passé quelque chose sans rien déplier.
 *
 * ── UNE ÉTIQUETTE SUR CHAQUE LIGNE, ET PAS LA MÊME POUR TOUTES ──────────────────────
 *
 * Pas une fois en en-tête : sur CHAQUE ligne. Un en-tête se perd au défilement, et une
 * ligne qu'on copie-colle ailleurs perdrait son contexte. Personne ne doit pouvoir lire
 * `hero.dispatch.share.chat` dans ce panneau et croire qu'un message est parti.
 *
 * Depuis la bascule Démo/Live, l'étiquette dit aussi D'OÙ vient la ligne : `SIMULATION`
 * pour une requête forgée (rien ne part, dans les deux modes — la console n'écrit pas),
 * `DÉMO` pour un abonnement aux fixtures, `LIVE` pour une lecture Firestore réelle, qui
 * elle coûte. Voir `moteur/journal.ts`.
 *
 * ── LE VOCABULAIRE EST CELUI DU JOURNAL DE L'APK ────────────────────────────────────
 *
 * Monospace, heure en tête, coût à droite, et « ce qui n'a PAS été demandé » écrit noir sur
 * blanc en dessous. Même convention que `.journal` dans le Suivi VS, même raison.
 */

import { useState } from 'react'
import {
  ETIQUETTE_FILE,
  ETIQUETTE_LIVE,
  PLAFOND_JOURNAL,
  useJournal,
  videJournal,
} from '../moteur/journal'
import type { LigneJournal } from '../moteur/journal'

const HEURE = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

export function ZoneLog() {
  const lignes = useJournal()
  const [ouvert, setOuvert] = useState(true)
  const derniere = lignes[0]

  return (
    <section className={`zone-log${ouvert ? ' ouverte' : ''}`} aria-label="Journal des requêtes">
      <header className="zone-log-barre">
        <button
          type="button"
          className="zone-log-bascule"
          aria-expanded={ouvert}
          onClick={() => setOuvert(!ouvert)}
        >
          <span className="chevron" aria-hidden>
            {ouvert ? '▾' : '▸'}
          </span>
          Journal des requêtes
        </button>
        <span className="zone-log-compte">{lignes.length}</span>
        <span className="zone-log-quoi">
          Ce qu’un geste déclenche, ou déclencherait — l’étiquette de chaque ligne le dit.
        </span>
        {!ouvert && derniere && (
          <span className="zone-log-apercu" title={derniere.lignes.join('\n')}>
            {HEURE.format(derniere.a)} · {derniere.geste}
          </span>
        )}
        <span className="pousse" />
        {lignes.length > 0 && (
          <button type="button" className="bouton" onClick={videJournal}>
            Vider
          </button>
        )}
      </header>

      {ouvert && (
        <div className="zone-log-corps">
          {lignes.length === 0 ? (
            <p className="zone-log-attente">
              Rien pour l’instant. Change un filtre, ouvre un partage ou enregistre ton UID :
              la requête qui serait forgée s’écrira ici, au format du contrat moteur réel
              (`/search`, `/tasks`, `/hunt`), avec son coût en requêtes de jeu. Une ligne{' '}
              <code>[FILE]</code>, elle, est une tâche RÉELLEMENT créée — elle se met à jour
              jusqu’à son résultat.
            </p>
          ) : (
            <ol className="zone-log-liste">
              {lignes.map((l) => (
                <Ligne key={l.id} l={l} />
              ))}
            </ol>
          )}
          {lignes.length >= PLAFOND_JOURNAL && (
            <p className="zone-log-tronque">
              Journal plafonné à {PLAFOND_JOURNAL} lignes — les plus anciennes ont été
              retirées. Rien n’est tronqué en silence.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function Ligne({ l }: { l: LigneJournal }) {
  return (
    <li className={`log-ligne${l.refus ? ' refus' : ''}`}>
      <div className="log-tete">
        <span className="log-heure">{HEURE.format(l.a)}</span>
        {/*
          L'ÉTIQUETTE EST CELLE DE LA LIGNE, PAS CELLE DU PANNEAU. Depuis la bascule
          Démo/Live, une ligne « SIMULATION » (requête forgée, rien ne part) et une ligne
          « LIVE » (lecture Firestore réelle, facturée) cohabitent dans le même journal.
          Une étiquette commune en en-tête les confondrait — et c'est exactement la
          confusion que ce panneau existe pour empêcher.
        */}
        <span
          className={
            'log-etiquette' +
            (l.etiquette === ETIQUETTE_LIVE ? ' live' : '') +
            (l.etiquette === ETIQUETTE_FILE ? ' file' : '')
          }
        >
          [{l.etiquette}]
        </span>
        <span className="log-geste">
          {l.refus && <span className="log-refus">REFUS · </span>}
          {l.vue} · {l.geste}
        </span>
      </div>
      {l.lignes.map((r, i) => (
        <div className="log-requete" key={i}>
          {r}
        </div>
      ))}
      {l.cout && <div className="log-cout">→ {l.cout}</div>}
      {l.notes.map((n, i) => (
        <div className="log-note" key={i}>
          ↳ {n}
        </div>
      ))}
    </li>
  )
}
