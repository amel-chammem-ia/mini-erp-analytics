"""Les règles du stock (épisode 12, US-06 à US-08).

Le stock est un registre, pas un nombre qu'on corrige :
1. Le stock d'un produit ne change que par un mouvement daté (entrée ou sortie), enregistré
   dans la même transaction. Jamais par un UPDATE à la main.
2. Le stock affiché doit toujours égaler la somme des mouvements : entrées − sorties.
   Un écart signale une modification hors registre.
3. Un produit est « sous le seuil » quand son stock est inférieur à son seuil d'alerte,
   « en rupture » quand il n'en reste aucun.
4. L'alerte se déclenche quand le stock PASSE sous le seuil, une seule fois : pas à chaque vente
   d'un produit déjà signalé, sinon on noie le magasinier sous les alertes.

Ce module ne dépend ni de FastAPI ni de la base : il se teste seul.
"""
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Literal

Niveau = Literal["ok", "sous_seuil", "rupture"]
TypeMouvement = Literal["entree", "sortie"]

ORDRE_URGENCE = {"rupture": 0, "sous_seuil": 1, "ok": 2}


def _verifier(stock: int, seuil: int) -> None:
    if stock < 0:
        raise ValueError("Un stock ne peut pas être négatif")
    if seuil < 0:
        raise ValueError("Un seuil d'alerte ne peut pas être négatif")


def niveau(stock: int, seuil: int) -> Niveau:
    _verifier(stock, seuil)
    if stock == 0:
        return "rupture"
    if stock < seuil:
        return "sous_seuil"
    return "ok"


def vient_de_passer_sous_le_seuil(avant: int, apres: int, seuil: int) -> bool:
    """Vrai seulement au franchissement : le produit était au-dessus du seuil, il ne l'est plus.

    Un produit déjà signalé qui baisse encore ne redéclenche pas d'alerte, sauf s'il tombe
    en rupture : la rupture est une alerte à part entière.
    """
    niveau_avant, niveau_apres = niveau(avant, seuil), niveau(apres, seuil)
    if niveau_apres == "rupture":
        return niveau_avant != "rupture"
    return niveau_avant == "ok" and niveau_apres == "sous_seuil"


def manque(stock: int, seuil: int) -> int:
    """Quantité qui manque pour revenir au seuil d'alerte."""
    _verifier(stock, seuil)
    return max(seuil - stock, 0)


def stock_theorique(mouvements: Iterable[tuple[TypeMouvement, int]]) -> int:
    """Le stock tel que le registre le raconte : entrées − sorties."""
    total = 0
    for type_mouvement, quantite in mouvements:
        if quantite <= 0:
            raise ValueError("La quantité d'un mouvement est toujours positive")
        if type_mouvement == "entree":
            total += quantite
        elif type_mouvement == "sortie":
            total -= quantite
        else:
            raise ValueError(f"Type de mouvement inconnu : {type_mouvement!r}")
    return total


def appliquer(stock: int, type_mouvement: TypeMouvement, quantite: int) -> int:
    """Le stock après un mouvement. Une sortie ne peut pas emporter plus que le stock."""
    if quantite <= 0:
        raise ValueError("La quantité d'un mouvement est toujours positive")
    nouveau = stock + quantite if type_mouvement == "entree" else stock - quantite
    if nouveau < 0:
        raise ValueError(f"Stock insuffisant : demandé {quantite}, disponible {stock}")
    return nouveau


@dataclass(frozen=True)
class EtatProduit:
    produit_id: int
    reference: str
    stock_actuel: int
    seuil_alerte: int

    @property
    def niveau(self) -> Niveau:
        return niveau(self.stock_actuel, self.seuil_alerte)


def trier_par_urgence(produits: Iterable[EtatProduit]) -> list[EtatProduit]:
    """Ruptures d'abord, puis le plus loin sous son seuil (proportionnellement), puis la référence."""
    def cle(p: EtatProduit):
        taux = p.stock_actuel / p.seuil_alerte if p.seuil_alerte else 0
        return (ORDRE_URGENCE[p.niveau], taux, p.reference)
    return sorted(produits, key=cle)
