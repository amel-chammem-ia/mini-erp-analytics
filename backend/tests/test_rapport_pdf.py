"""Tests du rapport PDF des analyses (épisode 17) : sans serveur ni base."""
import re
from datetime import UTC, date, datetime
from decimal import Decimal as D

from reportlab.graphics.shapes import Rect

from app.partage import lire_photo, photo
from app.rapport_pdf import Rapport, echelle, generer_rapport_pdf, graphique_mois, libelle_graduation, nom_rapport

ARRETE_LE = datetime(2026, 12, 8, 11, 0, tzinfo=UTC)  # 12 h à Paris
TABLEAU = {
    "indicateurs": {"ca_ht": D("21088.80"), "nb_ventes": 4, "nb_clients": 2, "panier_moyen": D("5272.20")},
    "ca_par_mois": [{"mois": "2026-09", "nb_ventes": 2, "ca_ht": D("13914.80")},
                    {"mois": "2026-11", "nb_ventes": 2, "ca_ht": D("7174.00")}],
    "meilleurs_clients": [
        {"client_id": 1, "nom": "Transports Lefèvre", "nb_ventes": 3, "ca_ht": D("15000.00"),
         "panier_moyen": D("5000.00"), "part_ca": D("71.1")},
        {"client_id": 2, "nom": "Dupont & Fils <SARL>", "nb_ventes": 1, "ca_ht": D("6088.80"),
         "panier_moyen": D("6088.80"), "part_ca": D("28.9")}],
    "ventes_par_produit": [{"produit_id": 1, "reference": "P-001", "nom": "Ordinateur portable 14\" Pro",
                            "quantite": 21, "ca_ht": D("18879.00")}],
    "rotation_stock": [
        {"produit_id": 1, "reference": "P-001", "nom": "Ordinateur portable 14\" Pro", "stock_debut": 30,
         "stock_fin": 18, "sorties": 16, "rotation": D("0.62"), "couverture_jours": 102},
        {"produit_id": 9, "reference": "P-009", "nom": "Imprimante laser couleur", "stock_debut": 7,
         "stock_fin": 7, "sorties": 0, "rotation": None, "couverture_jours": None}],
}
SANS_VENTE = {"indicateurs": {"ca_ht": D("0.00"), "nb_ventes": 0, "nb_clients": 0, "panier_moyen": None},
              "ca_par_mois": [], "meilleurs_clients": [], "ventes_par_produit": [], "rotation_stock": []}


def rapport(tableau=TABLEAU, **autres):
    return Rapport(debut=date(2026, 8, 1), fin=date(2026, 11, 30), arrete_le=ARRETE_LE, auteur="Nadia Rousseau",
                   tableau=tableau, **autres)


def texte(pdf: bytes) -> str:
    """Le texte affiché par le PDF (chaînes des opérateurs Tj), lu comme un humain le lirait."""
    morceaux = []
    for brut in re.findall(rb"\(((?:\\.|[^\\)])*)\) Tj", pdf):
        octets = re.sub(rb"\\([0-7]{3}|.)", lambda m: bytes([int(m[1], 8)]) if m[1].isdigit() else m[1], brut)
        morceaux.append(octets.decode("cp1252"))
    return "\n".join(morceaux).replace("\xa0", " ")


def test_le_pdf_dit_de_quoi_il_parle():
    pdf = generer_rapport_pdf(rapport())
    assert pdf.startswith(b"%PDF-")
    t = texte(pdf)
    for attendu in ("Du 01/08/2026 au 30/11/2026", "heure de Paris", "ventes validées, montants HT",
                    "Chiffres arrêtés le 08/12/2026 à 12:00", "Nadia Rousseau", "Page 1"):
        assert attendu in t, attendu


def test_le_pdf_reprend_les_chiffres_sans_les_recalculer():
    t = texte(generer_rapport_pdf(rapport()))
    for attendu in ("21 088,80 €", "5 272,20 €", "13 914,80 €", "7 174,00 €", "sept. 2026", "nov. 2026",
                    "Transports Lefèvre", "71,1 %", "18 879,00 €", "102 j", "stock qui dort"):
        assert attendu in t, attendu


def test_un_nom_avec_des_caracteres_speciaux_reste_lisible():
    # Le moteur de mise en page peut couper la ligne en plusieurs morceaux de texte : on les recolle.
    assert "Dupont & Fils <SARL>" in texte(generer_rapport_pdf(rapport())).replace("\n", "")


def test_un_lien_de_partage_dit_jusqu_a_quand_il_vaut():
    pdf = generer_rapport_pdf(rapport(valable_jusqu_au=datetime(2026, 12, 15, 11, 0, tzinfo=UTC)))
    assert "Lien de partage valable jusqu'au 15/12/2026 à 12:00" in texte(pdf)


def test_sans_vente_un_message_et_jamais_nan():
    t = texte(generer_rapport_pdf(rapport(SANS_VENTE)))
    assert "Aucune vente validée sur cette période." in t
    assert "NaN" not in t and "None" not in t
    assert "Chiffre d'affaires HT par mois" not in t


def test_la_photo_d_un_partage_donne_exactement_le_meme_pdf():
    # Relue en base, la photo a des montants en texte : le document doit être identique, octet pour octet.
    relue = lire_photo(photo(TABLEAU))
    assert generer_rapport_pdf(rapport(relue)) == generer_rapport_pdf(rapport())


def test_l_echelle_est_celle_de_l_ecran():
    # Mêmes attendus que frontend/src/lib/graphique.test.js
    assert echelle(["13914.80", "7174.00"]) == (15000, [0, 5000, 10000, 15000])
    assert echelle([]) == (0, [0])
    assert echelle(["0.00"]) == (0, [0])
    assert libelle_graduation(15000) == "15\xa0000\xa0€"


def test_les_barres_partent_de_zero_et_sont_proportionnelles():
    dessin = graphique_mois(TABLEAU["ca_par_mois"], largeur=480)
    barres = [x for x in dessin.contents if isinstance(x, Rect)]
    assert len(barres) == 2
    assert barres[0].y == barres[1].y  # le même point de départ : l'axe à 0 €
    rapport_hauteurs = barres[0].height / barres[1].height
    assert abs(rapport_hauteurs - 13914.80 / 7174.00) < 0.001  # 1,94 fois : pas 40 fois


def test_le_nom_du_fichier_dit_la_periode():
    assert nom_rapport(date(2026, 8, 1), date(2026, 11, 30)) == "analyses_2026-08-01_2026-11-30.pdf"
