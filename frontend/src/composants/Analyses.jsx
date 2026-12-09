import { Bandeau } from './Formulaires.jsx'
import { BarresClients, BarresMois } from './Graphiques.jsx'
import { formatEuros } from '../lib/format.js'

/**
 * L'affichage des analyses (épisodes 16 et 17), sans aucun appel à l'API : le tableau de bord lui
 * passe ses cinq requêtes, la page d'un lien de partage lui passe la photo reçue en une fois.
 * Les deux écrans montrent donc les chiffres exactement de la même façon.
 */

/** Une carte d'indicateur : la valeur est le texte de l'API, mis en forme, jamais recalculée. */
function Indicateur({ titre, valeur }) {
  return (
    <div className="carte indicateur">
      <div>
        <p className="carte-titre">{titre}</p>
        <p className="carte-valeur">{valeur}</p>
      </div>
    </div>
  )
}

export function Indicateurs({ donnees: i, chargement = false }) {
  return (
    <div className="cartes indicateurs" aria-busy={chargement}>
      <Indicateur titre="Chiffre d'affaires HT" valeur={i ? formatEuros(i.ca_ht) : '…'} />
      <Indicateur titre="Ventes validées" valeur={i ? String(i.nb_ventes) : '…'} />
      <Indicateur titre="Panier moyen HT" valeur={i ? (i.panier_moyen ? formatEuros(i.panier_moyen) : '—') : '…'} />
      <Indicateur titre="Clients actifs" valeur={i ? String(i.nb_clients) : '…'} />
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

/** Un bloc déjà chargé (la photo d'un lien de partage). */
export const charge = (donnees) => ({ donnees, chargement: false, erreur: null })

/** Les quatre blocs : chacun reçoit { donnees, chargement, erreur }. */
export function BlocsAnalyses({ mois, clients, produits, rotation, sansVente }) {
  return (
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
  )
}
