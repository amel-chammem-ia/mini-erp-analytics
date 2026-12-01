# Épisode 13 · L'interface React

Objectif : la structure de l'interface : écran de connexion, menu, navigation entre les pages, déconnexion. Deux pièges : recopier les droits dans l'interface (le menu finit par mentir), et laisser la session expirer en silence (des écrans vides, des erreurs partout).

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/interface.md`](../docs/interface.md) :

- le **menu vient de l'API** : `GET /api/auth/moi` renvoie la liste des droits, chaque page déclare le droit qu'elle demande ;
- cacher une page n'est pas une sécurité : l'API revérifie chaque requête (`403`) ;
- **un seul client API** : il ajoute le jeton, et au premier `401` il ramène à la connexion avec un message clair, puis à la même page ;
- un `403` affiche un refus **sans** déconnecter.

## 2. Le prompt de génération

```text
Rôle : tu es un développeur React senior, attentif à la sécurité et à l'ergonomie.
Contexte : application React 19 + Vite (fichiers joints). L'API FastAPI expose POST /api/auth/connexion (jeton valable 30 minutes, champ expire_dans) et GET /api/auth/moi (nom, rôle, liste des droits).
Tâche : écris la structure de l'interface : écran de connexion, menu, navigation entre les pages, déconnexion.
Règles :
- le menu se construit à partir des droits renvoyés par /api/auth/moi ; ne recopie jamais la matrice des droits dans l'interface ;
- chaque page déclare le droit qu'elle demande ; une page interdite affiche « Accès refusé », une adresse inconnue « Page introuvable » ;
- un seul client API ajoute le jeton ; au premier 401, il ferme la session, affiche l'écran de connexion avec un message clair, puis ramène l'utilisateur à la même page ; un 403 affiche un refus sans déconnecter ;
- le jeton reste dans sessionStorage, jamais dans l'adresse ni dans localStorage ; la session se ferme d'elle-même à l'expiration ;
- après la connexion, on ne redirige que vers une page connue de l'application ;
- aucune nouvelle dépendance : un routeur minimal par l'ancre de l'adresse suffit ;
- les erreurs s'affichent en français, sans détail technique.
Format : d'abord les modules purs (session, navigation, client API) avec leurs tests node --test, ensuite les composants React.

[coller ici package.json, App.jsx, routers/auth.py et droits.py]
```

## 3. Le prompt de vérification : la vendeuse pressée

```text
Rôle : tu es vendeuse, c'est ton premier jour avec l'application, et tu es pressée. Tu ne lis pas de code.
Voici les écrans et les règles de l'interface.
Essaie de la mettre en défaut : mauvais mot de passe, cinq erreurs d'affilée, rafraîchir la page, laisser l'onglet ouvert 31 minutes, taper #/utilisateurs dans l'adresse, te déconnecter sur un poste partagé.
Pour chaque essai : ce que tu as fait, ce que tu vois, ce que tu attendais.
Puis transforme chaque surprise en un test.
```

## 4. La relecture : trois questions

- [ ] **Le menu peut-il mentir ?** Il vient de `GET /api/auth/moi`, pas d'une copie des droits ; un test vérifie que chaque page demande un droit qui existe dans `droits.py`.
- [ ] **Une session expirée laisse-t-elle un écran vide ?** Non : au premier `401`, retour à la connexion avec un message, puis à la même page ; et à 30 minutes, la session se ferme même sans clic.
- [ ] **Un refus déconnecte-t-il ?** Non : un `403` affiche « Votre rôle ne permet pas cette action » et on reste connecté.

## 5. Tester

```bash
docker compose up --build          # reconstruit l'image web avec le script de test
docker compose exec web npm test   # session, navigation, client API : sans navigateur

# ou directement depuis le dépôt, avec Node 22 et sans installation :
cd frontend && npm test
```

Puis à la main, sur http://localhost:5173 : créez un compte vendeur et un compte magasinier (`POST /api/utilisateurs` avec le compte administrateur), connectez-vous avec chacun et comparez les menus.
