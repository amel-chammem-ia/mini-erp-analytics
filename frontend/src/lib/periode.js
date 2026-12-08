/**
 * La période du tableau de bord (épisode 16).
 *
 * Règle : un tableau de bord, une seule période. Elle vit dans l'adresse
 * (#/tableau-de-bord?debut=2026-11-01&fin=2026-11-30) et chaque bloc la transmet telle quelle
 * à l'API : les indicateurs, le graphique et les classements parlent des mêmes jours.
 * Les jours sont ceux de Paris ; l'API les convertit en UTC (épisode 15).
 */

const FUSEAU = 'Europe/Paris'

export const PERIODES = [
  { code: '90j', libelle: '90 derniers jours' },
  { code: 'mois', libelle: 'Ce mois-ci' },
  { code: 'mois_precedent', libelle: 'Mois précédent' },
  { code: 'annee', libelle: 'Cette année' },
]
export const PERIODE_PAR_DEFAUT = '90j'

/** "2026-02-30" n'est pas une date : seule une vraie date au format AAAA-MM-JJ est acceptée. */
export function dateValide(texte) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texte ?? ''))
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

/** Aujourd'hui à Paris, au format AAAA-MM-JJ (le 1er décembre à 0 h 30 à Paris, c'est déjà décembre). */
export function aujourdhui(maintenant = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(maintenant).map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}`
}

/** Ajoute des jours à une date AAAA-MM-JJ, sans fuseau ni heure d'été : un calcul de calendrier. */
export function ajouterJours(jour, n) {
  const [a, m, j] = jour.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10)
}

/** Les bornes d'une période toute faite, fin incluse. */
export function periodeToute(code, maintenant = new Date()) {
  const fin = aujourdhui(maintenant)
  const [a, m] = fin.split('-')
  if (code === 'mois') return { debut: `${a}-${m}-01`, fin }
  if (code === 'mois_precedent') {
    const premier = `${a}-${m}-01`
    const finPrecedent = ajouterJours(premier, -1)
    return { debut: `${finPrecedent.slice(0, 7)}-01`, fin: finPrecedent }
  }
  if (code === 'annee') return { debut: `${a}-01-01`, fin }
  return { debut: ajouterJours(fin, -89), fin } // 90 derniers jours, aujourd'hui compris
}

/**
 * La période d'une adresse : ses paramètres debut et fin s'ils sont valides et dans l'ordre,
 * sinon la période par défaut. `code` dit quel bouton allumer ('perso' pour des dates choisies).
 */
export function lirePeriode(hash, maintenant = new Date()) {
  const requete = String(hash ?? '').split('?')[1] ?? ''
  const params = new URLSearchParams(requete)
  const debut = params.get('debut')
  const fin = params.get('fin')
  const periode = dateValide(debut) && dateValide(fin) && debut <= fin
    ? { debut, fin }
    : periodeToute(PERIODE_PAR_DEFAUT, maintenant)
  const toute = PERIODES.find((p) => {
    const b = periodeToute(p.code, maintenant)
    return b.debut === periode.debut && b.fin === periode.fin
  })
  return { ...periode, code: toute ? toute.code : 'perso' }
}

/** Le morceau de requête transmis à chaque appel de l'API : toujours le même pour tous les blocs. */
export function requetePeriode({ debut, fin }) {
  return `debut=${debut}&fin=${fin}`
}

/** L'adresse d'une période : un lien que l'on peut partager. */
export function adressePeriode(chemin, periode) {
  return `${chemin}?${requetePeriode(periode)}`
}

/** "2026-11-30" → "30/11/2026". */
export function jourFr(jour) {
  return dateValide(jour) ? jour.split('-').reverse().join('/') : '—'
}

/** Les dates saisies à la main : null si elles vont, sinon le message à afficher. */
export function erreurPeriode(debut, fin) {
  if (!dateValide(debut) || !dateValide(fin)) return 'Choisissez une date de début et une date de fin.'
  if (fin < debut) return 'La date de fin précède la date de début.'
  return null
}
