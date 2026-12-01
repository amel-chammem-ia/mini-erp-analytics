import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  CLE_SESSION,
  MARGE_MS,
  creerSession,
  effacerSession,
  estExpiree,
  lireSession,
  msAvantExpiration,
  sauverSession,
} from './session.js'

function stockageEnMemoire(initial = {}) {
  const valeurs = new Map(Object.entries(initial))
  return {
    getItem: (cle) => (valeurs.has(cle) ? valeurs.get(cle) : null),
    setItem: (cle, valeur) => valeurs.set(cle, String(valeur)),
    removeItem: (cle) => valeurs.delete(cle),
    a: (cle) => valeurs.has(cle),
  }
}

const T0 = Date.UTC(2026, 11, 1, 9, 0, 0)

test("l'expiration vient de la durée donnée par l'API", () => {
  assert.deepEqual(creerSession('abc', 1800, T0), { jeton: 'abc', expireLe: T0 + 1_800_000 })
})

test('un jeton vide ou une durée invalide sont refusés', () => {
  assert.throws(() => creerSession('', 1800, T0))
  assert.throws(() => creerSession('abc', 0, T0))
  assert.throws(() => creerSession('abc', Number.NaN, T0))
})

test("la session s'arrête 30 secondes avant l'API", () => {
  const session = creerSession('abc', 1800, T0)
  assert.equal(estExpiree(session, T0 + 1_800_000 - MARGE_MS - 1), false)
  assert.equal(estExpiree(session, T0 + 1_800_000 - MARGE_MS), true)
  assert.equal(msAvantExpiration(session, T0), 1_800_000 - MARGE_MS)
  assert.equal(msAvantExpiration(session, T0 + 3_600_000), 0)
})

test('une session sauvée se relit après un rafraîchissement de la page', () => {
  const stockage = stockageEnMemoire()
  const session = creerSession('abc', 1800, T0)
  sauverSession(stockage, session)
  assert.deepEqual(lireSession(stockage, T0 + 60_000), session)
})

test('une session expirée est effacée à la lecture', () => {
  const stockage = stockageEnMemoire()
  sauverSession(stockage, creerSession('abc', 1800, T0))
  assert.equal(lireSession(stockage, T0 + 1_800_000), null)
  assert.equal(stockage.a(CLE_SESSION), false)
})

test('une valeur illisible ou incomplète ne vaut pas une session', () => {
  for (const valeur of ['pas du json', '{"jeton":""}', '{"jeton":"abc"}', '42', 'null']) {
    const stockage = stockageEnMemoire({ [CLE_SESSION]: valeur })
    assert.equal(lireSession(stockage, T0), null, valeur)
    assert.equal(stockage.a(CLE_SESSION), false, valeur)
  }
})

test('sans rien de stocké, pas de session', () => {
  assert.equal(lireSession(stockageEnMemoire(), T0), null)
})

test('se déconnecter efface la session', () => {
  const stockage = stockageEnMemoire()
  sauverSession(stockage, creerSession('abc', 1800, T0))
  effacerSession(stockage)
  assert.equal(lireSession(stockage, T0), null)
})
