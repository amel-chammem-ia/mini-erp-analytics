-- Mini-ERP Analytics · contrôle du stock contre le registre des mouvements (épisode 12)
-- Le stock d'un produit doit égaler : somme des entrées − somme des sorties.
-- Toute ligne renvoyée est un écart : le stock a été modifié hors registre. À expliquer,
-- puis à corriger par un mouvement (jamais par un UPDATE direct).
USE MiniERP;
GO

WITH registre AS (
    SELECT produit_id,
           SUM(CASE WHEN type_mouvement = N'entree' THEN quantite ELSE -quantite END) AS stock_theorique
    FROM dbo.mouvements_stock
    GROUP BY produit_id
)
SELECT p.reference,
       p.stock_actuel,
       COALESCE(r.stock_theorique, 0)                  AS stock_theorique,
       p.stock_actuel - COALESCE(r.stock_theorique, 0) AS ecart
FROM dbo.produits AS p
LEFT JOIN registre AS r ON r.produit_id = p.id
WHERE p.stock_actuel <> COALESCE(r.stock_theorique, 0)
ORDER BY ABS(p.stock_actuel - COALESCE(r.stock_theorique, 0)) DESC, p.reference;
GO
