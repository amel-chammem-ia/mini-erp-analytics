# Les écrans métier (épisode 14)

Clients, produits, ventes et stock : les écrans de tous les jours, construits sur l'API des épisodes 8 à 12. La structure de l'interface (connexion, menu, session) est décrite dans [`interface.md`](interface.md).

## Les deux règles

1. **L'API calcule, l'interface affiche.** Les montants arrivent en texte (`"1299.90"`) et les dates en UTC (`"2026-11-30T23:30:00Z"`). L'interface les met en forme (`1 299,90 €`, `01/12/2026 00:30` à l'heure de Paris) sans jamais les convertir en nombres à virgule ni les additionner. Aucun total n'est calculé dans le navigateur : l'écran d'une vente affiche les chiffres de l'API, donc ceux de la facture PDF.
2. **Un formulaire = un envoi.** Le bouton se désactive dès le clic, et un verrou refuse tout second envoi tant que la réponse n'est pas arrivée : un double clic n'enregistre pas deux sorties de stock ni deux commandes. En cas d'erreur, la saisie reste à l'écran et chaque message de l'API s'affiche en français sous son champ.

Pourquoi la règle 1 : en JavaScript, `0.1 + 0.2` vaut `0.30000000000000004` et `129 * 1.2` vaut `154.79999999999998`. Et la TVA se calcule sur le total HT, pas ligne par ligne (épisode 11) : un total refait à l'écran finirait par différer de la facture d'un centime.

Pourquoi la règle 2 : un bouton qui reste actif pendant l'envoi envoie deux requêtes sur un double clic. Vérifié dans Chromium sur une version sans protection : deux sorties de 3 unités au lieu d'une. Le bouton désactivé suffit pour ce cas ; le verrou de `lib/formulaire.js` garde la même garantie si un autre chemin relance l'action.

## Les écrans

| Écran | Adresse | Ce qu'on y fait | Droits |
|---|---|---|---|
| Clients | `#/clients` | Rechercher (nom, e-mail, ville), 20 par page ; créer et modifier une fiche | lire : `clients:lire` · créer, modifier : `clients:ecrire` |
| Produits | `#/produits` | Rechercher, filtrer les produits sous le seuil ; prix, TVA, niveau de stock ; créer et modifier | lire : `produits:lire` · créer, modifier : `produits:ecrire` |
| Ventes | `#/ventes` | Liste des ventes : numéro, date, client, statut, facture, total TTC ; filtre par statut | `ventes:lire` |
| Nouvelle vente | `#/ventes/nouvelle` | Choisir un client, ajouter des produits et des quantités, enregistrer le brouillon | `ventes:ecrire` |
| Vente | `#/ventes/12` | Lignes, TVA par taux, totaux ; valider et facturer, annuler un brouillon, télécharger la facture PDF | lire : `ventes:lire` · valider : `ventes:valider` · annuler : `ventes:ecrire` |
| Stock | `#/stock` | Produits à réapprovisionner ; entrée ou sortie manuelle ; historique des mouvements | lire : `stock:lire` · mouvement : `stock:ecrire` |
| Tableau de bord | `#/tableau-de-bord?debut=…&fin=…` | Indicateurs, CA par mois, meilleurs clients, produits, rotation du stock, sur une même période (épisode 16, voir [`tableaux-de-bord.md`](tableaux-de-bord.md)) | `statistiques:lire` |
| Partager, exporter | boutons du tableau de bord | Exporter la période en PDF ; créer un lien de 1, 7 ou 30 jours, le copier ; révoquer un lien depuis « Mes liens » (épisode 17, voir [`partage.md`](partage.md)) | `statistiques:partager` |
| Lien de partage | `#/partage/<jeton>` | **Sans compte, sans menu, en lecture seule** : les chiffres du lien, sa période, son auteur, sa date d'expiration ; télécharger le PDF | aucun : le jeton du lien |

Comme pour le menu (épisode 13), un bouton n'apparaît que si l'API a donné le droit correspondant (`GET /api/auth/moi`), et l'API revérifie chaque requête.

## Les choix

| Choix | Pourquoi |
|---|---|
| La commande saisie ne contient que des produits et des quantités | L'API lit les prix dans le catalogue et calcule les totaux à l'enregistrement du brouillon ; l'écran de la vente les affiche ensuite. |
| Un produit ajouté deux fois augmente sa quantité | C'est la règle de l'API (« un produit n'apparaît qu'une fois »), appliquée avant l'envoi. |
| Le prix saisi part en texte (`"1299.90"`) | `1 299,9` est accepté et normalisé ; `12,345` est refusé avant l'envoi, sans rien deviner. |
| Le stock d'un produit ne se saisit pas dans sa fiche | Il ne bouge que par des mouvements (épisode 12), depuis l'écran Stock ou par la validation d'une vente. |
| La date d'un mouvement est proposée à l'heure de Paris | L'API lit une date sans fuseau comme l'heure de Paris (épisode 12). |
| La facture PDF est téléchargée par le client API | Le jeton part dans l'en-tête `Authorization`, jamais dans l'adresse. |
| La liste des ventes affiche le nom du client | `GET /api/ventes` renvoie `client_nom`, chargé avec la page (une requête de plus, pas une par vente). |

## Les messages d'erreur d'un formulaire

FastAPI répond `422` avec des messages de Pydantic, en anglais, parfois avec une expression régulière. `lib/formulaire.js` les range par champ et les traduit :

| Réponse de l'API | Message sous le champ |
|---|---|
| `missing`, `string_too_short` | Champ obligatoire |
| `string_pattern_mismatch` sur `email` | Adresse e-mail invalide |
| `string_pattern_mismatch` sur `numero_tva` | Numéro de TVA invalide (ex. FR12345678901) |
| `greater_than_equal` | Doit être supérieur ou égal à … |
| `int_parsing` | Nombre entier attendu |
| `decimal_parsing` | Montant invalide |
| une règle métier (`value_error`) | la phrase de l'API, par exemple « Une sortie manuelle doit indiquer son motif (casse, perte, échantillon…) » |

Un `409` (« Stock insuffisant : P-008 (demandé 5, disponible 1) ») s'affiche en haut du formulaire, et la saisie reste.

## Tester

```bash
docker compose up --build
docker compose exec web npm test          # 52 tests (51 dans le conteneur, voir interface.md) : montants, dates, formulaires…
docker compose exec api pytest            # dont la liste des ventes avec le nom du client
```

Puis à la main, sur http://localhost:5173 : avec un compte vendeur, créez une vente, validez-la et téléchargez la facture ; comparez le total TTC de l'écran et celui du PDF. Avec un compte magasinier, enregistrez une sortie de stock en double-cliquant : l'historique ne montre qu'un mouvement.
