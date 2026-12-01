import { useState } from 'react'

import { allerA, useChemin } from '../hooks/useChemin.js'
import { destinationApresConnexion } from '../lib/navigation.js'
import { useSession } from '../session/SessionContext.jsx'

export default function Connexion() {
  const { seConnecter, message } = useSession()
  const chemin = useChemin()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  async function envoyer(evenement) {
    evenement.preventDefault()
    if (envoi) return
    setErreur(null)
    setEnvoi(true)
    try {
      const moi = await seConnecter(email.trim(), motDePasse)
      // Retour à la page où l'on était (session expirée) si le rôle le permet, sinon l'accueil.
      allerA(destinationApresConnexion(chemin, moi.droits))
    } catch (e) {
      setErreur(e.message)
      setMotDePasse('')
      setEnvoi(false)
    }
  }

  return (
    <div className="page-connexion">
      <form className="carte-connexion" onSubmit={envoyer}>
        <p className="marque">
          Mini-ERP <span>Analytics</span>
        </p>
        <h1>Connexion</h1>

        {message && !erreur && (
          <p className="bandeau info" role="status">
            {message}
          </p>
        )}
        {erreur && (
          <p className="bandeau erreur" role="alert">
            {erreur}
          </p>
        )}

        <label htmlFor="email">E-mail</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label htmlFor="mot-de-passe">Mot de passe</label>
        <input
          id="mot-de-passe"
          type="password"
          autoComplete="current-password"
          required
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
        />

        <button type="submit" disabled={envoi}>
          {envoi ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </div>
  )
}
