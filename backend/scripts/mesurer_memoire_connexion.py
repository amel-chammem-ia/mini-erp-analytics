"""Épisode 18 : mesurer la mémoire prise par N connexions simultanées.

Chaque connexion vérifie un mot de passe avec scrypt, et chaque calcul réserve 128 Mio.
Le script lance N vérifications en même temps, avec les vrais paramètres, et affiche le pic
de mémoire du processus.

    docker compose exec api python scripts/mesurer_memoire_connexion.py 16
    docker compose exec api python scripts/mesurer_memoire_connexion.py 16 --sans-porte

--sans-porte : la porte laisse passer les N calculs à la fois, comme avant l'épisode 18.
Attention : sans porte, comptez 128 Mio par connexion.
"""
import argparse
import resource
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import securite  # noqa: E402 (après le chemin ci-dessus)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("connexions", type=int, help="nombre de connexions simultanées")
    parser.add_argument("--sans-porte", action="store_true", help="comme avant l'épisode 18")
    args = parser.parse_args()

    empreinte = securite.hacher_mot_de_passe("Mot-de-passe-de-mesure-2026")
    if args.sans_porte:
        securite._porte = threading.BoundedSemaphore(args.connexions)
    porte = args.connexions if args.sans_porte else securite.HACHAGES_SIMULTANES

    debut = time.perf_counter()
    fils = [threading.Thread(target=securite.verifier_mot_de_passe, args=("essai", empreinte))
            for _ in range(args.connexions)]
    for fil in fils:
        fil.start()
    for fil in fils:
        fil.join()
    duree = time.perf_counter() - debut

    pic_mio = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024  # Linux : en kilo-octets
    print(f"{args.connexions} connexions simultanées, {porte} calculs à la fois : "
          f"pic mémoire {pic_mio:.0f} Mio, durée {duree:.1f} s")


if __name__ == "__main__":
    main()
