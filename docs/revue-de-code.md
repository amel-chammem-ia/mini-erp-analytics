# Qualité et revue de code

Épisode 18. L'IA écrit vite, et la revue de code permet de rester l'architecte. Elle ne consiste pas à relire « tout » le code. On cherche un risque précis et on le prouve. Ensuite, on décide quoi faire.

## Les règles (décidées avant le moindre prompt)

1. **Une revue, un risque.** On ne demande pas « relis tout mon code ». On nomme le risque : « un visiteur sans compte peut-il épuiser le serveur ? », « une route s'ouvre-t-elle sans connexion ? ».
2. **Pas de preuve, pas de défaut.** Chaque remarque apporte sa preuve : un test qui échoue, une mesure, ou un scénario précis avec le fichier et la ligne. Sans preuve, c'est une opinion.
3. **Chaque remarque finit par une décision** : corriger maintenant, noter pour plus tard, ou accepter en écrivant pourquoi.
4. **Le linter garde la porte. Il ne fait pas la revue.** On garde peu de règles, et chacune vise un bug ou une faille. Le résultat attendu est zéro alerte, pour qu'une nouvelle alerte se voie.
5. **Une refactorisation change la forme, jamais le comportement.** D'abord, on écrit des tests qui figent le comportement actuel : ce qui est permis, et pas seulement ce qui est interdit. Ils passent avant la refactorisation, puis après, sans en changer un seul.
6. **Les routes publiques sont une liste écrite**, vérifiée par un test.

## Piège 1 : la revue qui noie

« Relis tout mon code », avec toutes les règles de ruff, sur le code de l'épisode 17 : **2 544 remarques** (ruff 0.16.9, `ruff check --select ALL app tests`).

| Remarque | Nombre |
|---|---|
| Ligne trop longue | 651 |
| `assert` dans les tests | 379 |
| Annotation de type manquante (arguments) | 343 |
| Docstring manquante | 276 |
| … | … |

Ruff signale même `token_type = "bearer"` comme un « mot de passe en dur », et reproche à une docstring en français de ne pas commencer par un impératif anglais. **Aucune de ces 2 544 remarques ne parle du vrai risque**, que seule une revue ciblée a trouvé : la mémoire prise par une rafale de connexions.

## La revue de l'épisode 18

Le risque cherché : un visiteur **sans compte** peut-il épuiser le serveur, ou contourner une limite ?

| # | Remarque | Preuve | Décision |
|---|---|---|---|
| 1 | `securite.py` : chaque vérification de mot de passe (scrypt, N = 2¹⁷, r = 8) réserve 128 Mio. FastAPI exécute les routes synchrones sur 40 fils : 40 connexions en même temps calculent en même temps. | Mesure : 40 connexions simultanées = **5 150 Mio** | **Corrigé.** Une porte laisse passer 4 calculs à la fois (512 Mio). Après 10 secondes d'attente, l'API répond `503` avec `Retry-After: 5`. Mesure après : **542 Mio** |
| 2 | `LimiteurTentatives` : chaque adresse e-mail essayée restait en mémoire pour toujours, même consultée sans échec. | Test : 1 000 adresses inventées, 1 000 entrées gardées | **Corrigé.** Consulter une adresse ne la garde pas. Une fois par fenêtre de 15 minutes, les adresses sans échec récent sont oubliées |
| 3 | `routers/utilisateurs.py` : le garde-fou « un administrateur ne se retire pas ses droits » n'était testé que sur ce qui est interdit. | Une version « simplifiée » (`changements.get("role")` sans valeur par défaut) passe le test existant, mais empêche l'administrateur de changer son propre nom | **Refactorisé.** La règle sort de la route (`droits.se_retire_ses_droits`), figée par 8 tests écrits avant. La version « simplifiée » en fait échouer 4 |
| 4 | Aucun test ne vérifiait que chaque route exige une connexion. | 38 routes, aucune vérification d'ensemble | **Corrigé.** `tests/test_routes_protegees.py` lit le code et compare les routes ouvertes à la liste des 4 routes publiques. Une route oubliée sans droit fait échouer le test |
| 5 | `acces.py` : changer le mot de passe d'un compte ne coupe pas les sessions déjà ouvertes. Un jeton reste valable jusqu'à 30 minutes. | Lecture : seuls `actif` et `role` sont relus en base à chaque requête | **Noté, accepté pour l'instant.** Le risque dure au plus 30 minutes, et la parade existe : désactiver le compte coupe toutes ses sessions immédiatement (épisode 10). À corriger plus tard avec un numéro de version de session dans le jeton |

## La mesure (remarque 1)

Script : [`backend/scripts/mesurer_memoire_connexion.py`](../backend/scripts/mesurer_memoire_connexion.py). Il lance N vérifications de mot de passe simultanées avec les vrais paramètres, puis affiche le pic de mémoire du processus. Mesures faites sur une machine à 2 cœurs :

| Connexions simultanées | Sans porte (avant) | Avec la porte (après) |
|---|---|---|
| 16 | 2 078 Mio · 3,0 s | 542 Mio · 2,7 s |
| 40 | 5 150 Mio · 7,9 s | 542 Mio · 6,5 s |

La porte ne ralentit pas : 2 cœurs ne calculent de toute façon pas 40 empreintes à la fois.

```bash
docker compose exec api python scripts/mesurer_memoire_connexion.py 40
docker compose exec api python scripts/mesurer_memoire_connexion.py 40 --sans-porte   # comptez 5 Gio
```

## Piège 2 : la refactorisation qui change le comportement (remarque 3)

Le garde-fou d'origine :

```python
changements.get("actif") is False or changements.get("role", "administrateur") != "administrateur"
```

Une version « plus propre » qui a l'air identique :

```python
changements.get("actif") is False or changements.get("role") != "administrateur"
```

Sans valeur par défaut, un champ `role` absent vaut `None`, et `None != "administrateur"` est vrai. L'administrateur ne peut donc plus changer son nom ni son mot de passe. Le test de route existant ne vérifiait que les deux interdictions (`{"role": "vendeur"}` et `{"actif": false}`) : il reste vert.

La méthode :

1. Écrire d'abord les cas qui figent le comportement, y compris ce qui est permis : changer son nom, son mot de passe, ne rien changer.
2. Les faire passer sur le code actuel.
3. Refactoriser.
4. Les mêmes tests passent, sans en modifier un seul.

| Version | Cas de caractérisation | Test de route existant |
|---|---|---|
| D'origine | 8 / 8 | 2 / 2 |
| « Simplifiée » | **4 / 8** | 2 / 2 |
| Retenue (`se_retire_ses_droits`) | 8 / 8 | 2 / 2 |

## Le linter du projet

Fichier [`backend/ruff.toml`](../backend/ruff.toml). Il contient 7 familles de règles, choisies parce qu'elles visent des bugs ou des failles :

- Pyflakes ;
- erreurs d'import, d'instruction et de syntaxe ;
- bugbear ;
- bandit (sécurité) ;
- erreurs Pylint.

Il ne contient aucune règle de mise en page. Résultat attendu : `All checks passed!`. Le seul faux positif (`token_type = "bearer"`) est marqué `# noqa: S105` avec la raison sur la même ligne.

```bash
docker compose exec api ruff check
```

## Tester

```bash
docker compose exec api ruff check                    # zéro alerte
docker compose exec api pytest                        # dont test_routes_protegees.py, test_securite.py, test_droits.py
docker compose exec web npm test
```
