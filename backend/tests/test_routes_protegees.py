"""Épisode 18 : chaque route de l'API exige une connexion, sauf une liste écrite noir sur blanc.

Le test lit le code source avec le module ast : il tourne sans FastAPI et sans base de données.
Une route est protégée si l'une de ces trois conditions est vraie :
- un droit est exigé sur la route ou sur son routeur : dependencies=[autoriser("…")] ;
- un paramètre demande un droit : Annotated[Utilisateur, autoriser("…")], ou un alias de ce type ;
- un paramètre demande l'utilisateur connecté : UtilisateurCourant.

Ajouter une route publique, c'est une décision : elle passe par la liste PUBLIQUES, et se relit.
"""
import ast
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1] / "app"
METHODES = {"get", "post", "put", "patch", "delete"}

# Les seules routes ouvertes sans connexion.
PUBLIQUES = {
    ("GET", "/api/health"),                # la santé de l'API, sans aucune donnée
    ("POST", "/api/auth/connexion"),       # on ne peut pas exiger d'être connecté pour se connecter
    ("GET", "/api/partages/tableau"),      # protégée par le jeton du lien de partage (épisode 17)
    ("GET", "/api/partages/rapport.pdf"),  # idem
}


def _est_autoriser(noeud: ast.AST) -> bool:
    """Le nœud contient-il un appel autoriser("…") ?"""
    return any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "autoriser"
               for n in ast.walk(noeud))


def _cite(noeud: ast.AST, noms: set[str]) -> bool:
    return any(isinstance(n, ast.Name) and n.id in noms for n in ast.walk(noeud))


def _mot_cle(appel: ast.Call, nom: str) -> ast.AST | None:
    return next((k.value for k in appel.keywords if k.arg == nom), None)


def routes(source: str) -> list[tuple[str, str, bool]]:
    """Les routes d'un module : (méthode, chemin complet, protégée ?)."""
    arbre = ast.parse(source)
    prefixes: dict[str, str] = {"app": ""}
    routeurs_proteges: set[str] = set()
    gardes = {"UtilisateurCourant"}  # noms de types qui exigent une connexion

    for noeud in arbre.body:
        if not (isinstance(noeud, ast.Assign) and len(noeud.targets) == 1
                and isinstance(noeud.targets[0], ast.Name)):
            continue
        nom = noeud.targets[0].id
        valeur = noeud.value
        if isinstance(valeur, ast.Call) and isinstance(valeur.func, ast.Name) and valeur.func.id == "APIRouter":
            prefixe = _mot_cle(valeur, "prefix")
            prefixes[nom] = prefixe.value if isinstance(prefixe, ast.Constant) else ""
            dependances = _mot_cle(valeur, "dependencies")
            if dependances is not None and _est_autoriser(dependances):
                routeurs_proteges.add(nom)
        elif _est_autoriser(valeur):  # Administrateur = Annotated[Utilisateur, autoriser("…")]
            gardes.add(nom)

    trouvees = []
    for noeud in ast.walk(arbre):
        if not isinstance(noeud, ast.FunctionDef | ast.AsyncFunctionDef):
            continue
        for decorateur in noeud.decorator_list:
            if not (isinstance(decorateur, ast.Call) and isinstance(decorateur.func, ast.Attribute)
                    and isinstance(decorateur.func.value, ast.Name)
                    and decorateur.func.value.id in prefixes and decorateur.func.attr in METHODES):
                continue
            routeur = decorateur.func.value.id
            chemin = decorateur.args[0].value if decorateur.args else ""
            dependances = _mot_cle(decorateur, "dependencies")
            arguments = noeud.args.args + noeud.args.kwonlyargs
            protegee = (
                routeur in routeurs_proteges
                or (dependances is not None and _est_autoriser(dependances))
                or any(a.annotation is not None
                       and (_est_autoriser(a.annotation) or _cite(a.annotation, gardes)) for a in arguments)
            )
            trouvees.append((decorateur.func.attr.upper(), prefixes[routeur] + chemin, protegee))
    return trouvees


def toutes_les_routes() -> list[tuple[str, str, bool]]:
    fichiers = [APP / "main.py", *sorted((APP / "routers").glob("*.py"))]
    return [route for fichier in fichiers for route in routes(fichier.read_text(encoding="utf-8"))]


def test_le_test_trouve_toutes_les_routes():
    # Sans ce garde-fou, un analyseur qui ne trouve rien laisserait passer le test suivant.
    assert len(toutes_les_routes()) >= 38


def test_seules_les_routes_publiques_sont_ouvertes():
    ouvertes = {(methode, chemin) for methode, chemin, protegee in toutes_les_routes() if not protegee}
    assert ouvertes == PUBLIQUES


# Le détecteur lui-même : il doit voir une route oubliée -------------------------------
EXEMPLE = '''
router = APIRouter(prefix="/api/exemple")
Gerant = Annotated[Utilisateur, autoriser("clients:ecrire")]

@router.get("", dependencies=[autoriser("clients:lire")])
def lister(session: SessionDep): ...

@router.post("")
def creer(donnees: Creation, session: SessionDep, gerant: Gerant): ...

@router.get("/moi")
def moi(utilisateur: UtilisateurCourant): ...

@router.delete("/{id}")
def supprimer(id: int, session: SessionDep): ...
'''


@pytest.mark.parametrize(("methode", "chemin", "attendu"), [
    ("GET", "/api/exemple", True),
    ("POST", "/api/exemple", True),
    ("GET", "/api/exemple/moi", True),
    ("DELETE", "/api/exemple/{id}", False),  # le garde a été oublié : le détecteur le voit
])
def test_le_detecteur_voit_une_route_sans_garde(methode, chemin, attendu):
    assert (methode, chemin, attendu) in routes(EXEMPLE)
