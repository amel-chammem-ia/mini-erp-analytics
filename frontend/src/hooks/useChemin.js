import { useSyncExternalStore } from 'react'

import { cheminDepuisHash } from '../lib/navigation.js'

/**
 * Un routeur minimal par l'ancre de l'adresse (#/clients) : aucune dépendance,
 * et aucun réglage du serveur web, puisque le navigateur n'envoie jamais l'ancre au serveur.
 */
function abonner(rappel) {
  window.addEventListener('hashchange', rappel)
  return () => window.removeEventListener('hashchange', rappel)
}

export function useChemin() {
  return useSyncExternalStore(abonner, () => cheminDepuisHash(window.location.hash))
}

export function allerA(chemin) {
  window.location.hash = chemin
}
