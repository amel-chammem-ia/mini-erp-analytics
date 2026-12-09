import { useEffect, useState } from 'react'

import { BlocsAnalyses, Indicateurs, charge } from '../composants/Analyses.jsx'
import { Bandeau } from '../composants/Formulaires.jsx'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { formatDate } from '../lib/format.js'
import { libelleExpiration, libellePeriode, messageLienIndisponible, nomRapport } from '../lib/partage.js'
import { useSession } from '../session/SessionContext.jsx'

/**
 * La page d'un lien de partage (épisode 17) : sans compte, sans menu, en lecture seule.
 * Aucun filtre : la période et les chiffres viennent du lien, la personne qui le reçoit ne choisit rien.
 * Un seul appel à l'API, avec le jeton dans l'en-tête X-Jeton-Partage.
 */
export default function LienPartage({ jeton }) {
  const { api } = useSession()
  const [envoyer, enCours] = useEnvoi()
  const [etat, setEtat] = useState({ partage: null, erreur: jeton ? null : 'mal_forme' })
  const [message, setMessage] = useState(null)

  useEffect(() => {
    if (!jeton) return undefined // « 12 » n'est pas un jeton : inutile d'interroger l'API
    let annule = false
    api
      .lirePartage(jeton)
      .then((partage) => !annule && setEtat({ partage, erreur: null }))
      .catch((erreur) => !annule && setEtat({ partage: null, erreur }))
    return () => {
      annule = true
    }
  }, [api, jeton])

  async function telecharger() {
    setMessage(null)
    try {
      const fichier = await envoyer(() => api.telechargerPartage(jeton))
      if (!fichier) return
      const url = URL.createObjectURL(fichier)
      const lien = document.createElement('a')
      lien.href = url
      lien.download = nomRapport(etat.partage)
      lien.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setMessage(messageLienIndisponible(e))
    }
  }

  const { partage, erreur } = etat
  const t = partage?.tableau
  return (
    <div className="page-partage">
      <header className="entete-partage">
        <span className="marque">Mini-ERP <span>Analytics</span></span>
        <span className="discret">Lien de partage · lecture seule</span>
      </header>
      <main className="contenu-partage">
        {erreur && <Bandeau>{messageLienIndisponible(erreur)}</Bandeau>}
        {!partage && !erreur && <p className="chargement">Chargement…</p>}
        {partage && (
          <>
            <div className="titre-page">
              <div>
                <h1>Analyses partagées par {partage.partage_par}</h1>
                <p className="periode-partage">{libellePeriode(partage)} · heure de Paris · ventes validées</p>
                <p className="discret">
                  Chiffres arrêtés le {formatDate(partage.cree_le)} · {libelleExpiration(partage.expire_le)}
                </p>
              </div>
              <div className="actions">
                <button type="button" disabled={enCours} onClick={telecharger}>Télécharger le PDF</button>
              </div>
            </div>
            <Bandeau>{message}</Bandeau>
            <Indicateurs donnees={t.indicateurs} />
            <BlocsAnalyses mois={charge(t.ca_par_mois)} clients={charge(t.meilleurs_clients)}
              produits={charge(t.ventes_par_produit)} rotation={charge(t.rotation_stock)}
              sansVente={t.indicateurs.nb_ventes === 0} />
          </>
        )}
      </main>
    </div>
  )
}
