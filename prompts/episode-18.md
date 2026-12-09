# Épisode 18 · Qualité et revue de code

Objectif : relire le code généré aux épisodes 5 à 17 comme un relecteur exigeant. On trouve les vrais risques, on les prouve, on les corrige, et on refactorise sans rien casser. Deux pièges : la revue qui noie, et la refactorisation qui change le comportement.

## 1. D'abord les règles (sans IA)

Le détail est dans [`docs/revue-de-code.md`](../docs/revue-de-code.md) :

- **une revue, un risque** : jamais « relis tout mon code » ;
- **pas de preuve, pas de défaut** : un test qui échoue, une mesure, ou le fichier, la ligne et le scénario ;
- **chaque remarque finit par une décision** : corriger, noter, ou accepter en écrivant pourquoi ;
- **le linter garde la porte** : peu de règles, zéro alerte ;
- **une refactorisation change la forme, jamais le comportement** : les tests qui figent le comportement d'abord ;
- **les routes publiques sont une liste écrite**, vérifiée par un test.

## 2. Le piège : « relis tout mon code »

```text
Relis tout mon code et dis-moi ce qui ne va pas.
```

Avec toutes les règles de ruff, ce code donne 2 544 remarques : lignes trop longues, `assert` dans les tests, annotations, docstrings. Aucune ne parle du vrai risque.

## 3. Le prompt de revue : un risque, une preuve

```text
Rôle : tu es un relecteur sécurité senior, spécialiste des API Python en production.
Contexte : l'API FastAPI de Mini-ERP Analytics (fichiers joints : securite.py, acces.py, routers/auth.py, routers/utilisateurs.py, main.py). Elle tourne dans un conteneur, et FastAPI exécute les routes synchrones sur 40 fils.
Tâche : relis uniquement la connexion et la gestion des comptes. Un seul risque à chercher : un visiteur sans compte peut-il épuiser le serveur (mémoire, processeur, fils) ou contourner une limite ?
Règles :
- aucune remarque de style, de nommage ou de longueur de ligne ;
- chaque remarque cite le fichier et la ligne, décrit le scénario en une phrase, et chiffre l'impact (octets, secondes, requêtes) ;
- chaque remarque propose une preuve que je peux lancer : un test qui échoue aujourd'hui, ou une mesure ;
- si tu n'es pas sûr, dis-le, et dis ce qu'il faudrait mesurer ;
- classe chaque remarque : à corriger maintenant, à noter, à accepter.
Format : un tableau (fichier:ligne, scénario, impact chiffré, preuve proposée, classement), et rien d'autre.
```

## 4. Le prompt de correction

```text
Rôle : tu es un développeur Python senior.
Contexte : la revue a trouvé que chaque vérification scrypt réserve 128 Mio, et que 40 connexions simultanées prennent 5 150 Mio (mesure jointe).
Tâche : borne la mémoire de la connexion dans securite.py.
Règles :
- au plus 4 calculs scrypt à la fois ; les autres attendent leur tour, au plus 10 secondes ;
- au-delà, une exception ServeurOccupe, que l'API transforme en 503 avec l'en-tête Retry-After ;
- une place rendue même si le calcul échoue ;
- une erreur 503 ne compte pas comme un échec de mot de passe ;
- le limiteur de tentatives oublie les adresses sans échec récent ;
- les tests sans serveur : 40 connexions simultanées ne calculent jamais plus de 4 à la fois.
Format : le code, les tests, puis la commande pour refaire la mesure.
```

## 5. Le prompt de refactorisation : figer avant de toucher

```text
Rôle : tu es un développeur Python senior. Tu refactorises sans changer le comportement.
Contexte : la route PATCH /api/utilisateurs/{id} (fichier joint) et son garde-fou : un administrateur ne peut pas se retirer ses propres droits.
Tâche : sors ce garde-fou dans une fonction pure de droits.py, plus lisible.
Règles :
- d'abord, écris les tests qui figent le comportement actuel : ce qui est interdit, et aussi ce qui est permis (changer son nom, son mot de passe, ne rien changer) ;
- ces tests passent sur le code actuel AVANT la refactorisation ;
- ensuite seulement, la fonction ; les mêmes tests passent après, sans en modifier un seul ;
- liste les cas où ton code se comporte autrement que l'ancien : la liste doit être vide.
Format : 1. les tests ; 2. la fonction ; 3. le changement dans la route.
```

## 6. Le prompt de vérification : l'attaquant patient

```text
Rôle : tu es un attaquant patient, avec un script et une connexion internet, sans aucun compte.
Voici la revue, les correctifs et les mesures.
1. Si j'envoie 100 connexions à la fois, combien de mémoire l'API prend-elle, et que me répond-elle ?
2. Si j'essaie un million d'adresses e-mail inventées, la mémoire du limiteur grandit-elle sans fin ?
3. Existe-t-il une route qui répond sans connexion, et qui n'est pas dans la liste des routes publiques ?
4. Une refactorisation de cet épisode change-t-elle une seule réponse de l'API ?
5. Quel risque de la revue n'est pas corrigé, et pourquoi est-ce acceptable aujourd'hui ?
Pour chaque point, propose une mesure ou un test.
```

## 7. La relecture : trois questions

- [ ] **Chaque remarque a-t-elle sa preuve ?** Oui : une mesure (5 150 Mio, puis 542 Mio), des tests, et une ligne de code pour le risque noté.
- [ ] **Le comportement est-il figé avant de refactoriser ?** Oui : 8 cas écrits avant, verts avant et après. La version « simplifiée » en fait échouer 4.
- [ ] **Le linter dit-il zéro ?** Oui : `ruff check` donne `All checks passed!`, et chaque route ouverte est dans la liste écrite.

## 8. Tester

```bash
docker compose up --build
docker compose exec api ruff check                                        # zéro alerte
docker compose exec api pytest                                            # dont test_routes_protegees.py
docker compose exec api python scripts/mesurer_memoire_connexion.py 40    # pic mémoire avec la porte
```
