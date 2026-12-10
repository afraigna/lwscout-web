/**
 * VUE 5 — SUIVI VS. La semaine du duel, jour par jour.
 *
 * CET ÉCRAN EST LE MIROIR WEB DE CELUI DE L'APK (CANA-44/48/54/55). Même contrat, même
 * vocabulaire, mêmes arbitrages — un écran qui diverge serait un bug, pas un choix. Ce
 * qui change, c'est la mise en page : le web affiche la semaine plus dense et sait la
 * copier dans un tableur.
 *
 * ── LES SIX RÈGLES REPRISES TELLES QUELLES DE L'ANDROID ─────────────────────────────
 *
 * 1. **On identifie par `alliance_id`, JAMAIS par le tag.** Les tags se répètent d'un
 *    royaume à l'autre, et deux alliances homonymes dans un duel feraient basculer la
 *    moitié des lignes dans le mauvais camp, sans la moindre erreur visible.
 * 2. **`notre: null` n'est pas `notre: false`.** null = « on ne sait pas laquelle est la
 *    nôtre » ; marquer dans le doute ferait passer une incertitude pour un constat.
 * 3. **Le filtre agit sur les LIGNES, et nulle part ailleurs.** Ni sur le total du jour,
 *    ni sur le face-à-face : ce sont les chiffres du DUEL, et les amputer de moitié parce
 *    qu'on regarde un camp donnerait un total faux sous un intitulé juste.
 * 4. **Un jour sans relevé n'est pas un échec.** Il s'affiche à 0, avec son explication.
 *    Son sous-onglet se grise mais reste ouvrable — c'est en l'ouvrant qu'on lit pourquoi
 *    il est vide ; un onglet qui refuse de s'ouvrir ne peut pas expliquer son vide.
 * 5. **Ce qui n'a pas été demandé est écrit noir sur blanc**, en pied d'écran, avec le
 *    coût. Une troncature qu'on ne voit pas se lit « tout est couvert ».
 * 6. **Lecture seule.** Aucun score ne part dans le chat : aucun bouton d'envoi, ni
 *    global ni en bout de ligne.
 */

import { useMemo, useState } from 'react'
import { duree, nombre } from '../data/format'
import { useHorloge, useSuiviVs } from '../data/hooks'
import type { AllianceVs, ContratVs, ReleveVs } from '../data'
import { BoutonCopier } from '../ui/BoutonCopier'
import { Avertissement, EnteteVue, Flux, Vide } from '../ui/Briques'

/** Six jours puis le cumul. `VS_TOTAL` et le dernier jour sont deux constantes distinctes. */
const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Total'] as const
const VS_TOTAL = 6

/**
 * Le code du filtre. `AUCUN` n'est pas une quatrième position : c'est « le défaut n'a pas
 * encore été remplacé par un choix ». Les codes sont STABLES — figer « adverse » à 2
 * empêche qu'il se fasse lire « notre » le jour où un segment disparaît.
 */
const F_AUCUN = -1
const F_TOUS = 0
const F_NOTRE = 1
const F_ADVERSE = 2

/** Le relevé d'un sous-onglet : 0-5 = lundi→samedi, 6 = le cumul. */
const releveDe = (vs: ContratVs, i: number): ReleveVs | undefined =>
  i >= VS_TOTAL ? vs.total : vs.jours[i]

/**
 * L'ALLIANCE ADVERSE — celle qui n'est pas la nôtre, CONSTATÉE sur `alliance_id`.
 *
 * On balaie le cumul d'abord, puis les jours : le cumul porte les deux alliances dès
 * qu'un seul jour a été joué, ce qui donne au segment un libellé stable quand on passe
 * d'un sous-onglet à l'autre — y compris sur un jour vide, dont la liste d'alliances est
 * absente. Sans notre alliance, pas d'adverse : « l'autre » n'a pas de sens tant qu'on ne
 * sait pas laquelle est la nôtre. On rend `null` plutôt qu'un pari.
 */
function adverseDe(vs: ContratVs, notreAid: string): AllianceVs | null {
  if (!notreAid) return null
  for (const r of [vs.total, ...vs.jours]) {
    for (const a of r?.alliances ?? []) {
      if (a.alliance_id && a.alliance_id !== notreAid) return a
    }
  }
  return null
}

/** Le TAG, court et fait pour ça ; le nom complet seulement en secours. */
const libelleAlliance = (a: AllianceVs | null): string => (a ? a.tag || a.nom : '')

/**
 * Le contrat nomme les jours en minuscules (`"jeudi"`). On les met en capitale en tête de
 * phrase et on les laisse en minuscules au milieu — pas l'inverse.
 */
const capitale = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const minuscule = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)

/** D'où vient le chiffre, et de quand il date. Un chiffre sans sa fraîcheur ne se vérifie pas. */
function provenance(r: ReleveVs | undefined): string {
  if (!r) return 'aucune donnée'
  if (r.vide) return 'aucun relevé — tout à 0'
  const src = r.source === 'jeu' ? 'relevé du jeu' : r.source === 'archive' ? 'archive locale' : 'source inconnue'
  const quand = r.age === null ? '' : r.age < 90 ? ', à l’instant' : `, il y a ${duree(r.age * 1000)}`
  return `${src}${quand} · ${nombre(r.effectif)} joueur(s)`
}

export function VueSuiviVs() {
  useHorloge(30_000) // l'âge des relevés vieillit à l'écran, sans agiter les chiffres
  const flux = useSuiviVs()
  const [filtre, setFiltre] = useState(F_AUCUN)

  const vs = flux.donnees

  // Le sous-onglet s'ouvre sur le jour courant du duel — celui que le CONTRAT annonce
  // (heure du serveur), jamais l'horloge du navigateur. Tant que le contrat n'est pas là,
  // on reste sur lundi plutôt que de parier.
  const [ancre, setAncre] = useState<number | null>(null)
  const ouvert = ancre ?? (vs ? Math.min(Math.max(vs.aujourdhui, 1), 6) - 1 : 0)

  const calculs = useMemo(() => {
    if (!vs) return null
    const notre = vs.alliance
    const notreAid = notre?.alliance_id ?? ''
    const adverse = adverseDe(vs, notreAid)
    const adverseAid = adverse?.alliance_id ?? ''
    // LE FILTRE EFFECTIF, confronté à ce que le contrat sait nommer. Trois replis, et
    // aucun n'est silencieux : le segment correspondant disparaît, donc la position
    // affichée reste vraie.
    const actif = !notreAid
      ? F_TOUS
      : filtre === F_AUCUN
        ? F_NOTRE
        : filtre === F_ADVERSE && !adverseAid
          ? F_TOUS
          : filtre
    const aidFiltre = actif === F_NOTRE ? notreAid : actif === F_ADVERSE ? adverseAid : ''
    const nomFiltre = actif === F_NOTRE ? libelleAlliance(notre) : actif === F_ADVERSE ? libelleAlliance(adverse) : ''
    return { notre, notreAid, adverse, adverseAid, actif, aidFiltre, nomFiltre }
  }, [vs, filtre])

  return (
    <>
      <EnteteVue
        titre="Suivi VS"
        quoi="La semaine du duel : chaque jour, le face-à-face des deux alliances et le classement des joueurs. Lecture seule — aucun score ne part dans le chat du jeu."
      />

      {/*
        LE BLANC LIVE EST DIFFÉRENT ICI, et il doit l'être : les autres écrans lisent une
        collection Firestore, celui-ci non. Le contrat `scores_vs` est un contrat MOTEUR du
        daemon, hors schéma (voir le bloc d'avertissement de `types.ts`) : laisser le message
        par défaut — « le worker bot n’a pas encore écrit » — ferait attendre une donnée qui
        n'a aucun chemin pour arriver.
      */}
      <Flux
        etat={flux}
        quoi="Chargement des scores..."
        titreVide="Les scores VS ne sont pas dans Firestore"
        quoiVide={
          'Cet écran lit le contrat moteur `scores_vs` du daemon, qui n’est AUCUNE des trois ' +
            'collections du schéma (tasks, bots, players).\n' +
            'Sa source réelle reste à trancher — c’est la question ouverte du rapport CANA-56. ' +
            'En attendant, repasse en Démo pour voir l’écran tel qu’il est conçu.'
        }
      >
        {(contrat) => {
          if (!contrat) {
            return (
              <Vide
                titre="Aucun relevé"
                quoi={
                  'Les scores du duel n’ont pas encore été relevés.\n' +
                  'Les jours à venir ne sont jamais demandés au jeu — ils n’ont pas été joués.'
                }
              />
            )
          }
          // `erreur` non vide veut dire, dans le contrat, que RIEN n'a pu être servi —
          // ni le jeu, ni l'archive. C'est le seul cas où l'écran est rouge et vide.
          if (contrat.erreur) {
            return <Vide ton="rouge" titre="Scores indisponibles" quoi={contrat.erreur} />
          }
          const c = calculs!
          const releve = releveDe(contrat, ouvert)
          const vide = !releve || releve.vide
          const joueurs = releve?.joueurs ?? []
          const retenus = c.aidFiltre ? joueurs.filter((j) => j.alliance_id === c.aidFiltre) : joueurs
          // Les segments se construisent sur ce que le contrat sait NOMMER : un segment
          // au libellé vide promettrait un filtre impossible à relire une fois choisi.
          const segments: [number, string][] = [[F_TOUS, 'Tous']]
          if (libelleAlliance(c.notre)) segments.push([F_NOTRE, libelleAlliance(c.notre)])
          if (libelleAlliance(c.adverse)) segments.push([F_ADVERSE, libelleAlliance(c.adverse)])

          return (
            <>
              {contrat.avertissement && <Avertissement ton="ambre">⚠ {contrat.avertissement}</Avertissement>}

              {/* NOTRE ALLIANCE, NOMMÉE. C'est elle que le liseret vert marque dans la
                  liste ; sans ce rappel, la couleur ne voudrait rien dire. Absente = le
                  contrat ne sait pas laquelle est la nôtre, et on n'écrit alors AUCUN nom
                  plutôt qu'un nom à moitié vrai. */}
              {c.notre ? (
                <p style={{ color: 'var(--acc)', fontSize: 12, margin: '0 0 12px' }}>
                  Ton alliance : {c.notre.nom} [{c.notre.tag}]
                </p>
              ) : (
                <Avertissement ton="ambre">
                  Le relevé ne dit pas laquelle des deux alliances est la tienne : aucune ligne n’est
                  marquée en vert, et le filtre reste sur « Tous ».
                </Avertissement>
              )}

              <div className="rangee">
                {/* Les sous-onglets. Un jour sans relevé se GRISE mais reste ouvrable. */}
                <div className="segments" role="group" aria-label="Jour du duel">
                  {JOURS_COURTS.map((lib, i) => {
                    const r = releveDe(contrat, i)
                    return (
                      <button
                        key={lib}
                        type="button"
                        className={`segment${!r || r.vide ? ' segment-sans-releve' : ''}`}
                        aria-pressed={i === ouvert}
                        onClick={() => setAncre(i)}
                      >
                        {lib}
                      </button>
                    )
                  })}
                </div>
                {/* UN SEUL SEGMENT N'EST PAS UN CHOIX : la rangée disparaît plutôt
                    d'afficher un « Tous » solitaire qui ferait croire à un filtre. */}
                {segments.length >= 2 && (
                  <div className="segments" role="group" aria-label="Alliance">
                    {segments.map(([code, lib]) => (
                      <button
                        key={code}
                        type="button"
                        className="segment"
                        aria-pressed={code === c.actif}
                        onClick={() => setFiltre(code)}
                      >
                        {lib}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* LA CARTE DU JOUR : son nom, son total, sa provenance, et le face-à-face.
                  Le filtre ne la touche PAS — ce sont les chiffres du duel. */}
              <div className="carte" style={{ marginBottom: 12 }}>
                <div className="entete-releve">
                  <h2>{releve?.nom || JOURS_COURTS[ouvert]}</h2>
                  <span className={`somme-jour${vide ? ' somme-vide' : ''}`}>{nombre(releve?.somme ?? 0)}</span>
                </div>
                <div className="secondaire" style={{ fontSize: 11.5, color: vide ? 'var(--warn)' : undefined }}>
                  {provenance(releve)}
                </div>
                <FaceAFace releve={releve} notreAid={c.notreAid} />
              </div>

              {joueurs.length === 0 ? (
                <BlocVide contrat={contrat} ouvert={ouvert} />
              ) : retenus.length === 0 ? (
                // Le filtre a tout écarté : situation différente d'un jour sans relevé.
                // Les scores sont là, c'est le camp choisi qui n'a personne ce jour-là.
                <Vide
                  ton="ambre"
                  titre={`Aucun joueur de ${c.nomFiltre} dans ce relevé`}
                  quoi={`Le relevé compte ${nombre(joueurs.length)} joueur(s) — bascule sur « Tous » pour les voir.`}
                />
              ) : (
                <>
                  <div className="rangee" style={{ justifyContent: 'space-between' }}>
                    <span className={c.aidFiltre ? 'filtre-actif' : 'tertiaire'} style={{ fontSize: 11.5 }}>
                      {c.aidFiltre
                        ? `Filtre ${c.nomFiltre} · ${nombre(retenus.length)} joueur(s) sur ${nombre(joueurs.length)}`
                        : `${nombre(retenus.length)} joueur(s)`}
                    </span>
                    <BoutonCopier
                      quoi="score"
                      entetes={['rang', 'uid', 'joueur', 'alliance', 'tag', 'royaume', 'score']}
                      lignes={retenus.map((j) => [
                        j.rang,
                        j.uid,
                        j.nom,
                        j.alliance,
                        j.tag,
                        j.serveur,
                        j.score, // brut : un tableur doit pouvoir sommer
                      ])}
                    />
                  </div>
                  <div className="cadre-tableau">
                    <table className="donnees">
                      <thead>
                        <tr>
                          <th className="num">Rang</th>
                          <th>Joueur</th>
                          <th>Alliance</th>
                          <th className="num">Royaume</th>
                          <th className="num">Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {retenus.map((j) => (
                          // `notre` vaut true / false / null, et null n'est pas false :
                          // on ne marque que ce que le contrat a tranché.
                          <tr key={j.uid} className={j.notre === true ? 'notre' : undefined}>
                            <td className="num tertiaire">{j.rang}</td>
                            <td>
                              <span className="nom">{j.nom}</span>
                            </td>
                            <td className="secondaire">{j.tag}</td>
                            <td className="num">{j.serveur || '—'}</td>
                            <td className="num">{nombre(j.score)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <PiedContrat contrat={contrat} />
            </>
          )
        }}
      </Flux>
    </>
  )
}

/**
 * LE FACE-À-FACE DES DEUX ALLIANCES. C'est un DUEL, et le total d'en face est la première
 * chose qu'on vient vérifier. Groupé par `alliance_id`, jamais par tag.
 */
function FaceAFace({ releve, notreAid }: { releve: ReleveVs | undefined; notreAid: string }) {
  const alliances = releve?.alliances ?? []
  if (alliances.length === 0) return null
  const max = Math.max(1, ...alliances.map((a) => a.total))
  return (
    <div className="duel">
      {alliances.map((a) => {
        const notre = Boolean(notreAid) && a.alliance_id === notreAid
        return (
          <div key={a.alliance_id} className={`duel-ligne${notre ? ' notre' : ''}`}>
            <span className="duel-nom" title={`${a.nom} [${a.tag}]`}>
              {a.nom} [{a.tag}]
            </span>
            <span className="duel-jauge">
              <i style={{ width: `${Math.round((a.total / max) * 100)}%` }} />
            </span>
            <span className="duel-score num">{nombre(a.total)}</span>
          </div>
        )
      })}
    </div>
  )
}

/**
 * LE BLANC D'UN JOUR, EXPLIQUÉ — et il y a trois raisons différentes d'être vide.
 *
 * Un jour à venir, un jour passé jamais relevé et un jour joué sans score n'appellent pas
 * le même geste. Les confondre sous un « aucune donnée » unique ferait chercher une panne
 * là où il n'y en a pas (décision de Canard du 2026-12-07).
 */
function BlocVide({ contrat, ouvert }: { contrat: ContratVs; ouvert: number }) {
  const jour = ouvert + 1
  // LE NOM VIENT DU CONTRAT, l'abréviation n'est qu'un repli. « Jeu n'a pas encore été
  // joué » se lit de travers ; « Jeudi n'a pas encore été joué » se lit. C'est le moteur
  // qui nomme les jours — les six mots courts ne servent qu'aux onglets.
  const nomJour = capitale(releveDe(contrat, ouvert)?.nom || JOURS_COURTS[ouvert])
  if (ouvert >= VS_TOTAL) {
    return (
      <Vide
        titre="Cumul vide"
        quoi={'Aucun jour de la semaine n’a encore été relevé, donc le cumul est à 0.\nCe n’est pas un échec de chargement.'}
      />
    )
  }
  if (jour > contrat.aujourdhui) {
    return (
      <Vide
        titre={`${nomJour} n’a pas encore été joué`}
        quoi={
          `Le duel en est au jour ${contrat.aujourdhui} (heure du serveur, pas celle de ton navigateur).\n` +
          'Les jours à venir ne sont jamais demandés au jeu : ce serait du trafic pour des zéros.'
        }
      />
    )
  }
  return (
    <Vide
      ton="ambre"
      titre={`Aucun relevé pour ${minuscule(nomJour)}`}
      quoi={
        'Ce jour est passé, mais aucun score n’a été capté ni archivé pour lui.\n' +
        'Les autres jours de la semaine restent affichés — rien n’a été effacé.'
      }
    />
  )
}

/**
 * LE PIED : la semaine, le royaume, LE COÛT, et ce qui n'a PAS été demandé.
 *
 * Le coût se dit, toujours. Un bouton dont personne ne connaît le prix finit par coûter
 * cher (leçon CANA-37) ; le contrat porte ces chiffres pour que l'écran n'ait rien à
 * recalculer, et le `journal` existe exactement pour nommer ce qui manque.
 */
function PiedContrat({ contrat }: { contrat: ContratVs }) {
  const c = contrat.cout
  return (
    <div className="journal">
      Semaine {contrat.semaine}
      {contrat.royaume > 0 && ` · royaume ${contrat.royaume}`}
      {'\n'}
      {nombre(c.requetes)} requête(s), {nombre(c.octets)} octet(s), {nombre(c.archive)} depuis l’archive
      {c.ignores > 0 && `, ${nombre(c.ignores)} non demandé(s)`} ({c.duree} s)
      {contrat.journal.map((l) => `\n· ${l}`).join('')}
    </div>
  )
}
