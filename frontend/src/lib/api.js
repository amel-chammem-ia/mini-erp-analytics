/**
 * Le seul point d'entrée vers l'API (épisode 13).
 *
 * - il ajoute le jeton à chaque requête ;
 * - 401 sur une requête avec jeton : la session est finie, on prévient l'application
 *   (retour à l'écran de connexion, puis à la même page) ;
 * - 403 : le rôle ne permet pas l'action, on affiche un message sans déconnecter ;
 * - chaque erreur devient une ErreurApi avec un message lisible en français.
 *
 * fetch, la lecture du jeton et la réaction à une session expirée sont passés en
 * paramètres : les tests les remplacent par des fonctions simples.
 */

export const MESSAGES = {
  reseau: "L'API ne répond pas. Vérifiez que « docker compose up » est lancé.",
  sessionExpiree: 'Votre session a expiré : reconnectez-vous.',
  interdit: 'Votre rôle ne permet pas cette action.',
  serveur: 'Erreur du serveur : réessayez dans un instant.',
}

export class ErreurApi extends Error {
  /**
   * @param {'reseau'|'session_expiree'|'identifiants'|'interdit'|'validation'|'trop_de_tentatives'|'serveur'|'requete'} type
   */
  constructor(type, message, statut = null, details = null) {
    super(message)
    this.name = 'ErreurApi'
    this.type = type
    this.statut = statut
    this.details = details // pour un 422 : la liste brute de FastAPI, rangée par champ dans formulaire.js
  }
}

/** FastAPI répond { detail: "texte" } ou, pour une validation, { detail: [{ loc, msg }, ...] }. */
export function messageDepuisDetail(corps) {
  const detail = corps?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((erreur) => {
        const champ = Array.isArray(erreur?.loc) ? erreur.loc.filter((x) => x !== 'body').join('.') : ''
        return champ ? `${champ} : ${erreur.msg}` : String(erreur?.msg ?? '')
      })
      .join(' ; ')
  }
  return null
}

async function lireCorps(reponse) {
  if (reponse.status === 204) return null
  const texte = await reponse.text()
  if (!texte) return null
  try {
    return JSON.parse(texte)
  } catch {
    return { detail: texte }
  }
}

export function creerApi({ fetch, lireJeton, surSessionExpiree }) {
  async function requete(methode, chemin, corps, { sansJeton = false, fichier = false, enTetes = {} } = {}) {
    const entetes = { Accept: fichier ? '*/*' : 'application/json', ...enTetes }
    if (corps !== undefined) entetes['Content-Type'] = 'application/json'
    const jeton = sansJeton ? null : lireJeton()
    if (jeton) entetes.Authorization = `Bearer ${jeton}`

    let reponse
    try {
      reponse = await fetch(chemin, {
        method: methode,
        headers: entetes,
        body: corps === undefined ? undefined : JSON.stringify(corps),
      })
    } catch {
      throw new ErreurApi('reseau', MESSAGES.reseau)
    }

    if (reponse.ok && fichier) return reponse.blob()
    const donnees = await lireCorps(reponse)
    if (reponse.ok) return donnees

    const statut = reponse.status
    const detail = messageDepuisDetail(donnees)
    if (statut === 401 && !sansJeton) {
      surSessionExpiree()
      throw new ErreurApi('session_expiree', MESSAGES.sessionExpiree, statut)
    }
    if (statut === 401) throw new ErreurApi('identifiants', detail ?? 'Identifiants incorrects', statut)
    if (statut === 403) throw new ErreurApi('interdit', detail ?? MESSAGES.interdit, statut)
    if (statut === 422) throw new ErreurApi('validation', 'Certains champs sont à corriger.', statut, donnees?.detail ?? null)
    if (statut === 429) throw new ErreurApi('trop_de_tentatives', detail ?? 'Trop de tentatives', statut)
    if (statut >= 500) throw new ErreurApi('serveur', MESSAGES.serveur, statut)
    throw new ErreurApi('requete', detail ?? `Erreur ${statut}`, statut)
  }

  return {
    get: (chemin) => requete('GET', chemin),
    post: (chemin, corps) => requete('POST', chemin, corps),
    put: (chemin, corps) => requete('PUT', chemin, corps),
    patch: (chemin, corps) => requete('PATCH', chemin, corps),
    supprimer: (chemin) => requete('DELETE', chemin),
    /** Un fichier (la facture PDF) : le jeton part dans l'en-tête, jamais dans l'adresse. */
    telecharger: (chemin) => requete('GET', chemin, undefined, { fichier: true }),
    /**
     * Un lien de partage (épisode 17) : sans session, le jeton du lien dans l'en-tête X-Jeton-Partage,
     * jamais dans l'adresse. 404 : lien introuvable ; 410 : lien expiré ou révoqué.
     */
    lirePartage: (jeton) =>
      requete('GET', '/api/partages/tableau', undefined, { sansJeton: true, enTetes: { 'X-Jeton-Partage': jeton } }),
    telechargerPartage: (jeton) =>
      requete('GET', '/api/partages/rapport.pdf', undefined,
        { sansJeton: true, fichier: true, enTetes: { 'X-Jeton-Partage': jeton } }),
    /** La connexion part sans jeton : un 401 y veut dire « identifiants incorrects », pas « session expirée ». */
    connexion: (email, motDePasse) =>
      requete('POST', '/api/auth/connexion', { email, mot_de_passe: motDePasse }, { sansJeton: true }),
  }
}
