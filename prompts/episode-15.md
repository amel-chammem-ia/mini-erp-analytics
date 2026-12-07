# Épisode 15 · Les analyses SQL

Objectif : les premières analyses du Mini-ERP : chiffre d'affaires, meilleurs clients, ventes par produit, rotation du stock. En SQL pour l'analyste (`database/requetes/`) et dans l'API pour les tableaux de bord de l'épisode 16. Deux pièges : la jointure qui gonfle le chiffre d'affaires, et la division entière qui finit en division par zéro.

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/analyses.md`](../docs/analyses.md) :

- seules les **ventes validées** comptent ;
- **un indicateur, un grain** : le CA d'un client se lit sur les ventes, celui d'un produit sur les lignes ; jamais `SUM(v.total_ht)` après une jointure avec `lignes_vente` ;
- une **période** va du premier jour 0 h au lendemain du dernier jour 0 h, heure de Paris : `[début, fin[`, jamais `BETWEEN` ;
- une **division** se fait en `DECIMAL`, et `NULLIF` protège le diviseur : pas de division entière, pas de division par zéro ;
- chaque analyse **se recoupe** : la somme des clients et la somme des produits retrouvent le chiffre d'affaires, au centime près.

## 2. Le prompt de génération

```text
Rôle : tu es un analyste de données SQL Server senior, rigoureux sur les montants.
Contexte : la base MiniERP (schéma joint) : ventes (statut brouillon / validee / annulee, total_ht), lignes_vente (quantite, prix_unitaire_ht), produits (stock_actuel), mouvements_stock (entree / sortie). Toutes les dates sont en UTC ; le métier raisonne en heure de Paris.
Tâche : écris trois requêtes T-SQL sur une période @debut / @fin : les meilleurs clients (CA HT, nombre de ventes, panier moyen, part du CA), les quantités et le CA par produit, la rotation et la couverture du stock.
Règles :
- ventes validées uniquement ;
- un indicateur, un grain : le CA client sur ventes.total_ht sans jointure avec lignes_vente ; le CA produit sur les lignes ;
- la période est [début 0 h, lendemain de fin 0 h[ en heure de Paris, convertie en UTC ; pas de BETWEEN ;
- toute division en DECIMAL, avec NULLIF sur le diviseur ;
- rotation = sorties / stock moyen ; couverture = stock de fin / sorties par jour ; le stock actuel sert d'ancre.
Format : chaque requête commentée, suivie du résultat attendu sur les données de test (02_seed.sql). Puis les mêmes calculs en Python (module sans dépendance) avec leurs tests pytest.

[coller ici 01_schema.sql et 02_seed.sql]
```

## 3. Le prompt de vérification : le contrôleur de gestion

```text
Rôle : tu es contrôleur de gestion. Tu ne crois aucun chiffre qui ne se recoupe pas.
Voici les résultats des analyses sur les données de test.
1. Le CA par mois, la somme des clients et la somme des produits donnent-ils le même total, au centime près ?
2. Les parts du CA font-elles 100 % ?
3. Une vente a-t-elle pu être comptée deux fois (jointure avec ses lignes) ?
4. Une vente du 30 novembre à 23 h 30 à Paris est-elle bien dans novembre ?
5. Un produit sans vente, ou sans stock, provoque-t-il une division par zéro ?
Pour chaque point, propose un test.
```

## 4. La relecture : trois questions

- [ ] **Un total de vente peut-il être compté une fois par ligne ?** Non : `meilleurs_clients` refuse une vente reçue deux fois, et la requête SQL lit `ventes` sans `lignes_vente`.
- [ ] **Le dernier jour de la période est-il pris en compte ?** Oui : la période s'arrête au lendemain 0 h, heure de Paris (`periode_utc`).
- [ ] **Une division peut-elle tomber à zéro ou planter ?** Non : `DECIMAL` et `NULLIF` en SQL, `Decimal` et un test du diviseur en Python ; sans vente, la couverture est vide.

## 5. Tester

```bash
docker compose up --build
docker compose exec api pytest tests/test_analyses.py     # les calculs, sans base
docker compose exec api pytest                            # et les routes /api/statistiques
```

Les requêtes de `database/requetes/` se lancent dans SQL Server Management Studio ou Azure Data Studio, sur la base `MiniERP` ; chacune se termine par son résultat attendu sur les données de test.
