import { useCallback, useRef, useState } from 'react'

import { creerVerrou } from '../lib/formulaire.js'

/**
 * Un formulaire = un envoi (épisode 14).
 * Le verrou (lib/formulaire.js) bloque le second clic tout de suite ; l'état `enCours`
 * sert seulement à désactiver le bouton à l'écran.
 */
export function useEnvoi() {
  const verrou = useRef(null)
  if (verrou.current === null) verrou.current = creerVerrou()
  const [enCours, setEnCours] = useState(false)

  const envoyer = useCallback(async (action) => {
    if (verrou.current.occupe) return null
    setEnCours(true)
    try {
      return await verrou.current.envoyer(action)
    } finally {
      setEnCours(false)
    }
  }, [])

  return [envoyer, enCours]
}
