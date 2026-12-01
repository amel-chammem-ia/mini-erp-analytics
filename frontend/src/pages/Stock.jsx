import { useState } from 'react'

import { Bandeau, Champ, Pagination, aria } from '../composants/Formulaires.jsx'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { avecParametres } from '../lib/commande.js'
import { NIVEAUX_STOCK, formatDate, maintenantPourSaisie } from '../lib/format.js'
import { erreursParChamp } from '../lib/formulaire.js'
import { useSession } from '../session/SessionContext.jsx'

const VIDE = () => ({ produit_id: '', type_mouvement: 'entree', quantite: '', date_mouvement: maintenantPourSaisie(), commentaire: '' })

function FormulaireMouvement({ produits, surEnregistre }) {
  const { api } = useSession()
  const [envoyer, enCours] = useEnvoi()
  const [v, setV] = useState(VIDE)
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const changer = (champ) => (e) => setV((x) => ({ ...x, [champ]: e.target.value }))

  async function enregistrer(evenement) {
    evenement.preventDefault()
    setErreurs({})
    setMessage(null)
    const corps = {
      produit_id: Number(v.produit_id) || 0,
      type_mouvement: v.type_mouvement,
      quantite: /^\d+$/.test(v.quantite.trim()) ? Number(v.quantite) : v.quantite,
      date_mouvement: v.date_mouvement, // heure de Paris, sans fuseau : l'API la convertit (épisode 12)
      commentaire: v.commentaire.trim() || null,
    }
    try {
      // Un double clic ici enlèverait deux fois le stock : le verrou n'envoie qu'une requête.
      const resultat = await envoyer(() => api.post('/api/stock/mouvements', corps))
      if (resultat) {
        setV(VIDE())
        surEnregistre(resultat)
      }
    } catch (e) {
      if (e.type === 'validation') {
        const parChamp = erreursParChamp(e.details, { produit_id: 'Choisissez un produit' })
        setErreurs(parChamp)
        setMessage(parChamp._general ?? e.message)
      } else {
        setMessage(e.message) // 409 « Stock insuffisant : … » : la saisie reste, on corrige la quantité
      }
    }
  }

  return (
    <form className="formulaire carte-formulaire" onSubmit={enregistrer} noValidate>
      <h2>Nouveau mouvement</h2>
      <Bandeau>{message}</Bandeau>
      <Champ id="mvt-produit" libelle="Produit" erreur={erreurs.produit_id}>
        <select id="mvt-produit" value={v.produit_id} onChange={changer('produit_id')} {...aria('mvt-produit', erreurs.produit_id)}>
          <option value="">Choisir un produit…</option>
          {produits.map((p) => (
            <option key={p.id} value={p.id}>
              {p.reference} · {p.nom} (stock {p.stock_actuel})
            </option>
          ))}
        </select>
      </Champ>
      <div className="ligne-champs">
        <Champ id="mvt-type" libelle="Type">
          <select id="mvt-type" value={v.type_mouvement} onChange={changer('type_mouvement')}>
            <option value="entree">Entrée (réception)</option>
            <option value="sortie">Sortie (casse, perte, échantillon)</option>
          </select>
        </Champ>
        <Champ id="mvt-quantite" libelle="Quantité" erreur={erreurs.quantite}>
          <input id="mvt-quantite" inputMode="numeric" value={v.quantite} onChange={changer('quantite')} {...aria('mvt-quantite', erreurs.quantite)} />
        </Champ>
      </div>
      <Champ id="mvt-date" libelle="Date (heure de Paris)" erreur={erreurs.date_mouvement}>
        <input id="mvt-date" type="datetime-local" value={v.date_mouvement} onChange={changer('date_mouvement')}
          {...aria('mvt-date', erreurs.date_mouvement)} />
      </Champ>
      <Champ id="mvt-commentaire" libelle={v.type_mouvement === 'sortie' ? 'Motif (obligatoire)' : 'Commentaire'} erreur={erreurs.commentaire}>
        <input id="mvt-commentaire" value={v.commentaire} onChange={changer('commentaire')} {...aria('mvt-commentaire', erreurs.commentaire)} />
      </Champ>
      <button type="submit" disabled={enCours}>
        {enCours ? 'Enregistrement…' : 'Enregistrer le mouvement'}
      </button>
    </form>
  )
}

export default function Stock() {
  const { utilisateur } = useSession()
  const peutEcrire = utilisateur.droits.includes('stock:ecrire')
  const [page, setPage] = useState(1)
  const [info, setInfo] = useState(null)
  const alertes = useDonnees('/api/stock/alertes')
  const historique = useDonnees(avecParametres('/api/stock/mouvements', { page, taille: 10 }))
  const produits = useDonnees(peutEcrire ? avecParametres('/api/produits', { taille: 100 }) : null)

  return (
    <>
      <h1>Stock</h1>
      <Bandeau type="info">{info}</Bandeau>
      <Bandeau>{alertes.erreur ?? historique.erreur}</Bandeau>
      <div className={peutEcrire ? 'deux-colonnes' : undefined}>
        <section>
          <h2>À réapprovisionner</h2>
          {alertes.donnees?.length === 0 && <p className="discret">Aucun produit sous son seuil.</p>}
          <ul className="alertes">
            {alertes.donnees?.map((a) => (
              <li key={a.produit_id} className={a.niveau}>
                <span className="mono">{a.reference}</span> {a.nom}
                <span className="discret">
                  stock {a.stock_actuel} / seuil {a.seuil_alerte} · {NIVEAUX_STOCK[a.niveau]}
                </span>
                <span className="badge orange">manque {a.manque}</span>
              </li>
            ))}
          </ul>
        </section>
        {peutEcrire && (
          <FormulaireMouvement
            produits={produits.donnees?.items ?? []}
            surEnregistre={(r) => {
              const m = r.mouvement
              setInfo(`${m.type_mouvement === 'entree' ? 'Entrée' : 'Sortie'} de ${m.quantite} enregistrée : stock ${m.reference} = ${m.stock_apres}.`
                + (r.alerte ? ` ${r.alerte.reference} vient de passer sous son seuil.` : ''))
              setPage(1)
              alertes.recharger()
              historique.recharger()
              produits.recharger()
            }}
          />
        )}
      </div>
      <h2>Historique des mouvements</h2>
      {historique.donnees && (
        <>
          <table className="tableau">
            <thead>
              <tr>
                <th>Date</th>
                <th>Produit</th>
                <th>Mouvement</th>
                <th className="nombre">Stock après</th>
                <th>Motif ou vente</th>
                <th>Par</th>
              </tr>
            </thead>
            <tbody>
              {historique.donnees.items.map((m) => (
                <tr key={m.id}>
                  <td>{formatDate(m.date_mouvement)}</td>
                  <td className="mono">{m.reference}</td>
                  <td className={m.type_mouvement === 'entree' ? 'plus' : 'moins'}>
                    {m.type_mouvement === 'entree' ? '+' : '−'} {m.quantite}
                  </td>
                  <td className="nombre">{m.stock_apres ?? '—'}</td>
                  <td>{m.vente_id ? <a href={`#/ventes/${m.vente_id}`}>{m.numero_vente}</a> : (m.commentaire ?? '—')}</td>
                  <td>{m.utilisateur ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={historique.donnees.page} taille={historique.donnees.taille} total={historique.donnees.total} surPage={setPage} />
        </>
      )}
    </>
  )
}
