import { useState } from 'react'

import { Bandeau, Champ, Pagination, Panneau, Recherche, aria } from '../composants/Formulaires.jsx'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { avecParametres } from '../lib/commande.js'
import { formatEuros, formatTaux, montantSaisi } from '../lib/format.js'
import { erreursParChamp } from '../lib/formulaire.js'
import { useSession } from '../session/SessionContext.jsx'

const TAILLE = 20

/** Le niveau vient de l'API (sous_le_seuil) ; zéro en stock, c'est la rupture. */
export function NiveauStock({ produit }) {
  if (produit.stock_actuel === 0) return <span className="badge rouge">Rupture</span>
  if (produit.sous_le_seuil) return <span className="badge orange">Sous le seuil</span>
  return <span className="badge vert">OK</span>
}

function versSaisie(texte) {
  return texte ? String(texte).replace('.', ',') : ''
}

function FormulaireProduit({ produit, surEnregistre, surFermer }) {
  const { api } = useSession()
  const [envoyer, enCours] = useEnvoi()
  const [v, setV] = useState({
    reference: produit?.reference ?? '',
    nom: produit?.nom ?? '',
    categorie: produit?.categorie ?? '',
    prix_ht: versSaisie(produit?.prix_ht),
    taux_tva: versSaisie(produit?.taux_tva ?? '20.00'),
    seuil_alerte: String(produit?.seuil_alerte ?? 5),
  })
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const changer = (champ) => (e) => setV((x) => ({ ...x, [champ]: e.target.value }))

  async function enregistrer(evenement) {
    evenement.preventDefault()
    setMessage(null)
    // Le montant part en texte ("1299.90") : jamais de nombre à virgule flottante.
    const prix = montantSaisi(v.prix_ht)
    const taux = montantSaisi(v.taux_tva)
    const locales = {}
    if (prix === null) locales.prix_ht = 'Montant invalide (ex. 1299,90)'
    if (taux === null) locales.taux_tva = 'Taux invalide (ex. 20 ou 5,5)'
    if (!/^\d+$/.test(v.seuil_alerte.trim())) locales.seuil_alerte = 'Nombre entier attendu'
    setErreurs(locales)
    if (Object.keys(locales).length) return
    const corps = { nom: v.nom, categorie: v.categorie, prix_ht: prix, taux_tva: taux, seuil_alerte: Number(v.seuil_alerte) }
    try {
      const resultat = await envoyer(() =>
        produit ? api.patch(`/api/produits/${produit.id}`, corps) : api.post('/api/produits', { reference: v.reference, ...corps }),
      )
      if (resultat) surEnregistre(resultat)
    } catch (e) {
      if (e.type === 'validation') setErreurs(erreursParChamp(e.details))
      setMessage(e.message)
    }
  }

  const champs = [
    ['nom', 'Nom', 'text'],
    ['categorie', 'Catégorie', 'text'],
    ['prix_ht', 'Prix HT (€)', 'text', 'decimal'],
    ['taux_tva', 'TVA (%)', 'text', 'decimal'],
    ['seuil_alerte', "Seuil d'alerte", 'text', 'numeric'],
  ]
  return (
    <Panneau titre={produit ? `Modifier ${produit.reference}` : 'Nouveau produit'} surFermer={surFermer}>
      <form className="formulaire" onSubmit={enregistrer} noValidate>
        <Bandeau>{erreurs._general ?? message}</Bandeau>
        {!produit && (
          <Champ id="produit-reference" libelle="Référence" erreur={erreurs.reference} aide="Elle ne changera plus : elle figure sur les factures.">
            <input id="produit-reference" value={v.reference} onChange={changer('reference')} {...aria('produit-reference', erreurs.reference)} />
          </Champ>
        )}
        {champs.map(([champ, libelle, type, mode]) => (
          <Champ key={champ} id={`produit-${champ}`} libelle={libelle} erreur={erreurs[champ]}>
            <input id={`produit-${champ}`} type={type} inputMode={mode} value={v[champ]} onChange={changer(champ)}
              {...aria(`produit-${champ}`, erreurs[champ])} />
          </Champ>
        ))}
        <p className="aide">Le stock ne se saisit pas ici : il bouge par des mouvements (écran Stock).</p>
        <button type="submit" disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </form>
    </Panneau>
  )
}

export default function Produits() {
  const { utilisateur } = useSession()
  const peutEcrire = utilisateur.droits.includes('produits:ecrire')
  const [saisie, setSaisie] = useState('')
  const [filtre, setFiltre] = useState({ recherche: '', sousLeSeuil: false, page: 1 })
  const [fiche, setFiche] = useState(null)
  const [info, setInfo] = useState(null)
  const { donnees, erreur, chargement, recharger } = useDonnees(
    avecParametres('/api/produits', {
      recherche: filtre.recherche, sous_le_seuil: filtre.sousLeSeuil ? 'true' : null, page: filtre.page, taille: TAILLE,
    }),
  )

  return (
    <>
      <div className="titre-page">
        <h1>Produits</h1>
        {peutEcrire && (
          <button type="button" onClick={() => setFiche({})}>
            Nouveau produit
          </button>
        )}
      </div>
      <div className="barre-outils">
        <Recherche valeur={saisie} surChanger={setSaisie} placeholder="Référence ou nom"
          surChercher={() => setFiltre((f) => ({ ...f, recherche: saisie, page: 1 }))} />
        <label className="case">
          <input type="checkbox" checked={filtre.sousLeSeuil}
            onChange={(e) => setFiltre((f) => ({ ...f, sousLeSeuil: e.target.checked, page: 1 }))} />
          Seulement sous le seuil
        </label>
      </div>
      <Bandeau type="info">{info}</Bandeau>
      <Bandeau>{erreur}</Bandeau>
      {donnees && (
        <>
          <table className="tableau">
            <thead>
              <tr>
                <th>Référence</th>
                <th>Nom</th>
                <th>Catégorie</th>
                <th className="nombre">Prix HT</th>
                <th className="nombre">TVA</th>
                <th className="nombre">Stock</th>
                <th>Niveau</th>
              </tr>
            </thead>
            <tbody>
              {donnees.items.map((p) => (
                <tr key={p.id} className={peutEcrire ? 'cliquable' : undefined} onClick={peutEcrire ? () => setFiche(p) : undefined}>
                  <td className="mono">{p.reference}</td>
                  <td className="fort">{p.nom}</td>
                  <td>{p.categorie}</td>
                  <td className="nombre">{formatEuros(p.prix_ht)}</td>
                  <td className="nombre">{formatTaux(p.taux_tva)}</td>
                  <td className="nombre">
                    {p.stock_actuel} <span className="discret">/ seuil {p.seuil_alerte}</span>
                  </td>
                  <td>
                    <NiveauStock produit={p} />
                  </td>
                </tr>
              ))}
              {donnees.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="vide">
                    Aucun produit ne correspond à la recherche.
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
      {fiche && (
        <FormulaireProduit
          produit={fiche.id ? fiche : null}
          surFermer={() => setFiche(null)}
          surEnregistre={(p) => {
            setFiche(null)
            setInfo(`Produit ${p.reference} enregistré.`)
            recharger()
          }}
        />
      )}
    </>
  )
}
