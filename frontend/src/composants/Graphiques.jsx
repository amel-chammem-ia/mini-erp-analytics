import { echelle, libelleGraduation, libelleMois, longueurBarre } from '../lib/graphique.js'
import { formatEuros, formatTaux } from '../lib/format.js'

/**
 * Les graphiques du tableau de bord (épisode 16), en SVG : aucune dépendance.
 * Les barres partent de zéro ; chaque montant affiché est le texte de l'API, mis en forme.
 */

const L = 900 // largeur du dessin
const H = 220 // hauteur de la zone des barres
const MARGE_G = 84
const MARGE_B = 34

export function BarresMois({ mois }) {
  const { max, graduations } = echelle(mois.map((m) => m.ca_ht))
  const largeurZone = L - MARGE_G - 8
  const pas = largeurZone / Math.max(mois.length, 1)
  const larg = Math.min(90, pas * 0.5)
  return (
    <svg className="graphique" viewBox={`0 0 ${L} ${H + MARGE_B + 26}`} role="img"
      aria-label={`Chiffre d'affaires HT par mois : ${mois.map((m) => `${libelleMois(m.mois)} ${formatEuros(m.ca_ht)}`).join(', ')}`}>
      {graduations.map((g) => {
        const y = 26 + H - longueurBarre(String(g), max, H)
        return (
          <g key={g}>
            <line x1={MARGE_G} x2={L - 8} y1={y} y2={y} className={g === 0 ? 'axe' : 'grille'} />
            <text x={MARGE_G - 8} y={y + 4} className="graduation" textAnchor="end">{libelleGraduation(g)}</text>
          </g>
        )
      })}
      {mois.map((m, i) => {
        const h = longueurBarre(m.ca_ht, max, H)
        const x = MARGE_G + pas * i + (pas - larg) / 2
        return (
          <g key={m.mois}>
            <rect x={x} y={26 + H - h} width={larg} height={h} rx="6" className="barre-mois" />
            <text x={x + larg / 2} y={26 + H - h - 8} textAnchor="middle" className="valeur">{formatEuros(m.ca_ht)}</text>
            <text x={x + larg / 2} y={26 + H + 22} textAnchor="middle" className="graduation">{libelleMois(m.mois)}</text>
          </g>
        )
      })}
    </svg>
  )
}

export function BarresClients({ clients }) {
  const { max } = echelle(clients.map((c) => c.ca_ht))
  return (
    <ul className="barres-h" aria-label="Meilleurs clients">
      {clients.map((c) => (
        <li key={c.client_id}>
          <span className="nom">{c.nom}</span>
          <span className="piste">
            <span className="jauge" style={{ width: `${longueurBarre(c.ca_ht, max, 100)}%` }} />
          </span>
          <span className="nombre fort">{formatEuros(c.ca_ht)}</span>
          <span className="nombre discret">{formatTaux(c.part_ca)}</span>
        </li>
      ))}
    </ul>
  )
}
