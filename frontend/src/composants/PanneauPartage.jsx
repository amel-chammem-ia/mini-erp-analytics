import { useState } from 'react'

import { Bandeau, Panneau } from './Formulaires.jsx'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { formatDate } from '../lib/format.js'
import { DUREES, DUREE_PAR_DEFAUT, adressePartage, corpsPartage, libelleExpiration, libellePeriode } from '../lib/partage.js'
import { useSession } from '../session/SessionContext.jsx'

const ETATS = { valide: ['Actif', 'vert'], expire: ['Expiré', 'gris'], revoque: ['Révoqué', 'rouge'] }

/**
 * Créer un lien de partage (épisode 17).
 * La période envoyée est celle de l'écran, en dates absolues : le lien ne glisse pas avec les jours.
 * Le jeton n'est affiché qu'ici, une fois : l'API n'en garde que l'empreinte.
 */
export default function PanneauPartage({ periode, surFermer }) {
  const { api } = useSession()
  const [envoyer, enCours] = useEnvoi()
  const [duree, setDuree] = useState(DUREE_PAR_DEFAUT)
  const [cree, setCree] = useState(null)
  const [message, setMessage] = useState(null)
  const [copie, setCopie] = useState(null)
  const mesLiens = useDonnees('/api/partages')

  const adresse = cree ? adressePartage(window.location.origin + window.location.pathname, cree.jeton) : ''

  async function creer() {
    setMessage(null)
    setCopie(null)
    try {
      const reponse = await envoyer(() => api.post('/api/partages', corpsPartage(periode, duree)))
      if (!reponse) return
      setCree(reponse)
      mesLiens.recharger()
    } catch (e) {
      setMessage(e.message)
    }
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(adresse)
      setCopie('Lien copié.')
    } catch {
      setCopie('Copie impossible ici : sélectionnez le lien puis Ctrl+C.')
    }
  }

  async function revoquer(id) {
    setMessage(null)
    try {
      await envoyer(() => api.supprimer(`/api/partages/${id}`))
      if (cree?.id === id) setCree(null)
      mesLiens.recharger()
    } catch (e) {
      setMessage(e.message)
    }
  }

  return (
    <Panneau titre="Partager ces analyses" surFermer={surFermer}>
      <p>
        Le lien montre les chiffres <strong>{libellePeriode(periode).toLowerCase()}</strong>, arrêtés au moment du
        partage. Il s'ouvre sans compte, en lecture seule.
      </p>
      <fieldset className="durees">
        <legend>Durée du lien</legend>
        {DUREES.map((d) => (
          <label key={d.jours} className="case">
            <input type="radio" name="duree" value={d.jours} checked={duree === d.jours} onChange={() => setDuree(d.jours)} />
            {d.libelle}
          </label>
        ))}
      </fieldset>
      <button type="button" disabled={enCours} onClick={creer}>Créer le lien</button>
      <Bandeau>{message}</Bandeau>

      {cree && (
        <div className="lien-cree">
          <label htmlFor="lien-partage">Lien de partage</label>
          <div className="copie">
            <input id="lien-partage" readOnly value={adresse} onFocus={(e) => e.target.select()} />
            <button type="button" className="secondaire" onClick={copier}>Copier le lien</button>
          </div>
          <p className="discret">{libelleExpiration(cree.expire_le)}</p>
          <Bandeau type="info">{copie ?? "Copiez-le maintenant : il n'est affiché qu'une fois."}</Bandeau>
        </div>
      )}

      <h3>Mes liens</h3>
      <Bandeau>{mesLiens.erreur}</Bandeau>
      {mesLiens.donnees?.length === 0 && <p className="vide">Aucun lien pour l'instant.</p>}
      {mesLiens.donnees?.length > 0 && (
        <ul className="mes-liens">
          {mesLiens.donnees.slice(0, 6).map((l) => (
            <li key={l.id}>
              <span>
                {libellePeriode(l)}
                <span className="discret"> · créé le {formatDate(l.cree_le)}</span>
              </span>
              <span className={`badge ${ETATS[l.etat][1]}`}>{ETATS[l.etat][0]}</span>
              {l.etat === 'valide' && (
                <button type="button" className="secondaire petit" disabled={enCours} onClick={() => revoquer(l.id)}>
                  Révoquer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panneau>
  )
}
