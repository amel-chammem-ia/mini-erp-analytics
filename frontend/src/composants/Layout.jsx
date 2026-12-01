import { useEffect } from 'react'

import { allerA } from '../hooks/useChemin.js'
import { LIBELLES_ROLES, PAGE_ACCUEIL, entreeDuMenu, menuPour, trouverPage } from '../lib/navigation.js'
import { useSession } from '../session/SessionContext.jsx'

/** Le cadre de l'application : le menu à gauche (selon les droits), l'en-tête, la page. */
export default function Layout({ chemin, children }) {
  const { utilisateur, seDeconnecter } = useSession()
  const menu = menuPour(utilisateur.droits)
  const titre = trouverPage(chemin)?.titre ?? 'Page introuvable'
  const active = entreeDuMenu(chemin)

  useEffect(() => {
    document.title = `${titre} · Mini-ERP Analytics`
  }, [titre])

  function deconnecter() {
    allerA(PAGE_ACCUEIL)
    seDeconnecter()
  }

  return (
    <div className="appli">
      <aside className="barre">
        <p className="marque">
          Mini-ERP <span>Analytics</span>
        </p>
        <nav aria-label="Menu principal">
          <ul>
            {menu.map((page) => (
              <li key={page.chemin}>
                <a href={`#${page.chemin}`} aria-current={page.chemin === active ? 'page' : undefined}>
                  {page.titre}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="contenu">
        <header className="entete">
          <div className="qui">
            <p className="nom">{utilisateur.nom}</p>
            <p className="role">{LIBELLES_ROLES[utilisateur.role] ?? utilisateur.role}</p>
          </div>
          <button type="button" className="secondaire" onClick={deconnecter}>
            Se déconnecter
          </button>
        </header>
        <main className="page">{children}</main>
      </div>
    </div>
  )
}
