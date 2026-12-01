/**
 * Mise en forme des montants et des dates (épisode 14).
 *
 * Règle : l'API calcule, l'interface affiche. Les montants arrivent en texte ("1299.90") :
 * on les met en forme sans jamais les convertir en nombre à virgule flottante, donc sans
 * aucun calcul ni arrondi. Les dates arrivent en UTC ("2026-11-30T23:30:00Z") : on les
 * affiche à l'heure de Paris (le bug de fuseau horaire de l'épisode 9).
 */

const ESPACE_FINE = ' ' // séparateur de milliers, comme Intl en français
const ESPACE_INSECABLE = ' ' // entre le montant et le symbole €
const FUSEAU = 'Europe/Paris'

/** "1299.9" → "1 299,90 €". Un texte qui n'est pas un montant donne « — », jamais un faux chiffre. */
export function formatEuros(montant) {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(montant ?? '').trim())
  if (!m) return '—'
  const [, signe, entier, decimales = ''] = m
  const milliers = entier.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_FINE)
  return `${signe ? '−' : ''}${milliers},${decimales.padEnd(2, '0')}${ESPACE_INSECABLE}€`
}

/** "20.00" → "20 %", "5.50" → "5,5 %". */
export function formatTaux(taux) {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(taux ?? '').trim())
  if (!m) return '—'
  const decimales = (m[2] ?? '').replace(/0+$/, '')
  return `${m[1]}${decimales ? `,${decimales}` : ''}${ESPACE_INSECABLE}%`
}

function parties(date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', {
      timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  )
  return p
}

/** "2026-11-30T23:30:00Z" → "01/12/2026 00:30" (heure de Paris). */
export function formatDate(iso, { heure = true } = {}) {
  const date = new Date(iso)
  if (typeof iso !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(iso) || Number.isNaN(date.getTime())) return '—'
  const p = parties(date)
  const jour = `${p.day}/${p.month}/${p.year}`
  return heure ? `${jour} ${p.hour}:${p.minute}` : jour
}

/** La valeur par défaut d'un champ <input type="datetime-local"> : maintenant, à l'heure de Paris. */
export function maintenantPourSaisie(maintenant = new Date()) {
  const p = parties(maintenant)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/**
 * Un montant tapé par l'utilisateur ("1 299,9", "1299.90", "12") → le texte envoyé à l'API ("1299.90").
 * null si ce n'est pas un montant positif à 2 décimales au plus : on ne devine jamais.
 */
export function montantSaisi(texte) {
  const brut = String(texte ?? '').replace(/[\s  ]/g, '').replace(',', '.')
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(brut)
  if (!m) return null
  return `${m[1].replace(/^0+(?=\d)/, '')}.${(m[2] ?? '').padEnd(2, '0')}`
}

export const STATUTS_VENTE = { brouillon: 'Brouillon', validee: 'Validée', annulee: 'Annulée' }
export const NIVEAUX_STOCK = { ok: 'OK', sous_seuil: 'Sous le seuil', rupture: 'Rupture' }
