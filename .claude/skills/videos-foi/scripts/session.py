#!/usr/bin/env python3
"""Ce qu'Alexis fait dans l'atelier, pour Claude :

    python vf.py session            ce qu'il a ouvert, regarde, écrit ; ses derniers gestes ; la dernière commande
    python vf.py session --court    la même chose en quelques lignes (le hook de Claude Code, à chaque message)
    python vf.py vue                l'image exacte qu'il regarde → videos/.atelier/vue.png (à regarder avec Read)
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from noyau import session as SE  # noqa: E402


class PasDImage(Exception):
    pass


REPERE_RAYON, REPERE_TRAIT = 46, 9               # px (image 1080 × 1920) : le cercle d'or autour du point montré


def image_instant(videos, nom, t, charte, sortie, point=None):
    """Rend un instant de la vidéo (telle qu'enregistrée, avec ses voix) en une image ; un point montré y est entouré d'or.
    Renvoie (instant, numéro du plan)."""
    f = os.path.join(videos, nom, "video.json")
    if not os.path.exists(f):
        raise PasDImage(f"La vidéo {nom} n'existe plus.")
    from direct import FilmDirect
    film = FilmDirect(f, charte).resolu()
    if film.get("erreur"):
        raise PasDImage(f"La vidéo ne se lit pas : {film['erreur']}")
    total = film.get("_total") or 0
    t = min(max(0.0, float(t if isinstance(t, (int, float)) else 0)), max(0.0, total - .05))
    with tempfile.TemporaryDirectory(prefix="vue_") as d:
        resolu = os.path.join(d, "film.json")
        with open(resolu, "w", encoding="utf-8") as s:
            json.dump(film, s, ensure_ascii=False)
        r = subprocess.run(["node", os.path.join(ICI, "film", "rendu.js"), resolu, d, "--instants", f"{t:.2f}", "--sans-controle"],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        image = os.path.join(d, f"t_{t:06.2f}.png")
        if r.returncode or not os.path.exists(image):
            raise PasDImage("L'image n'a pas pu être rendue : " + (r.stdout + r.stderr).strip()[-400:])
        os.makedirs(os.path.dirname(sortie), exist_ok=True)
        if point:
            entourer(image, point)
        shutil.copyfile(image, sortie)
    plan = next((i for i, p in enumerate(film["plans"], 1) if p["debut"] <= t < p["debut"] + p["duree"]), None)
    return t, plan


def entourer(image, point):
    """Un anneau d'or cerné de nuit (visible sur un ciel clair comme sur la nuit) autour du point montré."""
    from PIL import Image, ImageDraw
    x, y = point
    im = Image.open(image).convert("RGB")
    d = ImageDraw.Draw(im)
    for r, couleur, trait in ((REPERE_RAYON + 5, (21, 28, 56), REPERE_TRAIT + 6), (REPERE_RAYON, (255, 211, 107), REPERE_TRAIT)):
        d.ellipse([x - r, y - r, x + r, y + r], outline=couleur, width=trait)
    im.save(image)


def vue(videos, charte):
    """Rend l'instant que regarde Alexis en une image (videos/.atelier/vue.png)."""
    session, _, _ = SE.lire(videos)
    if not session or not session.get("video"):
        sys.exit("L'atelier n'a pas de vidéo ouverte : rien à montrer.")
    nom, sortie = session["video"], os.path.join(videos, SE.DOSSIER, "vue.png")
    try:
        t, plan = image_instant(videos, nom, (session.get("vue") or {}).get("t"), charte, sortie)
    except PasDImage as e:
        sys.exit(str(e))
    print(f"Vue d'Alexis : {nom}, plan {plan}, à {t:.1f} s → {sortie}")
    return sortie


def principal():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--racine", required=True)
    ap.add_argument("--bible")
    ap.add_argument("--court", action="store_true")
    ap.add_argument("--vue", action="store_true")
    a = ap.parse_args()
    videos = os.path.join(a.racine, "videos")
    if a.vue:
        vue(videos, a.bible)
        return
    try:
        texte = SE.resume(videos, court=a.court)
    except (OSError, ValueError, KeyError, TypeError) as e:
        if a.court:                              # (le hook ne doit jamais gêner un message)
            return
        raise SystemExit(f"Session illisible : {e}") from e
    if texte:
        print(texte)


if __name__ == "__main__":
    principal()
