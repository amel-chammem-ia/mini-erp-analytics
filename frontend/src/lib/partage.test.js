import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  DUREES, DUREE_PAR_DEFAUT, adressePartage, corpsPartage, jetonValide, libelleExpiration, libellePeriode,
  lireCheminPartage, messageLienIndisponible, nomRapport,
} from './partage.js'
import { periodeToute } from './periode.js'

const JETON = 'Qm9uam91ci1sZXMtYWJvbm5lcy1kZS1sYS1jaGFpbmU'

test('un jeton fait 43 caractères sûrs dans une adresse', () => {
  assert.equal(JETON.length, 43)
  assert.ok(jetonValide(JETON))
  for (const faux of ['12', '13', '', null, undefined, JETON.slice(1), `${JETON}A`, `${JETON.slice(1)} `, `${JETON.slice(1)}=`]) {
    assert.equal(jetonValide(faux), false, String(faux))
  }
})

test("l'adresse d'un lien de partage", () => {
  assert.deepEqual(lireCheminPartage(`/partage/${JETON}`), { jeton: JETON })
  assert.deepEqual(lireCheminPartage('/partage/12'), { jeton: null }) // un numéro : refusé sans appeler l'API
  assert.equal(lireCheminPartage('/tableau-de-bord'), null)
  assert.equal(adressePartage('http://localhost:5173/', JETON), `http://localhost:5173/#/partage/${JETON}`)
  assert.equal(adressePartage('https://erp.example/app#/tableau-de-bord?debut=2026-09-10', JETON),
    `https://erp.example/app/#/partage/${JETON}`)
  assert.throws(() => adressePartage('http://localhost', '12'))
})

test('un partage fige deux dates absolues, jamais « les 90 derniers jours »', () => {
  const le8 = new Date('2026-12-08T11:00:00Z')
  const corps = corpsPartage(periodeToute('90j', le8), 7)
  assert.deepEqual(corps, { debut: '2026-09-10', fin: '2026-12-08', duree_jours: 7 })
  assert.equal('code' in corps, false)
  // Le 15 décembre, « 90 derniers jours » désigne d'autres jours : le lien du 8, lui, garde les siens.
  assert.deepEqual(periodeToute('90j', new Date('2026-12-15T11:00:00Z')), { debut: '2026-09-17', fin: '2026-12-15' })
})

test('une période ou une durée invalide ne part pas', () => {
  assert.throws(() => corpsPartage({ debut: '2026-12-08', fin: '2026-09-10' }))
  assert.throws(() => corpsPartage({ debut: '90j', fin: '' }))
  assert.throws(() => corpsPartage({ debut: '2026-09-10', fin: '2026-12-08' }, 31))
  assert.deepEqual(DUREES.map((d) => d.jours), [1, 7, 30])
  assert.equal(DUREE_PAR_DEFAUT, 7)
})

test('ce que lit la personne qui ouvre le lien', () => {
  assert.equal(libellePeriode({ debut: '2026-09-10', fin: '2026-12-08' }), 'Du 10/09/2026 au 08/12/2026')
  assert.equal(libelleExpiration('2026-12-15T11:00:00Z'), "Valable jusqu'au 15/12/2026 12:00 (heure de Paris)")
  assert.equal(nomRapport({ debut: '2026-09-10', fin: '2026-12-08' }), 'analyses_2026-09-10_2026-12-08.pdf')
})

test('un lien qui ne s\'ouvre pas dit pourquoi', () => {
  assert.match(messageLienIndisponible({ statut: 410 }), /expiré ou il a été révoqué/)
  assert.match(messageLienIndisponible({ statut: 404 }), /introuvable/)
  assert.match(messageLienIndisponible('mal_forme'), /introuvable/)
})
