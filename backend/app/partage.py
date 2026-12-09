"""Les liens de partage des analyses (épisode 17).

Les règles (voir docs/partage.md) :

1. Un lien ne se devine pas. Le jeton est tiré au hasard : 32 octets, soit 256 bits
   (secrets.token_urlsafe(32), 43 caractères). Jamais un numéro qui se suit : avec
   /partage/12, il suffit d'essayer 13 pour lire le partage de quelqu'un d'autre.
2. La base ne garde que l'empreinte SHA-256 du jeton. Une copie de la table ne donne aucun
   lien valable ; le jeton n'est montré qu'une fois, à la création.
3. Un partage est une photo. Il fige deux dates absolues, jamais « les 90 derniers jours »,
   et les chiffres calculés au moment du partage. Une semaine plus tard, le destinataire voit
   exactement ce que l'auteur a vu, et il ne peut pas changer la période.
4. Un lien expire (de 1 à 30 jours, 7 par défaut) et peut être révoqué à tout moment.
5. Le jeton voyage dans l'ancre de l'adresse (#/partage/…), que le navigateur n'envoie jamais
   au serveur web, puis dans un en-tête de l'API (X-Jeton-Partage), jamais dans une adresse :
   il n'apparaît pas dans les journaux.

Ce module ne dépend ni de FastAPI ni de la base : il se teste seul.
"""
import hashlib
import json
import re
import secrets
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

TAILLE_JETON = 32  # octets : 256 bits de hasard
MOTIF_JETON = re.compile(r"^[A-Za-z0-9_-]{43}$")
DUREE_PAR_DEFAUT = 7
DUREE_MIN, DUREE_MAX = 1, 30
ENTETE_JETON = "X-Jeton-Partage"


def nouveau_jeton() -> str:
    """Un jeton imprévisible (module secrets, pas random) : 43 caractères sûrs dans une adresse."""
    return secrets.token_urlsafe(TAILLE_JETON)


def jeton_bien_forme(jeton: object) -> bool:
    """Refuse tout de suite ce qui ne peut pas être un jeton : « 12 », un texte trop court, des espaces."""
    return isinstance(jeton, str) and MOTIF_JETON.fullmatch(jeton) is not None


def empreinte(jeton: str) -> str:
    """L'empreinte SHA-256 enregistrée en base, à la place du jeton.

    Le jeton contient déjà 256 bits de hasard : un hachage rapide suffit (pas besoin de sel ni de
    scrypt comme pour un mot de passe, que l'on pourrait deviner).
    """
    return hashlib.sha256(jeton.encode("ascii")).hexdigest()


def verifier_periode(debut: date, fin: date, aujourdhui: date) -> None:
    """Une photo porte sur des jours connus : dans l'ordre, et pas dans l'avenir."""
    if debut > fin:
        raise ValueError("La période est à l'envers : le début est après la fin")
    if fin > aujourdhui:
        raise ValueError("Un partage ne peut pas porter sur des jours à venir")


def expiration(cree_le: datetime, duree_jours: int) -> datetime:
    """La date d'expiration d'un lien créé à cree_le (UTC)."""
    if not DUREE_MIN <= duree_jours <= DUREE_MAX:
        raise ValueError(f"Un lien dure de {DUREE_MIN} à {DUREE_MAX} jours")
    return cree_le + timedelta(days=duree_jours)


def _utc(moment: datetime) -> datetime:
    return moment.replace(tzinfo=UTC) if moment.tzinfo is None else moment.astimezone(UTC)


def etat(expire_le: datetime, revoque_le: datetime | None, maintenant: datetime) -> str:
    """'valide', 'revoque' ou 'expire'. Les dates lues en base sont en UTC, sans fuseau."""
    if revoque_le is not None:
        return "revoque"
    if _utc(maintenant) >= _utc(expire_le):
        return "expire"
    return "valide"


def _vers_json(valeur):
    if isinstance(valeur, Decimal):
        return str(valeur)  # "7174.00" : le texte exact, jamais un nombre à virgule flottante
    if isinstance(valeur, (date, datetime)):
        return valeur.isoformat()
    raise TypeError(f"Valeur non enregistrable : {valeur!r}")


def photo(tableau: dict) -> str:
    """Les chiffres du tableau de bord, figés en texte JSON pour la base.

    Les montants restent des textes exacts : 7174.00 ne devient jamais 7174.0 ni 7173.999….
    """
    return json.dumps(tableau, default=_vers_json, ensure_ascii=False, sort_keys=True)


def lire_photo(texte: str) -> dict:
    return json.loads(texte)
