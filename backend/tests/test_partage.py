"""Tests des liens de partage (épisode 17) : sans serveur ni base."""
import json
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pytest

from app.partage import (DUREE_MAX, empreinte, etat, expiration, jeton_bien_forme, lire_photo, nouveau_jeton, photo,
                         verifier_periode)

MAINTENANT = datetime(2026, 12, 8, 11, 0, tzinfo=UTC)  # mardi 8 décembre, 12 h à Paris


def test_un_jeton_ne_se_devine_pas():
    jetons = {nouveau_jeton() for _ in range(1000)}
    assert len(jetons) == 1000  # aucun doublon
    assert all(jeton_bien_forme(j) for j in jetons)  # 43 caractères sûrs dans une adresse (256 bits)
    assert not any(j.isdigit() for j in jetons)


@pytest.mark.parametrize("faux", ["12", "13", "", None, "a" * 42, "a" * 44, "a" * 42 + " ", "../" + "a" * 40,
                                  "a" * 42 + "=", "a" * 42 + "é"])
def test_ce_qui_ne_peut_pas_etre_un_jeton_est_refuse_sans_chercher_en_base(faux):
    assert not jeton_bien_forme(faux)


def test_la_base_ne_garde_que_l_empreinte():
    jeton = nouveau_jeton()
    e = empreinte(jeton)
    assert len(e) == 64 and e != jeton and jeton not in e
    assert empreinte(jeton) == e  # toujours la même : on retrouve le partage par son empreinte
    assert empreinte(jeton[:-1] + ("A" if jeton[-1] != "A" else "B")) != e  # un caractère de plus ou de moins : rien


def test_un_partage_porte_sur_des_jours_connus():
    verifier_periode(date(2026, 9, 10), date(2026, 12, 8), aujourdhui=date(2026, 12, 8))
    with pytest.raises(ValueError, match="envers"):
        verifier_periode(date(2026, 12, 8), date(2026, 9, 10), aujourdhui=date(2026, 12, 8))
    with pytest.raises(ValueError, match="à venir"):
        verifier_periode(date(2026, 12, 1), date(2026, 12, 31), aujourdhui=date(2026, 12, 8))


def test_un_lien_dure_de_1_a_30_jours():
    assert expiration(MAINTENANT, 7) == datetime(2026, 12, 15, 11, 0, tzinfo=UTC)
    assert expiration(MAINTENANT, DUREE_MAX) == MAINTENANT + timedelta(days=30)
    for duree in (0, -1, 31, 365):
        with pytest.raises(ValueError):
            expiration(MAINTENANT, duree)


def test_un_lien_valide_puis_expire():
    expire_le = expiration(MAINTENANT, 7)
    assert etat(expire_le, None, MAINTENANT) == "valide"
    assert etat(expire_le, None, expire_le - timedelta(seconds=1)) == "valide"
    assert etat(expire_le, None, expire_le) == "expire"
    # Lue en base : une date UTC sans fuseau
    assert etat(expire_le.replace(tzinfo=None), None, MAINTENANT + timedelta(days=8)) == "expire"


def test_un_lien_revoque_ne_sert_plus_meme_avant_son_expiration():
    assert etat(expiration(MAINTENANT, 30), MAINTENANT + timedelta(hours=1), MAINTENANT + timedelta(hours=2)) == "revoque"


def test_la_photo_garde_les_montants_au_centime_pres():
    tableau = {"indicateurs": {"debut": date(2026, 9, 10), "fin": date(2026, 12, 8), "ca_ht": Decimal("20199.70"),
                               "nb_ventes": 7, "nb_clients": 6, "panier_moyen": Decimal("2885.67")},
               "ca_par_mois": [{"mois": "2026-11", "nb_ventes": 2, "ca_ht": Decimal("7174.00")}]}
    texte = photo(tableau)
    relu = lire_photo(texte)
    assert relu["indicateurs"]["ca_ht"] == "20199.70"  # pas 20199.7 : le texte exact
    assert relu["ca_par_mois"][0]["ca_ht"] == "7174.00"
    assert relu["indicateurs"]["debut"] == "2026-09-10"
    assert "7174.0," not in texte and "20199.7," not in texte
    assert json.loads(texte) == relu


def test_la_photo_refuse_ce_qu_elle_ne_sait_pas_enregistrer():
    with pytest.raises(TypeError):
        photo({"x": object()})


def test_la_photo_relue_respecte_le_contrat_de_l_api():
    from app.schemas import TableauAnalyses
    tableau = {"indicateurs": {"debut": date(2026, 11, 1), "fin": date(2026, 11, 30), "ca_ht": Decimal("7174.00"),
                               "nb_ventes": 2, "nb_clients": 2, "panier_moyen": Decimal("3587.00")},
               "ca_par_mois": [{"mois": "2026-11", "nb_ventes": 2, "ca_ht": Decimal("7174.00")}],
               "meilleurs_clients": [], "ventes_par_produit": [], "rotation_stock": []}
    sortie = TableauAnalyses.model_validate(lire_photo(photo(tableau))).model_dump(mode="json")
    assert sortie["indicateurs"]["ca_ht"] == "7174.00"  # le même texte que /api/statistiques/indicateurs
    assert sortie["ca_par_mois"][0]["ca_ht"] == "7174.00"
