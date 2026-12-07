-- Mini-ERP Analytics · rotation et couverture du stock (épisode 15)
--   rotation   = sorties de la période / stock moyen, avec stock moyen = (stock de début + stock de fin) / 2
--   couverture = stock de fin / sorties par jour : le nombre de jours de ventes qu'il reste en stock
-- Le stock actuel sert d'ancre : on remonte le temps avec les mouvements pour retrouver le stock de fin, puis de début.
--
-- Le piège : en SQL Server, un entier divisé par un entier reste un entier. 16 sorties / 91 jours = 0 sortie par jour,
-- et la couverture devient une division par zéro : la requête s'arrête sur l'erreur 8134.
-- La règle : on calcule en DECIMAL, et NULLIF met le diviseur à NULL quand il vaut zéro.
USE MiniERP;
GO

-- La période : du premier jour 0 h au lendemain du dernier jour 0 h, heure de Paris, convertie en UTC comme la base.
-- (Un BETWEEN '2026-11-01' AND '2026-11-30' s'arrêterait le 30 novembre à 0 h et oublierait le dernier jour.)
DECLARE @debut DATE = '2026-09-01', @fin DATE = '2026-11-30';
DECLARE @debut_utc DATETIME2(0) = CAST(CAST(@debut AS DATETIME2(0))
    AT TIME ZONE 'Romance Standard Time' AT TIME ZONE 'UTC' AS DATETIME2(0));
DECLARE @fin_utc   DATETIME2(0) = CAST(CAST(DATEADD(DAY, 1, @fin) AS DATETIME2(0))
    AT TIME ZONE 'Romance Standard Time' AT TIME ZONE 'UTC' AS DATETIME2(0));
DECLARE @jours INT = DATEDIFF(DAY, @debut, @fin) + 1;

WITH mouvements AS (
    SELECT m.produit_id,
           SUM(CASE WHEN m.date_mouvement >= @fin_utc THEN e.effet ELSE 0 END)  AS effet_apres,
           SUM(CASE WHEN m.date_mouvement <  @fin_utc THEN e.effet ELSE 0 END)  AS effet_pendant,
           SUM(CASE WHEN m.date_mouvement <  @fin_utc AND m.type_mouvement = N'sortie'
                    THEN m.quantite ELSE 0 END)                                 AS sorties
    FROM dbo.mouvements_stock AS m
    CROSS APPLY (SELECT CASE m.type_mouvement WHEN N'entree' THEN m.quantite ELSE -m.quantite END AS effet) AS e
    WHERE m.date_mouvement >= @debut_utc
    GROUP BY m.produit_id
),
stock AS (
    SELECT p.id, p.reference, p.nom,
           p.stock_actuel - COALESCE(x.effet_apres, 0)                                AS stock_fin,
           p.stock_actuel - COALESCE(x.effet_apres, 0) - COALESCE(x.effet_pendant, 0) AS stock_debut,
           COALESCE(x.sorties, 0)                                                     AS sorties
    FROM dbo.produits AS p
    LEFT JOIN mouvements AS x ON x.produit_id = p.id
    WHERE p.actif = 1
),
analyse AS (
    SELECT reference, nom, stock_debut, stock_fin, sorties,
           CAST(sorties / NULLIF((stock_debut + stock_fin) / 2.0, 0) AS DECIMAL(10, 2))            AS rotation,
           CAST(ROUND(stock_fin * CAST(@jours AS DECIMAL(10, 2)) / NULLIF(sorties, 0), 0) AS INT) AS couverture_jours
    FROM stock
)
SELECT reference, nom, stock_debut, stock_fin, sorties, rotation, couverture_jours
FROM analyse
ORDER BY CASE WHEN rotation IS NULL THEN 1 ELSE 0 END, rotation DESC, reference;

-- Résultat attendu sur les données de test (du 1er septembre au 30 novembre, 91 jours) :
-- P-008 | Casque à réduction de bruit | 8 | 2 |  6 | 1.20 |  30
-- P-004 | Écran 24" Full HD           | 9 | 4 |  5 | 0.77 |  73
-- P-001 | Ordinateur portable 14" Pro | 34 | 18 | 16 | 0.62 | 102
-- …
-- P-009 | Imprimante laser couleur    | 7 | 6 |  1 | 0.15 | 546   (du stock qui dort)
