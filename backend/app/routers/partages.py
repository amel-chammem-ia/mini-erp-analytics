"""Routes /api/partages : les liens de partage des analyses (épisode 17).

Avec connexion (droit statistiques:partager) :
- POST   /api/partages          créer un lien : la photo des chiffres est prise maintenant, le jeton n'est montré qu'ici ;
- GET    /api/partages          mes liens, sans leurs jetons ;
- DELETE /api/partages/{id}     révoquer un de mes liens.

Sans connexion, pour la personne qui reçoit le lien :
- GET    /api/partages/tableau      la photo, avec la période et la date d'expiration ;
- GET    /api/partages/rapport.pdf  la même photo en PDF.
Le jeton arrive dans l'en-tête X-Jeton-Partage, jamais dans l'adresse : il n'est pas écrit dans les journaux.

Un lien inconnu ou mal formé : 404. Un lien expiré ou révoqué : 410 (« n'existe plus »).
Le destinataire ne choisit rien : ni la période, ni les chiffres. Le jeton porte tout.
"""
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..acces import autoriser
from ..models import Partage, Utilisateur
from ..partage import ENTETE_JETON, empreinte, etat, expiration, jeton_bien_forme, lire_photo, nouveau_jeton, photo, \
    verifier_periode
from ..rapport_pdf import Rapport, generer_rapport_pdf, nom_rapport
from ..schemas import PartageCree, PartageCreation, PartageLecture, TableauPartage
from ..temps import FUSEAU_METIER
from .commun import SessionDep
from .statistiques import lire_tableau

router = APIRouter(prefix="/api/partages", tags=["Partages"])

INTROUVABLE = "Lien de partage introuvable"
PERIME = "Ce lien de partage n'est plus valable : il a expiré ou il a été révoqué"
JetonPartage = Annotated[str | None, Header(alias=ENTETE_JETON, description="Le jeton du lien de partage")]


def maintenant_utc() -> datetime:
    """L'heure UTC sans fuseau, comme les colonnes DATETIME2 de la base (remplaçable dans les tests)."""
    return datetime.now(UTC).replace(tzinfo=None, microsecond=0)


def partage_valide(session, jeton: str | None) -> Partage:
    if not jeton_bien_forme(jeton):  # « 12 », vide, trop court : inutile d'interroger la base
        raise HTTPException(status.HTTP_404_NOT_FOUND, INTROUVABLE)
    partage = session.scalar(select(Partage).options(selectinload(Partage.utilisateur))
                             .where(Partage.empreinte_jeton == empreinte(jeton)))
    if partage is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, INTROUVABLE)
    if etat(partage.expire_le, partage.revoque_le, maintenant_utc()) != "valide":
        raise HTTPException(status.HTTP_410_GONE, PERIME)
    return partage


@router.post("", response_model=PartageCree, status_code=status.HTTP_201_CREATED, summary="Créer un lien de partage")
def creer_partage(donnees: PartageCreation, session: SessionDep,
                  utilisateur: Annotated[Utilisateur, autoriser("statistiques:partager")]):
    maintenant = maintenant_utc()
    try:
        verifier_periode(donnees.debut, donnees.fin,
                         aujourdhui=maintenant.replace(tzinfo=UTC).astimezone(FUSEAU_METIER).date())
        expire_le = expiration(maintenant, donnees.duree_jours)
    except ValueError as erreur:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(erreur)) from None
    jeton = nouveau_jeton()
    partage = Partage(empreinte_jeton=empreinte(jeton), debut=donnees.debut, fin=donnees.fin,
                      contenu=photo(lire_tableau(session, donnees.debut, donnees.fin)),
                      utilisateur_id=utilisateur.id, cree_le=maintenant, expire_le=expire_le)
    session.add(partage)
    session.commit()
    return {"id": partage.id, "jeton": jeton, "debut": partage.debut, "fin": partage.fin,
            "cree_le": partage.cree_le, "expire_le": partage.expire_le}


@router.get("", response_model=list[PartageLecture], summary="Mes liens de partage")
def lister_partages(session: SessionDep, utilisateur: Annotated[Utilisateur, autoriser("statistiques:partager")]):
    maintenant = maintenant_utc()
    partages = session.scalars(select(Partage).where(Partage.utilisateur_id == utilisateur.id)
                               .order_by(Partage.cree_le.desc(), Partage.id.desc())).all()
    return [{"id": p.id, "debut": p.debut, "fin": p.fin, "cree_le": p.cree_le, "expire_le": p.expire_le,
             "revoque_le": p.revoque_le, "etat": etat(p.expire_le, p.revoque_le, maintenant)} for p in partages]


# Les deux routes publiques sont déclarées avant /{partage_id} : « tableau » n'est pas un numéro.
@router.get("/tableau", response_model=TableauPartage, summary="Ouvrir un lien de partage (sans connexion)")
def lire_partage(session: SessionDep, jeton: JetonPartage = None):
    partage = partage_valide(session, jeton)
    return {"debut": partage.debut, "fin": partage.fin, "partage_par": partage.utilisateur.nom,
            "cree_le": partage.cree_le, "expire_le": partage.expire_le, "tableau": lire_photo(partage.contenu)}


@router.get("/rapport.pdf", summary="Le PDF d'un lien de partage (sans connexion)",
            response_class=Response, responses={200: {"content": {"application/pdf": {}}}})
def rapport_partage(session: SessionDep, jeton: JetonPartage = None):
    partage = partage_valide(session, jeton)
    rapport = Rapport(debut=partage.debut, fin=partage.fin, arrete_le=partage.cree_le.replace(tzinfo=UTC),
                      auteur=partage.utilisateur.nom, tableau=lire_photo(partage.contenu),
                      valable_jusqu_au=partage.expire_le.replace(tzinfo=UTC))
    return Response(generer_rapport_pdf(rapport), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{nom_rapport(partage.debut, partage.fin)}"'})


@router.delete("/{partage_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Révoquer un lien de partage")
def revoquer_partage(partage_id: int, session: SessionDep,
                     utilisateur: Annotated[Utilisateur, autoriser("statistiques:partager")]):
    partage = session.get(Partage, partage_id)
    # Le lien d'un autre : 404, comme s'il n'existait pas (on ne confirme pas son existence).
    if partage is None or (partage.utilisateur_id != utilisateur.id and utilisateur.role != "administrateur"):
        raise HTTPException(status.HTTP_404_NOT_FOUND, INTROUVABLE)
    if partage.revoque_le is None:
        partage.revoque_le = maintenant_utc()
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
