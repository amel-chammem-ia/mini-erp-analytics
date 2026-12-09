/**
 * Les liens de partage du tableau de bord (épisode 17). Module pur, testé par node --test.
 *
 * Règles (voir docs/partage.md) :
 * - un lien ne se devine pas : un jeton de 43 caractères tiré au hasard par l'API, jamais un numéro ;
 * - un partage fige deux dates absolues, et l'API garde la photo des chiffres : jamais « les 90 derniers jours » ;
 * - le jeton vit dans l'ancre de l'adresse (#/partage/…), que le navigateur n'envoie pas au serveur web ;
 * - ce qui ne peut pas être un jeton (« 12 ») est refusé sans interroger l'API.
 */
import { formatDate } from './format.js'
import { dateValide, jourFr } from './periode.js'

export const DUREES = [
  { jours: 1, libelle: '1 jour' },
  { jours: 7, libelle: '7 jours' },
  { jours: 30, libelle: '30 jours' },
]
export const DUREE_PAR_DEFAUT = 7
const MOTIF_JETON = /^[A-Za-z0-9_-]{43}$/
const PREFIXE = '/partage/'

export function jetonValide(jeton) {
  return typeof jeton === 'string' && MOTIF_JETON.test(jeton)
}

/** '/partage/<jeton>' → { jeton } ; '/partage/12' → { jeton: null } (mal formé) ; une autre page → null. */
export function lireCheminPartage(chemin) {
  if (typeof chemin !== 'string' || !chemin.startsWith(PREFIXE)) return null
  const jeton = chemin.slice(PREFIXE.length)
  return { jeton: jetonValide(jeton) ? jeton : null }
}

/** L'adresse à envoyer : l'application, puis le jeton dans l'ancre. */
export function adressePartage(origine, jeton) {
  if (!jetonValide(jeton)) throw new Error('Jeton de partage invalide')
  return `${String(origine).replace(/[#?].*$/, '').replace(/\/+$/, '')}/#${PREFIXE}${jeton}`
}

/**
 * Le corps de POST /api/partages : la période affichée, en dates absolues.
 * « 90 derniers jours » cliqué le 8 décembre devient { debut: '2026-09-10', fin: '2026-12-08' } :
 * ouvert le 15, le lien montre toujours ces jours-là.
 */
export function corpsPartage({ debut, fin }, duree = DUREE_PAR_DEFAUT) {
  if (!dateValide(debut) || !dateValide(fin) || fin < debut) throw new Error('Période invalide')
  if (!DUREES.some((d) => d.jours === duree)) throw new Error('Durée invalide')
  return { debut, fin, duree_jours: duree }
}

/** « Du 10/09/2026 au 08/12/2026 » */
export function libellePeriode({ debut, fin }) {
  return `Du ${jourFr(debut)} au ${jourFr(fin)}`
}

/** « Valable jusqu'au 15/12/2026 12:00 (heure de Paris) » */
export function libelleExpiration(expireLe) {
  return `Valable jusqu'au ${formatDate(expireLe)} (heure de Paris)`
}

/** Le nom du fichier PDF : analyses_2026-09-10_2026-12-08.pdf (le même que l'API). */
export function nomRapport({ debut, fin }) {
  return `analyses_${debut}_${fin}.pdf`
}

/** Le message à montrer quand un lien ne s'ouvre pas. */
export function messageLienIndisponible(erreur) {
  if (erreur?.statut === 410) {
    return "Ce lien n'est plus valable : il a expiré ou il a été révoqué. Demandez un nouveau lien à la personne qui vous l'a envoyé."
  }
  if (erreur?.statut === 404 || erreur === 'mal_forme') {
    return 'Lien de partage introuvable. Vérifiez que vous avez copié le lien en entier.'
  }
  return erreur?.message ?? 'Le lien ne peut pas être ouvert pour le moment.'
}
