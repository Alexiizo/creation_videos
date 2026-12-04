#!/usr/bin/env python3
"""Trouver des idées de vidéos : Claude (Claude Code en ligne de commande, sur le forfait d'Alexis) regarde ce qui a déjà
été fait, ce qui a marché, ce qu'Alexis a gardé ou écarté, le calendrier (Avent, Noël, Carême, Pâques, rentrée…) et ce
dont les gens parlent en ce moment (recherche web) ; il propose des idées de dosages différents (formats.md § 3). Chaque
référence biblique est ensuite VÉRIFIÉE dans la Segond 1910 : une idée dont le passage n'existe pas est écartée.

    python vf.py idees [--theme "un commentaire reçu, une envie…"] [--nombre 6] [--sans-web]

Les propositions vont dans videos/propositions.json (l'atelier les montre : garder, écarter, en faire une vidéo)."""
import argparse
import datetime as dt
import json
import os
import re
import secrets
import sys
import time

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import analyse as AN  # noqa: E402
from noyau import bible as BIB  # noqa: E402
from noyau import claude as CL  # noqa: E402
from noyau import lire_json, remplacer  # noqa: E402

DOSAGES = ("recit", "vie", "question")
LOTS_MAX, ECARTEES_MAX = 5, 200                 # lots de propositions gardés ; idées écartées dont Claude se souvient
HORIZON = 70                                    # jours de calendrier regardés devant
DUREE_MAX = 900                                 # s : au-delà, on abandonne la recherche
CHAMPS = {"titre": 90, "situation": 600, "passage": 60, "cle": 40, "premiere_phrase": 200, "bascule": 300, "pourquoi": 400, "source": 300}


# ---------------------------------------------------------------------- le fichier des propositions
def fichier(videos):
    return os.path.join(videos, "propositions.json")


def lire(videos):
    f = fichier(videos)
    d = lire_json(f) if os.path.exists(f) else {}
    return {"lots": d.get("lots") or [], "ecartees": d.get("ecartees") or []}


def ecrire(videos, d):
    f = fichier(videos)
    os.makedirs(videos, exist_ok=True)
    with open(f + ".tmp", "w", encoding="utf-8", newline="\n") as s:
        json.dump({"lots": d["lots"][:LOTS_MAX], "ecartees": d["ecartees"][-ECARTEES_MAX:]}, s, ensure_ascii=False, indent=1)
    remplacer(f + ".tmp", f)


def retirer(videos, ident, ecarter=False):
    """Une proposition sort de la liste : gardée (l'atelier la met au carnet) ou écartée (Claude ne la reproposera pas)."""
    d = lire(videos)
    for lot in d["lots"]:
        for x in lot["idees"]:
            if x["id"] == ident:
                lot["idees"].remove(x)
                if ecarter:
                    d["ecartees"].append(f"{x['titre']} — {x['situation'][:120]}")
                d["lots"] = [l for l in d["lots"] if l["idees"]]
                ecrire(videos, d)
                return x
    return None


# ---------------------------------------------------------------------- le calendrier
def paques(an):
    """Le dimanche de Pâques (calcul de Meeus / Jones / Butcher, calendrier grégorien)."""
    a, b, c = an % 19, an // 100, an % 100
    d, e, f = b // 4, b % 4, (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l_ = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l_) // 451
    mois, jour = divmod(h + l_ - 7 * m + 114, 31)
    return dt.date(an, mois, jour + 1)


def dimanche_avant(jour):
    """Le dernier dimanche strictement avant ce jour."""
    return jour - dt.timedelta(days=(jour.weekday() + 1) % 7 or 7)


def moments(an):
    p, noel = paques(an), dt.date(an, 12, 25)
    meres = dimanche_avant(dt.date(an, 6, 1))                     # dernier dimanche de mai…
    if meres == p + dt.timedelta(days=49):                         # … sauf le jour de la Pentecôte : alors le 1er dimanche de juin
        meres += dt.timedelta(days=7)
    juin1 = dt.date(an, 6, 1)
    peres = juin1 + dt.timedelta(days=(6 - juin1.weekday()) % 7 + 14)
    epiphanie = dt.date(an, 1, 2) + dt.timedelta(days=(6 - dt.date(an, 1, 2).weekday()) % 7)
    return [(dt.date(an, 1, 1), "Nouvel an (bonnes résolutions, recommencer)"), (epiphanie, "Épiphanie (les mages : chercher)"),
            (dt.date(an, 2, 14), "Saint-Valentin (amour, solitude)"), (p - dt.timedelta(days=46), "Mercredi des Cendres : début du Carême"),
            (p - dt.timedelta(days=7), "Rameaux"), (p - dt.timedelta(days=2), "Vendredi saint (la croix)"), (p, "Pâques (la résurrection)"),
            (p + dt.timedelta(days=39), "Ascension"), (p + dt.timedelta(days=49), "Pentecôte (l'Esprit saint)"), (meres, "Fête des mères"),
            (dt.date(an, 6, 15), "Épreuves du bac (stress, avenir)"), (peres, "Fête des pères"), (dt.date(an, 9, 1), "Rentrée (recommencer, peur, solitude)"),
            (dt.date(an, 11, 1), "Toussaint, et le 2 : le jour des défunts (le deuil)"), (dimanche_avant(noel) - dt.timedelta(days=21), "Premier dimanche de l'Avent (attendre)"),
            (noel, "Noël (Dieu vient ; et pour beaucoup, la solitude des fêtes)")]


def calendrier(aujourdhui, horizon=HORIZON):
    fin = aujourdhui + dt.timedelta(days=horizon)
    tous = moments(aujourdhui.year) + moments(aujourdhui.year + 1)
    return [(j, quoi) for j, quoi in sorted(tous) if aujourdhui <= j <= fin]


# ---------------------------------------------------------------------- ce qui a déjà été fait
def deja_fait(videos):
    """Les vidéos (titre, dosage, passage, situation, chiffres) : les publiées d'abord ; les brouillons de la corbeille à part."""
    faites, corbeille = [], []
    for base, liste in ((videos, faites), (os.path.join(videos, ".corbeille"), corbeille)):
        if not os.path.isdir(base):
            continue
        for nom in sorted(os.listdir(base)):
            f = os.path.join(base, nom, "video.json")
            if not os.path.exists(f):
                continue
            try:
                film = lire_json(f)
            except ValueError:
                continue
            p, lv = AN.lire(os.path.join(base, nom), film), film.get("livrables") or {}
            b = AN.bilan(p)
            chiffres = {"date": p["date"], "vues": b["vues"], "jusqu_au_bout": b["jusqu_au_bout"], "vies_touchees": b["vies"], "lecon": p.get("lecon")}
            liste.append({"titre": film.get("titre") or nom, "dosage": film.get("dosage", "recit"), "passage": film.get("passage", ""),
                          "situation": lv.get("situation", ""), "publication": {k: v for k, v in chiffres.items() if v} if p["date"] else {}})
    return faites, corbeille


def carnet(videos):
    f = os.path.join(videos, "idees.json")
    return lire_json(f) if os.path.exists(f) else []


# ---------------------------------------------------------------------- la demande à Claude
CONSIGNE = """Tu travailles pour la chaîne TikTok d'Alexis, dont le SEUL but est de faire connaître Dieu (skill videos-foi :
lis references/mission.md et references/formats.md § 3 si tu as besoin de la méthode). Public : des gens qui ne connaissent pas
Jésus ou s'en sont éloignés, en France. Format : vidéo animée de 60 à 100 s ; on raconte, on explique simplement, on montre
comment l'appliquer aujourd'hui ; une porte ouverte simple à la fin. Jamais d'appât, de peur, d'argent ; Jésus toujours digne ;
Dieu le Père jamais représenté ; aucune parole de Jésus inventée ; la Bible est la Louis Segond 1910.

Propose {nombre} idées de vidéos, {repartition}.
Pour chacune : une VRAIE situation d'aujourd'hui (précise, concrète, qui fait dire « c'est moi » : un lieu, un moment, un
détail vrai — pas une généralité), le passage biblique qui y répond (une référence exacte et courte, Segond 1910), le verset
clé (UNE référence, celle de la phrase qui fait basculer), la première phrase de la vidéo (celle qui arrête le pouce, sans
appât), et pourquoi cette idée maintenant (le calendrier, ce dont les gens parlent, ce qui a marché).
{web}
Varie vraiment : pas deux fois la même situation ni le même passage, et rien de ce qui est déjà fait, gardé ou écarté
ci-dessous.

AUJOURD'HUI : {aujourdhui}
CALENDRIER DES {horizon} PROCHAINS JOURS :
{calendrier}
VIDÉOS DÉJÀ FAITES (les chiffres disent ce qui a marché) :
{faites}
BROUILLONS MIS DE CÔTÉ (jamais publiés) :
{corbeille}
IDÉES QU'ALEXIS A DÉJÀ GARDÉES (ne pas les reproposer) :
{carnet}
IDÉES QU'IL A ÉCARTÉES (ne plus rien proposer d'approchant) :
{ecartees}
{theme}
Réponds UNIQUEMENT par un tableau JSON (sans texte autour), chaque élément de la forme :
{{"titre": "Quand …", "dosage": "recit|vie|question", "situation": "…", "passage": "Livre ch:v-v", "cle": "Livre ch:v",
"premiere_phrase": "…", "bascule": "ce qui fait basculer, en une phrase", "pourquoi": "…", "source": "adresse web si tu t'appuies sur une recherche, sinon vide"}}"""

WEB = """Avant de proposer, fais 2 à 4 recherches web générales, en français, sur ce qui préoccupe les gens en ce moment (questions
sur Dieu, la foi, le sens, les épreuves de la vie, l'actualité qui touche les cœurs). Requêtes générales seulement : jamais de
nom, de compte ni d'information personnelle sur Alexis. Cite la source d'une idée qui en vient."""


def liste(l, vide="(aucune)"):
    return "\n".join(f"- {x}" for x in l) if l else vide


def consigne(videos, aujourdhui, nombre, theme, web):
    faites, corbeille = deja_fait(videos)
    d = lire(videos)
    par = max(1, nombre // 3)
    repartition = f"{par} « récit » (une histoire de la Bible racontée), {par} « vie » (une personne d'aujourd'hui suivie de près) et {nombre - 2 * par} « question » (une vraie question qu'on se pose)"
    return CONSIGNE.format(
        nombre=nombre, repartition=repartition, web=WEB if web else "", aujourdhui=aujourdhui.strftime("%d/%m/%Y"), horizon=HORIZON,
        calendrier=liste([f"{j.strftime('%d/%m/%Y')} : {quoi}" for j, quoi in calendrier(aujourdhui)]),
        faites=liste([f"« {v['titre']} » ({v['dosage']}, {v['passage'] or 'passage ?'}){' — ' + v['situation'] if v['situation'] else ''}{' — ' + json.dumps(v['publication'], ensure_ascii=False) if v['publication'] else ' — pas encore publiée'}" for v in faites]),
        corbeille=liste([f"« {v['titre']} » ({v['dosage']}, {v['passage'] or '?'})" for v in corbeille]),
        carnet=liste([f"{x.get('texte', '')} ({x.get('dosage', '')}{', ' + x['passage'] if x.get('passage') else ''})" for x in carnet(videos)]),
        ecartees=liste(d["ecartees"][-60:]),
        theme=f"CE QUI INSPIRE ALEXIS AUJOURD'HUI (pars de là pour au moins la moitié des idées) :\n{theme}\n" if theme else "")


def demander(texte, racine, web=True):
    """Claude Code en ligne de commande, dans le projet (il y trouve le skill) ; il ne peut que lire et chercher sur le web."""
    try:
        return CL.repondre(texte, racine, ["Read", "Grep", "Glob"] + (["WebSearch", "WebFetch"] if web else []), delai=DUREE_MAX)
    except RuntimeError as e:
        raise SystemExit(str(e)) from e


# ---------------------------------------------------------------------- lire et vérifier ce qu'il propose
def extraire(texte):
    try:
        brut = CL.extraire_json(texte, list)
    except ValueError as e:
        raise SystemExit(f"Je n'ai pas trouvé de liste d'idées dans la réponse ({e})") from e
    return [x for x in brut if isinstance(x, dict)]


def verifier(idees):
    """Chaque passage et chaque verset clé existent dans la Segond 1910 ; on joint le texte exact du verset clé."""
    bonnes, rejetees = [], []
    for x in idees:
        x = {k: str(x.get(k) or "").strip()[:n] for k, n in CHAMPS.items()} | {"dosage": x.get("dosage") if x.get("dosage") in DOSAGES else "recit"}
        if not x["titre"] or not x["situation"]:
            continue
        try:
            BIB.texte(x["passage"])
            x["passage"] = BIB.joli(x["passage"])
        except BIB.RefInvalide:
            rejetees.append(f"{x['titre']} (passage introuvable : {x['passage']})")
            continue
        try:
            x["cle_texte"], x["cle"] = BIB.texte(x["cle"]), BIB.joli(x["cle"])
        except BIB.RefInvalide:
            x["cle_texte"], x["cle"] = "", ""
        if not re.match(r"^https?://", x["source"]):
            x["source"] = ""
        x["id"] = secrets.token_hex(4)
        bonnes.append(x)
    return bonnes, rejetees


def principal():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--racine", required=True)
    ap.add_argument("--theme", default="")
    ap.add_argument("--nombre", type=int, default=6)
    ap.add_argument("--sans-web", action="store_true")
    a = ap.parse_args()
    videos = os.path.join(a.racine, "videos")
    aujourdhui = dt.date.today()
    print("Je regarde ce qui a déjà été fait, ce que tu as gardé et écarté, et le calendrier…", flush=True)
    texte = consigne(videos, aujourdhui, max(3, min(a.nombre, 12)), a.theme.strip()[:1000], not a.sans_web)
    print("Je demande à Claude" + ("" if a.sans_web else ", qui cherche aussi ce dont les gens parlent en ce moment") + " (2 à 4 minutes)…", flush=True)
    t0 = time.time()
    reponse = demander(texte, a.racine, web=not a.sans_web)
    print(f"Réponse en {int(time.time() - t0)} s. Je vérifie chaque référence dans la Bible…", flush=True)
    idees, rejetees = verifier(extraire(reponse))
    for r in rejetees:
        print(f"!! idée écartée : {r}", flush=True)
    if not idees:
        raise SystemExit("Aucune idée n'a passé la vérification : relance la recherche.")
    d = lire(videos)
    d["lots"].insert(0, {"quand": time.time(), "theme": a.theme.strip()[:1000], "idees": idees})
    ecrire(videos, d)
    print(f"{len(idees)} idée(s) prête(s) :", flush=True)
    for x in idees:
        print(f"  · {x['titre']} ({x['dosage']}, {x['passage']})", flush=True)


if __name__ == "__main__":
    principal()
