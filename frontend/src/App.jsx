import Layout from './composants/Layout.jsx'
import { useChemin } from './hooks/useChemin.js'
import { PAGE_ACCUEIL, accesPage, trouverPage } from './lib/navigation.js'
import { lireCheminPartage } from './lib/partage.js'
import Accueil from './pages/Accueil.jsx'
import Clients from './pages/Clients.jsx'
import Connexion from './pages/Connexion.jsx'
import LienPartage from './pages/LienPartage.jsx'
import { EnConstruction, Interdit, Introuvable } from './pages/Messages.jsx'
import NouvelleVente from './pages/NouvelleVente.jsx'
import Produits from './pages/Produits.jsx'
import Stock from './pages/Stock.jsx'
import TableauDeBord from './pages/TableauDeBord.jsx'
import Vente from './pages/Vente.jsx'
import Ventes from './pages/Ventes.jsx'
import { SessionProvider, useSession } from './session/SessionContext.jsx'

const ECRANS = {
  [PAGE_ACCUEIL]: Accueil,
  '/clients': Clients,
  '/produits': Produits,
  '/ventes': Ventes,
  '/ventes/nouvelle': NouvelleVente,
  '/ventes/:id': Vente,
  '/stock': Stock,
  '/tableau-de-bord': TableauDeBord,
}

function Page({ chemin }) {
  const page = trouverPage(chemin)
  const Ecran = ECRANS[page.chemin]
  // key : changer de vente remet l'écran à zéro (pas de reste de la vente précédente).
  return Ecran ? <Ecran key={chemin} {...page.params} /> : <EnConstruction titre={page.titre} />
}

function Application() {
  const { etat, utilisateur } = useSession()
  const chemin = useChemin()

  // Un lien de partage (épisode 17) s'ouvre sans compte, et sans le menu de l'application.
  const partage = lireCheminPartage(chemin)
  if (partage) return <LienPartage key={chemin} jeton={partage.jeton} />

  if (etat === 'chargement') return <p className="chargement">Chargement…</p>
  // Déconnecté : l'écran de connexion, quelle que soit l'adresse. L'adresse est gardée
  // pour revenir à la même page après la connexion.
  if (etat === 'deconnecte') return <Connexion />

  const acces = accesPage(chemin, utilisateur.droits)
  return (
    <Layout chemin={chemin}>
      {acces === 'introuvable' && <Introuvable />}
      {acces === 'interdit' && <Interdit />}
      {acces === 'ok' && <Page chemin={chemin} />}
    </Layout>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <Application />
    </SessionProvider>
  )
}
