import assert from 'node:assert/strict'
import test from 'node:test'

import {
  adressePeriode, ajouterJours, aujourdhui, dateValide, erreurPeriode, jourFr, lirePeriode, periodeToute, requetePeriode,
} from './periode.js'

// Le 8 décembre 2026 à 12 h, heure de Paris (11 h UTC).
const MAINTENANT = new Date('2026-12-08T11:00:00Z')

test("aujourd'hui se lit à l'heure de Paris", () => {
  assert.equal(aujourdhui(MAINTENANT), '2026-12-08')
  // 30 novembre, 23 h 30 UTC : à Paris, c'est déjà le 1er décembre.
  assert.equal(aujourdhui(new Date('2026-11-30T23:30:00Z')), '2026-12-01')
})

test('les périodes toutes faites', () => {
  assert.deepEqual(periodeToute('90j', MAINTENANT), { debut: '2026-09-10', fin: '2026-12-08' })
  assert.deepEqual(periodeToute('mois', MAINTENANT), { debut: '2026-12-01', fin: '2026-12-08' })
  assert.deepEqual(periodeToute('mois_precedent', MAINTENANT), { debut: '2026-11-01', fin: '2026-11-30' })
  assert.deepEqual(periodeToute('annee', MAINTENANT), { debut: '2026-01-01', fin: '2026-12-08' })
})

test('le mois précédent de janvier est décembre de l\'année d\'avant', () => {
  assert.deepEqual(periodeToute('mois_precedent', new Date('2027-01-15T10:00:00Z')), { debut: '2026-12-01', fin: '2026-12-31' })
})

test('le calendrier : fin février, années bissextiles, passage à l\'heure d\'été', () => {
  assert.equal(ajouterJours('2028-02-28', 1), '2028-02-29')
  assert.equal(ajouterJours('2027-02-28', 1), '2027-03-01')
  assert.equal(ajouterJours('2026-03-29', 1), '2026-03-30')
})

test("la période vient de l'adresse", () => {
  assert.deepEqual(lirePeriode('#/tableau-de-bord?debut=2026-08-01&fin=2026-11-30', MAINTENANT),
    { debut: '2026-08-01', fin: '2026-11-30', code: 'perso' })
  assert.deepEqual(lirePeriode('#/tableau-de-bord?debut=2026-11-01&fin=2026-11-30', MAINTENANT),
    { debut: '2026-11-01', fin: '2026-11-30', code: 'mois_precedent' })
})

test('une adresse sans période, ou avec une période fausse, donne la période par défaut', () => {
  const defaut = { debut: '2026-09-10', fin: '2026-12-08', code: '90j' }
  for (const hash of ['#/tableau-de-bord', '#/tableau-de-bord?debut=2026-02-30&fin=2026-03-10',
    '#/tableau-de-bord?debut=2026-12-01&fin=2026-11-01', '#/tableau-de-bord?debut=hier', undefined]) {
    assert.deepEqual(lirePeriode(hash, MAINTENANT), defaut, String(hash))
  }
})

test('chaque bloc reçoit la même requête, et le lien se partage', () => {
  const p = { debut: '2026-11-01', fin: '2026-11-30' }
  assert.equal(requetePeriode(p), 'debut=2026-11-01&fin=2026-11-30')
  assert.equal(adressePeriode('/tableau-de-bord', p), '/tableau-de-bord?debut=2026-11-01&fin=2026-11-30')
})

test('les dates saisies', () => {
  assert.equal(dateValide('2026-02-29'), false)
  assert.equal(dateValide('2028-02-29'), true)
  assert.equal(erreurPeriode('2026-11-01', '2026-11-30'), null)
  assert.equal(erreurPeriode('2026-12-01', '2026-11-01'), 'La date de fin précède la date de début.')
  assert.equal(erreurPeriode('', '2026-11-30'), 'Choisissez une date de début et une date de fin.')
  assert.equal(jourFr('2026-11-30'), '30/11/2026')
})
