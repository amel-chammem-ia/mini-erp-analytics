-- Mini-ERP Analytics · les meilleurs clients de la période (épisode 15)
-- Le grain de cette analyse est la vente : on additionne ventes.total_ht, sans jointure avec lignes_vente.
--
-- Le piège : joindre les lignes « pour avoir plus d'informations », puis faire SUM(v.total_ht).
-- Le total d'une vente est alors compté une fois par ligne : sur les données de test,
-- le chiffre d'affaires passe de 32 684,10 € à 89 167,50 €, et le classement change.
USE MiniERP;
GO

-- La période : du premier jour 0 h au lendemain du dernier jour 0 h, heure de Paris, convertie en UTC comme la base.
-- (Un BETWEEN '2026-11-01' AND '2026-11-30' s'arrêterait le 30 novembre à 0 h et oublierait le dernier jour.)
DECLARE @debut DATE = '2026-08-01', @fin DATE = '2026-11-30', @limite INT = 5;
DECLARE @debut_utc DATETIME2(0) = CAST(CAST(@debut AS DATETIME2(0))
    AT TIME ZONE 'Romance Standard Time' AT TIME ZONE 'UTC' AS DATETIME2(0));
DECLARE @fin_utc   DATETIME2(0) = CAST(CAST(DATEADD(DAY, 1, @fin) AS DATETIME2(0))
    AT TIME ZONE 'Romance Standard Time' AT TIME ZONE 'UTC' AS DATETIME2(0));

WITH ca_client AS (
    SELECT v.client_id,
           COUNT(*)        AS nb_ventes,
           SUM(v.total_ht) AS ca_ht
    FROM dbo.ventes AS v
    WHERE v.statut = N'validee'
      AND v.date_vente >= @debut_utc AND v.date_vente < @fin_utc
    GROUP BY v.client_id
)
SELECT TOP (@limite)
       c.nom,
       cc.nb_ventes,
       cc.ca_ht,
       CAST(cc.ca_ht / cc.nb_ventes AS DECIMAL(14, 2))                          AS panier_moyen,
       CAST(100.0 * cc.ca_ht / NULLIF(SUM(cc.ca_ht) OVER (), 0) AS DECIMAL(5, 1)) AS part_ca
FROM ca_client AS cc
JOIN dbo.clients AS c ON c.id = cc.client_id
ORDER BY cc.ca_ht DESC, c.nom;

-- Résultat attendu sur les données de test :
-- Transports Lefèvre           | 2 | 7905.40 | 3952.70 | 24.2
-- Studio Pixel Ouest           | 2 | 7190.00 | 3595.00 | 22.0
-- École Horizon                | 1 | 5993.40 | 5993.40 | 18.3
-- Atelier Numérique            | 2 | 4581.70 | 2290.85 | 14.0
-- Clinique Vétérinaire du Parc | 2 | 2704.70 | 1352.35 |  8.3
