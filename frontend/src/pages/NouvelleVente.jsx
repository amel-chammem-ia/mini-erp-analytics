import { useState } from 'react'

import { Bandeau, Champ } from '../composants/Formulaires.jsx'
import { allerA } from '../hooks/useChemin.js'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { ajouterLigne, avecParametres, retirerLigne, versCommande } from '../lib/commande.js'
import { formatEuros } from '../lib/format.js'
import { erreursParChamp } from '../lib/formulaire.js'
import { useSession } from '../session/SessionContext.jsx'

/**
 * Saisir une commande (épisode 14) : un client, des produits, des quantités.
 * Aucun total ici : l'API lit les prix du catalogue et calcule les totaux à l'enregistrement,
 * puis l'écran de la vente affiche ses chiffres, ceux de la future facture.
 */
export default function NouvelleVente() {
  const { api } = useSession()
  const clients = useDonnees(avecParametres('/api/clients', { taille: 100 }))
  const produits = useDonnees(avecParametres('/api/produits', { taille: 100 }))
  const [clientId, setClientId] = useState('')
  const [produitId, setProduitId] = useState('')
  const [quantite, setQuantite] = useState('1')
  const [lignes, setLignes] = useState([])
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const [envoyer, enCours] = useEnvoi()

  function ajouter(evenement) {
    evenement.preventDefault()
    setErreurs({})
    const produit = produits.donnees?.items.find((p) => p.id === Number(produitId))
    try {
      setLignes((l) => ajouterLigne(l, produit, Number(quantite)))
      setProduitId('')
      setQuantite('1')
    } catch (e) {
      setErreurs({ ligne: e.message })
    }
  }

  async function enregistrer() {
    setMessage(null)
    setErreurs({})
    let commande
    try {
      commande = versCommande(Number(clientId) || null, lignes)
    } catch (e) {
      setMessage(e.message)
      return
    }
    try {
      const vente = await envoyer(() => api.post('/api/ventes', commande))
      if (vente) allerA(`/ventes/${vente.id}`)
    } catch (e) {
      // La commande reste à l'écran : rien n'est perdu, on corrige et on renvoie.
      if (e.type === 'validation') setErreurs(erreursParChamp(e.details))
      setMessage(e.type === 'validation' ? (erreursParChamp(e.details)._general ?? e.message) : e.message)
    }
  }

  return (
    <>
      <p className="fil">
        <a href="#/ventes">Ventes</a> › Nouvelle vente
      </p>
      <h1>Nouvelle vente</h1>
      <Bandeau>{message ?? clients.erreur ?? produits.erreur}</Bandeau>
      <div className="formulaire large">
        <Champ id="vente-client" libelle="Client" erreur={erreurs.client_id}>
          <select id="vente-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Choisir un client…</option>
            {clients.donnees?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
                {c.ville ? ` · ${c.ville}` : ''}
              </option>
            ))}
          </select>
        </Champ>
        <form className="ajout-ligne" onSubmit={ajouter}>
          <Champ id="vente-produit" libelle="Produit" erreur={erreurs.ligne}>
            <select id="vente-produit" value={produitId} onChange={(e) => setProduitId(e.target.value)}>
              <option value="">Choisir un produit…</option>
              {produits.donnees?.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.reference} · {p.nom} (stock {p.stock_actuel})
                </option>
              ))}
            </select>
          </Champ>
          <Champ id="vente-quantite" libelle="Quantité">
            <input id="vente-quantite" type="number" min="1" max="10000" step="1" value={quantite}
              onChange={(e) => setQuantite(e.target.value)} />
          </Champ>
          <button type="submit" className="secondaire">
            Ajouter
          </button>
        </form>
      </div>
      <table className="tableau">
        <thead>
          <tr>
            <th>Référence</th>
            <th>Produit</th>
            <th className="nombre">Prix HT catalogue</th>
            <th className="nombre">Quantité</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={l.produit.id}>
              <td className="mono">{l.produit.reference}</td>
              <td>{l.produit.nom}</td>
              <td className="nombre">{formatEuros(l.produit.prix_ht)}</td>
              <td className="nombre">
                {l.quantite}
                {erreurs[`lignes.${i}.quantite`] && <span className="erreur-champ"> {erreurs[`lignes.${i}.quantite`]}</span>}
              </td>
              <td className="nombre">
                <button type="button" className="lien" onClick={() => setLignes((x) => retirerLigne(x, l.produit.id))}>
                  Retirer
                </button>
              </td>
            </tr>
          ))}
          {lignes.length === 0 && (
            <tr>
              <td colSpan={5} className="vide">
                Ajoutez un premier produit.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="pied-formulaire">
        <p className="aide">Les totaux et la TVA sont calculés par l'API à l'enregistrement, comme sur la facture.</p>
        <button type="button" disabled={enCours} onClick={enregistrer}>
          {enCours ? 'Enregistrement…' : 'Enregistrer le brouillon'}
        </button>
      </div>
    </>
  )
}
