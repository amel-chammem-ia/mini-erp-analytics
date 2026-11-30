# Stock et alertes

Mis en place à l'épisode 12 (cahier des charges : US-06, US-07 et US-08).

## Le principe : un registre, pas un nombre

Le stock d'un produit ne se modifie jamais directement. Chaque changement est un **mouvement** daté, avec son auteur, sa quantité et, pour une vente, la vente liée. Le stock affiché est la conséquence des mouvements :

```text
stock actuel  =  somme des entrées  −  somme des sorties
```

| Règle | Où elle est appliquée |
|---|---|
| Aucune route ne modifie `stock_actuel` directement | `PATCH /api/produits/{id}` refuse le champ (épisode 8) |
| Le stock et son mouvement changent dans la même transaction | `POST /api/stock/mouvements`, validation d'une vente |
| Une sortie ne peut pas emporter plus que le stock | `UPDATE … WHERE stock_actuel >= quantité`, sûr même si deux personnes valident en même temps |
| Une sortie manuelle indique son motif | casse, perte, échantillon… : sans motif, `422` |
| La date est obligatoire et jamais dans le futur | une date sans fuseau est une heure de Paris |

Le registre se contrôle à tout moment, par l'API (`GET /api/stock/controle`) ou en SQL ([`controle_stock.sql`](../database/requetes/controle_stock.sql)). Un écart signale un stock modifié hors registre : on l'explique, puis on le corrige **par un mouvement**.

## Les niveaux et les alertes

| Niveau | Condition | Exemple (seuil 5) |
|---|---|---|
| `ok` | stock ≥ seuil | 5, 12 |
| `sous_seuil` | 0 < stock < seuil | 1 à 4 |
| `rupture` | stock = 0 | 0 |

« Sous le seuil » veut dire **strictement inférieur** : avec 5 en stock pour un seuil de 5, tout va bien.

### Une alerte au franchissement, pas à chaque sortie

Une alerte se déclenche quand le stock **passe** sous le seuil, puis une seconde fois s'il tombe en rupture. Un produit déjà signalé qui baisse encore ne redéclenche rien : sinon, chaque vente produirait une alerte et plus personne ne les lirait.

| Stock | 10 → 7 | 7 → 4 | 4 → 3 | 3 → 0 |
|---|---|---|---|---|
| Alerte ? | non | **oui, sous le seuil** | non | **oui, rupture** |

L'alerte est renvoyée par la route qui l'a provoquée : `POST /api/stock/mouvements` (champ `alerte`) et `POST /api/ventes/{id}/valider` (champ `alertes_stock`). La liste complète des produits à réapprovisionner est sur `GET /api/stock/alertes` : ruptures d'abord, puis les produits les plus loin sous leur seuil.

## Les routes

| Méthode | Route | Droit | Réponse |
|---|---|---|---|
| `POST` | `/api/stock/mouvements` | `stock:ecrire` (magasinier, administrateur) | 201 · 404 · 409 · 422 |
| `GET` | `/api/stock/mouvements` | `stock:lire` | 200 |
| `GET` | `/api/stock/alertes` | `stock:lire` | 200 |
| `GET` | `/api/stock/controle` | `stock:lire` | 200 |

Exemple d'entrée de stock :

```json
{
  "produit_id": 4,
  "type_mouvement": "entree",
  "quantite": 20,
  "date_mouvement": "2026-11-29T09:30",
  "commentaire": "Réception fournisseur, bon BL-2026-118"
}
```

## Mise à jour d'une base existante

`docker compose up --build` ajoute deux colonnes à `mouvements_stock` : `utilisateur_id` (l'auteur) et `stock_apres` (le stock juste après le mouvement). Les mouvements enregistrés avant l'épisode 12 les laissent vides.

## Limites connues

- L'alerte est renvoyée à l'utilisateur qui fait le mouvement ; il n'y a pas encore d'e-mail au magasinier.
- Pas encore d'inventaire guidé : un écart d'inventaire se corrige par une entrée ou une sortie avec le motif « Inventaire ».
- Un seul entrepôt.
