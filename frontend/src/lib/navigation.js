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
  { chemin: '/tableau-de-bord', titre: 'Tableau de bord', droit: 'statistiques:lire' }, // épisode 16
  { chemin: '/utilisateurs', titre: 'Utilisateurs', droit: 'utilisateurs:gerer' },
  // Pages hors menu (épisode 14) : elles allument l'entrée de leur parent dans le menu.
  { chemin: '/ventes/nouvelle', titre: 'Nouvelle vente', droit: 'ventes:ecrire', parent: '/ventes' },
  { chemin: '/ventes/:id', titre: 'Vente', droit: 'ventes:lire', parent: '/ventes' },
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

/** La page d'une adresse, avec ses paramètres : '/ventes/12' → { …page Vente, params: { id: 12 } }. */
export function trouverPage(chemin) {
  const exacte = PAGES.find((page) => page.chemin === chemin)
  if (exacte) return { ...exacte, params: {} }
  const morceaux = String(chemin ?? '').split('/')
  for (const page of PAGES.filter((p) => p.chemin.includes('/:'))) {
    const modele = page.chemin.split('/')
    if (modele.length !== morceaux.length) continue
    const params = {}
    const correspond = modele.every((m, i) => {
      if (!m.startsWith(':')) return m === morceaux[i]
      if (!/^[1-9]\d{0,9}$/.test(morceaux[i])) return false // un identifiant : entier positif
      params[m.slice(1)] = Number(morceaux[i])
      return true
    })
    if (correspond) return { ...page, params }
  }
  return null
}

/** L'entrée du menu à allumer : la page elle-même, ou son parent pour une page hors menu. */
export function entreeDuMenu(chemin) {
  const page = trouverPage(chemin)
  return page ? (page.parent ?? page.chemin) : null
}

export function peutVoir(page, droits = []) {
  return page.droit === null || droits.includes(page.droit)
}

/** Le menu d'un utilisateur : les pages qu'il a le droit d'ouvrir, dans l'ordre de PAGES. */
export function menuPour(droits = []) {
  return PAGES.filter((page) => !page.parent && peutVoir(page, droits))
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
