# Épisode 12 · Stock et alertes

Objectif : tenir le stock à jour et prévenir le magasinier avant la rupture. Le piège : traiter le stock comme un simple nombre qu'on corrige à la main. On perd l'historique, et plus personne ne peut expliquer un écart.

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/stock.md`](../docs/stock.md) :

- le stock est un **registre** : il ne change que par un mouvement daté, avec son auteur ;
- stock actuel = entrées − sorties, et on le contrôle ;
- « sous le seuil » = strictement inférieur au seuil ; « rupture » = zéro ;
- une alerte **au franchissement** du seuil, pas à chaque sortie.

## 2. Le prompt de génération

```text
Rôle : tu es un développeur Python senior, spécialiste de la gestion de stock.
Contexte : API FastAPI + SQLAlchemy + SQL Server (fichiers joints). Table produits (stock_actuel, seuil_alerte) et table mouvements_stock (entrée ou sortie, quantité, date, vente liée).
Tâche : écris les routes du stock : enregistrer un mouvement, l'historique, la liste des alertes, le contrôle du registre.
Règles :
- le stock ne change que par un mouvement, dans la même transaction ; aucune route ne modifie stock_actuel directement ;
- une sortie ne peut pas emporter plus que le stock, même si deux personnes valident en même temps (UPDATE conditionnel) ;
- une sortie manuelle exige un motif ; la date est obligatoire et jamais dans le futur ; sans fuseau, c'est l'heure de Paris ;
- chaque mouvement garde son auteur et le stock juste après ;
- un produit est sous le seuil si son stock est strictement inférieur au seuil, en rupture s'il vaut zéro ;
- l'alerte se déclenche quand le stock passe sous le seuil, une seule fois, puis à la rupture ;
- le contrôle compare le stock à la somme des mouvements et liste les écarts.
Format : d'abord les règles dans un module pur (sans FastAPI ni base) avec ses tests pytest, ensuite les routes.

[coller ici models.py, schemas.py, droits.py et routers/ventes.py]
```

## 3. Le prompt de vérification : le magasinier

```text
Rôle : tu es magasinier depuis vingt ans. Tu ne lis pas de code, tu lis des historiques.
Voici l'historique des mouvements d'un produit (date, type, quantité, stock après, auteur) et son stock affiché.
Raconte-moi la journée de ce produit, signale chaque alerte que tu aurais voulu recevoir, et chaque écart entre le stock affiché et le registre.
Puis propose 5 scénarios de test au format pytest : sortie supérieure au stock, deux sorties simultanées, alerte au franchissement, rupture, stock modifié à la main.
```

## 4. La relecture : trois questions

- [ ] **Le stock peut-il changer sans mouvement ?** Aucune route n'écrit `stock_actuel` directement ; le contrôle du registre ne trouve aucun écart.
- [ ] **Deux sorties simultanées peuvent-elles vendre la même dernière unité ?** Non : `UPDATE … WHERE stock_actuel >= quantité`.
- [ ] **Les alertes sont-elles utiles ?** Une au franchissement du seuil, une à la rupture, pas une à chaque vente.

## 5. Tester

```bash
docker compose up --build                                    # ajoute l'auteur et le stock après chaque mouvement
docker compose exec api pytest tests/test_stock.py           # les règles, sans base, en une seconde
docker compose exec api pytest                               # toute l'API
```

Et le contrôle en SQL, dans SQL Server : [`database/requetes/controle_stock.sql`](../database/requetes/controle_stock.sql).
