/**
 * L'OSSATURE : cinq vues, une barre, et un bandeau qui ne ment pas sur la provenance.
 *
 * ── LA NAVIGATION TIENT EN VINGT LIGNES, ET C'EST VOULU ─────────────────────────────
 *
 * Pas de routeur. Un `hash` (`#joueurs`, `#vs`, …) suffit pour que chaque vue ait son
 * adresse, qu'on puisse l'envoyer à quelqu'un et que le bouton « précédent » du
 * navigateur fonctionne. Une dépendance de plus pour cinq écrans serait de
 * l'architecture pour l'architecture — et il faudra encore la mettre à jour dans six mois.
 */

import { useEffect, useState } from 'react'
import { useModeSource, useSourceActive } from './data'
import { useAuth } from './data/auth'
import { emulateurFirestore, projetFirebase } from './data/firebase'
import { useBots, useHorloge, useJoueurs } from './data/hooks'
import { etatBouclier, SEUIL_HORS_LIGNE_MS } from './data/format'
import { ZoneLog } from './ui/ZoneLog'
import { VueBoucliers } from './vues/VueBoucliers'
import { VueBots } from './vues/VueBots'
import { VueChasse } from './vues/VueChasse'
import { VueJoueurs } from './vues/VueJoueurs'
import { VueReglages } from './vues/VueReglages'
import { VueSuiviVs } from './vues/VueSuiviVs'
import { VueTachesSecretes } from './vues/VueTachesSecretes'

const VUES = [
  { cle: 'bot', titre: 'État du bot', rendu: VueBots },
  { cle: 'joueurs', titre: 'Joueurs', rendu: VueJoueurs },
  { cle: 'boucliers', titre: 'Boucliers', rendu: VueBoucliers },
  { cle: 'chasse', titre: 'Chasse', rendu: VueChasse },
  { cle: 'taches', titre: 'Tâches secrètes', rendu: VueTachesSecretes },
  { cle: 'vs', titre: 'Suivi VS', rendu: VueSuiviVs },
  { cle: 'reglages', titre: 'Réglages', rendu: VueReglages },
] as const

type Cle = (typeof VUES)[number]['cle']

function cleDuHash(): Cle {
  const h = window.location.hash.replace('#', '')
  return (VUES.find((v) => v.cle === h)?.cle ?? 'bot') as Cle
}

export function App() {
  const [cle, setCle] = useState<Cle>(cleDuHash)
  const mode = useModeSource()

  useEffect(() => {
    const surHash = () => setCle(cleDuHash())
    window.addEventListener('hashchange', surHash)
    return () => window.removeEventListener('hashchange', surHash)
  }, [])

  const Vue = VUES.find((v) => v.cle === cle)!.rendu

  return (
    <div className="appli">
      <header className="entete">
        {/*
          LE BANDEAU DE PROVENANCE NE SE FERME PAS, ET C'EST LE POINT.
          Un site qui affiche des joueurs, des boucliers et des scores doit dire en
          permanence que rien de tout cela ne vient du terrain. Un bandeau qu'on peut
          masquer serait masqué dès le deuxième jour, et quelqu'un finirait par prendre
          une décision de jeu sur des chiffres inventés.
        */}
        {mode === 'fixtures' ? (
          <div className="bandeau-fake">
            <strong>Données de démonstration</strong> — aucune connexion à Firebase ni au jeu. Les
            chiffres affichés sont des fixtures conformes au contrat Firestore, pas l’état du terrain.
          </div>
        ) : (
          /*
            LE BANDEAU LIVE DIT LES DEUX CHOSES QU'ON A BESOIN DE SAVOIR : d'où viennent les
            chiffres, et ce que la console peut déclencher. Depuis CANA-62 il ne dit plus
            « lecture seule » — ce serait faux : les boutons « Lancer » créent de vraies
            tâches que des bots exécutent dans le jeu. Ce qui reste vrai, et qui doit rester
            écrit, c'est qu'AUCUN message ne part dans le chat : le partage est simulé.
          */
          <div className={`bandeau-live${emulateurFirestore() ? ' emulateur' : ''}`}>
            {emulateurFirestore() ? (
              <>
                <strong>Émulateur Firestore</strong> — lecture sur{' '}
                <code>{emulateurFirestore()}</code>, PAS sur le projet réel. Les chiffres
                affichés sont ceux de la base locale de test.
              </>
            ) : (
              <>
                <strong>Données réelles</strong> — abonnement Firestore en direct sur{' '}
                <code>{projetFirebase() ?? '(projet inconnu)'}</code>. Les boutons « Lancer »
                créent de <strong>vraies tâches</strong> <code>effect: "read"</code> qu’un bot
                exécute dans le jeu ; <strong>aucun message n’est posté dans le chat</strong> —
                le partage reste une simulation.
              </>
            )}
          </div>
        )}
        <div className="entete-barre">
          <div className="marque">
            LW<span>SCOUT</span>
          </div>
          <BadgeSource mode={mode} />
          <nav className="nav">
            {VUES.map((v) => (
              <a
                key={v.cle}
                href={`#${v.cle}`}
                className="onglet"
                aria-current={v.cle === cle ? 'page' : undefined}
              >
                {v.titre}
                <Compteur cle={v.cle} />
              </a>
            ))}
          </nav>
          <EtatSource />
        </div>
      </header>
      <main className="contenu">
        <Vue />
      </main>
      {/*
        LE JOURNAL EST HORS DES VUES, ET IL LE RESTE.
        Changer d'onglet ne doit pas effacer ce qu'on vient de lire : la question « combien
        ce filtre coûte-t-il ? » se compare d'un écran à l'autre. Il vit donc au niveau de
        l'ossature, comme le bandeau de provenance, et il est repliable mais pas fermable.
      */}
      <ZoneLog />
    </div>
  )
}

/**
 * LE COMPTE À CÔTÉ DE L'ONGLET.
 *
 * Il répond à la question qu'on se pose avant de cliquer — « est-ce qu'il y a quelque
 * chose à voir ? ». Il ne s'affiche que quand la réponse est connue : un « 0 » pendant le
 * chargement se lirait comme « rien », ce qui n'est pas la même chose.
 */
function Compteur({ cle }: { cle: Cle }) {
  const maintenant = useHorloge(5000)
  const joueurs = useJoueurs()
  const bots = useBots()

  if (cle === 'joueurs' && joueurs.statut === 'pret') {
    return <span className="compte">{joueurs.donnees.length}</span>
  }
  if (cle === 'boucliers' && joueurs.statut === 'pret') {
    // LE MÊME COMPTE QUE CELUI DE LA VUE, et c'est la seule règle qui vaille ici : un
    // onglet qui annonce 11 au-dessus d'un tableau qui en montre 8 produit deux chiffres
    // qui ne se parlent pas, et on finit par chercher les trois manquants. On compte donc
    // ce que « Encore protégées » affiche — les bases dont le bouclier n'est pas tombé.
    const n = joueurs.donnees.filter((j) => etatBouclier(j, maintenant) !== 'tombe').length
    return <span className="compte">{n}</span>
  }
  if (cle === 'bot' && bots.statut === 'pret') {
    const vivants = bots.donnees.filter((b) => maintenant - b.lastHeartbeat <= SEUIL_HORS_LIGNE_MS)
    return (
      <span className="compte">
        {vivants.length}/{bots.donnees.length}
      </span>
    )
  }
  return null
}

/**
 * LE BADGE DÉMO / LIVE — collé à la marque, visible sur les sept écrans.
 *
 * Il est à GAUCHE, contre le logo, et pas perdu au bout de la barre : la question « est-ce
 * que je regarde le terrain ou une démonstration ? » se pose au premier coup d'œil, avant
 * de lire un chiffre. C'est un lien vers les Réglages parce que la réponse à « ce n'est pas
 * le bon mode » est à un clic, pas à une recherche.
 */
function BadgeSource({ mode }: { mode: ReturnType<typeof useModeSource> }) {
  const live = mode === 'firestore'
  return (
    <a
      href="#reglages"
      className={`badge-source${live ? ' live' : ''}`}
      title={
        live
          ? 'Données réelles, lues en direct dans Firestore. Clique pour revenir en démonstration.'
          : 'Données de démonstration : rien ne vient du terrain. Clique pour choisir la source.'
      }
    >
      {live ? 'LIVE' : 'DÉMO'}
    </a>
  )
}

/**
 * QUELLE SOURCE PARLE, ET CE QUE LA CONSOLE PEUT DÉCLENCHER.
 *
 * `lectureSeule` qualifie la SOURCE — l'interface `SourceDonnees` n'a aucune méthode
 * d'écriture, et c'est toujours vrai. Mais l'écrire tel quel à côté du mode Live se
 * lirait « la console n'écrit rien », ce qui ne l'est plus : elle crée des tâches de
 * lecture. On dit donc ce que le MODE permet, pas ce que le type garantit.
 */
function EtatSource() {
  const source = useSourceActive()
  const mode = useModeSource()
  const auth = useAuth()
  return (
    <span className="tertiaire" style={{ fontSize: 11, whiteSpace: 'nowrap' }} title={source.provenance}>
      source : {source.nom}
      {mode === 'firestore' ? (
        <>
          {' · file : tâches `read`'}
          {auth.etat === 'echec' && <span style={{ color: 'var(--err)' }}> · non connecté</span>}
        </>
      ) : (
        ' · lecture seule'
      )}
    </span>
  )
}
