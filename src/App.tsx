/**
 * L'OSSATURE : sept vues, une barre, et un bandeau qui ne ment pas sur la provenance.
 *
 * ── LA NAVIGATION TIENT EN VINGT LIGNES, ET C'EST VOULU ─────────────────────────────
 *
 * Pas de routeur. Un `hash` (`#joueurs`, `#vs`, …) suffit pour que chaque vue ait son
 * adresse, qu'on puisse l'envoyer à quelqu'un et que le bouton « précédent » du
 * navigateur fonctionne. Une dépendance de plus pour sept écrans serait de
 * l'architecture pour l'architecture — et il faudra encore la mettre à jour dans six mois.
 *
 * ── LA BARRE A MAIGRI EN V3 (CANA-67) ───────────────────────────────────────────────
 *
 * Trois choses sont parties, et chacune pour une raison :
 *
 *   • **Les soulignés.** Les onglets étaient des `<a>` sans `text-decoration` : le
 *     navigateur les soulignait tous. Une barre de navigation soulignée, ce n'est pas un
 *     parti pris, c'est un oubli.
 *   • **Les compteurs.** « Joueurs 42 » répondait à une question qu'on ne se pose pas
 *     avant de cliquer, et il obligeait la barre à s'abonner aux joueurs ET aux bots sur
 *     les sept écrans — une lecture Firestore permanente pour deux nombres décoratifs.
 *   • **Deux onglets.** « État du bot » et « Réglages » ne sont pas des pages de données :
 *     l'un dit si la machine tourne, l'autre règle la console. Ils passent à droite, en
 *     icônes — une tête de robot dont la COULEUR porte l'état (rouge tout éteint, ambre
 *     partiel, vert tout va bien), et une roue dentée.
 *
 * La tête de robot est le seul endroit de la barre qui s'abonne encore à quelque chose, et
 * c'est assumé : savoir d'un coup d'œil qu'aucun bot ne bat vaut sa lecture.
 */

import { useEffect, useState } from 'react'
import { useModeSource, useSourceActive } from './data'
import { useAuth } from './data/auth'
import { emulateurFirestore, projetFirebase } from './data/firebase'
import { useBots, useHorloge } from './data/hooks'
import { SEUIL_HORS_LIGNE_MS } from './data/format'
import { IconeRobot, IconeRoue } from './ui/Icones'
import { Toasts } from './ui/Toast'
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

/** Les pages de données, dans l'ordre de la barre. Le bot et les réglages sont à droite. */
const PAGES: readonly Cle[] = ['joueurs', 'boucliers', 'chasse', 'taches', 'vs']

function cleDuHash(): Cle {
  const h = window.location.hash.replace('#', '')
  return (VUES.find((v) => v.cle === h)?.cle ?? 'joueurs') as Cle
}

const titreDe = (cle: Cle) => VUES.find((v) => v.cle === cle)!.titre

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
            « lecture seule » — ce serait faux : les boutons de recherche créent de vraies
            tâches que des bots exécutent dans le jeu. Ce qui reste vrai, et qui doit rester
            écrit, c'est qu'AUCUN message ne part dans le chat : le partage n'est pas branché.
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
                <code>{projetFirebase() ?? '(projet inconnu)'}</code>. Les boutons de recherche
                créent de <strong>vraies tâches</strong> <code>effect: "read"</code> qu’un bot
                exécute dans le jeu ; <strong>aucun message n’est posté dans le chat</strong> —
                le partage n’est pas branché.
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
            {PAGES.map((c) => (
              <a key={c} href={`#${c}`} className="onglet" aria-current={c === cle ? 'page' : undefined}>
                {titreDe(c)}
              </a>
            ))}
          </nav>
          <div className="nav-icones">
            <EtatSource />
            <TeteBot actif={cle === 'bot'} />
            <a
              href="#reglages"
              className="icone-nav"
              aria-current={cle === 'reglages' ? 'page' : undefined}
              aria-label="Réglages"
              title="Réglages — source des données, UID, identification."
            >
              <IconeRoue />
            </a>
          </div>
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
      {/* Les accusés de réception des gestes de ligne — ils se superposent, ils ne poussent rien. */}
      <Toasts />
    </div>
  )
}

/**
 * LA TÊTE DE ROBOT — l'état des bots, en une couleur, dans la barre.
 *
 * Rouge : personne ne bat, la file n'avancera pas. Ambre : une partie des bots seulement —
 * un bot sur deux, c'est la moitié des royaumes qu'on croit couverts et qui ne le sont
 * pas. Vert : tous battent. La règle de vie est celle du schéma (§1.3) et elle ne se
 * discute pas à l'affichage : **plus de 60 s sans battement = hors-ligne**, quel que soit
 * ce que le champ `status` raconte.
 *
 * Gris tant que la lecture n'a rien rendu : un rouge pendant le chargement se lirait
 * « tout est mort », ce qui n'est pas la même chose que « on ne sait pas encore ».
 */
function TeteBot({ actif }: { actif: boolean }) {
  const bots = useBots()
  const maintenant = useHorloge(5000)

  const liste = bots.statut === 'pret' ? bots.donnees : []
  const vivants = liste.filter((b) => maintenant - b.lastHeartbeat <= SEUIL_HORS_LIGNE_MS).length
  const ton =
    bots.statut !== 'pret'
      ? 'inconnu'
      : vivants === 0
        ? 'rouge'
        : vivants === liste.length
          ? 'vert'
          : 'ambre'

  const titre =
    bots.statut !== 'pret'
      ? 'État du bot — lecture en cours.'
      : liste.length === 0
        ? 'État du bot — aucun bot déclaré : personne ne peut prendre une tâche.'
        : vivants === 0
          ? `État du bot — AUCUN des ${liste.length} bot(s) ne bat depuis moins de 60 s : la file n’avancera pas.`
          : vivants === liste.length
            ? `État du bot — ${vivants} bot(s) sur ${liste.length} battent. Tout va bien.`
            : `État du bot — ${vivants} bot(s) sur ${liste.length} battent seulement.`

  return (
    <a
      href="#bot"
      className={`icone-nav robot ${ton}`}
      aria-current={actif ? 'page' : undefined}
      aria-label={titre}
      title={titre}
    >
      <IconeRobot />
    </a>
  )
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
    <span className="tertiaire etat-source" title={source.provenance}>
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
