import { useCallback, useEffect, useState } from 'react'

import { useSession } from '../session/SessionContext.jsx'

/** Charge une adresse de l'API et la recharge quand elle change ou sur demande. */
export function useDonnees(chemin) {
  const { api } = useSession()
  const [etat, setEtat] = useState({ donnees: null, erreur: null, chargement: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!chemin) return undefined
    let annule = false
    setEtat((e) => ({ ...e, chargement: true, erreur: null }))
    api
      .get(chemin)
      .then((donnees) => !annule && setEtat({ donnees, erreur: null, chargement: false }))
      .catch((e) => !annule && e.type !== 'session_expiree' && setEtat({ donnees: null, erreur: e.message, chargement: false }))
    return () => {
      annule = true
    }
  }, [api, chemin, version])

  const recharger = useCallback(() => setVersion((v) => v + 1), [])
  return { ...etat, recharger }
}
