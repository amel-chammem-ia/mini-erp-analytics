import { useSyncExternalStore } from 'react'

/** L'ancre complète de l'adresse, paramètres compris (#/tableau-de-bord?debut=…&fin=…). */
function abonner(rappel) {
  window.addEventListener('hashchange', rappel)
  return () => window.removeEventListener('hashchange', rappel)
}

export function useAdresse() {
  return useSyncExternalStore(abonner, () => window.location.hash)
}
