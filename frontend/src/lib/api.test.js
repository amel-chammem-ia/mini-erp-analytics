import { test } from 'node:test'
import assert from 'node:assert/strict'

import { ErreurApi, MESSAGES, creerApi, messageDepuisDetail } from './api.js'

/** Un faux fetch qui répond toujours la même chose et garde les appels reçus. */
function fauxFetch(statut, corps) {
  const appels = []
  const fn = async (chemin, options) => {
    appels.push({ chemin, ...options })
    const texte = corps === undefined ? '' : typeof corps === 'string' ? corps : JSON.stringify(corps)
    return { ok: statut >= 200 && statut < 300, status: statut, text: async () => texte }
  }
  fn.appels = appels
  return fn
}

function api(statut, corps, jeton = 'jeton-de-test') {
  const fetch = fauxFetch(statut, corps)
  let expirations = 0
  const client = creerApi({ fetch, lireJeton: () => jeton, surSessionExpiree: () => { expirations += 1 } })
  return { client, fetch, expirations: () => expirations }
}

test('le jeton part dans chaque requête', async () => {
  const { client, fetch } = api(200, { ok: true })
  assert.deepEqual(await client.get('/api/clients'), { ok: true })
  assert.equal(fetch.appels[0].headers.Authorization, 'Bearer jeton-de-test')
})

test('un corps est envoyé en JSON', async () => {
  const { client, fetch } = api(201, { id: 7 })
  await client.post('/api/stock/mouvements', { produit_id: 1, quantite: 2 })
  assert.equal(fetch.appels[0].method, 'POST')
  assert.equal(fetch.appels[0].headers['Content-Type'], 'application/json')
  assert.equal(fetch.appels[0].body, '{"produit_id":1,"quantite":2}')
})

test("un 401 avec jeton termine la session et prévient l'application", async () => {
  const { client, expirations } = api(401, { detail: 'Jeton invalide ou expiré' })
  await assert.rejects(client.get('/api/ventes'), (e) => e instanceof ErreurApi && e.type === 'session_expiree' && e.message === MESSAGES.sessionExpiree)
  assert.equal(expirations(), 1)
})

test('un 403 affiche le refus sans déconnecter', async () => {
  const { client, expirations } = api(403, { detail: 'Votre rôle ne permet pas cette action' })
  await assert.rejects(client.get('/api/utilisateurs'), { type: 'interdit', message: 'Votre rôle ne permet pas cette action' })
  assert.equal(expirations(), 0)
})

test('à la connexion, un 401 veut dire « identifiants incorrects », pas « session expirée »', async () => {
  const { client, fetch, expirations } = api(401, { detail: 'E-mail ou mot de passe incorrect' })
  await assert.rejects(client.connexion('a@b.fr', 'faux'), { type: 'identifiants', message: 'E-mail ou mot de passe incorrect' })
  assert.equal(expirations(), 0)
  assert.equal(fetch.appels[0].headers.Authorization, undefined)
  assert.equal(fetch.appels[0].body, '{"email":"a@b.fr","mot_de_passe":"faux"}')
})

test("après 5 échecs, le message de l'API est affiché tel quel", async () => {
  const { client } = api(429, { detail: 'Trop de tentatives : réessayez dans quelques minutes' })
  await assert.rejects(client.connexion('a@b.fr', 'faux'), { type: 'trop_de_tentatives', message: 'Trop de tentatives : réessayez dans quelques minutes' })
})

test('une API éteinte donne un message clair', async () => {
  const client = creerApi({ fetch: async () => { throw new TypeError('Failed to fetch') }, lireJeton: () => null, surSessionExpiree: () => {} })
  await assert.rejects(client.get('/api/health'), { type: 'reseau', message: MESSAGES.reseau })
})

test("une erreur 500 ne montre pas les détails techniques à l'écran", async () => {
  const { client } = api(500, 'Traceback (most recent call last): ...')
  await assert.rejects(client.get('/api/ventes'), { type: 'serveur', message: MESSAGES.serveur })
})

test('un 422 garde le détail de FastAPI pour le formulaire', async () => {
  const detail = [{ type: 'missing', loc: ['body', 'commentaire'], msg: 'Field required' }]
  const { client } = api(422, { detail })
  const erreur = await client.post('/api/stock/mouvements', {}).catch((e) => e)
  assert.equal(erreur.type, 'validation')
  assert.equal(erreur.message, 'Certains champs sont à corriger.')
  assert.deepEqual(erreur.details, detail)
})

test('la facture PDF arrive en fichier, avec le jeton dans l\'en-tête', async () => {
  const appels = []
  const fetch = async (chemin, options) => {
    appels.push({ chemin, ...options })
    return { ok: true, status: 200, blob: async () => 'PDF', text: async () => '' }
  }
  const client = creerApi({ fetch, lireJeton: () => 'jeton-de-test', surSessionExpiree: () => {} })
  assert.equal(await client.telecharger('/api/ventes/7/facture.pdf'), 'PDF')
  assert.equal(appels[0].headers.Authorization, 'Bearer jeton-de-test')
  assert.equal(appels[0].chemin.includes('jeton'), false)
})

test('les erreurs de validation de FastAPI deviennent une phrase', () => {
  const corps = { detail: [{ loc: ['body', 'quantite'], msg: 'Input should be greater than 0' }, { loc: ['body'], msg: 'Field required' }] }
  assert.equal(messageDepuisDetail(corps), 'quantite : Input should be greater than 0 ; Field required')
  assert.equal(messageDepuisDetail({ detail: 'Stock insuffisant' }), 'Stock insuffisant')
  assert.equal(messageDepuisDetail(null), null)
})

test('une réponse 204 sans corps renvoie null', async () => {
  const { client } = api(204)
  assert.equal(await client.supprimer('/api/clients/3'), null)
})

test('sans session, aucune en-tête Authorization', async () => {
  const { client, fetch } = api(200, { api: 'ok' }, null)
  await client.get('/api/health')
  assert.equal(fetch.appels[0].headers.Authorization, undefined)
})

// Épisode 17 : les liens de partage -------------------------------------------

test("un lien de partage part sans session, avec son jeton dans l'en-tête et pas dans l'adresse", async () => {
  const { client, fetch } = api(200, { debut: '2026-09-10' })
  const jeton = 'J'.repeat(43)
  await client.lirePartage(jeton)
  const appel = fetch.appels[0]
  assert.equal(appel.chemin, '/api/partages/tableau')
  assert.equal(appel.headers['X-Jeton-Partage'], jeton)
  assert.equal(appel.headers.Authorization, undefined) // même connecté : le lien ne porte pas la session
  assert.ok(!appel.chemin.includes(jeton))
})

test("un lien expiré ou révoqué (410) n'ouvre pas l'écran de connexion", async () => {
  const { client, expirations } = api(410, { detail: "Ce lien de partage n'est plus valable : il a expiré ou il a été révoqué" })
  await assert.rejects(client.lirePartage('J'.repeat(43)), (e) => e.type === 'requete' && e.statut === 410)
  assert.equal(expirations(), 0)
})

test('le PDF d\'un lien arrive en fichier, avec le jeton du lien', async () => {
  const fetch = async (chemin, options) => ({ ok: true, status: 200, blob: async () => ({ chemin, options }) })
  const client = creerApi({ fetch, lireJeton: () => 'jeton-de-test', surSessionExpiree: () => {} })
  const fichier = await client.telechargerPartage('J'.repeat(43))
  assert.equal(fichier.chemin, '/api/partages/rapport.pdf')
  assert.equal(fichier.options.headers['X-Jeton-Partage'], 'J'.repeat(43))
  assert.equal(fichier.options.headers.Authorization, undefined)
})
