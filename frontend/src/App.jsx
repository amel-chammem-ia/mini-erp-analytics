import Layout from './composants/Layout.jsx'
import { useChemin } from './hooks/useChemin.js'
import { PAGE_ACCUEIL, accesPage, trouverPage } from './lib/navigation.js'
import Accueil from './pages/Accueil.jsx'
import Connexion from './pages/Connexion.jsx'
import { EnConstruction, Interdit, Introuvable } from './pages/Messages.jsx'
import { SessionProvider, useSession } from './session/SessionContext.jsx'

function Page({ chemin }) {
  if (chemin === PAGE_ACCUEIL) return <Accueil />
  return <EnConstruction titre={trouverPage(chemin).titre} />
}

function Application() {
  const { etat, utilisateur } = useSession()
  const chemin = useChemin()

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
