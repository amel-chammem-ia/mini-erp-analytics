"""Tests du stock par l'API (épisode 12) : mouvements, alertes, contrôle du registre.

À lancer dans le conteneur :  docker compose exec api pytest
"""
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.orm import Session

from app.models import Produit

HIER = (datetime.now(UTC) - timedelta(days=1)).isoformat()


@pytest.fixture
def mouvement(api):
    def enregistrer(produit_id, type_mouvement, quantite, commentaire=None, date=HIER, client=None, entetes=None):
        corps = {"produit_id": produit_id, "type_mouvement": type_mouvement, "quantite": quantite,
                 "date_mouvement": date}
        if commentaire:
            corps["commentaire"] = commentaire
        return (client or api).post("/api/stock/mouvements", json=corps, headers=entetes)
    return enregistrer


@pytest.fixture
def ecran(nouveau_produit):
    return nouveau_produit(reference="P-ECRAN", nom="Écran 27 pouces", seuil_alerte=5)


# Entrées et sorties ------------------------------------------------------------
def test_le_stock_ne_se_modifie_pas_a_la_main(api, ecran):
    assert api.patch(f"/api/produits/{ecran['id']}", json={"stock_actuel": 99}).status_code == 422


def test_une_entree_augmente_le_stock(mouvement, ecran):
    reponse = mouvement(ecran["id"], "entree", 20, "Réception fournisseur")
    assert reponse.status_code == 201
    corps = reponse.json()
    assert corps["mouvement"]["stock_apres"] == 20
    assert corps["mouvement"]["utilisateur"] == "Compte administrateur"
    assert corps["niveau"] == "ok" and corps["alerte"] is None


def test_une_sortie_manuelle_exige_un_motif(mouvement, ecran):
    mouvement(ecran["id"], "entree", 10)
    assert mouvement(ecran["id"], "sortie", 1).status_code == 422
    assert mouvement(ecran["id"], "sortie", 1, "Casse au déchargement").status_code == 201


def test_sortie_superieure_au_stock_rien_ne_bouge(api, mouvement, ecran):
    mouvement(ecran["id"], "entree", 3)
    reponse = mouvement(ecran["id"], "sortie", 5, "Perte")
    assert reponse.status_code == 409
    assert "demandé 5, disponible 3" in reponse.json()["detail"]
    assert api.get(f"/api/produits/{ecran['id']}").json()["stock_actuel"] == 3
    assert api.get("/api/stock/mouvements", params={"produit_id": ecran["id"]}).json()["total"] == 1


def test_date_dans_le_futur_refusee(mouvement, ecran):
    demain = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    assert mouvement(ecran["id"], "entree", 1, date=demain).status_code == 422


def test_une_date_sans_fuseau_est_une_heure_de_paris(mouvement, ecran):
    reponse = mouvement(ecran["id"], "entree", 1, date="2026-07-01T10:00:00")
    assert reponse.json()["mouvement"]["date_mouvement"] == "2026-07-01T08:00:00Z"   # heure d'été : UTC+2


def test_pas_de_reapprovisionnement_d_un_produit_archive(api, mouvement, ecran):
    api.delete(f"/api/produits/{ecran['id']}")
    assert mouvement(ecran["id"], "entree", 5).status_code == 409


# Alertes -------------------------------------------------------------------------
def test_une_alerte_au_franchissement_du_seuil_pas_a_chaque_sortie(mouvement, ecran):
    mouvement(ecran["id"], "entree", 10)
    assert mouvement(ecran["id"], "sortie", 3, "Échantillons").json()["alerte"] is None     # 7
    alerte = mouvement(ecran["id"], "sortie", 3, "Casse").json()["alerte"]                  # 4 : sous le seuil
    assert alerte == {"produit_id": ecran["id"], "reference": "P-ECRAN", "nom": "Écran 27 pouces",
                      "stock_actuel": 4, "seuil_alerte": 5, "niveau": "sous_seuil", "manque": 1}
    assert mouvement(ecran["id"], "sortie", 1, "Casse").json()["alerte"] is None            # 3 : déjà signalé
    rupture = mouvement(ecran["id"], "sortie", 3, "Perte").json()                            # 0 : rupture
    assert rupture["niveau"] == "rupture" and rupture["alerte"]["niveau"] == "rupture"


def test_liste_des_alertes_par_urgence(api, mouvement, nouveau_produit):
    produits = {ref: nouveau_produit(reference=ref, nom=ref, seuil_alerte=seuil)
                for ref, seuil in [("P-A", 2), ("P-B", 5), ("P-C", 5), ("P-D", 5), ("P-E", 5)]}
    for ref, stock in [("P-B", 2), ("P-C", 4), ("P-D", 18), ("P-E", 1)]:
        mouvement(produits[ref]["id"], "entree", stock)
    api.delete(f"/api/produits/{produits['P-E']['id']}")           # archivé : plus suivi
    alertes = api.get("/api/stock/alertes").json()
    assert [a["reference"] for a in alertes] == ["P-A", "P-B", "P-C"]
    assert [a["niveau"] for a in alertes] == ["rupture", "sous_seuil", "sous_seuil"]
    assert [a["manque"] for a in alertes] == [2, 3, 1]


def test_la_validation_d_une_vente_signale_le_franchissement(api, mouvement, ecran, nouveau_client):
    mouvement(ecran["id"], "entree", 6)
    vente = api.post("/api/ventes", json={"client_id": nouveau_client()["id"],
                                          "lignes": [{"produit_id": ecran["id"], "quantite": 2}]}).json()
    validee = api.post(f"/api/ventes/{vente['id']}/valider").json()
    assert [(a["reference"], a["stock_actuel"]) for a in validee["alertes_stock"]] == [("P-ECRAN", 4)]


# Historique et contrôle ------------------------------------------------------------
def test_historique_avec_auteur_et_vente_liee(api, mouvement, ecran, nouveau_client):
    mouvement(ecran["id"], "entree", 10, "Réception fournisseur")
    vente = api.post("/api/ventes", json={"client_id": nouveau_client()["id"],
                                          "lignes": [{"produit_id": ecran["id"], "quantite": 3}]}).json()
    api.post(f"/api/ventes/{vente['id']}/valider")
    historique = api.get("/api/stock/mouvements", params={"produit_id": ecran["id"]}).json()["items"]
    assert [(m["type_mouvement"], m["quantite"], m["stock_apres"]) for m in historique] == [
        ("sortie", 3, 7), ("entree", 10, 10)]                         # le plus récent d'abord
    assert historique[0]["numero_vente"] == vente["numero"]
    assert {m["utilisateur"] for m in historique} == {"Compte administrateur"}


def test_controle_du_registre(api, engine, mouvement, ecran):
    mouvement(ecran["id"], "entree", 10)
    mouvement(ecran["id"], "sortie", 2, "Casse")
    controle = api.get("/api/stock/controle").json()
    assert controle["ecarts"] == [] and controle["produits_controles"] >= 1
    with Session(engine) as session:                                # quelqu'un modifie le stock à la main
        session.get(Produit, ecran["id"]).stock_actuel = 12
        session.commit()
    ecarts = api.get("/api/stock/controle").json()["ecarts"]
    assert ecarts == [{"produit_id": ecran["id"], "reference": "P-ECRAN", "stock_actuel": 12,
                       "stock_theorique": 8, "ecart": 4}]


# Droits (matrice de l'épisode 10) ----------------------------------------------------
def test_qui_peut_faire_quoi(anonyme, connecter, mouvement, ecran):
    assert mouvement(ecran["id"], "entree", 5, client=anonyme, entetes=connecter("magasinier")).status_code == 201
    assert mouvement(ecran["id"], "entree", 5, client=anonyme, entetes=connecter("vendeur")).status_code == 403
    assert anonyme.get("/api/stock/alertes", headers=connecter("vendeur")).status_code == 200
    assert anonyme.get("/api/stock/alertes", headers=connecter("commercial")).status_code == 403
