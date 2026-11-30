"""Routes /api/stock : mouvements, alertes et contrôle du registre (épisode 12, US-06 à US-08)."""
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import case, func, select, update
from sqlalchemy.orm import selectinload

from ..acces import autoriser
from ..models import MouvementStock, Produit, Utilisateur
from ..schemas import AlerteStock, ControleStock, MouvementCreation, MouvementLecture, MouvementResultat, Page
from ..stock import EtatProduit, manque, niveau, trier_par_urgence, vient_de_passer_sous_le_seuil
from ..temps import saisie_vers_utc
from .commun import TAILLE_MAX, TAILLE_PAR_DEFAUT, SessionDep, paginer

router = APIRouter(prefix="/api/stock", tags=["Stock"])

TOLERANCE_FUTUR = timedelta(minutes=5)  # écart d'horloge toléré entre le poste et le serveur


def en_alerte(produit: Produit) -> dict:
    return {"produit_id": produit.id, "reference": produit.reference, "nom": produit.nom,
            "stock_actuel": produit.stock_actuel, "seuil_alerte": produit.seuil_alerte,
            "niveau": niveau(produit.stock_actuel, produit.seuil_alerte),
            "manque": manque(produit.stock_actuel, produit.seuil_alerte)}


def en_lecture(mouvement: MouvementStock) -> dict:
    return {"id": mouvement.id, "produit_id": mouvement.produit_id, "reference": mouvement.produit.reference,
            "type_mouvement": mouvement.type_mouvement, "quantite": mouvement.quantite,
            "date_mouvement": mouvement.date_mouvement, "stock_apres": mouvement.stock_apres,
            "vente_id": mouvement.vente_id, "numero_vente": mouvement.vente.numero if mouvement.vente else None,
            "utilisateur": mouvement.utilisateur.nom if mouvement.utilisateur else None,
            "commentaire": mouvement.commentaire}


def deplacer_stock(session, produit_id: int, type_mouvement: str, quantite: int) -> int | None:
    """Met à jour le stock en une seule instruction SQL et renvoie le nouveau stock.

    Une sortie n'a lieu que si le stock suffit (WHERE stock_actuel >= quantité) : deux sorties
    simultanées ne peuvent pas emporter la même dernière unité. Renvoie None si la sortie est refusée.
    """
    requete = update(Produit).where(Produit.id == produit_id)
    if type_mouvement == "entree":
        requete = requete.values(stock_actuel=Produit.stock_actuel + quantite)
    else:
        requete = requete.where(Produit.stock_actuel >= quantite).values(stock_actuel=Produit.stock_actuel - quantite)
    return session.execute(requete.returning(Produit.stock_actuel)
                           .execution_options(synchronize_session=False)).scalar_one_or_none()


@router.post("/mouvements", response_model=MouvementResultat, status_code=status.HTTP_201_CREATED,
             summary="Enregistrer une entrée ou une sortie de stock")
def enregistrer_mouvement(donnees: MouvementCreation, session: SessionDep,
                          utilisateur: Annotated[Utilisateur, autoriser("stock:ecrire")]):
    date_mouvement = saisie_vers_utc(donnees.date_mouvement)
    if date_mouvement > datetime.now(UTC).replace(tzinfo=None) + TOLERANCE_FUTUR:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "La date du mouvement est dans le futur")
    produit = session.get(Produit, donnees.produit_id)
    if produit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produit introuvable")
    if not produit.actif and donnees.type_mouvement == "entree":
        raise HTTPException(status.HTTP_409_CONFLICT, "Produit archivé : réactivez-le avant de le réapprovisionner")
    stock_avant = produit.stock_actuel

    # Le stock et son mouvement changent ensemble, dans la même transaction.
    stock_apres = deplacer_stock(session, produit.id, donnees.type_mouvement, donnees.quantite)
    if stock_apres is None:
        session.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Stock insuffisant : {produit.reference} (demandé {donnees.quantite}, "
                            f"disponible {stock_avant})")
    mouvement = MouvementStock(produit_id=produit.id, type_mouvement=donnees.type_mouvement,
                               quantite=donnees.quantite, date_mouvement=date_mouvement,
                               commentaire=donnees.commentaire, utilisateur_id=utilisateur.id,
                               stock_apres=stock_apres)
    session.add(mouvement)
    session.commit()

    session.refresh(produit)
    mouvement = session.scalar(select(MouvementStock).where(MouvementStock.id == mouvement.id).options(
        selectinload(MouvementStock.produit), selectinload(MouvementStock.vente),
        selectinload(MouvementStock.utilisateur)))
    alerte = (en_alerte(produit) if vient_de_passer_sous_le_seuil(stock_avant, stock_apres, produit.seuil_alerte)
              else None)
    return {"mouvement": en_lecture(mouvement), "niveau": niveau(stock_apres, produit.seuil_alerte),
            "alerte": alerte}


@router.get("/mouvements", response_model=Page[MouvementLecture], summary="Historique des mouvements",
            dependencies=[autoriser("stock:lire")])
def lister_mouvements(
    session: SessionDep,
    produit_id: Annotated[int | None, Query(ge=1)] = None,
    type_mouvement: Literal["entree", "sortie"] | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    taille: Annotated[int, Query(ge=1, le=TAILLE_MAX)] = TAILLE_PAR_DEFAUT,
):
    """Les plus récents d'abord, avec l'utilisateur et la vente liée (US-08)."""
    requete = (select(MouvementStock)
               .options(selectinload(MouvementStock.produit), selectinload(MouvementStock.vente),
                        selectinload(MouvementStock.utilisateur))
               .order_by(MouvementStock.date_mouvement.desc(), MouvementStock.id.desc()))
    if produit_id:
        requete = requete.where(MouvementStock.produit_id == produit_id)
    if type_mouvement:
        requete = requete.where(MouvementStock.type_mouvement == type_mouvement)
    items, total = paginer(session, requete, page, taille)
    return {"items": [en_lecture(m) for m in items], "total": total, "page": page, "taille": taille}


@router.get("/alertes", response_model=list[AlerteStock], summary="Produits à réapprovisionner",
            dependencies=[autoriser("stock:lire")])
def lister_alertes(session: SessionDep):
    """Produits actifs en rupture ou sous leur seuil, les plus urgents d'abord (US-07)."""
    produits = session.scalars(select(Produit).where(
        Produit.actif.is_(True), (Produit.stock_actuel == 0) | (Produit.stock_actuel < Produit.seuil_alerte))).all()
    par_id = {p.id: p for p in produits}
    etats = [EtatProduit(p.id, p.reference, p.stock_actuel, p.seuil_alerte) for p in produits]
    return [en_alerte(par_id[e.produit_id]) for e in trier_par_urgence(etats)]


@router.get("/controle", response_model=ControleStock, summary="Contrôler le stock contre le registre",
            dependencies=[autoriser("stock:lire")])
def controler_stock(session: SessionDep):
    """Compare le stock de chaque produit à la somme de ses mouvements (entrées − sorties).
    Un écart signale un stock modifié hors registre : à expliquer, puis à corriger par un mouvement."""
    signe = case((MouvementStock.type_mouvement == "entree", MouvementStock.quantite), else_=-MouvementStock.quantite)
    theorique = (select(MouvementStock.produit_id, func.coalesce(func.sum(signe), 0).label("total"))
                 .group_by(MouvementStock.produit_id).subquery())
    lignes = session.execute(
        select(Produit.id, Produit.reference, Produit.stock_actuel, func.coalesce(theorique.c.total, 0))
        .outerjoin(theorique, theorique.c.produit_id == Produit.id)
        .order_by(Produit.reference)).all()
    ecarts = [{"produit_id": pid, "reference": ref, "stock_actuel": actuel, "stock_theorique": int(total),
               "ecart": actuel - int(total)} for pid, ref, actuel, total in lignes if actuel != int(total)]
    return {"produits_controles": len(lignes), "ecarts": ecarts}
