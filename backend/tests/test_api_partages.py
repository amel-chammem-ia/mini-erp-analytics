"""Tests de /api/partages et du rapport PDF (épisode 17), avec l'API et une base SQLite en mémoire."""
from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.main import app
from app.models import Partage
from app.partage import empreinte
from app.routers import partages as routes_partages

from .test_api_statistiques import ajouter_vente

NOVEMBRE = {"debut": "2026-11-01", "fin": "2026-11-30", "duree_jours": 7}
MAINTENANT = datetime(2026, 12, 8, 11, 0)  # UTC : mardi 8 décembre, 12 h à Paris


@pytest.fixture
def horloge(monkeypatch):
    """L'heure de l'API, que chaque test peut avancer."""
    moment = {"utc": MAINTENANT}
    monkeypatch.setattr(routes_partages, "maintenant_utc", lambda: moment["utc"])
    return moment


@pytest.fixture
def lien(api, engine, horloge, nouveau_client):
    """Un lien de partage de novembre, créé le 8 décembre, avec une vente validée de 5 212 €."""
    client = nouveau_client()
    ajouter_vente(engine, client["id"], "V-1", datetime(2026, 11, 13, 9, 50), "validee", "5212.00")
    reponse = api.post("/api/partages", json=NOVEMBRE)
    assert reponse.status_code == 201, reponse.text
    return {**reponse.json(), "client_id": client["id"]}


def ouvrir(anonyme, jeton, chemin="/api/partages/tableau"):
    return anonyme.get(chemin, headers={"X-Jeton-Partage": jeton} if jeton is not None else {})


def test_le_jeton_n_est_montre_qu_une_fois_et_la_base_n_en_garde_que_l_empreinte(api, engine, lien):
    assert len(lien["jeton"]) == 43
    assert lien["cree_le"] == "2026-12-08T11:00:00Z"
    assert lien["expire_le"] == "2026-12-15T11:00:00Z"
    with Session(engine) as session:
        partage = session.scalar(select(Partage))
        assert partage.empreinte_jeton == empreinte(lien["jeton"])
        assert lien["jeton"] not in partage.empreinte_jeton and lien["jeton"] not in partage.contenu
    mes_liens = api.get("/api/partages").json()
    assert len(mes_liens) == 1 and mes_liens[0]["etat"] == "valide" and "jeton" not in mes_liens[0]


def test_le_lien_s_ouvre_sans_connexion(anonyme, lien):
    reponse = ouvrir(anonyme, lien["jeton"])
    assert reponse.status_code == 200, reponse.text
    corps = reponse.json()
    assert (corps["debut"], corps["fin"]) == ("2026-11-01", "2026-11-30")
    assert corps["partage_par"] == "Compte administrateur"
    assert Decimal(corps["tableau"]["indicateurs"]["ca_ht"]) == Decimal("5212.00")
    assert corps["tableau"]["indicateurs"]["ca_ht"] == "5212.00"  # le texte exact, comme les autres routes


def test_une_semaine_plus_tard_le_lien_montre_les_memes_chiffres(anonyme, engine, horloge, lien):
    # Une vente de novembre validée après le partage : la photo ne bouge pas.
    ajouter_vente(engine, lien["client_id"], "V-2", datetime(2026, 11, 20, 10, 0), "validee", "1000.00")
    horloge["utc"] = MAINTENANT + timedelta(days=6, hours=23)
    corps = ouvrir(anonyme, lien["jeton"]).json()
    assert corps["tableau"]["indicateurs"]["ca_ht"] == "5212.00"
    assert corps["tableau"]["indicateurs"]["nb_ventes"] == 1


def test_un_lien_expire_ne_montre_plus_rien(anonyme, horloge, lien):
    horloge["utc"] = MAINTENANT + timedelta(days=7)
    reponse = ouvrir(anonyme, lien["jeton"])
    assert reponse.status_code == 410
    assert "tableau" not in reponse.json()


def test_un_lien_revoque_ne_montre_plus_rien(api, anonyme, lien):
    assert api.delete(f"/api/partages/{lien['id']}").status_code == 204
    assert ouvrir(anonyme, lien["jeton"]).status_code == 410
    assert api.get("/api/partages").json()[0]["etat"] == "revoque"


@pytest.mark.parametrize("faux", ["12", "13", "a" * 43, "", None])
def test_un_lien_devine_ne_mene_nulle_part(anonyme, lien, faux):
    assert ouvrir(anonyme, faux).status_code == 404


def test_un_caractere_de_trop_ou_de_moins_ne_mene_nulle_part(anonyme, lien):
    jeton = lien["jeton"]
    assert ouvrir(anonyme, jeton[:-1]).status_code == 404
    assert ouvrir(anonyme, jeton[:-1] + ("A" if jeton[-1] != "A" else "B")).status_code == 404


def test_le_jeton_ne_passe_pas_dans_l_adresse(anonyme, lien):
    assert anonyme.get(f"/api/partages/tableau?jeton={lien['jeton']}").status_code == 404


@pytest.mark.parametrize(("corps", "message"), [
    ({"debut": "2026-12-01", "fin": "2026-12-31"}, "à venir"),
    ({"debut": "2026-11-30", "fin": "2026-11-01"}, "envers"),
    ({"debut": "2026-11-01", "fin": "2026-11-30", "duree_jours": 31}, None),
    ({"debut": "2026-11-01", "fin": "2026-11-30", "duree_jours": 0}, None),
    ({"periode": "90j"}, None),  # un partage porte des dates, jamais « les 90 derniers jours »
])
def test_un_partage_porte_deux_dates_connues(api, horloge, corps, message):
    reponse = api.post("/api/partages", json=corps)
    assert reponse.status_code == 422
    if message:
        assert message in reponse.text


def test_un_vendeur_ne_partage_pas(anonyme, connecter, horloge):
    entetes = connecter("vendeur")
    assert anonyme.post("/api/partages", json=NOVEMBRE, headers=entetes).status_code == 403
    assert anonyme.get("/api/statistiques/rapport.pdf", params=NOVEMBRE, headers=entetes).status_code == 403


def test_on_ne_revoque_pas_le_lien_d_un_autre(base_de_test, connecter, horloge):
    with TestClient(app) as client:
        nadia, karim = connecter("manager"), connecter("manager")
        cree = client.post("/api/partages", json=NOVEMBRE, headers=nadia).json()
        assert client.delete(f"/api/partages/{cree['id']}", headers=karim).status_code == 404
        assert client.get("/api/partages", headers=karim).json() == []
        assert client.get("/api/partages/tableau", headers={"X-Jeton-Partage": cree["jeton"]}).status_code == 200


def test_le_rapport_pdf_de_la_periode(api, engine, nouveau_client):
    client = nouveau_client()
    ajouter_vente(engine, client["id"], "V-1", datetime(2026, 11, 13, 9, 50), "validee", "5212.00")
    reponse = api.get("/api/statistiques/rapport.pdf", params={"debut": "2026-11-01", "fin": "2026-11-30"})
    assert reponse.status_code == 200
    assert reponse.headers["content-type"] == "application/pdf"
    assert 'filename="analyses_2026-11-01_2026-11-30.pdf"' in reponse.headers["content-disposition"]
    assert reponse.content.startswith(b"%PDF-") and b"01/11/2026" in reponse.content


def test_le_pdf_d_un_lien_dit_jusqu_a_quand_il_vaut(anonyme, lien):
    reponse = ouvrir(anonyme, lien["jeton"], "/api/partages/rapport.pdf")
    assert reponse.status_code == 200
    assert reponse.headers["content-type"] == "application/pdf"
    assert b"15/12/2026" in reponse.content  # valable jusqu'au 15/12/2026 à 12:00
