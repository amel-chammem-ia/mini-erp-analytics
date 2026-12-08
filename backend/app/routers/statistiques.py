"""Routes /api/statistiques : les indicateurs (épisode 9, droits : épisode 10, analyses : épisode 15, tableau de bord : épisode 16).

Les requêtes lisent les lignes au bon grain ; les calculs se font dans app/statistiques.py,
qui se teste sans base. Les mêmes analyses existent en SQL dans database/requetes/.
"""
from datetime import date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from ..acces import autoriser
from ..models import Client, LigneVente, MouvementStock, Produit, Vente
from ..schemas import CaMois, Indicateurs, MeilleurClient, RotationProduit, VentesProduit
from ..statistiques import (ca_par_mois, indicateurs, meilleurs_clients, nb_jours, periode_utc, rotation_stock,
                            ventes_par_produit)
from ..temps import FUSEAU_METIER
from .commun import SessionDep

router = APIRouter(prefix="/api/statistiques", tags=["Statistiques"])

JOURS_PAR_DEFAUT = 90
Debut = Annotated[date | None, Query(description="Premier jour inclus (heure de Paris). Par défaut : 90 jours avant la fin.")]
Fin = Annotated[date | None, Query(description="Dernier jour inclus (heure de Paris). Par défaut : aujourd'hui.")]


def bornes(debut: date | None, fin: date | None) -> tuple[date, date, datetime, datetime]:
    """Les jours demandés et l'intervalle UTC [début, fin[ correspondant. Une période à l'envers : 422."""
    fin = fin or datetime.now(FUSEAU_METIER).date()
    debut = debut or fin - timedelta(days=JOURS_PAR_DEFAUT - 1)
    try:
        debut_utc, fin_utc = periode_utc(debut, fin)
    except ValueError as erreur:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(erreur)) from None
    return debut, fin, debut_utc, fin_utc


@router.get("/ca-par-mois", response_model=list[CaMois], summary="Chiffre d'affaires HT par mois",
            dependencies=[autoriser("statistiques:lire")])
def lire_ca_par_mois(session: SessionDep, debut: date | None = None, fin: date | None = None):
    """Ventes validées uniquement, regroupées par mois en heure de Paris.

    Sans `debut` ni `fin` : tout l'historique (épisode 9). Avec l'un des deux : la période du
    tableau de bord (épisode 16), la même que celle de ses autres blocs.
    """
    requete = select(Vente.date_vente, Vente.total_ht).where(Vente.statut == "validee")
    if debut or fin:
        _, _, debut_utc, fin_utc = bornes(debut, fin)
        requete = requete.where(Vente.date_vente >= debut_utc, Vente.date_vente < fin_utc)
    return ca_par_mois(session.execute(requete).all())


@router.get("/indicateurs", response_model=Indicateurs, summary="Indicateurs du tableau de bord",
            dependencies=[autoriser("statistiques:lire")])
def lire_indicateurs(session: SessionDep, debut: Debut = None, fin: Fin = None):
    """CA HT, nombre de ventes, panier moyen et clients actifs de la période (ventes validées)."""
    debut, fin, debut_utc, fin_utc = bornes(debut, fin)
    ventes = session.execute(
        select(Vente.id, Vente.client_id, Vente.total_ht)
        .where(Vente.statut == "validee", Vente.date_vente >= debut_utc, Vente.date_vente < fin_utc)
    ).all()
    return {"debut": debut, "fin": fin, **indicateurs(ventes)}


@router.get("/meilleurs-clients", response_model=list[MeilleurClient], summary="Meilleurs clients de la période",
            dependencies=[autoriser("statistiques:lire")])
def lire_meilleurs_clients(session: SessionDep, debut: Debut = None, fin: Fin = None,
                           limite: Annotated[int, Query(ge=1, le=50)] = 5):
    """Classement par chiffre d'affaires HT : une ligne par vente validée, jamais par ligne de vente."""
    _, _, debut_utc, fin_utc = bornes(debut, fin)
    ventes = session.execute(
        select(Vente.id, Vente.client_id, Client.nom, Vente.total_ht)
        .join(Client, Client.id == Vente.client_id)
        .where(Vente.statut == "validee", Vente.date_vente >= debut_utc, Vente.date_vente < fin_utc)
    ).all()
    return meilleurs_clients(ventes, limite)


@router.get("/ventes-par-produit", response_model=list[VentesProduit], summary="Quantités et CA par produit",
            dependencies=[autoriser("statistiques:lire")])
def lire_ventes_par_produit(session: SessionDep, debut: Debut = None, fin: Fin = None):
    """Calculé sur les lignes des ventes validées : la somme des produits retrouve le chiffre d'affaires."""
    _, _, debut_utc, fin_utc = bornes(debut, fin)
    lignes = session.execute(
        select(LigneVente.produit_id, Produit.reference, Produit.nom, LigneVente.quantite, LigneVente.prix_unitaire_ht)
        .join(Vente, Vente.id == LigneVente.vente_id)
        .join(Produit, Produit.id == LigneVente.produit_id)
        .where(Vente.statut == "validee", Vente.date_vente >= debut_utc, Vente.date_vente < fin_utc)
    ).all()
    return ventes_par_produit(lignes)


@router.get("/rotation-stock", response_model=list[RotationProduit], summary="Rotation et couverture du stock",
            dependencies=[autoriser("statistiques:lire")])
def lire_rotation_stock(session: SessionDep, debut: Debut = None, fin: Fin = None):
    """Produits actifs, du plus rapide au stock qui dort. Les mouvements sont lus depuis le début de la période."""
    debut, fin, debut_utc, fin_utc = bornes(debut, fin)
    produits = session.execute(
        select(Produit.id, Produit.reference, Produit.nom, Produit.stock_actuel).where(Produit.actif.is_(True))
    ).all()
    mouvements = session.execute(
        select(MouvementStock.produit_id, MouvementStock.type_mouvement, MouvementStock.quantite,
               MouvementStock.date_mouvement)
        .where(MouvementStock.date_mouvement >= debut_utc)
    ).all()
    return rotation_stock(produits, mouvements, debut_utc, fin_utc, nb_jours(debut, fin))
