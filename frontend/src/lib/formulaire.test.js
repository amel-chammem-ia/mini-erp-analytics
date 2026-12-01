import { test } from 'node:test'
import assert from 'node:assert/strict'

import { creerVerrou, erreursParChamp } from './formulaire.js'

test('un double clic n\'envoie qu\'une seule requête', async () => {
  const verrou = creerVerrou()
  let envois = 0
  let repondre
  const action = () => {
    envois += 1
    return new Promise((ok) => {
      repondre = ok
    })
  }
  const premier = verrou.envoyer(action)
  const second = verrou.envoyer(action) // le deuxième clic du double clic
  assert.equal(envois, 1)
  assert.equal(verrou.occupe, true)
  repondre({ id: 41 })
  assert.deepEqual(await premier, { id: 41 })
  assert.equal(await second, null)
})

test('après la réponse, on peut envoyer à nouveau', async () => {
  const verrou = creerVerrou()
  assert.equal(await verrou.envoyer(async () => 1), 1)
  assert.equal(verrou.occupe, false)
  assert.equal(await verrou.envoyer(async () => 2), 2)
})

test('après une erreur, le verrou se libère et la saisie peut être renvoyée', async () => {
  const verrou = creerVerrou()
  await assert.rejects(verrou.envoyer(async () => { throw new Error('Stock insuffisant') }))
  assert.equal(verrou.occupe, false)
  assert.equal(await verrou.envoyer(async () => 'ok'), 'ok')
})

// Les vraies réponses 422 de l'API (Pydantic 2).
const ERREURS_CLIENT = [
  { type: 'string_too_short', loc: ['body', 'nom'], msg: 'String should have at least 1 character', ctx: { min_length: 1 } },
  { type: 'string_pattern_mismatch', loc: ['body', 'email'], msg: "String should match pattern '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$'", ctx: {} },
]

test("les erreurs de l'API s'affichent à côté du bon champ, en français", () => {
  assert.deepEqual(erreursParChamp(ERREURS_CLIENT, { email: 'Adresse e-mail invalide' }), {
    nom: 'Champ obligatoire',
    email: 'Adresse e-mail invalide',
  })
})

test('jamais une expression régulière à l\'écran', () => {
  const erreurs = erreursParChamp(ERREURS_CLIENT)
  assert.equal(erreurs.email, 'Format invalide')
  assert.equal(Object.values(erreurs).some((m) => m.includes('^')), false)
})

test("une règle métier de l'API garde sa phrase", () => {
  const detail = [{ type: 'value_error', loc: ['body'], msg: 'Value error, Une sortie manuelle doit indiquer son motif (casse, perte, échantillon…)' }]
  assert.deepEqual(erreursParChamp(detail), { _general: 'Une sortie manuelle doit indiquer son motif (casse, perte, échantillon…)' })
})

test('les bornes et les lignes de commande', () => {
  const detail = [
    { type: 'greater_than_equal', loc: ['body', 'quantite'], msg: 'Input should be greater than or equal to 1', ctx: { ge: 1 } },
    { type: 'less_than_equal', loc: ['body', 'lignes', 0, 'quantite'], msg: '…', ctx: { le: 10000 } },
    { type: 'missing', loc: ['body', 'date_mouvement'], msg: 'Field required' },
  ]
  assert.deepEqual(erreursParChamp(detail), {
    quantite: 'Doit être supérieur ou égal à 1',
    'lignes.0.quantite': 'Doit être inférieur ou égal à 10000',
    date_mouvement: 'Champ obligatoire',
  })
  assert.deepEqual(erreursParChamp(null), {})
})
