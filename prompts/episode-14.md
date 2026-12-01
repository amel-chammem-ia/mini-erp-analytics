# Épisode 14 · Les écrans métier

Objectif : les écrans de tous les jours (clients, produits, ventes, stock) sur l'API des épisodes 8 à 12. Deux pièges : laisser l'interface recalculer les montants (et afficher un total qui diffère de la facture, ou une date en UTC), et laisser un bouton actif pendant l'envoi (un double clic enregistre deux sorties de stock).

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/ecrans.md`](../docs/ecrans.md) :

- **l'API calcule, l'interface affiche** : montants reçus en texte et mis en forme sans calcul, dates affichées à l'heure de Paris, aucun total calculé dans le navigateur ;
- **un formulaire = un envoi** : bouton désactivé dès le clic, verrou jusqu'à la réponse ;
- en cas d'erreur, la saisie reste, et chaque message de l'API s'affiche en français sous son champ ;
- un bouton n'apparaît que si le rôle a le droit (épisode 13), et l'API revérifie.

## 2. Le prompt de génération

```text
Rôle : tu es un développeur React senior, rigoureux sur les montants et les formulaires.
Contexte : l'interface de l'épisode 13 (fichiers joints) et l'API FastAPI : clients, produits, ventes, stock. Les montants arrivent en texte ("1299.90"), les dates en UTC ("…Z"), les erreurs de validation en 422 au format de FastAPI.
Tâche : écris les écrans Clients, Produits, Ventes (liste, nouvelle vente, détail) et Stock.
Règles :
- l'interface ne calcule aucun montant : pas de parseFloat, pas de total ; elle met en forme le texte reçu (1 299,90 €) ;
- les dates s'affichent à l'heure de Paris ;
- la nouvelle vente n'envoie que des produits et des quantités ; un produit ajouté deux fois augmente sa quantité ;
- un formulaire = un envoi : bouton désactivé dès le clic et verrou jusqu'à la réponse ;
- en cas d'erreur, la saisie reste à l'écran et chaque erreur 422 s'affiche en français sous son champ, jamais une expression régulière ;
- un bouton n'apparaît que si /api/auth/moi donne le droit ; la facture PDF se télécharge avec le jeton dans l'en-tête ;
- aucune nouvelle dépendance.
Format : d'abord les modules purs (format, formulaire, commande) avec leurs tests node --test, ensuite les écrans.

[coller ici lib/api.js, lib/navigation.js, App.jsx et les schémas Pydantic des routes utilisées]
```

## 3. Le prompt de vérification : la comptable

```text
Rôle : tu es comptable. Tu ne lis pas de code : tu compares des chiffres.
Voici, pour trois ventes, l'écran de la vente, la facture PDF et la liste des mouvements de stock.
Pour chaque vente : le total TTC de l'écran est-il celui de la facture, au centime près ? La date est-elle la bonne à Paris ? Un mouvement apparaît-il en double ?
Puis propose 5 tests : un montant à mettre en forme, une vente passée à minuit, un prix saisi avec une virgule, un double clic sur « Enregistrer », une erreur de validation à afficher sous le bon champ.
```

## 4. La relecture : trois questions

- [ ] **L'écran peut-il afficher un autre total que la facture ?** Non : aucun montant n'est converti en nombre ni additionné dans `src/` ; `lib/format.js` met en forme le texte de l'API.
- [ ] **Un double clic peut-il enregistrer deux fois ?** Non : bouton désactivé et verrou (`lib/formulaire.js`) ; vérifié dans Chromium.
- [ ] **Une erreur fait-elle perdre la saisie ?** Non : le formulaire garde ses valeurs, et l'erreur s'affiche sous son champ, en français.

## 5. Tester

```bash
docker compose up --build
docker compose exec web npm test   # 52 tests
docker compose exec api pytest     # la liste des ventes donne maintenant le nom du client
```
