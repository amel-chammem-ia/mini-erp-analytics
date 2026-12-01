/**
 * La commande en cours de saisie (écran « Nouvelle vente », épisode 14).
 *
 * Aucun prix ni total ici : l'API lit les prix dans le catalogue et calcule les totaux
 * à l'enregistrement du brouillon. L'interface ne garde que des produits et des quantités.
 */

export const QUANTITE_MAX = 10_000

export function quantiteValide(quantite) {
  return Number.isInteger(quantite) && quantite >= 1 && quantite <= QUANTITE_MAX
}

/** Ajoute un produit ; s'il est déjà dans la commande, on augmente sa quantité (règle de l'API). */
export function ajouterLigne(lignes, produit, quantite) {
  if (!produit || !Number.isInteger(produit.id)) throw new Error('Choisissez un produit')
  if (!quantiteValide(quantite)) throw new Error(`Quantité entre 1 et ${QUANTITE_MAX}`)
  const existante = lignes.find((l) => l.produit.id === produit.id)
  if (!existante) return [...lignes, { produit, quantite }]
  const total = existante.quantite + quantite
  if (!quantiteValide(total)) throw new Error(`Quantité entre 1 et ${QUANTITE_MAX}`)
  return lignes.map((l) => (l.produit.id === produit.id ? { produit, quantite: total } : l))
}

export function retirerLigne(lignes, produitId) {
  return lignes.filter((l) => l.produit.id !== produitId)
}

/** Le corps de POST /api/ventes : seulement des identifiants et des quantités. */
export function versCommande(clientId, lignes) {
  if (!Number.isInteger(clientId)) throw new Error('Choisissez un client')
  if (lignes.length === 0) throw new Error('Ajoutez au moins un produit')
  return { client_id: clientId, lignes: lignes.map((l) => ({ produit_id: l.produit.id, quantite: l.quantite })) }
}

/** Une adresse d'API avec ses paramètres, sans les valeurs vides : avecParametres('/api/clients', { recherche: 'dupont', page: 2 }). */
export function avecParametres(chemin, parametres = {}) {
  const p = new URLSearchParams()
  for (const [cle, valeur] of Object.entries(parametres)) {
    if (valeur === undefined || valeur === null || String(valeur).trim() === '') continue
    p.set(cle, String(valeur).trim())
  }
  const texte = p.toString()
  return texte ? `${chemin}?${texte}` : chemin
}

export function nombreDePages(total, taille) {
  return Math.max(1, Math.ceil(total / taille))
}
