/** Petits composants partagés par les écrans métier (épisode 14). */
import { nombreDePages } from '../lib/commande.js'

/** Un champ avec son libellé et, dessous, l'erreur renvoyée par l'API pour ce champ. */
export function Champ({ id, libelle, erreur, aide, children }) {
  return (
    <div className={`champ${erreur ? ' en-erreur' : ''}`}>
      <label htmlFor={id}>{libelle}</label>
      {children}
      {erreur ? (
        <p className="erreur-champ" id={`${id}-erreur`}>
          {erreur}
        </p>
      ) : (
        aide && <p className="aide">{aide}</p>
      )}
    </div>
  )
}

/** Les propriétés d'accessibilité d'un champ en erreur. */
export function aria(id, erreur) {
  return erreur ? { 'aria-invalid': true, 'aria-describedby': `${id}-erreur` } : {}
}

export function Bandeau({ type = 'erreur', children }) {
  if (!children) return null
  return (
    <p className={`bandeau ${type}`} role={type === 'erreur' ? 'alert' : 'status'}>
      {children}
    </p>
  )
}

export function Pagination({ page, taille, total, surPage }) {
  const pages = nombreDePages(total, taille)
  return (
    <div className="pagination">
      <button type="button" className="secondaire" disabled={page <= 1} onClick={() => surPage(page - 1)}>
        Précédent
      </button>
      <span>
        Page {page} sur {pages} · {total} résultat{total > 1 ? 's' : ''}
      </span>
      <button type="button" className="secondaire" disabled={page >= pages} onClick={() => surPage(page + 1)}>
        Suivant
      </button>
    </div>
  )
}

/** Un panneau latéral pour créer ou modifier une fiche. */
export function Panneau({ titre, surFermer, children }) {
  return (
    <div className="voile" role="presentation" onClick={surFermer}>
      <aside className="panneau" role="dialog" aria-modal="true" aria-label={titre} onClick={(e) => e.stopPropagation()}>
        <div className="panneau-entete">
          <h2>{titre}</h2>
          <button type="button" className="fermer" aria-label="Fermer" onClick={surFermer}>
            ×
          </button>
        </div>
        {children}
      </aside>
    </div>
  )
}

export function Recherche({ valeur, surChanger, surChercher, placeholder }) {
  return (
    <form
      className="recherche"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        surChercher()
      }}
    >
      <input type="search" value={valeur} placeholder={placeholder} aria-label={placeholder} onChange={(e) => surChanger(e.target.value)} />
      <button type="submit" className="secondaire">
        Rechercher
      </button>
    </form>
  )
}
