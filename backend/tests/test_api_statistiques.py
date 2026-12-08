"""Tests de /api/statistiques et du format des dates de l'API (épisode 9), analyses de l'épisode 15."""
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import LigneVente, MouvementStock, Produit, Vente


def ajouter_vente(engine, client_id, numero, date_utc, statut, total_ht):
    with Session(engine) as session:
        session.add(Vente(numero=numero, client_id=client_id, date_vente=date_utc,
                          statut=statut, total_ht=Decimal(total_ht)))
        session.commit()


def test_ca_par_mois_en_heure_de_paris(api, engine, nouveau_client):
    client = nouveau_client()
    ajouter_vente(engine, client["id"], "V-1", datetime(2026, 11, 13, 9, 50), "validee", "5212.00")
    ajouter_vente(engine, client["id"], "V-2", datetime(2026, 11, 30, 23, 30), "validee", "899.00")
    ajouter_vente(engine, client["id"], "V-3", datetime(2026, 11, 20, 16, 35), "brouillon", "179.60")
    ajouter_vente(engine, client["id"], "V-4", datetime(2026, 11, 21, 10, 0), "annulee", "649.00")

    reponse = api.get("/api/statistiques/ca-par-mois")
    assert reponse.status_code == 200
    mois = {m["mois"]: m for m in reponse.json()}
    assert set(mois) == {"2026-11", "2026-12"}
    assert mois["2026-11"]["nb_ventes"] == 1
    assert Decimal(mois["2026-11"]["ca_ht"]) == Decimal("5212.00")
    assert Decimal(mois["2026-12"]["ca_ht"]) == Decimal("899.00")


def test_ca_par_mois_sans_vente(api):
    assert api.get("/api/statistiques/ca-par-mois").json() == []


def test_les_dates_de_l_api_indiquent_leur_fuseau(nouveau_client):
    client = nouveau_client()
    assert client["cree_le"].endswith("Z")


# Épisode 15 : les analyses --------------------------------------------------------


def ajouter_ligne(engine, vente_numero, produit_id, quantite, prix):
    with Session(engine) as session:
        vente = session.scalar(select(Vente).where(Vente.numero == vente_numero))
        session.add(LigneVente(vente_id=vente.id, produit_id=produit_id, quantite=quantite,
                               prix_unitaire_ht=Decimal(prix), taux_tva=Decimal("20.00")))
        session.commit()


NOVEMBRE = {"debut": "2026-11-01", "fin": "2026-11-30"}


def test_meilleurs_clients_de_la_periode(api, engine, nouveau_client):
    a = nouveau_client(nom="Atelier A", email="a@a.example", numero_tva="FR11111111111")
    b = nouveau_client(nom="Bureau B", email="b@b.example", numero_tva="FR22222222222")
    ajouter_vente(engine, a["id"], "V-1", datetime(2026, 11, 5, 10, 0), "validee", "1000.00")
    ajouter_vente(engine, b["id"], "V-2", datetime(2026, 11, 6, 10, 0), "validee", "2500.00")
    ajouter_vente(engine, a["id"], "V-3", datetime(2026, 11, 30, 22, 30), "validee", "500.00")  # 30/11, 23 h 30 à Paris
    ajouter_vente(engine, a["id"], "V-4", datetime(2026, 11, 7, 10, 0), "brouillon", "9999.00")
    ajouter_vente(engine, b["id"], "V-5", datetime(2026, 11, 8, 10, 0), "annulee", "9999.00")
    ajouter_vente(engine, a["id"], "V-6", datetime(2026, 11, 30, 23, 30), "validee", "700.00")  # 1er décembre à Paris

    reponse = api.get("/api/statistiques/meilleurs-clients", params=NOVEMBRE)
    assert reponse.status_code == 200
    classement = reponse.json()
    assert [c["nom"] for c in classement] == ["Bureau B", "Atelier A"]
    assert classement[1]["nb_ventes"] == 2
    assert Decimal(classement[1]["ca_ht"]) == Decimal("1500.00")
    assert Decimal(classement[1]["panier_moyen"]) == Decimal("750.00")
    assert Decimal(classement[0]["part_ca"]) == Decimal("62.5")


def test_une_ligne_par_vente_meme_avec_plusieurs_lignes(api, engine, nouveau_client, nouveau_produit):
    client = nouveau_client()
    ecran = nouveau_produit(reference="P-1", prix_ht="100.00")
    clavier = nouveau_produit(reference="P-2", nom="Clavier", prix_ht="50.00")
    ajouter_vente(engine, client["id"], "V-1", datetime(2026, 11, 5, 10, 0), "validee", "250.00")
    ajouter_ligne(engine, "V-1", ecran["id"], 2, "100.00")
    ajouter_ligne(engine, "V-1", clavier["id"], 1, "50.00")

    (seul,) = api.get("/api/statistiques/meilleurs-clients", params=NOVEMBRE).json()
    assert seul["nb_ventes"] == 1 and Decimal(seul["ca_ht"]) == Decimal("250.00")

    produits = api.get("/api/statistiques/ventes-par-produit", params=NOVEMBRE).json()
    assert [(p["reference"], p["quantite"], Decimal(p["ca_ht"])) for p in produits] == [
        ("P-1", 2, Decimal("200.00")), ("P-2", 1, Decimal("50.00"))]
    assert sum(Decimal(p["ca_ht"]) for p in produits) == Decimal(seul["ca_ht"])


def test_rotation_du_stock(api, engine, nouveau_produit):
    casque = nouveau_produit(reference="P-008", nom="Casque", prix_ht="129.00")
    with Session(engine) as session:
        session.get(Produit, casque["id"]).stock_actuel = 2
        session.add_all([
            MouvementStock(produit_id=casque["id"], type_mouvement="entree", quantite=8, date_mouvement=datetime(2026, 8, 1, 8, 0)),
            MouvementStock(produit_id=casque["id"], type_mouvement="sortie", quantite=4, date_mouvement=datetime(2026, 9, 3, 11, 0)),
            MouvementStock(produit_id=casque["id"], type_mouvement="sortie", quantite=2, date_mouvement=datetime(2026, 10, 23, 10, 0)),
        ])
        session.commit()

    reponse = api.get("/api/statistiques/rotation-stock", params={"debut": "2026-09-01", "fin": "2026-11-30"})
    assert reponse.status_code == 200
    (ligne,) = reponse.json()
    assert (ligne["stock_debut"], ligne["stock_fin"], ligne["sorties"]) == (8, 2, 6)
    assert Decimal(ligne["rotation"]) == Decimal("1.20")
    assert ligne["couverture_jours"] == 30


def test_une_periode_a_l_envers_est_refusee(api):
    reponse = api.get("/api/statistiques/meilleurs-clients", params={"debut": "2026-12-01", "fin": "2026-11-01"})
    assert reponse.status_code == 422


def test_les_analyses_sont_reservees_aux_responsables(anonyme, connecter):
    for route in ("meilleurs-clients", "ventes-par-produit", "rotation-stock"):
        assert anonyme.get(f"/api/statistiques/{route}", headers=connecter("vendeur")).status_code == 403
        assert anonyme.get(f"/api/statistiques/{route}", headers=connecter("manager")).status_code == 200



# Épisode 16 : le tableau de bord ---------------------------------------------------

def test_les_indicateurs_de_la_periode(api, engine, nouveau_client):
    a = nouveau_client(nom="Atelier A", email="a@a.example", numero_tva="FR11111111111")
    b = nouveau_client(nom="Bureau B", email="b@b.example", numero_tva="FR22222222222")
    ajouter_vente(engine, a["id"], "V-1", datetime(2026, 11, 5, 10, 0), "validee", "1000.00")
    ajouter_vente(engine, a["id"], "V-2", datetime(2026, 11, 6, 10, 0), "validee", "500.00")
    ajouter_vente(engine, b["id"], "V-3", datetime(2026, 11, 7, 10, 0), "validee", "2500.00")
    ajouter_vente(engine, b["id"], "V-4", datetime(2026, 11, 8, 10, 0), "brouillon", "9999.00")
    ajouter_vente(engine, b["id"], "V-5", datetime(2026, 10, 8, 10, 0), "validee", "9999.00")

    reponse = api.get("/api/statistiques/indicateurs", params=NOVEMBRE)
    assert reponse.status_code == 200
    ind = reponse.json()
    assert (ind["debut"], ind["fin"]) == ("2026-11-01", "2026-11-30")
    assert Decimal(ind["ca_ht"]) == Decimal("4000.00")
    assert (ind["nb_ventes"], ind["nb_clients"]) == (3, 2)
    assert Decimal(ind["panier_moyen"]) == Decimal("1333.33")


def test_sans_vente_le_panier_moyen_est_vide(api):
    ind = api.get("/api/statistiques/indicateurs", params=NOVEMBRE).json()
    assert Decimal(ind["ca_ht"]) == Decimal("0.00") and ind["panier_moyen"] is None


def test_le_ca_par_mois_suit_la_periode_du_tableau_de_bord(api, engine, nouveau_client):
    client = nouveau_client()
    ajouter_vente(engine, client["id"], "V-1", datetime(2026, 10, 5, 10, 0), "validee", "100.00")
    ajouter_vente(engine, client["id"], "V-2", datetime(2026, 11, 5, 10, 0), "validee", "200.00")
    assert [m["mois"] for m in api.get("/api/statistiques/ca-par-mois").json()] == ["2026-10", "2026-11"]
    assert [m["mois"] for m in api.get("/api/statistiques/ca-par-mois", params=NOVEMBRE).json()] == ["2026-11"]
