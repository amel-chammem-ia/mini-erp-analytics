import { test } from 'node:test'
import assert from 'node:assert/strict'

import { ajouterLigne, avecParametres, nombreDePages, retirerLigne, versCommande } from './commande.js'

const ECRAN = { id: 4, reference: 'P-004', nom: 'Écran 24" Full HD', prix_ht: '149.00' }
const CASQUE = { id: 8, reference: 'P-008', nom: 'Casque à réduction de bruit', prix_ht: '89.90' }

test('un produit ajouté deux fois : sa quantité augmente, pas de doublon', () => {
  let lignes = ajouterLigne([], ECRAN, 2)
  lignes = ajouterLigne(lignes, CASQUE, 1)
  lignes = ajouterLigne(lignes, ECRAN, 3)
  assert.deepEqual(lignes.map((l) => [l.produit.reference, l.quantite]), [['P-004', 5], ['P-008', 1]])
})

test('les quantités hors bornes sont refusées avant l\'envoi', () => {
  for (const q of [0, -1, 1.5, 10_001, Number.NaN]) assert.throws(() => ajouterLigne([], ECRAN, q), String(q))
  assert.throws(() => ajouterLigne([{ produit: ECRAN, quantite: 9_999 }], ECRAN, 2))
  assert.throws(() => ajouterLigne([], null, 1))
})

test('la commande envoyée ne contient ni prix ni total : l\'API les calcule', () => {
  const lignes = ajouterLigne(ajouterLigne([], ECRAN, 2), CASQUE, 1)
  assert.deepEqual(versCommande(3, lignes), {
    client_id: 3,
    lignes: [{ produit_id: 4, quantite: 2 }, { produit_id: 8, quantite: 1 }],
  })
  assert.equal(JSON.stringify(versCommande(3, lignes)).includes('prix'), false)
})

test('sans client ou sans produit, pas de commande', () => {
  assert.throws(() => versCommande(null, [{ produit: ECRAN, quantite: 1 }]), /client/)
  assert.throws(() => versCommande(3, []), /produit/)
})

test('retirer une ligne', () => {
  const lignes = ajouterLigne(ajouterLigne([], ECRAN, 2), CASQUE, 1)
  assert.deepEqual(retirerLigne(lignes, 4).map((l) => l.produit.id), [8])
})

test('les adresses de recherche et la pagination', () => {
  assert.equal(avecParametres('/api/clients', { recherche: ' du pont ', page: 2, ville: '' }), '/api/clients?recherche=du+pont&page=2')
  assert.equal(avecParametres('/api/clients', { recherche: null }), '/api/clients')
  assert.equal(nombreDePages(0, 20), 1)
  assert.equal(nombreDePages(41, 20), 3)
})
