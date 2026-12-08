/**
 * La géométrie des graphiques du tableau de bord (épisode 16).
 *
 * Règle : une barre part toujours de zéro. Un axe qui commence à 7 000 € ferait paraître
 * septembre (13 914,80 €) quarante fois plus haut que novembre (7 174,00 €), au lieu de deux fois.
 *
 * Les montants arrivent en texte ("13914.80") et s'affichent tels quels (formatEuros).
 * On les convertit en nombre ici pour une seule chose : la hauteur d'une barre, en pixels.
 * Aucun montant affiché n'est calculé par l'interface.
 */

/** Le nombre qui sert à dessiner : jamais affiché. Un texte qui n'est pas un montant positif dessine 0. */
export function valeurPourDessin(texte) {
  const m = /^\d+(?:\.\d{1,2})?$/.exec(String(texte ?? '').trim())
  return m ? Number(texte) : 0
}

/** Un pas « rond » : 1, 2, 2,5 ou 5 fois une puissance de dix. */
function pasRond(brut) {
  const puissance = 10 ** Math.floor(Math.log10(brut))
  for (const f of [1, 2, 2.5, 5, 10]) if (f * puissance >= brut) return f * puissance
  return 10 * puissance
}

/**
 * L'échelle d'un graphique : de 0 au premier multiple rond au-dessus de la plus grande valeur.
 * { max, graduations: [0, pas, 2 pas, …, max] }. Sans valeur positive : max = 0, une seule graduation.
 */
export function echelle(textes, nbGraduations = 4) {
  const plusGrande = Math.max(0, ...textes.map(valeurPourDessin))
  if (plusGrande === 0) return { max: 0, graduations: [0] }
  const pas = pasRond(plusGrande / nbGraduations)
  const max = pas * Math.ceil(plusGrande / pas)
  const graduations = []
  for (let v = 0; v <= max + pas / 2; v += pas) graduations.push(Math.round(v * 100) / 100)
  return { max, graduations }
}

/** La longueur d'une barre, en pixels, proportionnelle à sa valeur : 0 € → 0 pixel. */
export function longueurBarre(texte, max, longueurTotale) {
  if (max <= 0) return 0
  return Math.round((valeurPourDessin(texte) / max) * longueurTotale)
}

/** 15000 → "15 000 €" (graduations rondes, sans centimes). */
export function libelleGraduation(valeur) {
  return `${String(Math.round(valeur)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} €`
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

/** "2026-11" → "nov. 2026". */
export function libelleMois(mois) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(mois ?? ''))
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${MOIS[+m[2] - 1]} ${m[1]}` : '—'
}
