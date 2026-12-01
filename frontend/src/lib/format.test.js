import { test } from 'node:test'
import assert from 'node:assert/strict'

import { formatDate, formatEuros, formatTaux, maintenantPourSaisie, montantSaisi } from './format.js'

const FINE = ' '
const INSEC = ' '

test("un montant de l'API est mis en forme sans calcul", () => {
  assert.equal(formatEuros('1299.90'), `1${FINE}299,90${INSEC}€`)
  assert.equal(formatEuros('3.56'), `3,56${INSEC}€`)
  assert.equal(formatEuros('0.5'), `0,50${INSEC}€`)
  assert.equal(formatEuros('1234567.00'), `1${FINE}234${FINE}567,00${INSEC}€`)
  assert.equal(formatEuros('-12.30'), `−12,30${INSEC}€`)
})

test("le total d'une facture s'affiche au centime près, comme sur le PDF", () => {
  // 3 × 0,99 € : l'API a calculé 3,56 € TTC. Additionner des nombres à virgule en JavaScript
  // donnerait 0.1 + 0.2 = 0.30000000000000004 ; ici, aucun nombre à virgule n'est créé.
  assert.equal(formatEuros('3.56'), `3,56${INSEC}€`)
  assert.equal(0.1 + 0.2 === 0.3, false)
})

test("ce qui n'est pas un montant n'affiche jamais un faux chiffre", () => {
  for (const faux of [null, undefined, '', 'abc', '12,30', '1e3', '12.345', 'NaN']) {
    assert.equal(formatEuros(faux), '—', String(faux))
  }
})

test('les taux de TVA', () => {
  assert.equal(formatTaux('20.00'), `20${INSEC}%`)
  assert.equal(formatTaux('5.50'), `5,5${INSEC}%`)
  assert.equal(formatTaux('x'), '—')
})

test("une date UTC s'affiche à l'heure de Paris (le bug de l'épisode 9)", () => {
  // Une vente à 0 h 30 le 1er décembre à Paris est enregistrée le 30 novembre à 23 h 30 UTC.
  assert.equal(formatDate('2026-11-30T23:30:00Z'), '01/12/2026 00:30')
  assert.equal(formatDate('2026-11-30T23:30:00Z', { heure: false }), '01/12/2026')
  // En été, Paris est à UTC+2.
  assert.equal(formatDate('2026-07-14T22:15:00Z'), '15/07/2026 00:15')
})

test('une date sans fuseau ou illisible ne devine rien', () => {
  for (const faux of ['2026-11-30T23:30:00', 'demain', '', null]) assert.equal(formatDate(faux), '—', String(faux))
})

test('la date proposée dans un formulaire est celle de Paris', () => {
  assert.equal(maintenantPourSaisie(new Date('2026-11-30T23:30:00Z')), '2026-12-01T00:30')
})

test('un montant saisi devient le texte envoyé à l\'API', () => {
  assert.equal(montantSaisi('1 299,9'), '1299.90')
  assert.equal(montantSaisi('1299.90'), '1299.90')
  assert.equal(montantSaisi(' 12 '), '12.00')
  assert.equal(montantSaisi(`1${FINE}299,90`), '1299.90')
  for (const faux of ['', 'abc', '12,345', '-3', '1.2.3', '12 €']) assert.equal(montantSaisi(faux), null, faux)
})
