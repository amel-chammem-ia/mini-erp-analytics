"""Le rapport PDF des analyses (épisode 17).

Les mêmes règles que le tableau de bord de l'épisode 16 :
- une seule période pour tout le document ;
- des barres qui partent de zéro, sur une échelle ronde (la même que l'écran : lib/graphique.js) ;
- des montants mis en forme, jamais recalculés.

Et une règle de plus : un PDF dit toujours de quoi il parle. Il circule seul, par courriel,
imprimé, sans l'application autour : il porte la période (heure de Paris), l'heure à laquelle
les chiffres ont été arrêtés, qui l'a produit, et la source (ventes validées, montants HT).

Ne dépend ni de FastAPI ni de la base : on lui donne un Rapport, il renvoie les octets du PDF.
"""
import math
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from io import BytesIO

from reportlab.graphics.shapes import Drawing, Line, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .facture_pdf import ACCENT, ENCRE, FILET, FOND, GRIS, PETIT, TEXTE, format_date
from .montants import format_euros
from .temps import heure_metier

INSECABLE = chr(0xA0)
MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
SANS_VENTE = "Aucune vente validée sur cette période."

TITRE = ParagraphStyle("titre_rapport", parent=TEXTE, fontName="Helvetica-Bold", fontSize=20, leading=24,
                       textColor=ENCRE)
SOUS_TITRE = ParagraphStyle("sous_titre", parent=TEXTE, fontSize=10.5, leading=14, textColor=ENCRE)
SECTION = ParagraphStyle("section", parent=TEXTE, fontName="Helvetica-Bold", fontSize=11.5, leading=15,
                         textColor=ENCRE, spaceBefore=4, spaceAfter=6)
VALEUR = ParagraphStyle("valeur", parent=TEXTE, fontName="Helvetica-Bold", fontSize=15, leading=19)


@dataclass(frozen=True)
class Rapport:
    debut: date
    fin: date
    arrete_le: datetime                      # le moment où les chiffres ont été calculés (UTC)
    auteur: str                              # qui a exporté, ou partagé, ces chiffres
    tableau: dict                            # indicateurs, ca_par_mois, meilleurs_clients, ventes_par_produit, rotation_stock
    valable_jusqu_au: datetime | None = None  # pour un lien de partage : sa date d'expiration (UTC)


def nom_rapport(debut: date, fin: date) -> str:
    """Le nom du fichier dit déjà la période : analyses_2026-08-01_2026-11-30.pdf."""
    return f"analyses_{debut.isoformat()}_{fin.isoformat()}.pdf"


def montant(valeur) -> Decimal:
    """Un montant de l'API (Decimal) ou d'une photo de partage (texte "7174.00")."""
    return valeur if isinstance(valeur, Decimal) else Decimal(str(valeur))


def libelle_mois(mois: str) -> str:
    """"2026-11" → "nov. 2026" (comme l'écran)."""
    annee, numero = mois.split("-")
    return f"{MOIS[int(numero) - 1]} {annee}"


def horodatage(moment: datetime) -> str:
    """Une date UTC, lue à Paris : « 08/12/2026 à 12:00 »."""
    local = heure_metier(moment)
    return f"{local:%d/%m/%Y} à {local:%H:%M}"


def _pas_rond(brut: float) -> float:
    puissance = 10 ** math.floor(math.log10(brut))
    for facteur in (1, 2, 2.5, 5, 10):
        if facteur * puissance >= brut:
            return facteur * puissance
    return 10 * puissance


def echelle(valeurs, nb_graduations: int = 4) -> tuple[float, list[float]]:
    """De 0 au premier multiple rond au-dessus de la plus grande valeur, comme lib/graphique.js."""
    plus_grande = max([0.0, *(float(montant(v)) for v in valeurs)])
    if plus_grande == 0:
        return 0.0, [0.0]
    pas = _pas_rond(plus_grande / nb_graduations)
    maximum = pas * math.ceil(plus_grande / pas)
    graduations, valeur = [], 0.0
    while valeur <= maximum + pas / 2:
        graduations.append(round(valeur, 2))
        valeur += pas
    return maximum, graduations


def libelle_graduation(valeur: float) -> str:
    """15000 → « 15 000 € » (graduations rondes, sans centimes)."""
    entier = f"{round(valeur):,}".replace(",", INSECABLE)
    return f"{entier}{INSECABLE}€"


def graphique_mois(mois: list[dict], largeur: float, hauteur: float = 165) -> Drawing:
    """Le CA HT par mois en barres. La hauteur d'une barre est proportionnelle à son montant : 0 € → 0."""
    dessin = Drawing(largeur, hauteur)
    gauche, bas, haut = 58, 20, 18
    x0, x1, y0, y1 = gauche, largeur - 6, bas, hauteur - haut
    maximum, graduations = echelle([m["ca_ht"] for m in mois])
    for valeur in graduations:
        y = y0 + (valeur / maximum) * (y1 - y0) if maximum else y0
        if valeur:
            dessin.add(Line(x0, y, x1, y, strokeColor=FILET, strokeWidth=0.6, strokeDashArray=[2, 2]))
        dessin.add(String(x0 - 6, y - 3, libelle_graduation(valeur), fontName="Helvetica", fontSize=7.5,
                          fillColor=GRIS, textAnchor="end"))
    case = (x1 - x0) / max(1, len(mois))
    epaisseur = min(case * 0.45, 70)
    for rang, m in enumerate(mois):
        centre = x0 + case * (rang + 0.5)
        valeur = float(montant(m["ca_ht"]))
        hauteur_barre = (valeur / maximum) * (y1 - y0) if maximum else 0
        dessin.add(Rect(centre - epaisseur / 2, y0, epaisseur, hauteur_barre, fillColor=ACCENT, strokeColor=None))
        dessin.add(String(centre, y0 + hauteur_barre + 4, format_euros(montant(m["ca_ht"])),
                          fontName="Helvetica-Bold", fontSize=7.5, fillColor=ENCRE, textAnchor="middle"))
        dessin.add(String(centre, y0 - 12, libelle_mois(m["mois"]), fontName="Helvetica", fontSize=7.5,
                          fillColor=GRIS, textAnchor="middle"))
    dessin.add(Line(x0, y0, x1, y0, strokeColor=ENCRE, strokeWidth=0.9))
    return dessin


def _echapper(texte: str) -> str:
    return str(texte).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _tableau(lignes: list[list], largeurs: list[float], a_droite_depuis: int) -> Table:
    tableau = Table(lignes, colWidths=largeurs, repeatRows=1)
    tableau.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8.5), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 0), (-1, 0), ENCRE), ("FONT", (0, 1), (-1, -1), "Helvetica", 9),
        ("TEXTCOLOR", (0, 1), (-1, -1), ENCRE), ("ALIGN", (a_droite_depuis, 0), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 1), (-1, -1), 0.4, FILET),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, FOND]),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return tableau


def _section(titre: str, contenu) -> KeepTogether:
    """Un titre et son contenu ne sont jamais séparés par un saut de page."""
    return KeepTogether([Paragraph(titre, SECTION), contenu, Spacer(1, 7 * mm)])


def generer_rapport_pdf(rapport: Rapport) -> bytes:
    tampon = BytesIO()
    periode = f"du {format_date(rapport.debut)} au {format_date(rapport.fin)}"
    # pageCompression=0 : le texte reste lisible dans le fichier (les tests le vérifient) ;
    # invariant=1 : le même rapport donne exactement le même fichier.
    doc = SimpleDocTemplate(tampon, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=16 * mm, bottomMargin=18 * mm, pageCompression=0, invariant=1,
                            title=f"Analyses {periode}", author=rapport.auteur)
    largeur = A4[0] - 36 * mm
    t = rapport.tableau
    ind = t["indicateurs"]
    sans_vente = int(ind["nb_ventes"]) == 0

    histoire = [
        Paragraph("Mini-ERP Analytics · <font color='#5B4BDB'>Analyses</font>", TITRE),
        Spacer(1, 3),
        Paragraph(f"Période : <b>{periode.capitalize()}</b> · heure de Paris · ventes validées, montants HT", SOUS_TITRE),
        Paragraph(f"Chiffres arrêtés le {horodatage(rapport.arrete_le)} (heure de Paris) · par {_echapper(rapport.auteur)}",
                  PETIT),
    ]
    if rapport.valable_jusqu_au is not None:
        histoire.append(Paragraph(f"Lien de partage valable jusqu'au {horodatage(rapport.valable_jusqu_au)} "
                                  "(heure de Paris)", PETIT))
    histoire.append(Spacer(1, 6 * mm))

    panier = ind.get("panier_moyen")
    cartes = [("Chiffre d'affaires HT", format_euros(montant(ind["ca_ht"]))),
              ("Ventes validées", str(ind["nb_ventes"])),
              ("Panier moyen HT", format_euros(montant(panier)) if panier is not None else "—"),
              ("Clients actifs", str(ind["nb_clients"]))]
    indicateurs = Table([[[Paragraph(titre, PETIT), Paragraph(valeur, VALEUR)] for titre, valeur in cartes]],
                        colWidths=[largeur / 4] * 4)
    indicateurs.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), FOND), ("BOX", (0, 0), (-1, -1), 0.6, FILET),
        ("LINEAFTER", (0, 0), (-2, -1), 0.6, FILET), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 9), ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    histoire += [indicateurs, Spacer(1, 7 * mm)]

    if sans_vente:
        histoire += [Paragraph(SANS_VENTE, SOUS_TITRE), Spacer(1, 7 * mm)]
    else:
        histoire.append(_section("Chiffre d'affaires HT par mois", graphique_mois(t["ca_par_mois"], largeur)))
        clients = [["Client", "Ventes", "CA HT", "Part du CA"]] + [
            [Paragraph(_echapper(c["nom"]), TEXTE), str(c["nb_ventes"]), format_euros(montant(c["ca_ht"])),
             f"{str(c['part_ca']).replace('.', ',')}{INSECABLE}%"] for c in t["meilleurs_clients"]]
        histoire.append(_section("Meilleurs clients",
                                 _tableau(clients, [largeur * f for f in (0.52, 0.12, 0.2, 0.16)], 1)))
        produits = [["Réf.", "Produit", "Quantité", "CA HT"]] + [
            [p["reference"], Paragraph(_echapper(p["nom"]), TEXTE), str(p["quantite"]), format_euros(montant(p["ca_ht"]))]
            for p in t["ventes_par_produit"][:5]]
        histoire.append(_section("Produits les plus vendus",
                                 _tableau(produits, [largeur * f for f in (0.13, 0.5, 0.15, 0.22)], 2)))

    if t["rotation_stock"]:
        rotation = [["Réf.", "Produit", "Sorties", "Rotation", "Couverture"]]
        for r in t["rotation_stock"][:6]:
            if r["couverture_jours"] is not None:
                couverture = f"{r['couverture_jours']}{INSECABLE}j"
            else:
                couverture = "stock qui dort" if int(r["stock_fin"]) > 0 else "—"
            rotation.append([r["reference"], Paragraph(_echapper(r["nom"]), TEXTE), str(r["sorties"]),
                             str(r["rotation"]).replace(".", ",") if r["rotation"] is not None else "—", couverture])
        histoire.append(_section("Rotation du stock",
                                 _tableau(rotation, [largeur * f for f in (0.13, 0.45, 0.12, 0.13, 0.17)], 2)))

    histoire.append(Paragraph("Source : Mini-ERP Analytics. Seules les ventes validées comptent ; les montants sont "
                              "hors taxes, en euros, calculés par l'API et reproduits sans arrondi supplémentaire.",
                              PETIT))

    def pied_de_page(canvas, document):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(GRIS)
        canvas.drawString(18 * mm, 10 * mm, f"Mini-ERP Analytics · Analyses {periode} · "
                                            f"chiffres arrêtés le {horodatage(rapport.arrete_le)}")
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {document.page}")
        canvas.restoreState()

    doc.build(histoire, onFirstPage=pied_de_page, onLaterPages=pied_de_page)
    return tampon.getvalue()
