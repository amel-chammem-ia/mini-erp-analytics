-- Mini-ERP Analytics · quantités et chiffre d'affaires par produit (épisode 15)
-- Le grain de cette analyse est la ligne de vente : quantité × prix unitaire HT, arrondi au centime comme sur la facture.
-- Contrôle : la somme des produits doit retrouver le chiffre d'affaires de ca_par_mois.sql, au centime près.
USE MiniERP;
GO

-- La période : du premier jour 0 h au lendemain du dernier jour 0 h, heure de Paris, convertie en UTC comme la base.
-- (Un BETWEEN '2026-11-01' AND '2026-11-30' s'arrêterait le 30 novembre à 0 h et oublierait le dernier jour.)
DECLARE @debut DATE = '2026-08-01', @fin DATE = '2026-11-30';
DECLARE @debut_utc DATETIME2(0) = CAST(CAST(@debut AS DATETIME2(0))
    AT TIME ZONE 'Romance Standard Time' AT TIME ZONE 'UTC' AS DATETIME2(0));
DECLARE @fin_utc   DATETIME2(0) = CAST(CAST(DATEADD(DAY, 1, @fin) AS DATETIME2(0))
    AT TIME ZONE 'Romance Standard Time' AT TIME ZONE 'UTC' AS DATETIME2(0));

SELECT p.reference,
       p.nom,
       SUM(l.quantite)                                                AS quantite,
       SUM(CAST(l.quantite * l.prix_unitaire_ht AS DECIMAL(14, 2)))   AS ca_ht
FROM dbo.lignes_vente AS l
JOIN dbo.ventes   AS v ON v.id = l.vente_id
JOIN dbo.produits AS p ON p.id = l.produit_id
WHERE v.statut = N'validee'
  AND v.date_vente >= @debut_utc AND v.date_vente < @fin_utc
GROUP BY p.id, p.reference, p.nom
ORDER BY ca_ht DESC, p.reference;

-- Résultat attendu sur les données de test (4 premiers) :
-- P-001 | Ordinateur portable 14" Pro  | 21 | 18879.00
-- P-003 | Écran 27" QHD                | 14 |  3906.00
-- P-002 | Ordinateur de bureau compact |  6 |  3894.00
-- P-007 | Station d'accueil USB-C      |  7 |  1323.00     total des 10 produits : 32 684,10 €
