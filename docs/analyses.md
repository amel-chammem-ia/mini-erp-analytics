# Les analyses (épisode 15)

Les premières analyses du Mini-ERP, en deux versions qui donnent les mêmes chiffres :

- en **SQL**, pour l'analyste, dans [`database/requetes/`](../database/requetes/) ;
- dans l'**API**, pour les tableaux de bord de l'épisode 16 : routes `/api/statistiques/…`, calculs dans `backend/app/statistiques.py` (un module sans base ni FastAPI, qui se teste seul).

| Analyse | SQL | Route | Grain |
|---|---|---|---|
| Chiffre d'affaires HT par mois | `ca_par_mois.sql` | `GET /api/statistiques/ca-par-mois` | la vente |
| Meilleurs clients | `meilleurs_clients.sql` | `GET /api/statistiques/meilleurs-clients?debut=&fin=&limite=` | la vente |
| Quantités et CA par produit | `ventes_par_produit.sql` | `GET /api/statistiques/ventes-par-produit?debut=&fin=` | la ligne de vente |
| Rotation et couverture du stock | `rotation_stock.sql` | `GET /api/statistiques/rotation-stock?debut=&fin=` | le mouvement de stock |

Droit nécessaire : `statistiques:lire` (manager, dirigeant, administrateur). Sans `debut` ni `fin`, la période est celle des 90 derniers jours.

## Les règles

1. **Seules les ventes validées comptent.** Un brouillon ou une vente annulée n'est pas du chiffre d'affaires.
2. **Un indicateur, un grain.** Le CA d'un client s'additionne sur `ventes.total_ht` ; celui d'un produit sur les lignes (`quantite × prix_unitaire_ht`, arrondi au centime comme sur la facture).
3. **Une période se ferme au lendemain 0 h, heure de Paris** : `[début, fin[`, puis convertie en UTC, comme les dates de la base.
4. **Une division se fait en `DECIMAL`, avec `NULLIF` sur le diviseur.**
5. **Chaque analyse se recoupe** : CA par mois, somme des clients et somme des produits donnent le même total.

## Piège n° 1 : la jointure qui gonfle le chiffre d'affaires

```sql
-- FAUX : le total de chaque vente est additionné une fois par ligne
SELECT c.nom, SUM(v.total_ht) AS ca_ht
FROM dbo.ventes v
JOIN dbo.clients c       ON c.id = v.client_id
JOIN dbo.lignes_vente l  ON l.vente_id = v.id      -- « pour avoir le détail »
WHERE v.statut = N'validee'
GROUP BY c.nom;
```

Sur les données de test, le chiffre d'affaires passe de **32 684,10 €** à **89 167,50 €** (presque × 3), et le classement change : Atelier Numérique passe devant École Horizon. Aucune erreur, aucun avertissement : juste un faux chiffre. Côté Python, `meilleurs_clients` refuse une vente reçue deux fois.

## Piège n° 2 : la division entière, puis la division par zéro

En SQL Server, un entier divisé par un entier reste un entier : `16 / 91` vaut `0`. La « couverture » `stock / (sorties / jours)` devient alors `18 / 0`, et la requête s'arrête sur l'erreur 8134 (division par zéro). La règle : `CAST(… AS DECIMAL)` et `NULLIF(diviseur, 0)`. Un produit sans vente a une couverture vide : c'est du stock qui dort, pas une erreur.

## Les définitions

- **Rotation** = sorties de la période / stock moyen, avec stock moyen = (stock de début + stock de fin) / 2.
- **Couverture** = stock de fin / sorties par jour : le nombre de jours de ventes qu'il reste.
- Le **stock actuel** sert d'ancre : on remonte le temps avec les mouvements pour retrouver le stock de fin, puis de début.

## Sur les données de test

Du 1er août au 30 novembre 2026 : **32 684,10 € HT**, retrouvés par les trois analyses.

| Meilleurs clients | Ventes | CA HT | Panier moyen | Part |
|---|---|---|---|---|
| Transports Lefèvre | 2 | 7 905,40 € | 3 952,70 € | 24,2 % |
| Studio Pixel Ouest | 2 | 7 190,00 € | 3 595,00 € | 22,0 % |
| École Horizon | 1 | 5 993,40 € | 5 993,40 € | 18,3 % |

Rotation du stock du 1er septembre au 30 novembre (91 jours) :

| Produit | Début | Fin | Sorties | Rotation | Couverture |
|---|---|---|---|---|---|
| P-008 Casque à réduction de bruit | 8 | 2 | 6 | 1,20 | 30 jours |
| P-004 Écran 24" Full HD | 9 | 4 | 5 | 0,77 | 73 jours |
| P-001 Ordinateur portable 14" Pro | 34 | 18 | 16 | 0,62 | 102 jours |
| … | | | | | |
| P-009 Imprimante laser couleur | 7 | 6 | 1 | 0,15 | 546 jours |
