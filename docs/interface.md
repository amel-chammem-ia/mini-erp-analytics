# L'interface React (épisode 13)

L'interface est une application React lancée par Vite (service `web`, port 5173). Elle appelle l'API par le proxy `/api` de Vite : pas de souci de CORS pendant le développement.

## Les deux règles

1. **Le menu vient de l'API.** L'interface ne recopie pas la matrice des droits : après la connexion, elle demande `GET /api/auth/moi`, qui renvoie le nom, le rôle et la **liste des droits**. Chaque page déclare le droit qu'elle demande, et le menu n'affiche que les pages autorisées. Cacher une page n'est pas une sécurité : l'API revérifie chaque requête et répond `403` si le rôle ne suffit pas.
2. **Un seul client API gère la session.** Toutes les requêtes passent par `src/lib/api.js`. Il ajoute le jeton, et au premier `401` il ferme la session, affiche l'écran de connexion avec un message clair, puis ramène l'utilisateur à la page où il était. Un `403` affiche un refus **sans** déconnecter.

## Structure

```text
frontend/src/
├── main.jsx                   point d'entrée
├── App.jsx                    choisit l'écran : chargement, connexion ou application
├── styles.css
├── lib/                       modules purs, testés sans navigateur (node --test)
│   ├── session.js             le jeton et son heure d'expiration (sessionStorage)
│   ├── navigation.js          les pages, le droit de chacune, le menu d'un rôle
│   ├── api.js                 le client API : jeton, 401, 403, messages d'erreur, fichiers
│   ├── format.js              montants et dates : mise en forme sans calcul (épisode 14)
│   ├── formulaire.js          un envoi à la fois, erreurs 422 rangées par champ (épisode 14)
│   └── commande.js            la commande en cours de saisie, adresses de recherche (épisode 14)
├── session/SessionContext.jsx la session partagée : connexion, déconnexion, expiration
├── hooks/
│   ├── useChemin.js           le routeur minimal par l'ancre (#/clients)
│   ├── useDonnees.js          charger une adresse de l'API et la recharger
│   └── useEnvoi.js            un formulaire = un envoi
├── composants/
│   ├── Layout.jsx             le menu à gauche, l'en-tête, la page
│   └── Formulaires.jsx        champ avec son erreur, pagination, panneau, recherche
└── pages/
    ├── Connexion.jsx
    ├── Accueil.jsx            état de l'API et de la base, alertes de stock si le rôle les voit
    ├── Clients.jsx            liste, recherche, création et modification (épisode 14)
    ├── Produits.jsx           catalogue, niveau de stock, création et modification
    ├── Ventes.jsx             liste des ventes
    ├── NouvelleVente.jsx      saisie d'une commande (brouillon)
    ├── Vente.jsx              détail, validation, facture PDF
    ├── Stock.jsx              alertes, mouvements, historique
    └── Messages.jsx           écran à venir, accès refusé, page introuvable
```

Le détail des écrans métier est dans [`ecrans.md`](ecrans.md).

## Les pages et leurs droits

| Adresse | Page | Droit demandé |
|---|---|---|
| `#/accueil` | Accueil | aucun |
| `#/clients` | Clients | `clients:lire` |
| `#/produits` | Produits | `produits:lire` |
| `#/ventes` | Ventes | `ventes:lire` |
| `#/ventes/nouvelle` | Nouvelle vente (hors menu) | `ventes:ecrire` |
| `#/ventes/12` | Détail d'une vente (hors menu) | `ventes:lire` |
| `#/stock` | Stock | `stock:lire` |
| `#/utilisateurs` | Utilisateurs | `utilisateurs:gerer` |

Les menus qui en découlent, avec les droits de [`backend/app/droits.py`](../backend/app/droits.py) :

| Rôle | Menu |
|---|---|
| Vendeur | Accueil, Clients, Produits, Ventes, Stock |
| Magasinier | Accueil, Produits, Stock |
| Commercial | Accueil, Clients, Produits, Ventes |
| Manager, dirigeant | Accueil, Clients, Produits, Ventes, Stock |
| Administrateur | toutes les pages |

Une page qui existe mais que le rôle n'autorise pas affiche « Accès refusé » ; une adresse inconnue affiche « Page introuvable ». Les écrans Clients, Produits, Ventes, Stock et Utilisateurs arrivent à l'épisode 14.

Le routeur utilise l'ancre de l'adresse (`#/ventes`) : aucune dépendance, et aucun réglage du serveur web, puisque le navigateur n'envoie jamais l'ancre au serveur.

## La session

| Situation | Ce que fait l'interface |
|---|---|
| Connexion réussie | Le jeton et son heure d'expiration (`expire_dans` renvoyé par l'API) sont gardés dans `sessionStorage`. |
| Rafraîchissement de la page | La session est relue, puis `GET /api/auth/moi` : on reste connecté, sur la même page. |
| Fermeture de l'onglet | `sessionStorage` est vidé : il faut se reconnecter. |
| 30 minutes écoulées | La session se ferme d'elle-même 30 secondes avant l'API, même sans aucun clic. |
| `401` sur une requête | Retour à la connexion avec « Votre session a expiré : reconnectez-vous. », puis retour à la même page. |
| Se déconnecter | La session est effacée, retour à l'accueil après la prochaine connexion. |

Le jeton n'est jamais dans l'adresse ni dans `localStorage`. Il reste lisible par un script de la page : React échappe tout le texte affiché, et le projet n'utilise pas `dangerouslySetInnerHTML`. Pour la mise en production (épisode 19), un cookie `HttpOnly` est l'option la plus sûre.

Après la connexion, on revient à la page demandée seulement si elle fait partie des pages connues et que le rôle l'autorise : jamais de redirection vers un autre site.

## Les messages d'erreur

| Réponse de l'API | Message affiché |
|---|---|
| API injoignable | L'API ne répond pas. Vérifiez que « docker compose up » est lancé. |
| `401` à la connexion | Le message de l'API : « E-mail ou mot de passe incorrect » |
| `401` ailleurs | Votre session a expiré : reconnectez-vous. |
| `403` | Le message de l'API : « Votre rôle ne permet pas cette action » |
| `422` | « Certains champs sont à corriger. », et chaque erreur en français sous son champ (épisode 14) |
| `429` | Le message de l'API : « Trop de tentatives : réessayez dans quelques minutes » |
| `500` et plus | Erreur du serveur : réessayez dans un instant. (jamais de détail technique à l'écran) |

## Tester

Les modules de `src/lib/` sont purs : leurs tests tournent avec Node 22 (`node --test`), sans navigateur et sans aucune installation.

```bash
docker compose up --build              # reconstruit l'image web avec le script de test
docker compose exec web npm test

# ou directement depuis le dépôt (Node 22) :
cd frontend && npm test
```

Depuis le dépôt complet, un test de plus vérifie que chaque page demande un droit qui existe dans `backend/app/droits.py` : une faute de frappe cacherait la page à tout le monde, sans erreur. Dans le conteneur `web`, où le dossier `backend` n'est pas monté, ce test est sauté.
