import { useState } from 'react'

import { Bandeau, Champ, Pagination, Panneau, Recherche, aria } from '../composants/Formulaires.jsx'
import { useDonnees } from '../hooks/useDonnees.js'
import { useEnvoi } from '../hooks/useEnvoi.js'
import { avecParametres } from '../lib/commande.js'
import { formatDate } from '../lib/format.js'
import { erreursParChamp } from '../lib/formulaire.js'
import { useSession } from '../session/SessionContext.jsx'

const TAILLE = 20
const VIDE = { nom: '', email: '', numero_tva: '', ville: '' }
const PRECISIONS = { email: 'Adresse e-mail invalide', numero_tva: 'Numéro de TVA invalide (ex. FR12345678901)' }

function FormulaireClient({ client, surEnregistre, surFermer }) {
  const { api } = useSession()
  const [envoyer, enCours] = useEnvoi()
  const [valeurs, setValeurs] = useState(client ? { ...VIDE, ...client, ville: client.ville ?? '' } : VIDE)
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)

  const changer = (champ) => (e) => setValeurs((v) => ({ ...v, [champ]: e.target.value }))

  async function enregistrer(evenement) {
    evenement.preventDefault()
    setErreurs({})
    setMessage(null)
    const corps = { nom: valeurs.nom, email: valeurs.email, numero_tva: valeurs.numero_tva, ville: valeurs.ville.trim() || null }
    try {
      const resultat = await envoyer(() => (client ? api.patch(`/api/clients/${client.id}`, corps) : api.post('/api/clients', corps)))
      if (resultat) surEnregistre(resultat)
    } catch (e) {
      // La saisie reste à l'écran : on corrige le champ en erreur, on ne retape pas tout.
      if (e.type === 'validation') setErreurs(erreursParChamp(e.details, PRECISIONS))
      setMessage(e.message)
    }
  }

  return (
    <Panneau titre={client ? `Modifier ${client.nom}` : 'Nouveau client'} surFermer={surFermer}>
      <form className="formulaire" onSubmit={enregistrer} noValidate>
        <Bandeau>{erreurs._general ?? message}</Bandeau>
        {[
          ['nom', 'Nom ou raison sociale', 'text', 'organization'],
          ['email', 'E-mail', 'email', 'email'],
          ['numero_tva', 'Numéro de TVA', 'text', 'off'],
          ['ville', 'Ville (facultatif)', 'text', 'address-level2'],
        ].map(([champ, libelle, type, autoComplete]) => (
          <Champ key={champ} id={`client-${champ}`} libelle={libelle} erreur={erreurs[champ]}>
            <input id={`client-${champ}`} type={type} autoComplete={autoComplete} value={valeurs[champ]}
              onChange={changer(champ)} {...aria(`client-${champ}`, erreurs[champ])} />
          </Champ>
        ))}
        <button type="submit" disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </form>
    </Panneau>
  )
}

export default function Clients() {
  const { utilisateur } = useSession()
  const peutEcrire = utilisateur.droits.includes('clients:ecrire')
  const [saisie, setSaisie] = useState('')
  const [filtre, setFiltre] = useState({ recherche: '', page: 1 })
  const [fiche, setFiche] = useState(null) // null : fermé ; {} : nouveau ; un client : modification
  const [info, setInfo] = useState(null)
  const { donnees, erreur, chargement, recharger } = useDonnees(
    avecParametres('/api/clients', { recherche: filtre.recherche, page: filtre.page, taille: TAILLE }),
  )

  return (
    <>
      <div className="titre-page">
        <h1>Clients</h1>
        {peutEcrire && (
          <button type="button" onClick={() => setFiche({})}>
            Nouveau client
          </button>
        )}
      </div>
      <Recherche valeur={saisie} surChanger={setSaisie} placeholder="Nom, e-mail ou ville"
        surChercher={() => setFiltre({ recherche: saisie, page: 1 })} />
      <Bandeau type="info">{info}</Bandeau>
      <Bandeau>{erreur}</Bandeau>
      {donnees && (
        <>
          <table className="tableau">
            <thead>
              <tr>
                <th>Nom</th>
                <th>E-mail</th>
                <th>N° de TVA</th>
                <th>Ville</th>
                <th>Client depuis</th>
              </tr>
            </thead>
            <tbody>
              {donnees.items.map((c) => (
                <tr key={c.id} className={peutEcrire ? 'cliquable' : undefined} onClick={peutEcrire ? () => setFiche(c) : undefined}>
                  <td className="fort">{c.nom}</td>
                  <td>{c.email}</td>
                  <td className="mono">{c.numero_tva}</td>
                  <td>{c.ville ?? '—'}</td>
                  <td>{c.cree_le ? formatDate(c.cree_le, { heure: false }) : '—'}</td>
                </tr>
              ))}
              {donnees.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="vide">
                    Aucun client ne correspond à la recherche.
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
        <FormulaireClient
          client={fiche.id ? fiche : null}
          surFermer={() => setFiche(null)}
          surEnregistre={(c) => {
            setFiche(null)
            setInfo(`Client « ${c.nom} » enregistré.`)
            recharger()
          }}
        />
      )}
    </>
  )
}
