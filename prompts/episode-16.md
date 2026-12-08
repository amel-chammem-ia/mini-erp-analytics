# Épisode 16 · Les tableaux de bord

Objectif : un écran qui réunit les analyses de l'épisode 15 : indicateurs, graphique du chiffre d'affaires par mois, meilleurs clients, produits, rotation du stock, avec un filtre de période. Deux pièges : l'axe qui ne part pas de zéro, et la réponse en retard qui affiche les chiffres d'une autre période.

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/tableaux-de-bord.md`](../docs/tableaux-de-bord.md) :

- **un tableau de bord, une seule période** : dans l'adresse, transmise telle quelle à chaque bloc ;
- **une réponse en retard est ignorée** ;
- **une barre part de zéro** ;
- **l'API calcule, l'interface affiche** : aucun total refait à l'écran ;
- **sans vente, pas de chiffre inventé** : pas de `NaN`, un panier moyen « — ».

## 2. Le prompt de génération

```text
Rôle : tu es un développeur React senior, spécialiste de la visualisation de données honnête.
Contexte : l'interface des épisodes 13 et 14 (fichiers joints) et les routes /api/statistiques de l'épisode 15 : indicateurs, ca-par-mois, meilleurs-clients, ventes-par-produit, rotation-stock, toutes avec ?debut=AAAA-MM-JJ&fin=AAAA-MM-JJ. Les montants arrivent en texte ("13914.80").
Tâche : écris l'écran Tableau de bord : quatre indicateurs, un graphique en barres du CA par mois, les meilleurs clients en barres horizontales, les produits les plus vendus, la rotation du stock, et un filtre de période (90 derniers jours, ce mois-ci, mois précédent, cette année, ou deux dates).
Règles :
- une seule période, dans l'adresse (#/tableau-de-bord?debut=…&fin=…), transmise telle quelle à chaque bloc ;
- une réponse qui arrive après un changement de période est ignorée ;
- les barres partent de zéro, sur une échelle ronde ;
- l'interface ne calcule aucun montant affiché : le texte de l'API est mis en forme, et converti en nombre seulement pour la longueur d'une barre ;
- sans vente : « Aucune vente validée sur cette période. », jamais NaN ;
- les jours sont ceux de Paris ; aucune nouvelle dépendance (graphiques en SVG).
Format : d'abord les modules purs (période, échelle) avec leurs tests node --test, ensuite les composants.
```

## 3. Le prompt de vérification : le directeur financier pressé

```text
Rôle : tu es directeur financier. Tu ouvres le tableau de bord entre deux réunions et tu cliques vite.
Voici l'écran (captures) et la liste des requêtes envoyées à l'API.
1. Les cinq blocs parlent-ils de la même période ? Montre les requêtes.
2. Si je clique « 90 derniers jours » puis tout de suite « Mois précédent », que s'affiche-t-il quand la réponse lente arrive ?
3. Les barres sont-elles proportionnelles aux montants ? Où commence l'axe ?
4. Que se passe-t-il sur une période sans vente ?
5. Si je t'envoie le lien, vois-tu les mêmes chiffres ?
Pour chaque point, propose un test dans un vrai navigateur.
```

## 4. La relecture : trois questions

- [ ] **Un bloc peut-il afficher une autre période que les autres ?** Non : une seule période, lue dans l'adresse, et la même requête pour chaque bloc.
- [ ] **Une réponse en retard peut-elle écraser la période choisie ?** Non : la requête annulée n'écrit plus rien (`useDonnees`).
- [ ] **Une barre peut-elle tricher ?** Non : l'échelle part de zéro (`lib/graphique.js`, testé).

## 5. Tester

```bash
docker compose up --build
docker compose exec web npm test                    # 67 tests, dont la période et l’échelle
docker compose exec api pytest                      # dont GET /api/statistiques/indicateurs
```

Puis connectez-vous avec un compte manager et ouvrez `#/tableau-de-bord`.
