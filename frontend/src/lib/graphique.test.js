import assert from 'node:assert/strict'
import test from 'node:test'

import { echelle, libelleGraduation, libelleMois, longueurBarre, valeurPourDessin } from './graphique.js'

// Le CA par mois des données de test (GET /api/statistiques/ca-par-mois).
const CA = ['7256.40', '13914.80', '4338.90', '7174.00']

test("l'axe part de zéro et finit sur un nombre rond", () => {
  const { max, graduations } = echelle(CA)
  assert.equal(graduations[0], 0)
  assert.equal(max, 15000)
  assert.deepEqual(graduations, [0, 5000, 10000, 15000])
})

test('les barres sont proportionnelles aux montants', () => {
  const { max } = echelle(CA)
  const septembre = longueurBarre('13914.80', max, 240)
  const novembre = longueurBarre('7174.00', max, 240)
  assert.equal(septembre, 223)
  assert.equal(novembre, 115)
  // Septembre fait moins de deux fois novembre, comme les montants (13 914,80 / 7 174,00 = 1,94).
  assert.ok(septembre / novembre > 1.9 && septembre / novembre < 2)
})

test('zéro euro, zéro pixel ; pas de vente, pas de graphique faux', () => {
  assert.equal(longueurBarre('0.00', 15000, 240), 0)
  assert.deepEqual(echelle([]), { max: 0, graduations: [0] })
  assert.deepEqual(echelle(['0.00']), { max: 0, graduations: [0] })
  assert.equal(longueurBarre('100.00', 0, 240), 0)
})

test('les pas ronds', () => {
  assert.equal(echelle(['7905.40']).max, 8000)
  assert.equal(echelle(['950.00']).max, 1000)
  assert.equal(echelle(['32684.10']).max, 40000)
  assert.equal(echelle(['5.00']).max, 6)
})

test("un texte qui n'est pas un montant ne dessine rien", () => {
  for (const x of ['abc', '-12.00', '1e5', '', null, undefined]) assert.equal(valeurPourDessin(x), 0, String(x))
  assert.equal(valeurPourDessin('1299.90'), 1299.9)
})

test('les libellés', () => {
  assert.equal(libelleGraduation(15000), '15 000 €')
  assert.equal(libelleGraduation(0), '0 €')
  assert.equal(libelleMois('2026-11'), 'nov. 2026')
  assert.equal(libelleMois('2026-13'), '—')
})
