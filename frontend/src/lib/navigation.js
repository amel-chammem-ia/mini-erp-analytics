/**
 * Les pages de l'application et qui peut les ouvrir (épisode 13).
 *
 * L'interface ne recopie pas la matrice des droits de l'API : chaque page déclare
 * le droit qu'elle demande, et la liste des droits de l'utilisateur vient de l'API
 * (GET /api/auth/moi). Cacher une page n'est pas une sécurité : l'API revérifie
 * chaque requête et répond 403 si le rôle ne suffit pas.
 */

export const PAGE_ACCUEIL = '/accueil'

export const PAGES = [
  { chemin: '/accueil', titre: 'Accueil', droit: null },
  { chemin: '/clients', titre: 'Clients', droit: 'clients:lire' },
  { chemin: '/produits', titre: 'Produits', droit: 'produits:lire' },
  { chemin: '/ventes', titre: 'Ventes', droit: 'ventes:lire' },
  { chemin: '/stock', titre: 'Stock', droit: 'stock:lire' },
  { chemin: '/utilisateurs', titre: 'Utilisateurs', droit: 'utilisateurs:gerer' },
]

export const LIBELLES_ROLES = {
  commercial: 'Commercial',
  vendeur: 'Vendeur',
  magasinier: 'Magasinier',
  manager: 'Manager',
  dirigeant: 'Dirigeant',
  administrateur: 'Administrateur',
}

/** '#/clients' → '/clients' ; '', '#' et '#/' → la page d'accueil. */
export function cheminDepuisHash(hash) {
  const brut = String(hash ?? '').replace(/^#/, '').split('?')[0]
  const chemin = brut.replace(/\/+$/, '')
  return chemin === '' ? PAGE_ACCUEIL : chemin
}

export function trouverPage(chemin) {
  return PAGES.find((page) => page.chemin === chemin) ?? null
}

export function peutVoir(page, droits = []) {
  return page.droit === null || droits.includes(page.droit)
}

/** Le menu d'un utilisateur : les pages qu'il a le droit d'ouvrir, dans l'ordre de PAGES. */
export function menuPour(droits = []) {
  return PAGES.filter((page) => peutVoir(page, droits))
}

/** 'ok', 'interdit' (la page existe mais le rôle ne suffit pas) ou 'introuvable'. */
export function accesPage(chemin, droits = []) {
  const page = trouverPage(chemin)
  if (!page) return 'introuvable'
  return peutVoir(page, droits) ? 'ok' : 'interdit'
}

/**
 * Où aller après la connexion : la page demandée si elle existe et si le rôle l'autorise,
 * sinon l'accueil. Seuls les chemins de PAGES sont acceptés : jamais d'adresse externe.
 */
export function destinationApresConnexion(demandee, droits = []) {
  return accesPage(demandee, droits) === 'ok' ? demandee : PAGE_ACCUEIL
}
