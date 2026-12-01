import { useEffect, useState } from 'react'

import { PAGE_ACCUEIL, menuPour } from '../lib/navigation.js'
import { useSession } from '../session/SessionContext.jsx'

const ETATS = {
  ok: { texte: 'Connectée', classe: 'ok' },
  indisponible: { texte: 'Indisponible', classe: 'ko' },
}

function CarteEtat({ titre, valeur }) {
  const etat = ETATS[valeur] ?? { texte: 'Vérification…', classe: 'attente' }
  return (
    <div className={`carte ${etat.classe}`}>
      <span className="pastille" />
      <div>
        <p className="carte-titre">{titre}</p>
        <p className="carte-valeur">{titre === 'API' && valeur === 'ok' ? 'En ligne' : etat.texte}</p>
      </div>
    </div>
  )
}

function CarteAlertes({ alertes }) {
  if (alertes === null) return null
  const ruptures = alertes.filter((a) => a.niveau === 'rupture').length
  return (
    <a className={`carte ${alertes.length ? 'alerte' : 'ok'}`} href="#/stock">
      <span className="pastille" />
      <div>
        <p className="carte-titre">Alertes de stock</p>
        <p className="carte-valeur">
          {alertes.length === 0
            ? 'Aucune'
            : `${alertes.length} produit${alertes.length > 1 ? 's' : ''} sous le seuil`}
        </p>
        {ruptures > 0 && <p className="carte-detail">dont {ruptures} en rupture</p>}
      </div>
    </a>
  )
}

export default function Accueil() {
  const { api, utilisateur } = useSession()
  const [sante, setSante] = useState({ api: null, database: null })
  const [alertes, setAlertes] = useState(null)
  const [erreur, setErreur] = useState(null)
  // Comme le menu : une carte n'apparaît que si l'API a donné le droit correspondant.
  const voitLeStock = utilisateur.droits.includes('stock:lire')

  useEffect(() => {
    let annule = false
    api
      .get('/api/health')
      .then((r) => !annule && setSante(r))
      .catch((e) => !annule && setErreur(e.message))
    if (voitLeStock) {
      api
        .get('/api/stock/alertes')
        .then((r) => !annule && setAlertes(r))
        .catch((e) => !annule && e.type !== 'session_expiree' && setErreur(e.message))
    }
    return () => {
      annule = true
    }
  }, [api, voitLeStock])

  const prenom = utilisateur.nom.split(' ')[0]
  const mesPages = menuPour(utilisateur.droits)
    .filter((page) => page.chemin !== PAGE_ACCUEIL)
    .map((page) => page.titre)
  return (
    <>
      <h1>Bonjour {prenom}</h1>
      <p className="sous-titre">Vos pages : {mesPages.join(', ') || 'aucune pour le moment'}</p>
      {erreur && (
        <p className="bandeau erreur" role="alert">
          {erreur}
        </p>
      )}
      <div className="cartes">
        <CarteEtat titre="API" valeur={sante.api} />
        <CarteEtat titre="Base de données" valeur={sante.database} />
        {voitLeStock && <CarteAlertes alertes={alertes} />}
      </div>
    </>
  )
}
