/**
 * La session dans le navigateur (épisode 13) : le jeton et son heure d'expiration.
 *
 * Règles :
 * - le jeton est gardé dans sessionStorage : il survit à un rafraîchissement de la page
 *   et disparaît quand on ferme l'onglet ;
 * - l'heure d'expiration vient de l'API (champ expire_dans) : on ne décode pas le jeton ;
 * - une session absente, illisible ou expirée vaut « pas de session », et on l'efface.
 *
 * Le stockage est passé en paramètre : en production c'est window.sessionStorage,
 * dans les tests un simple objet en mémoire.
 */

export const CLE_SESSION = 'mini-erp.session'

/** On arrête d'utiliser le jeton 30 secondes avant l'API, pour ne pas l'envoyer à la dernière seconde. */
export const MARGE_MS = 30_000

export function creerSession(jeton, expireDansSecondes, maintenant = Date.now()) {
  if (typeof jeton !== 'string' || jeton === '') throw new Error('Jeton manquant')
  if (!Number.isFinite(expireDansSecondes) || expireDansSecondes <= 0) {
    throw new Error('Durée de validité invalide')
  }
  return { jeton, expireLe: maintenant + expireDansSecondes * 1000 }
}

export function estExpiree(session, maintenant = Date.now()) {
  return !session || maintenant >= session.expireLe - MARGE_MS
}

export function msAvantExpiration(session, maintenant = Date.now()) {
  return Math.max(0, session.expireLe - MARGE_MS - maintenant)
}

export function sauverSession(stockage, session) {
  stockage.setItem(CLE_SESSION, JSON.stringify(session))
}

export function lireSession(stockage, maintenant = Date.now()) {
  let session = null
  try {
    session = JSON.parse(stockage.getItem(CLE_SESSION))
  } catch {
    session = null
  }
  const lisible =
    session !== null &&
    typeof session === 'object' &&
    typeof session.jeton === 'string' &&
    session.jeton !== '' &&
    Number.isFinite(session.expireLe)
  if (!lisible || estExpiree(session, maintenant)) {
    stockage.removeItem(CLE_SESSION)
    return null
  }
  return session
}

export function effacerSession(stockage) {
  stockage.removeItem(CLE_SESSION)
}
