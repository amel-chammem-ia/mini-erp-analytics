import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { MESSAGES, creerApi } from '../lib/api.js'
import { creerSession, effacerSession, lireSession, msAvantExpiration, sauverSession } from '../lib/session.js'

/**
 * La session de l'utilisateur, partagée par toute l'application (épisode 13).
 *
 * etat : 'chargement' (on relit la session après un rafraîchissement),
 *        'deconnecte' (écran de connexion) ou 'connecte'.
 * utilisateur : la réponse de GET /api/auth/moi (nom, rôle, droits).
 * message : la raison du retour à l'écran de connexion (session expirée, API injoignable…).
 * api : le client API, qui ajoute le jeton et gère les 401.
 */
const SessionContext = createContext(null)

export function SessionProvider({ children }) {
  const sessionRef = useRef(null)
  if (sessionRef.current === null) sessionRef.current = lireSession(window.sessionStorage) ?? false

  const [etat, setEtat] = useState(sessionRef.current ? 'chargement' : 'deconnecte')
  const [utilisateur, setUtilisateur] = useState(null)
  const [message, setMessage] = useState(null)

  const terminer = useCallback((motif = null) => {
    sessionRef.current = false
    effacerSession(window.sessionStorage)
    setUtilisateur(null)
    setMessage(motif)
    setEtat('deconnecte')
  }, [])

  const api = useMemo(
    () =>
      creerApi({
        fetch: (...args) => window.fetch(...args),
        lireJeton: () => (sessionRef.current ? sessionRef.current.jeton : null),
        surSessionExpiree: () => terminer(MESSAGES.sessionExpiree),
      }),
    [terminer],
  )

  // Après un rafraîchissement : la session est relue, on redemande qui est connecté.
  useEffect(() => {
    if (etat !== 'chargement') return undefined
    let annule = false
    api
      .get('/api/auth/moi')
      .then((moi) => {
        if (annule) return
        setUtilisateur(moi)
        setEtat('connecte')
      })
      .catch((erreur) => {
        if (!annule && erreur.type !== 'session_expiree') terminer(erreur.message)
      })
    return () => {
      annule = true
    }
  }, [etat, api, terminer])

  // La session se ferme d'elle-même à l'heure d'expiration, même si l'écran ne fait aucun appel.
  useEffect(() => {
    if (etat !== 'connecte' || !sessionRef.current) return undefined
    const minuteur = setTimeout(() => terminer(MESSAGES.sessionExpiree), msAvantExpiration(sessionRef.current))
    return () => clearTimeout(minuteur)
  }, [etat, terminer])

  const seConnecter = useCallback(
    async (email, motDePasse) => {
      const { access_token: jeton, expire_dans: expireDans } = await api.connexion(email, motDePasse)
      const session = creerSession(jeton, expireDans)
      sessionRef.current = session
      sauverSession(window.sessionStorage, session)
      const moi = await api.get('/api/auth/moi')
      setUtilisateur(moi)
      setMessage(null)
      setEtat('connecte')
      return moi
    },
    [api],
  )

  const seDeconnecter = useCallback(() => terminer(null), [terminer])

  const valeur = useMemo(
    () => ({ etat, utilisateur, message, api, seConnecter, seDeconnecter }),
    [etat, utilisateur, message, api, seConnecter, seDeconnecter],
  )
  return <SessionContext.Provider value={valeur}>{children}</SessionContext.Provider>
}

export function useSession() {
  const valeur = useContext(SessionContext)
  if (valeur === null) throw new Error('useSession doit être utilisé dans <SessionProvider>')
  return valeur
}
