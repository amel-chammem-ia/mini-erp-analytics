import { useState } from 'react'

import { BlocsAnalyses, Indicateurs } from '../composants/Analyses.jsx'
import { Bandeau } from '../composants/Formulaires.jsx'
import PanneauPartage from '../composants/PanneauPartage.jsx'
import { useAdresse } from '../hooks/useAdresse.js'
import { allerA } from '../hooks/useChemin.js'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { nomRapport } from '../lib/partage.js'
import { PERIODES, adressePeriode, erreurPeriode, jourFr, lirePeriode, periodeToute, requetePeriode } from '../lib/periode.js'
import { useSession } from '../session/SessionContext.jsx'

const CHEMIN = '/tableau-de-bord'

/** Le filtre ne garde rien pour lui : il écrit la période dans l'adresse, et tous les blocs la lisent. */
function FiltrePeriode({ periode }) {
  const [saisie, setSaisie] = useState({ debut: periode.debut, fin: periode.fin })
  const [erreur, setErreur] = useState(null)

  function appliquer(evenement) {
    evenement.preventDefault()
    const message = erreurPeriode(saisie.debut, saisie.fin)
    setErreur(message)
    if (!message) allerA(adressePeriode(CHEMIN, saisie))
  }

  return (
    <form className="filtre-periode" onSubmit={appliquer} noValidate>
      <div className="boutons-periode" role="group" aria-label="Période">
        {PERIODES.map((p) => (
          <button key={p.code} type="button" className="secondaire" aria-pressed={periode.code === p.code}
            onClick={() => allerA(adressePeriode(CHEMIN, periodeToute(p.code)))}>
            {p.libelle}
          </button>
        ))}
      </div>
      <div className="dates-periode">
        <label className="case">
          Du
          <input type="date" value={saisie.debut} onChange={(e) => setSaisie((x) => ({ ...x, debut: e.target.value }))} />
        </label>
        <label className="case">
          Au
          <input type="date" value={saisie.fin} onChange={(e) => setSaisie((x) => ({ ...x, fin: e.target.value }))} />
        </label>
        <button type="submit">Appliquer</button>
      </div>
      <Bandeau>{erreur}</Bandeau>
    </form>
  )
}

/** Exporter et partager (épisode 17) : réservé au droit statistiques:partager. */
function Partage({ periode, requete }) {
  const { api } = useSession()
  const [envoyer, enCours] = useEnvoi()
  const [ouvert, setOuvert] = useState(false)
  const [message, setMessage] = useState(null)

  async function exporter() {
    setMessage(null)
    try {
      const fichier = await envoyer(() => api.telecharger(`/api/statistiques/rapport.pdf?${requete}`))
      if (!fichier) return
      const url = URL.createObjectURL(fichier)
      const lien = document.createElement('a')
      lien.href = url
      lien.download = nomRapport(periode)
      lien.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setMessage(e.message)
    }
  }

  return (
    <>
      <div className="actions">
        <button type="button" className="secondaire" disabled={enCours} onClick={exporter}>Exporter en PDF</button>
        <button type="button" onClick={() => setOuvert(true)}>Partager</button>
      </div>
      <Bandeau>{message}</Bandeau>
      {ouvert && <PanneauPartage periode={periode} surFermer={() => setOuvert(false)} />}
    </>
  )
}

export default function TableauDeBord() {
  const { utilisateur } = useSession()
  const adresse = useAdresse()
  const periode = lirePeriode(adresse)
  // Une seule période, la même requête pour chaque bloc : les chiffres se recoupent.
  const q = requetePeriode(periode)
  const ind = useDonnees(`/api/statistiques/indicateurs?${q}`)
  const mois = useDonnees(`/api/statistiques/ca-par-mois?${q}`)
  const clients = useDonnees(`/api/statistiques/meilleurs-clients?${q}&limite=5`)
  const produits = useDonnees(`/api/statistiques/ventes-par-produit?${q}`)
  const rotation = useDonnees(`/api/statistiques/rotation-stock?${q}`)
  const sansVente = ind.donnees ? ind.donnees.nb_ventes === 0 : false

  return (
    <>
      <div className="titre-page">
        <div>
          <h1>Tableau de bord</h1>
          <p className="discret">Du {jourFr(periode.debut)} au {jourFr(periode.fin)} · heure de Paris · ventes validées</p>
        </div>
        {utilisateur.droits.includes('statistiques:partager') && <Partage key={q} periode={periode} requete={q} />}
      </div>
      {/* key : une nouvelle période (bouton, lien, retour arrière) remet les champs à jour. */}
      <FiltrePeriode key={q} periode={periode} />
      <Bandeau>{ind.erreur}</Bandeau>
      <Indicateurs donnees={ind.donnees} chargement={ind.chargement} />
      <BlocsAnalyses mois={mois} clients={clients} produits={produits} rotation={rotation} sansVente={sansVente} />
    </>
  )
}
