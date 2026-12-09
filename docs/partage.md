# Le partage des analyses (épisode 17)

Deux façons de faire sortir les chiffres du tableau de bord :

- **Exporter en PDF** : le rapport de la période affichée, à envoyer ou à imprimer ;
- **Partager** : un lien que l'on envoie à quelqu'un qui n'a pas de compte (un associé, un banquier, un expert-comptable). Il s'ouvre sans connexion, en lecture seule.

Les deux sont réservés au droit `statistiques:partager` (manager, dirigeant, administrateur) : partager, c'est faire sortir des chiffres de l'entreprise.

## Les règles

| Règle | Pourquoi | Où |
|---|---|---|
| **Un lien ne se devine pas** : un jeton de 256 bits tiré au hasard (`secrets.token_urlsafe(32)`, 43 caractères), jamais un numéro | Avec `/partage/12`, il suffit d'essayer `13` pour lire le partage de quelqu'un d'autre | `backend/app/partage.py` |
| **La base ne garde que l'empreinte SHA-256 du jeton** | Une copie de la table ne donne aucun lien valable. Le jeton n'est montré qu'une fois, à la création | `partage.py`, table `partages` |
| **Un partage est une photo** : deux dates absolues et les chiffres calculés au moment du partage | « Les 90 derniers jours » partagés le 8 décembre et ouverts le 15 désignent d'autres jours, donc d'autres chiffres. Le destinataire doit voir ce que l'auteur a vu | `POST /api/partages`, `lib/partage.js` |
| **Le destinataire ne choisit rien** : ni la période, ni les chiffres | Le jeton porte tout. Pas de filtre sur la page du lien, pas de paramètre dans la requête | `pages/LienPartage.jsx` |
| **Un lien expire** (1, 7 ou 30 jours ; 7 par défaut) **et se révoque** | Un lien envoyé par e-mail circule : il doit pouvoir s'éteindre | `etat()`, `DELETE /api/partages/{id}` |
| **Le jeton ne passe jamais dans une adresse de l'API** | Il vit dans l'ancre (`#/partage/…`), que le navigateur n'envoie pas au serveur web, puis dans l'en-tête `X-Jeton-Partage`. Il n'apparaît donc pas dans les journaux | `lib/api.js`, `routers/partages.py` |
| **Un PDF dit de quoi il parle** : la période, l'heure d'arrêt des chiffres, l'auteur, la source | Un PDF circule seul, sans l'application autour | `backend/app/rapport_pdf.py` |
| **Le PDF suit les règles de l'écran** : barres à partir de zéro, échelle ronde, montants reproduits sans recalcul | Le même chiffre, la même forme, sur l'écran et sur papier | `echelle()`, mêmes attendus que `lib/graphique.js` |

## Piège n° 1 : le lien qui se devine

Une IA pressée écrit `GET /api/partages/12` : l'identifiant de la ligne sert de lien. Les numéros se suivent ; en changeant un chiffre, on lit le partage d'un autre manager, sur une autre période.

La règle : un jeton aléatoire de 256 bits, dont la base ne garde que l'empreinte. Un jeton mal formé (`12`) est refusé sans même interroger l'API ; un jeton inventé ou modifié d'un caractère : 404 ; un lien expiré ou révoqué : 410.

## Piège n° 2 : le lien qui glisse

La façon la plus rapide de « partager » le tableau de bord est de copier son adresse. Mais `#/tableau-de-bord` sans dates veut dire « les 90 derniers jours » **le jour où on l'ouvre** :

| Ouvert le | Période | Chiffre d'affaires HT |
|---|---|---|
| 8 décembre 2026 | du 10/09/2026 au 08/12/2026 | 20 199,70 € |
| 15 décembre 2026 | du 17/09/2026 au 15/12/2026 | 17 506,30 € |

Personne n'a menti, mais les deux personnes ne parlent plus des mêmes chiffres. Un lien de partage envoie deux dates absolues, et l'API garde la photo des chiffres : le 15 décembre, le lien montre toujours 20 199,70 € du 10/09 au 08/12, même si une vente de la période a changé depuis.

## La vérification dans un vrai navigateur

Chromium (Playwright) joue la scène avec une API simulée : les chiffres et les PDF sont ceux du vrai code Python (`app/statistiques.py`, `app/rapport_pdf.py`) sur les données de test, et les règles des liens (jeton, empreinte, photo, expiration, révocation) y sont reproduites. Horloge figée au 8 décembre 2026 à 12 h, puis au 15.

1. Exporter en PDF : `analyses_2026-09-10_2026-12-08.pdf`, demandé avec la session, pour la période affichée.
2. Partager depuis `#/tableau-de-bord` (90 jours par défaut) : le corps envoyé est `{"debut": "2026-09-10", "fin": "2026-12-08", "duree_jours": 7}`.
3. Le lien : `#/partage/` et 43 caractères, copié dans le presse-papiers, « valable jusqu'au 15/12/2026 12:00 ».
4. Révoquer un lien depuis « Mes liens ».
5. Ouvert sans compte : 20 199,70 €, la période, l'auteur ; ni menu, ni filtre ; un seul appel à l'API, le jeton dans l'en-tête.
6. Le PDF du lien.
7. Un lien révoqué ne montre plus rien.
8. `#/partage/12` : « introuvable », sans aucun appel à l'API ; un jeton inventé : « introuvable ».
9. Le 15 décembre : le lien montre toujours 20 199,70 € ; l'adresse du tableau de bord, elle, montre 17 506,30 €.
10. Après 7 jours, le lien expire.
11. Aucune erreur dans la console.

Résultat : 11 vérifications sur 11.

## Les tests

```bash
docker compose exec api pytest tests/test_partage.py tests/test_rapport_pdf.py tests/test_api_partages.py
docker compose exec web npm test        # dont lib/partage.test.js
```
