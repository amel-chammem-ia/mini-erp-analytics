# Épisode 17 · Le partage des analyses

Objectif : faire sortir les chiffres du tableau de bord, proprement. Un export PDF de la période, et un lien de partage qui s'ouvre sans compte, en lecture seule. Deux pièges : le lien qui se devine, et le lien qui glisse avec les jours.

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/partage.md`](../docs/partage.md) :

- **un lien ne se devine pas** : un jeton aléatoire de 256 bits, jamais un numéro ;
- **la base ne garde que l'empreinte du jeton** : le jeton n'est montré qu'une fois ;
- **un partage est une photo** : deux dates absolues et les chiffres du moment, jamais « les 90 derniers jours » ;
- **un lien expire et se révoque** ;
- **le jeton ne passe jamais dans une adresse de l'API** : l'ancre `#/partage/…`, puis l'en-tête `X-Jeton-Partage` ;
- **un PDF dit de quoi il parle** : la période, l'heure d'arrêt des chiffres, l'auteur, la source.

## 2. Le prompt de génération

```text
Rôle : tu es un développeur Python et React senior, spécialiste de la sécurité des applications web.
Contexte : l'API FastAPI des épisodes 10 à 16 (droits par rôle, /api/statistiques avec ?debut=…&fin=…, facture PDF avec reportlab) et le tableau de bord React de l'épisode 16 (fichiers joints).
Tâche : ajoute deux façons de faire sortir les chiffres du tableau de bord :
1. un export PDF de la période affichée (GET /api/statistiques/rapport.pdf) ;
2. un lien de partage qui s'ouvre sans compte, en lecture seule, avec son PDF (POST/GET/DELETE /api/partages, page #/partage/<jeton>).
Règles :
- un jeton aléatoire de 32 octets (module secrets), jamais un identifiant qui se suit ;
- la base garde l'empreinte SHA-256 du jeton, jamais le jeton ; il n'est renvoyé qu'à la création ;
- le partage envoie deux dates absolues et l'API garde la photo des chiffres de ce moment : le lien montre toujours les mêmes chiffres ;
- le destinataire ne choisit ni la période ni les chiffres ;
- un lien dure 1, 7 ou 30 jours, se révoque, et répond 404 (inconnu) ou 410 (expiré, révoqué) ;
- le jeton voyage dans l'ancre de l'adresse, puis dans l'en-tête X-Jeton-Partage, jamais dans une adresse de l'API ;
- le PDF porte la période (heure de Paris), l'heure d'arrêt des chiffres, l'auteur, la source, et ses barres partent de zéro ;
- droit statistiques:partager (manager, dirigeant, administrateur).
Format : d'abord les modules purs (jeton, empreinte, expiration, photo ; rapport PDF ; adresse du lien) avec leurs tests, ensuite les routes et les écrans.
```

## 3. Le prompt de vérification : le banquier curieux

```text
Rôle : tu es le banquier de l'entreprise. Tu reçois un lien de partage par e-mail, et tu es curieux.
Voici le lien, la page qu'il ouvre et la liste des requêtes envoyées à l'API.
1. Si je change un caractère du lien, ou si j'essaie /partage/12, que vois-je ?
2. Si j'ouvre le lien dans une semaine, est-ce que je vois les mêmes chiffres ?
3. Puis-je changer la période, ou voir d'autres données que celles qu'on m'a envoyées ?
4. Le jeton apparaît-il dans une adresse que le serveur enregistre ?
5. Le PDF dit-il de quand datent les chiffres, et jusqu'à quand le lien vaut ?
Pour chaque point, propose un test dans un vrai navigateur, ou un test de l'API.
```

## 4. La relecture : trois questions

- [ ] **Un lien peut-il se deviner ?** Non : 256 bits de hasard, une empreinte en base, un jeton mal formé refusé sans interroger l'API.
- [ ] **Un lien peut-il montrer d'autres chiffres demain ?** Non : deux dates absolues, et la photo des chiffres du moment du partage.
- [ ] **Un lien peut-il vivre pour toujours ?** Non : il expire, et il se révoque depuis « Mes liens ».

## 5. Tester

```bash
docker compose up --build
docker compose exec web npm test                    # 76 tests, dont lib/partage.test.js
docker compose exec api pytest                      # dont test_partage.py, test_rapport_pdf.py, test_api_partages.py
```

Puis connectez-vous avec un compte manager, ouvrez `#/tableau-de-bord`, et cliquez sur « Partager ». Ouvrez le lien dans une fenêtre de navigation privée : il s'ouvre sans compte.
