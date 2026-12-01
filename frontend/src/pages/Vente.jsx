import { useState } from 'react'

import { Bandeau } from '../composants/Formulaires.jsx'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { formatDate, formatEuros, formatTaux } from '../lib/format.js'
import { useSession } from '../session/SessionContext.jsx'
import { BadgeStatut } from './Ventes.jsx'

/**
 * Le détail d'une vente (épisode 14). Chaque montant affiché vient de l'API, tel quel :
 * l'écran ne refait aucun calcul, il affiche les mêmes chiffres que la facture PDF.
 */
export default function Vente({ id }) {
  const { api, utilisateur } = useSession()
  const { donnees, erreur, recharger } = useDonnees(`/api/ventes/${id}`)
  const [resultat, setResultat] = useState(null)
  const [envoyer, enCours] = useEnvoi()
  const [message, setMessage] = useState(null)
  const droits = utilisateur.droits

  async function agir(action) {
    setMessage(null)
    try {
      const vente = await envoyer(() => api.post(`/api/ventes/${id}/${action}`))
      if (vente) {
        setResultat(vente)
        recharger()
      }
    } catch (e) {
      setMessage(e.message)
    }
  }

  async function telechargerFacture() {
    setMessage(null)
    try {
      const fichier = await envoyer(() => api.telecharger(`/api/ventes/${id}/facture.pdf`))
      if (!fichier) return
      const url = URL.createObjectURL(fichier)
      const lien = document.createElement('a')
      lien.href = url
      lien.download = `${vente.numero_facture}.pdf`
      lien.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setMessage(e.message)
    }
  }

  const vente = resultat?.id === id ? { ...donnees, ...resultat } : donnees
  if (erreur) return <Bandeau>{erreur}</Bandeau>
  if (!vente) return <p className="chargement">Chargement…</p>
  const alertes = resultat?.alertes_stock ?? []

  return (
    <>
      <p className="fil">
        <a href="#/ventes">Ventes</a> › {vente.numero}
      </p>
      <div className="titre-page">
        <h1>
          Vente {vente.numero} <BadgeStatut statut={vente.statut} />
        </h1>
        <div className="actions">
          {vente.statut === 'brouillon' && droits.includes('ventes:ecrire') && (
            <button type="button" className="secondaire" disabled={enCours} onClick={() => agir('annuler')}>
              Annuler la vente
            </button>
          )}
          {vente.statut === 'brouillon' && droits.includes('ventes:valider') && (
            <button type="button" disabled={enCours} onClick={() => agir('valider')}>
              {enCours ? 'Validation…' : 'Valider et facturer'}
            </button>
          )}
          {vente.statut === 'validee' && (
            <button type="button" disabled={enCours} onClick={telechargerFacture}>
              Télécharger la facture {vente.numero_facture}
            </button>
          )}
        </div>
      </div>
      <Bandeau>{message}</Bandeau>
      {alertes.map((a) => (
        <Bandeau key={a.produit_id} type="info">
          {a.niveau === 'rupture' ? `${a.reference} est en rupture de stock.` : `${a.reference} vient de passer sous son seuil (stock ${a.stock_actuel} / seuil ${a.seuil_alerte}).`}
        </Bandeau>
      ))}
      <dl className="infos">
        <div>
          <dt>Client</dt>
          <dd>{vente.client_nom}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDate(vente.date_vente)}</dd>
        </div>
        {vente.numero_facture && (
          <div>
            <dt>Facture</dt>
            <dd>
              {vente.numero_facture} · {formatDate(vente.facturee_le)}
            </dd>
          </div>
        )}
      </dl>
      <table className="tableau">
        <thead>
          <tr>
            <th>Référence</th>
            <th>Désignation</th>
            <th className="nombre">Quantité</th>
            <th className="nombre">Prix unitaire HT</th>
            <th className="nombre">TVA</th>
            <th className="nombre">Montant HT</th>
          </tr>
        </thead>
        <tbody>
          {vente.lignes.map((l) => (
            <tr key={l.produit_id}>
              <td className="mono">{l.reference}</td>
              <td>{l.designation}</td>
              <td className="nombre">{l.quantite}</td>
              <td className="nombre">{formatEuros(l.prix_unitaire_ht)}</td>
              <td className="nombre">{formatTaux(l.taux_tva)}</td>
              <td className="nombre">{formatEuros(l.montant_ht)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="totaux">
        <tbody>
          <tr>
            <th>Total HT</th>
            <td>{formatEuros(vente.total_ht)}</td>
          </tr>
          {vente.tva_par_taux.map((t) => (
            <tr key={t.taux}>
              <th>
                TVA {formatTaux(t.taux)} sur {formatEuros(t.base_ht)}
              </th>
              <td>{formatEuros(t.montant_tva)}</td>
            </tr>
          ))}
          <tr className="ttc">
            <th>Total TTC</th>
            <td>{formatEuros(vente.total_ttc)}</td>
          </tr>
        </tbody>
      </table>
    </>
  )
}
