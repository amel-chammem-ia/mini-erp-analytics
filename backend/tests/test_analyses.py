"""Tests des analyses de l'épisode 15 (meilleurs clients, ventes par produit, rotation du stock)
et des indicateurs du tableau de bord (épisode 16).

Ces fonctions ne dépendent ni de FastAPI ni de la base : chaque test leur donne des lignes
telles que les requêtes les renvoient, et vérifie le résultat au centime près.
"""
from datetime import date, datetime
from decimal import Decimal

import pytest

from app.statistiques import (indicateurs, meilleurs_clients, nb_jours, periode_utc, rotation_stock,
                              ventes_par_produit)

D = Decimal


# Périodes : [début, fin[ en heure de Paris ------------------------------------

def test_la_periode_couvre_le_dernier_jour_jusqu_a_minuit():
    # Novembre, heure d'hiver (UTC+1) : du 1er novembre 0 h au 1er décembre 0 h à Paris.
    assert periode_utc(date(2026, 11, 1), date(2026, 11, 30)) == (datetime(2026, 10, 31, 23, 0),
                                                                  datetime(2026, 11, 30, 23, 0))


def test_une_vente_du_30_novembre_au_soir_est_dans_la_periode():
    debut, fin = periode_utc(date(2026, 11, 1), date(2026, 11, 30))
    vente = datetime(2026, 11, 30, 22, 30)  # 30 novembre, 23 h 30 à Paris
    assert debut <= vente < fin


def test_periode_en_heure_d_ete():
    assert periode_utc(date(2026, 7, 1), date(2026, 7, 31))[0] == datetime(2026, 6, 30, 22, 0)


def test_une_periode_a_l_envers_est_refusee():
    with pytest.raises(ValueError):
        periode_utc(date(2026, 12, 1), date(2026, 11, 1))


def test_nombre_de_jours_bornes_incluses():
    assert nb_jours(date(2026, 9, 1), date(2026, 11, 30)) == 91


# Meilleurs clients : le grain de la vente ---------------------------------------

VENTES = [  # (vente_id, client_id, nom, total HT) : une ligne par vente validée
    (5, 4, "Studio Pixel Ouest", D("5228.00")),
    (6, 6, "Transports Lefèvre", D("2693.40")),
    (7, 7, "École Horizon", D("5993.40")),
    (12, 4, "Studio Pixel Ouest", D("1962.00")),
    (13, 6, "Transports Lefèvre", D("5212.00")),
]


def test_classement_des_clients_par_chiffre_d_affaires():
    classement = meilleurs_clients(VENTES)
    assert [c["nom"] for c in classement] == ["Transports Lefèvre", "Studio Pixel Ouest", "École Horizon"]
    premier = classement[0]
    assert premier["nb_ventes"] == 2
    assert premier["ca_ht"] == D("7905.40")
    assert premier["panier_moyen"] == D("3952.70")


def test_les_parts_du_chiffre_d_affaires_font_cent_pour_cent():
    classement = meilleurs_clients(VENTES)
    assert sum(c["ca_ht"] for c in classement) == sum(v[3] for v in VENTES)
    assert [c["part_ca"] for c in classement] == [D("37.5"), D("34.1"), D("28.4")]


def test_la_limite_garde_les_premiers():
    assert [c["nom"] for c in meilleurs_clients(VENTES, limite=1)] == ["Transports Lefèvre"]


def test_une_vente_comptee_deux_fois_est_refusee():
    # Le piège de la jointure : la vente 13 a trois lignes, son total arrive trois fois.
    gonflees = VENTES + [(13, 6, "Transports Lefèvre", D("5212.00"))] * 2
    with pytest.raises(ValueError, match="comptée deux fois"):
        meilleurs_clients(gonflees)


def test_sans_vente_le_classement_est_vide():
    assert meilleurs_clients([]) == []


# Ventes par produit : le grain de la ligne ---------------------------------------

LIGNES_V13 = [  # vente V-2026-0013 : 5 212,00 € HT
    (1, "P-001", "Ordinateur portable 14\" Pro", 4, D("899.00")),
    (2, "P-002", "Ordinateur de bureau compact", 2, D("649.00")),
    (4, "P-004", "Écran 24\" Full HD", 2, D("159.00")),
]


def test_les_produits_recoupent_le_total_de_la_vente():
    produits = ventes_par_produit(LIGNES_V13)
    assert sum(p["ca_ht"] for p in produits) == D("5212.00")
    assert produits[0] == {"produit_id": 1, "reference": "P-001", "nom": "Ordinateur portable 14\" Pro",
                           "quantite": 4, "ca_ht": D("3596.00")}


def test_un_produit_vendu_plusieurs_fois_s_additionne():
    lignes = [(5, "P-005", "Clavier sans fil", 3, D("49.90")), (5, "P-005", "Clavier sans fil", 10, D("49.90"))]
    assert ventes_par_produit(lignes) == [{"produit_id": 5, "reference": "P-005", "nom": "Clavier sans fil",
                                          "quantite": 13, "ca_ht": D("648.70")}]


# Rotation et couverture du stock -------------------------------------------------

DEBUT, FIN = periode_utc(date(2026, 9, 1), date(2026, 11, 30))
JOURS = 91


def test_rotation_et_couverture_du_casque():
    # 8 casques au 1er septembre ; 4 sortent le 3 septembre, 2 le 23 octobre : il en reste 2.
    produits = [(8, "P-008", "Casque à réduction de bruit", 2)]
    mouvements = [(8, "entree", 8, datetime(2026, 8, 1, 8, 0)),
                  (8, "sortie", 4, datetime(2026, 9, 3, 11, 0)),
                  (8, "sortie", 2, datetime(2026, 10, 23, 10, 0))]
    (casque,) = rotation_stock(produits, mouvements, DEBUT, FIN, JOURS)
    assert (casque["stock_debut"], casque["stock_fin"], casque["sorties"]) == (8, 2, 6)
    assert casque["rotation"] == D("1.20")          # 6 sorties / stock moyen de 5
    assert casque["couverture_jours"] == 30         # 2 en stock / (6 sorties / 91 jours)


def test_pas_de_division_entiere():
    # 16 sorties en 91 jours : 0,18 par jour. En division entière, 16 / 91 donnerait 0,
    # et la couverture deviendrait une division par zéro.
    produits = [(1, "P-001", "Ordinateur portable 14\" Pro", 18)]
    mouvements = [(1, "sortie", q, datetime(2026, 10, 1, 10, 0) ) for q in (4, 6, 2, 4)]
    (portable,) = rotation_stock(produits, mouvements, DEBUT, FIN, JOURS)
    assert portable["stock_debut"] == 34
    assert portable["couverture_jours"] == 102
    assert portable["rotation"] == D("0.62")


def test_un_mouvement_apres_la_periode_ne_compte_pas():
    # Une livraison de 10 le 2 décembre : à la fin novembre, il y en avait 10 de moins.
    produits = [(4, "P-004", "Écran 24\" Full HD", 14)]
    mouvements = [(4, "sortie", 2, datetime(2026, 11, 13, 9, 50)), (4, "entree", 10, datetime(2026, 12, 2, 8, 0))]
    (ecran,) = rotation_stock(produits, mouvements, DEBUT, FIN, JOURS)
    assert (ecran["stock_debut"], ecran["stock_fin"], ecran["sorties"]) == (6, 4, 2)


def test_un_mouvement_avant_la_periode_est_ignore():
    produits = [(9, "P-009", "Imprimante laser couleur", 6)]
    mouvements = [(9, "sortie", 1, datetime(2026, 8, 21, 9, 5))]
    (imprimante,) = rotation_stock(produits, mouvements, DEBUT, FIN, JOURS)
    assert (imprimante["stock_debut"], imprimante["sorties"]) == (6, 0)


def test_stock_qui_dort_sans_division_par_zero():
    produits = [(9, "P-009", "Imprimante laser couleur", 6)]
    (imprimante,) = rotation_stock(produits, [], DEBUT, FIN, JOURS)
    assert imprimante["rotation"] == D("0.00")
    assert imprimante["couverture_jours"] is None   # aucune vente : pas de couverture calculable


def test_stock_vide_et_sans_mouvement():
    (vide,) = rotation_stock([(11, "P-011", "Produit épuisé", 0)], [], DEBUT, FIN, JOURS)
    assert vide["rotation"] is None and vide["couverture_jours"] is None


def test_les_produits_les_plus_rapides_d_abord_le_stock_qui_dort_a_la_fin():
    produits = [(9, "P-009", "Imprimante", 6), (11, "P-011", "Épuisé", 0), (8, "P-008", "Casque", 2)]
    mouvements = [(8, "sortie", 6, datetime(2026, 10, 1, 10, 0))]
    assert [p["reference"] for p in rotation_stock(produits, mouvements, DEBUT, FIN, JOURS)] == ["P-008", "P-009", "P-011"]


def test_une_periode_sans_jour_est_refusee():
    with pytest.raises(ValueError):
        rotation_stock([], [], DEBUT, FIN, 0)


# Indicateurs du tableau de bord (épisode 16) --------------------------------------

def test_les_indicateurs_de_novembre():
    # Novembre 2026 sur les données de test : V-2026-0012 et V-2026-0013, deux clients.
    ventes = [(12, 4, D("1962.00")), (13, 6, D("5212.00"))]
    assert indicateurs(ventes) == {"ca_ht": D("7174.00"), "nb_ventes": 2, "nb_clients": 2, "panier_moyen": D("3587.00")}


def test_un_client_qui_achete_deux_fois_compte_une_fois():
    ventes = [(5, 4, D("5228.00")), (12, 4, D("1962.00"))]
    assert indicateurs(ventes)["nb_clients"] == 1


def test_sans_vente_le_panier_moyen_est_vide():
    assert indicateurs([]) == {"ca_ht": D("0.00"), "nb_ventes": 0, "nb_clients": 0, "panier_moyen": None}


def test_les_indicateurs_refusent_une_vente_comptee_deux_fois():
    with pytest.raises(ValueError, match="comptée deux fois"):
        indicateurs([(13, 6, D("5212.00")), (13, 6, D("5212.00"))])
