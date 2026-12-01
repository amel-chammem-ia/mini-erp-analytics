/**
 * Les formulaires (épisode 14) : un envoi à la fois, et des erreurs en français à côté du champ.
 */

/**
 * Un formulaire = un envoi. Tant que la réponse n'est pas arrivée, un second clic ne part pas.
 * Le verrou se pose dès le premier clic, avant même que React ait redessiné le bouton :
 * un double clic envoie deux événements avant le rendu suivant.
 */
export function creerVerrou() {
  let occupe = false
  return {
    get occupe() {
      return occupe
    },
    /** Lance l'action si le verrou est libre ; sinon renvoie null sans rien envoyer. */
    async envoyer(action) {
      if (occupe) return null
      occupe = true
      try {
        return await action()
      } finally {
        occupe = false
      }
    },
  }
}

// Messages de Pydantic (en anglais, parfois avec une expression régulière) → phrases pour l'utilisateur.
function messageFrancais(erreur) {
  const ctx = erreur?.ctx ?? {}
  switch (erreur?.type) {
    case 'missing':
      return 'Champ obligatoire'
    case 'string_too_short':
      return ctx.min_length === 1 ? 'Champ obligatoire' : `${ctx.min_length} caractères au minimum`
    case 'string_too_long':
      return `${ctx.max_length} caractères au maximum`
    case 'string_pattern_mismatch':
      return 'Format invalide'
    case 'greater_than_equal':
      return `Doit être supérieur ou égal à ${ctx.ge}`
    case 'greater_than':
      return `Doit être supérieur à ${ctx.gt}`
    case 'less_than_equal':
      return `Doit être inférieur ou égal à ${ctx.le}`
    case 'int_parsing':
    case 'int_type':
      return 'Nombre entier attendu'
    case 'decimal_parsing':
    case 'decimal_type':
      return 'Montant invalide'
    case 'decimal_max_places':
      return '2 décimales au maximum'
    case 'decimal_max_digits':
      return 'Montant trop grand'
    case 'too_short':
      return 'Ajoutez au moins une ligne'
    case 'literal_error':
      return 'Valeur non autorisée'
    case 'value_error':
      return String(erreur.msg ?? '').replace(/^Value error, /, '')
    default:
      return 'Valeur invalide'
  }
}

/**
 * Le détail d'un 422 de FastAPI, rangé par champ : { email: '…', _general: '…' }.
 * `precisions` remplace un message par champ : { email: 'Adresse e-mail invalide' }.
 */
export function erreursParChamp(details, precisions = {}) {
  const erreurs = {}
  for (const erreur of Array.isArray(details) ? details : []) {
    const loc = Array.isArray(erreur?.loc) ? erreur.loc.filter((x) => x !== 'body') : []
    const champ = loc.length ? loc.join('.') : '_general'
    if (erreurs[champ]) continue // le premier message suffit
    erreurs[champ] = (erreur?.type !== 'missing' && precisions[champ]) || messageFrancais(erreur)
  }
  return erreurs
}
