"""Tests des règles du stock (épisode 12) : niveaux, franchissement du seuil, registre.

Sans serveur ni base : ces tests tournent en une fraction de seconde.
"""
import pytest

from app.stock import (EtatProduit, appliquer, manque, niveau, stock_theorique, trier_par_urgence,
                       vient_de_passer_sous_le_seuil)


# Niveaux -----------------------------------------------------------------------
@pytest.mark.parametrize(("stock", "seuil", "attendu"), [
    (10, 5, "ok"), (5, 5, "ok"), (4, 5, "sous_seuil"), (1, 5, "sous_seuil"), (0, 5, "rupture"), (0, 0, "rupture"),
    (3, 0, "ok"),
])
def test_niveau(stock, seuil, attendu):
    assert niveau(stock, seuil) == attendu


def test_au_seuil_ce_n_est_pas_encore_une_alerte():
    # « Sous le seuil » veut dire strictement inférieur : 5 en stock pour un seuil de 5, tout va bien.
    assert niveau(5, 5) == "ok"


@pytest.mark.parametrize(("stock", "seuil"), [(-1, 5), (5, -1)])
def test_valeurs_negatives_refusees(stock, seuil):
    with pytest.raises(ValueError):
        niveau(stock, seuil)


# Une alerte au franchissement, pas à chaque vente -----------------------------
def test_alerte_une_seule_fois_au_franchissement():
    seuil = 5
    stocks = [10, 7, 4, 3, 1]          # quatre ventes successives
    alertes = [vient_de_passer_sous_le_seuil(avant, apres, seuil) for avant, apres in zip(stocks, stocks[1:], strict=False)]
    assert alertes == [False, True, False, False]


def test_la_rupture_declenche_sa_propre_alerte():
    assert vient_de_passer_sous_le_seuil(3, 0, 5)        # déjà sous le seuil, mais plus rien en stock
    assert vient_de_passer_sous_le_seuil(10, 0, 5)       # d'un coup de « ok » à « rupture »
    assert not vient_de_passer_sous_le_seuil(0, 0, 5)


def test_une_entree_ne_declenche_pas_d_alerte():
    assert not vient_de_passer_sous_le_seuil(2, 12, 5)
    assert not vient_de_passer_sous_le_seuil(2, 4, 5)    # remonte un peu, mais reste sous le seuil


def test_manque_pour_revenir_au_seuil():
    assert manque(2, 5) == 3
    assert manque(0, 5) == 5
    assert manque(8, 5) == 0


# Le registre ---------------------------------------------------------------------
def test_stock_theorique_entrees_moins_sorties():
    assert stock_theorique([("entree", 39), ("sortie", 3), ("sortie", 2), ("entree", 10), ("sortie", 4)]) == 40
    assert stock_theorique([]) == 0


@pytest.mark.parametrize("mouvements", [[("entree", 0)], [("sortie", -2)], [("inventaire", 3)]])
def test_mouvement_invalide(mouvements):
    with pytest.raises(ValueError):
        stock_theorique(mouvements)


def test_appliquer_un_mouvement():
    assert appliquer(4, "entree", 20) == 24
    assert appliquer(4, "sortie", 4) == 0
    with pytest.raises(ValueError, match="demandé 5, disponible 4"):
        appliquer(4, "sortie", 5)


# Liste des alertes ---------------------------------------------------------------
def test_tri_par_urgence():
    produits = [EtatProduit(1, "P-001", 18, 5), EtatProduit(4, "P-004", 4, 5), EtatProduit(8, "P-008", 2, 5),
                EtatProduit(9, "P-009", 0, 2), EtatProduit(5, "P-005", 9, 10)]
    alertes = [p.reference for p in trier_par_urgence(produits) if p.niveau != "ok"]
    assert alertes == ["P-009", "P-008", "P-004", "P-005"]
