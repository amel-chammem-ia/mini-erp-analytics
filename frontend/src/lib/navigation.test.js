import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

import {
  PAGES,
  PAGE_ACCUEIL,
  accesPage,
  cheminDepuisHash,
  destinationApresConnexion,
  entreeDuMenu,
  menuPour,
  trouverPage,
} from './navigation.js'

// Les droits tels que GET /api/auth/moi les renvoie (backend/app/droits.py).
const VENDEUR = ['clients:lire', 'produits:lire', 'stock:lire', 'ventes:ecrire', 'ventes:lire', 'ventes:valider']
const MAGASINIER = ['produits:ecrire', 'produits:lire', 'stock:ecrire', 'stock:lire']
const ADMINISTRATEUR = [
  'clients:ecrire', 'clients:lire', 'clients:supprimer', 'produits:ecrire', 'produits:lire',
  'statistiques:lire', 'stock:ecrire', 'stock:lire', 'utilisateurs:gerer', 'ventes:ecrire',
  'ventes:lire', 'ventes:valider',
]

const titres = (droits) => menuPour(droits).map((page) => page.titre)

test("le menu d'un vendeur", () => {
  assert.deepEqual(titres(VENDEUR), ['Accueil', 'Clients', 'Produits', 'Ventes', 'Stock'])
})

test("le menu d'un magasinier", () => {
  assert.deepEqual(titres(MAGASINIER), ['Accueil', 'Produits', 'Stock'])
})

test("le menu d'un administrateur", () => {
  assert.deepEqual(titres(ADMINISTRATEUR), ['Accueil', 'Clients', 'Produits', 'Ventes', 'Stock', 'Tableau de bord', 'Utilisateurs'])
})

test("sans droits, seul l'accueil reste", () => {
  assert.deepEqual(titres([]), ['Accueil'])
  assert.deepEqual(titres(undefined), ['Accueil'])
})

test("l'adresse donne la page", () => {
  assert.equal(cheminDepuisHash('#/ventes'), '/ventes')
  assert.equal(cheminDepuisHash('#/ventes/'), '/ventes')
  assert.equal(cheminDepuisHash('#/ventes?page=2'), '/ventes')
  for (const vide of ['', '#', '#/', undefined]) assert.equal(cheminDepuisHash(vide), PAGE_ACCUEIL)
})

test('une page existante mais non autorisée est interdite, pas introuvable', () => {
  assert.equal(accesPage('/ventes', MAGASINIER), 'interdit')
  assert.equal(accesPage('/ventes', VENDEUR), 'ok')
  assert.equal(accesPage('/n-existe-pas', ADMINISTRATEUR), 'introuvable')
})

test('après la connexion, on revient à la page demandée si le rôle le permet', () => {
  assert.equal(destinationApresConnexion('/ventes', VENDEUR), '/ventes')
  assert.equal(destinationApresConnexion('/utilisateurs', VENDEUR), PAGE_ACCUEIL)
  assert.equal(destinationApresConnexion('/n-existe-pas', VENDEUR), PAGE_ACCUEIL)
})

// Une faute de frappe dans un nom de droit cacherait la page à tout le monde, sans erreur.
// Ce test compare avec la matrice de l'API ; il ne tourne que depuis le dépôt complet
// (dans le conteneur web, le dossier backend n'est pas monté).
const DROITS_PY = new URL('../../../backend/app/droits.py', import.meta.url)

test("chaque page demande un droit qui existe dans l'API", { skip: !existsSync(DROITS_PY) && 'backend absent' }, () => {
  const source = readFileSync(DROITS_PY, 'utf8')
  const connus = new Set([...source.matchAll(/^\s*"([a-z]+:[a-z]+)":/gm)].map((m) => m[1]))
  assert.ok(connus.size >= 10, 'matrice des droits introuvable')
  for (const page of PAGES.filter((p) => p.droit !== null)) {
    assert.ok(connus.has(page.droit), `${page.chemin} : droit inconnu ${page.droit}`)
  }
})

test('les pages hors menu : une vente, une nouvelle vente (épisode 14)', () => {
  const COMMERCIAL = ['clients:ecrire', 'clients:lire', 'produits:lire', 'ventes:lire']
  assert.equal(accesPage('/ventes/12', VENDEUR), 'ok')
  assert.equal(accesPage('/ventes/12', MAGASINIER), 'interdit')
  assert.equal(accesPage('/ventes/nouvelle', VENDEUR), 'ok')
  assert.equal(accesPage('/ventes/nouvelle', COMMERCIAL), 'interdit')
  for (const faux of ['/ventes/abc', '/ventes/0', '/ventes/-3', '/ventes/12/34']) {
    assert.equal(accesPage(faux, ADMINISTRATEUR), 'introuvable', faux)
  }
  assert.deepEqual(trouverPage('/ventes/12').params, { id: 12 })
  assert.equal(entreeDuMenu('/ventes/12'), '/ventes')
  assert.equal(entreeDuMenu('/ventes/nouvelle'), '/ventes')
  assert.equal(entreeDuMenu('/stock'), '/stock')
})

test('jamais de redirection vers un autre site', () => {
  for (const piege of ['//exemple.com', 'https://exemple.com', '/accueil/../utilisateurs']) {
    assert.equal(destinationApresConnexion(piege, ADMINISTRATEUR), PAGE_ACCUEIL, piege)
  }
})

test('le tableau de bord, réservé au droit statistiques:lire (épisode 16)', () => {
  const MANAGER = ['clients:lire', 'statistiques:lire', 'stock:lire', 'ventes:lire']
  assert.ok(titres(MANAGER).includes('Tableau de bord'))
  assert.ok(!titres(VENDEUR).includes('Tableau de bord'))
  assert.equal(accesPage('/tableau-de-bord', VENDEUR), 'interdit')
  assert.equal(cheminDepuisHash('#/tableau-de-bord?debut=2026-11-01&fin=2026-11-30'), '/tableau-de-bord')
})
