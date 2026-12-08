# Le tableau de bord (épisode 16)

L'écran `#/tableau-de-bord` (droit `statistiques:lire` : manager, dirigeant, administrateur) réunit les analyses de l'épisode 15 sur une même période :

| Bloc | Route de l'API |
|---|---|
| Chiffre d'affaires HT, ventes validées, panier moyen, clients actifs | `GET /api/statistiques/indicateurs?debut=&fin=` |
| Chiffre d'affaires HT par mois (graphique en barres) | `GET /api/statistiques/ca-par-mois?debut=&fin=` |
| Meilleurs clients (barres horizontales, part du CA) | `GET /api/statistiques/meilleurs-clients?debut=&fin=&limite=5` |
| Produits les plus vendus | `GET /api/statistiques/ventes-par-produit?debut=&fin=` |
| Rotation du stock, stock qui dort | `GET /api/statistiques/rotation-stock?debut=&fin=` |

Périodes toutes faites : 90 derniers jours (par défaut), ce mois-ci, mois précédent, cette année ; ou deux dates choisies.

## Les règles

1. **Un tableau de bord, une seule période.** Elle vit dans l'adresse (`#/tableau-de-bord?debut=2026-11-01&fin=2026-11-30`) et chaque bloc la transmet telle quelle à l'API. Un lien partagé ouvre les mêmes chiffres ; le bouton « retour » revient à la période d'avant.
2. **Une réponse en retard est ignorée.** Quand la période change, les réponses de l'ancienne période ne s'affichent plus (`useDonnees` : la requête annulée n'écrit plus rien).
3. **Une barre part de zéro.** L'échelle va de 0 au premier nombre rond au-dessus du plus grand montant (`lib/graphique.js`).
4. **L'API calcule, l'interface affiche** (épisode 14). Les montants affichés sont les textes de l'API, mis en forme. Le montant n'est converti en nombre que pour une chose : la longueur d'une barre, en pixels.
5. **Sans vente, pas de chiffre inventé** : « Aucune vente validée sur cette période. », un panier moyen « — », jamais `NaN`.

## Piège n° 1 : l'axe qui ne part pas de zéro

Sur les données de test, septembre fait 13 914,80 € et novembre 7 174,00 € : moins de deux fois plus. Avec un axe qui commence à 7 000 €, la barre de septembre serait quarante fois plus haute que celle de novembre. Le graphique ne ment pas sur les chiffres écrits, mais sur ce que l'œil voit.

## Piège n° 2 : la réponse en retard

On clique « 90 derniers jours », l'API met une seconde et demie à répondre ; on clique aussitôt « Mois précédent ». Si la première réponse s'affiche quand elle arrive, l'écran dit « Mois précédent » mais montre 20 199,70 € : le chiffre d'affaires des 90 jours, au lieu des 7 174,00 € de novembre. Vérifié dans Chromium, avec et sans la garde de `useDonnees`.

## La vérification dans un vrai navigateur

Chromium, une API simulée qui renvoie les chiffres calculés par `app/statistiques.py` sur les données de test, l'horloge arrêtée au 8 décembre 2026 :

- un vendeur ne voit pas le tableau de bord, et l'interface n'appelle pas les statistiques ;
- les cinq blocs demandent la même période ; « Mois précédent » les passe tous en novembre ;
- les barres partent de zéro et restent proportionnelles (septembre / novembre = 1,94) ;
- une réponse en retard ne remplace pas la période choisie ensuite ;
- « Ce mois-ci », sans vente : des blocs vides et un panier moyen « — » ;
- des dates à l'envers : un message, et aucune requête ;
- un lien partagé ouvre la même période.
