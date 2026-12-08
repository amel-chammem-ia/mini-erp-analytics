"""Indicateurs calculés à partir des ventes et du stock.

- épisode 9  : chiffre d'affaires par mois, en heure de Paris ;
- épisode 15 : meilleurs clients, ventes par produit, rotation du stock ;
- épisode 16 : les indicateurs du tableau de bord.

Les règles des analyses (épisode 15, voir docs/analyses.md) :

1. Seules les ventes validées comptent : un brouillon ou une vente annulée n'est pas du chiffre d'affaires.
2. Chaque indicateur se calcule à son grain : le CA d'un client se lit sur les ventes, celui d'un
   produit sur les lignes. Additionner un total de vente après une jointure avec ses lignes
   le compte une fois par ligne : c'est le piège de la jointure qui gonfle les montants.
3. Une période va du premier jour 0 h au lendemain du dernier jour 0 h, heure de Paris : [début, fin[.
4. Une division se fait en Decimal et vérifie son diviseur : pas de division entière, pas de division par zéro.

Ce module ne dépend ni de FastAPI ni de la base : il se teste seul.
"""
from collections.abc import Iterable
from datetime import date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from .temps import mois_metier, saisie_vers_utc

CENTIME = Decimal("0.01")
DIXIEME = Decimal("0.1")
ZERO = Decimal("0.00")


def ca_par_mois(ventes: Iterable[tuple[datetime, Decimal]]) -> list[dict]:
    """Regroupe des ventes (date UTC, total HT) par mois, en heure de Paris.

    Renvoie une ligne par mois, triée : {"mois": "2026-12", "nb_ventes": 3, "ca_ht": Decimal}.
    """
    totaux: dict[str, list] = {}
    for date_vente, total_ht in ventes:
        ligne = totaux.setdefault(mois_metier(date_vente), [0, Decimal("0.00")])
        ligne[0] += 1
        ligne[1] += total_ht
    return [{"mois": mois, "nb_ventes": nb, "ca_ht": ca} for mois, (nb, ca) in sorted(totaux.items())]


# Épisode 15 -----------------------------------------------------------------

def periode_utc(debut: date, fin: date) -> tuple[datetime, datetime]:
    """Une période saisie en jours (heure de Paris, fin incluse) devient l'intervalle UTC [début, fin[.

    Du 1er au 30 novembre : du 1er novembre 0 h au 1er décembre 0 h, heure de Paris.
    Un BETWEEN '2026-11-01' AND '2026-11-30' s'arrêterait le 30 à 0 h : il oublierait le dernier jour.
    """
    if fin < debut:
        raise ValueError("La date de fin précède la date de début")
    return (saisie_vers_utc(datetime.combine(debut, time.min)),
            saisie_vers_utc(datetime.combine(fin + timedelta(days=1), time.min)))


def nb_jours(debut: date, fin: date) -> int:
    """Nombre de jours de la période, bornes incluses."""
    return (fin - debut).days + 1


def _pourcentage(partie: Decimal, total: Decimal) -> Decimal:
    if total == 0:
        return Decimal("0.0")
    return (partie * 100 / total).quantize(DIXIEME, rounding=ROUND_HALF_UP)


def meilleurs_clients(ventes: Iterable[tuple[int, int, str, Decimal]], limite: int = 5) -> list[dict]:
    """Les clients qui pèsent le plus dans le chiffre d'affaires de la période.

    Entrée : une ligne par vente validée (vente_id, client_id, nom du client, total HT).
    Une même vente reçue deux fois est refusée : c'est le signe d'une jointure avec les lignes,
    qui compterait son total une fois par ligne.
    """
    vues: set[int] = set()
    par_client: dict[int, dict] = {}
    for vente_id, client_id, nom, total_ht in ventes:
        if vente_id in vues:
            raise ValueError(f"Vente {vente_id} comptée deux fois : la requête joint sans doute les lignes de vente")
        vues.add(vente_id)
        ligne = par_client.setdefault(client_id, {"client_id": client_id, "nom": nom, "nb_ventes": 0, "ca_ht": ZERO})
        ligne["nb_ventes"] += 1
        ligne["ca_ht"] += total_ht
    total = sum((c["ca_ht"] for c in par_client.values()), ZERO)
    classement = sorted(par_client.values(), key=lambda c: (-c["ca_ht"], c["nom"]))
    for c in classement:
        c["panier_moyen"] = (c["ca_ht"] / c["nb_ventes"]).quantize(CENTIME, rounding=ROUND_HALF_UP)
        c["part_ca"] = _pourcentage(c["ca_ht"], total)
    return classement[:limite]


def ventes_par_produit(lignes: Iterable[tuple[int, str, str, int, Decimal]]) -> list[dict]:
    """Quantités et chiffre d'affaires HT par produit, calculés sur les lignes des ventes validées.

    Entrée : (produit_id, référence, nom, quantité, prix unitaire HT). Le montant d'une ligne est
    arrondi au centime, comme sur la facture (épisode 11) : la somme des produits recoupe le CA.
    """
    par_produit: dict[int, dict] = {}
    for produit_id, reference, nom, quantite, prix_unitaire_ht in lignes:
        ligne = par_produit.setdefault(produit_id, {"produit_id": produit_id, "reference": reference, "nom": nom,
                                                    "quantite": 0, "ca_ht": ZERO})
        ligne["quantite"] += quantite
        ligne["ca_ht"] += (quantite * prix_unitaire_ht).quantize(CENTIME, rounding=ROUND_HALF_UP)
    return sorted(par_produit.values(), key=lambda p: (-p["ca_ht"], p["reference"]))


def rotation_stock(produits: Iterable[tuple[int, str, str, int]],
                   mouvements: Iterable[tuple[int, str, int, datetime]],
                   debut_utc: datetime, fin_utc: datetime, jours: int) -> list[dict]:
    """Rotation et couverture du stock de chaque produit sur la période [début, fin[.

    - produits   : (produit_id, référence, nom, stock actuel) ;
    - mouvements : (produit_id, "entree" ou "sortie", quantité, date UTC), au moins depuis le début de la période.

    Le stock actuel sert d'ancre : on remonte le temps avec les mouvements pour retrouver le stock
    à la fin, puis au début de la période.
    - rotation   = sorties de la période / stock moyen, avec stock moyen = (début + fin) / 2 ;
    - couverture = stock de fin / sorties par jour, en jours : combien de jours de ventes il reste.
    Sans sortie, la couverture est vide (None) : c'est du stock qui dort, pas une division par zéro.
    """
    if jours <= 0:
        raise ValueError("La période doit compter au moins un jour")
    lignes = {pid: {"produit_id": pid, "reference": ref, "nom": nom, "stock_fin": stock, "stock_debut": stock, "sorties": 0}
              for pid, ref, nom, stock in produits}
    for pid, type_mouvement, quantite, date_mouvement in mouvements:
        ligne = lignes.get(pid)
        if ligne is None or date_mouvement < debut_utc:
            continue
        effet = quantite if type_mouvement == "entree" else -quantite
        if date_mouvement >= fin_utc:          # après la période : on l'annule pour retrouver le stock de fin
            ligne["stock_fin"] -= effet
            ligne["stock_debut"] -= effet
        else:                                   # pendant la période
            ligne["stock_debut"] -= effet
            if type_mouvement == "sortie":
                ligne["sorties"] += quantite
    resultat = []
    for ligne in lignes.values():
        stock_moyen = Decimal(ligne["stock_debut"] + ligne["stock_fin"]) / 2
        ligne["rotation"] = (None if stock_moyen == 0 else
                             (Decimal(ligne["sorties"]) / stock_moyen).quantize(CENTIME, rounding=ROUND_HALF_UP))
        ligne["couverture_jours"] = (None if ligne["sorties"] == 0 else
                                     int((Decimal(ligne["stock_fin"]) * jours / ligne["sorties"])
                                         .quantize(Decimal(1), rounding=ROUND_HALF_UP)))
        resultat.append(ligne)
    # Les produits qui tournent le plus vite d'abord ; le stock qui dort à la fin.
    return sorted(resultat, key=lambda p: (p["rotation"] is None, -(p["rotation"] or 0), p["reference"]))


# Épisode 16 -----------------------------------------------------------------

def indicateurs(ventes: Iterable[tuple[int, int, Decimal]]) -> dict:
    """Les indicateurs du tableau de bord sur la période : une ligne par vente validée (vente_id, client_id, total HT).

    Le tableau de bord affiche ces chiffres tels quels : l'interface ne refait aucun total.
    Sans vente, le panier moyen est vide (None), pas une division par zéro.
    """
    vues: set[int] = set()
    clients: set[int] = set()
    ca = ZERO
    for vente_id, client_id, total_ht in ventes:
        if vente_id in vues:
            raise ValueError(f"Vente {vente_id} comptée deux fois : la requête joint sans doute les lignes de vente")
        vues.add(vente_id)
        clients.add(client_id)
        ca += total_ht
    nb = len(vues)
    return {"ca_ht": ca, "nb_ventes": nb, "nb_clients": len(clients),
            "panier_moyen": (ca / nb).quantize(CENTIME, rounding=ROUND_HALF_UP) if nb else None}
