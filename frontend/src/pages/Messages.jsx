/** Les pages simples : écran à venir, accès refusé, page introuvable. */

export function EnConstruction({ titre }) {
  return (
    <>
      <h1>{titre}</h1>
      <p className="sous-titre">Cet écran arrive dans un prochain épisode. En attendant, les comptes se gèrent par l'API (POST /api/utilisateurs).</p>
    </>
  )
}

export function Interdit() {
  return (
    <div className="message-page">
      <h1>Accès refusé</h1>
      <p>Votre rôle ne permet pas d'ouvrir cette page.</p>
      <a href="#/accueil">Retour à l'accueil</a>
    </div>
  )
}

export function Introuvable() {
  return (
    <div className="message-page">
      <h1>Page introuvable</h1>
      <p>Cette adresse ne correspond à aucune page.</p>
      <a href="#/accueil">Retour à l'accueil</a>
    </div>
  )
}
