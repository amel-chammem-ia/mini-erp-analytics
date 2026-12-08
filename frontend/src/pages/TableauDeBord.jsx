import { useState } from 'react'

import { Bandeau } from '../composants/Formulaires.jsx'
import { BarresClients, BarresMois } from '../composants/Graphiques.jsx'
import { useAdresse } from '../hooks/useAdresse.js'
import { allerA } from '../hooks/useChemin.js'
import { useDonnees } from '../hooks/useDonnees.js'
import { formatEuros } from '../lib/format.js'
import { PERIODES, adressePeriode, erreurPeriode, jourFr, lirePeriode, periodeToute, requetePeriode } from '../lib/periode.js'

const CHEMIN = '/tableau-de-bord'

/** Une carte d'indicateur : la valeur est le texte de l'API, mis en forme, jamais recalculée. */
function Indicateur({ titre, valeur, detail }) {
  return (
    <div className="carte indicateur">
      <div>
        <p className="carte-titre">{titre}</p>
        <p className="carte-valeur">{valeur}</p>
        {detail && <p className="carte-detail discret">{detail}</p>}
      </div>
    </div>
  )
}

function Bloc({ titre, donnees, chargement, erreur, vide, large = false, children }) {
  return (
    <section className={large ? 'bloc large' : 'bloc'} aria-busy={chargement}>
      <h2>{titre}</h2>
      <Bandeau>{erreur}</Bandeau>
      {!donnees && chargement && <p className="chargement">Chargement…</p>}
      {donnees && (vide ? <p className="vide">Aucune vente validée sur cette période.</p> : children)}
    </section>
  )
}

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

export default function TableauDeBord() {
  const adresse = useAdresse()
  const periode = lirePeriode(adresse)
  // Une seule période, la même requête pour chaque bloc : les chiffres se recoupent.
  const q = requetePeriode(periode)
  const ind = useDonnees(`/api/statistiques/indicateurs?${q}`)
  const mois = useDonnees(`/api/statistiques/ca-par-mois?${q}`)
  const clients = useDonnees(`/api/statistiques/meilleurs-clients?${q}&limite=5`)
  const produits = useDonnees(`/api/statistiques/ventes-par-produit?${q}`)
  const rotation = useDonnees(`/api/statistiques/rotation-stock?${q}`)
  const i = ind.donnees
  const sansVente = i ? i.nb_ventes === 0 : false

  return (
    <>
      <div className="titre-page">
        <h1>Tableau de bord</h1>
        <p className="discret">Du {jourFr(periode.debut)} au {jourFr(periode.fin)} · heure de Paris · ventes validées</p>
      </div>
      {/* key : une nouvelle période (bouton, lien partagé, retour arrière) remet les champs à jour. */}
      <FiltrePeriode key={q} periode={periode} />
      <Bandeau>{ind.erreur}</Bandeau>
      <div className="cartes indicateurs" aria-busy={ind.chargement}>
        <Indicateur titre="Chiffre d'affaires HT" valeur={i ? formatEuros(i.ca_ht) : '…'} />
        <Indicateur titre="Ventes validées" valeur={i ? String(i.nb_ventes) : '…'} />
        <Indicateur titre="Panier moyen HT" valeur={i ? (i.panier_moyen ? formatEuros(i.panier_moyen) : '—') : '…'} />
        <Indicateur titre="Clients actifs" valeur={i ? String(i.nb_clients) : '…'} />
      </div>
      <div className="grille-blocs">
        <Bloc large titre="Chiffre d'affaires HT par mois" {...mois} vide={sansVente || mois.donnees?.length === 0}>
          {mois.donnees && <BarresMois mois={mois.donnees} />}
        </Bloc>
        <Bloc titre="Meilleurs clients" {...clients} vide={sansVente || clients.donnees?.length === 0}>
          {clients.donnees && <BarresClients clients={clients.donnees} />}
        </Bloc>
        <Bloc titre="Produits les plus vendus" {...produits} vide={sansVente || produits.donnees?.length === 0}>
          {produits.donnees && (
            <table className="tableau">
              <thead><tr><th>Produit</th><th className="nombre">Quantité</th><th className="nombre">CA HT</th></tr></thead>
              <tbody>
                {produits.donnees.slice(0, 5).map((p) => (
                  <tr key={p.produit_id}>
                    <td><span className="mono">{p.reference}</span> {p.nom}</td>
                    <td className="nombre">{p.quantite}</td>
                    <td className="nombre fort">{formatEuros(p.ca_ht)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Bloc>
        <Bloc large titre="Rotation du stock" {...rotation} vide={rotation.donnees?.length === 0}>
          {rotation.donnees && (
            <table className="tableau">
              <thead><tr><th>Produit</th><th className="nombre">Sorties</th><th className="nombre">Rotation</th><th className="nombre">Couverture</th></tr></thead>
              <tbody>
                {rotation.donnees.slice(0, 6).map((r) => (
                  <tr key={r.produit_id}>
                    <td><span className="mono">{r.reference}</span> {r.nom}</td>
                    <td className="nombre">{r.sorties}</td>
                    <td className="nombre">{r.rotation ? r.rotation.replace('.', ',') : '—'}</td>
                    <td className="nombre">
                      {r.couverture_jours !== null
                        ? `${r.couverture_jours} j`
                        : r.stock_fin > 0 ? <span className="badge orange">stock qui dort</span> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Bloc>
      </div>
    </>
  )
}
