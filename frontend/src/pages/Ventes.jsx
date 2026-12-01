import { useState } from 'react'

import { Bandeau, Pagination } from '../composants/Formulaires.jsx'
import { allerA } from '../hooks/useChemin.js'
import { useDonnees } from '../hooks/useDonnees.js'
import { avecParametres } from '../lib/commande.js'
import { STATUTS_VENTE, formatDate, formatEuros } from '../lib/format.js'
import { useSession } from '../session/SessionContext.jsx'

const TAILLE = 20

export function BadgeStatut({ statut }) {
  const couleur = { brouillon: 'gris', validee: 'vert', annulee: 'rouge' }[statut] ?? 'gris'
  return <span className={`badge ${couleur}`}>{STATUTS_VENTE[statut] ?? statut}</span>
}

export default function Ventes() {
  const { utilisateur } = useSession()
  const [filtre, setFiltre] = useState({ statut: '', page: 1 })
  const { donnees, erreur, chargement } = useDonnees(
    avecParametres('/api/ventes', { statut: filtre.statut, page: filtre.page, taille: TAILLE }),
  )

  return (
    <>
      <div className="titre-page">
        <h1>Ventes</h1>
        {utilisateur.droits.includes('ventes:ecrire') && (
          <button type="button" onClick={() => allerA('/ventes/nouvelle')}>
            Nouvelle vente
          </button>
        )}
      </div>
      <div className="barre-outils">
        <label className="case">
          Statut
          <select value={filtre.statut} onChange={(e) => setFiltre({ statut: e.target.value, page: 1 })}>
            <option value="">Tous</option>
            {Object.entries(STATUTS_VENTE).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Bandeau>{erreur}</Bandeau>
      {donnees && (
        <>
          <table className="tableau">
            <thead>
              <tr>
                <th>N°</th>
                <th>Date</th>
                <th>Client</th>
                <th>Statut</th>
                <th>Facture</th>
                <th className="nombre">Total TTC</th>
              </tr>
            </thead>
            <tbody>
              {donnees.items.map((v) => (
                <tr key={v.id} className="cliquable" onClick={() => allerA(`/ventes/${v.id}`)}>
                  <td className="mono">
                    <a href={`#/ventes/${v.id}`} onClick={(e) => e.stopPropagation()}>
                      {v.numero}
                    </a>
                  </td>
                  <td>{formatDate(v.date_vente)}</td>
                  <td className="fort">{v.client_nom}</td>
                  <td>
                    <BadgeStatut statut={v.statut} />
                  </td>
                  <td className="mono">{v.numero_facture ?? '—'}</td>
                  <td className="nombre fort">{formatEuros(v.total_ttc)}</td>
                </tr>
              ))}
              {donnees.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="vide">
                    Aucune vente.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Pagination page={donnees.page} taille={donnees.taille} total={donnees.total}
            surPage={(page) => setFiltre((f) => ({ ...f, page }))} />
        </>
      )}
      {chargement && !donnees && <p className="chargement">Chargement…</p>}
    </>
  )
}
