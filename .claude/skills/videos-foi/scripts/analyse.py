#!/usr/bin/env python3
"""Ce qu'ont fait les vidéos publiées, et ce qu'on en retient.

Les chiffres d'une vidéo (TikTok, Instagram) et les vies touchées sont dans videos/<nom>/publication.json — à part de
video.json : les noter ne rend jamais le MP4 « à refaire » et ne gêne jamais Claude pendant qu'il retouche la vidéo.

    python vf.py analyser [--video v01]      Claude relit les vidéos publiées (leur texte, leurs chiffres) → videos/analyses.json

La mesure de la chaîne : les vies touchées d'abord, l'attention ensuite ; jamais les abonnés ni les vues seules
(references/audit.md § 2)."""
import argparse
import datetime as dt
import json
import os
import re
import secrets
import sys
import threading
import time

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from noyau import Refus, lire_json, remplacer  # noqa: E402
from noyau import claude as CL  # noqa: E402

FICHIER, ANALYSES = "publication.json", "analyses.json"
PLATEFORMES = {"tiktok": "TikTok", "instagram": "Instagram"}
CHIFFRES = {"vues": "Vues", "jaime": "J'aime", "commentaires": "Commentaires", "partages": "Partages", "enregistrements": "Enregistrements",
            "duree_moyenne": "Durée moyenne (s)", "jusqu_au_bout": "Jusqu'au bout (%)", "decroche": "On décroche à (s)"}
INTERACTIONS = ("jaime", "commentaires", "partages", "enregistrements")
DECIMAUX, POURCENT = {"duree_moyenne", "jusqu_au_bout", "decroche"}, {"jusqu_au_bout"}
VIES = {"foi": "Commentaires de foi", "prieres": "Demandes de prière", "messages": "Messages reçus"}
TEXTES = {"lecon": 2000, "paroles": 6000}           # ce qu'Alexis en retient ; ce que disent les gens (commentaires collés)
NOMBRE_MAX, LIEN_MAX = 10 ** 10, 500
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ANALYSES_MAX, LISTE_MAX, PHRASE_MAX, RESUME_MAX = 30, 4, 600, 1200     # analyses gardées ; éléments par liste ; caractères
DUREE_MAX, DUREE_CAPTURE = 900, 240                  # s : l'analyse ; la lecture d'une capture
CAPTURE_MAX = 15 * 1024 * 1024                       # octets
IMAGES = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}
TEXTE_VIDEO_MAX = 3000                               # caractères du texte d'une vidéo donnés à Claude
_verrou = threading.Lock()


# ---------------------------------------------------------------------- lire une valeur (stricte : ce qu'on écrit ; douce : ce qu'on lit)
def _nombre(cle, v):
    """Un chiffre propre, ou ValueError. None / "" : pas de chiffre."""
    if v is None or v == "":
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or v < 0 or v > NOMBRE_MAX or (cle in POURCENT and v > 100):
        raise ValueError(f"{CHIFFRES.get(cle) or VIES.get(cle) or cle} : un nombre positif" + (" (100 au plus)" if cle in POURCENT else ""))
    return round(float(v), 1) if cle in DECIMAUX else int(round(v))


def _doux(cle, v):
    try:
        return _nombre(cle, v)
    except ValueError:
        return None


def _date(v):
    if not v:
        return None
    try:
        if DATE.match(str(v)):
            return dt.date.fromisoformat(str(v)).isoformat()
    except ValueError:
        pass
    raise ValueError("date : jour invalide (AAAA-MM-JJ)")


def _lien(v):
    v = str(v or "").strip()[:LIEN_MAX]
    if v and not re.match(r"^https://", v):
        raise ValueError("lien : une adresse qui commence par https://")
    return v or None


def _sans_erreur(f, v):
    try:
        return f(v)
    except ValueError:
        return None


# ---------------------------------------------------------------------- la publication d'une vidéo
def normaliser(brut):
    """Une publication telle qu'on la montre : ce qui ne se lit pas est laissé de côté, jamais une erreur. L'ancienne forme
    (dans video.json, avant le 30/11 : tout était à plat, et c'était TikTok) se lit aussi."""
    b = brut if isinstance(brut, dict) else {}
    plats = b.get("plateformes") if isinstance(b.get("plateformes"), dict) else {}
    if not plats and any(k in b for k in (*CHIFFRES, "lien")):
        plats = {"tiktok": b}
    out = {"date": _sans_erreur(_date, b.get("date")), "plateformes": {}, "vies": {}}
    for p in PLATEFORMES:
        x = plats.get(p) if isinstance(plats.get(p), dict) else {}
        c = {k: v for k in CHIFFRES if (v := _doux(k, x.get(k))) is not None}
        for cle, f in (("lien", _lien), ("date", _date)):
            if (v := _sans_erreur(f, x.get(cle))) is not None:
                c[cle] = v
        if isinstance(x.get("maj"), (int, float)) and c:
            c["maj"] = x["maj"]
        if c:
            out["plateformes"][p] = c
    vies = b.get("vies") if isinstance(b.get("vies"), dict) else {}
    out["vies"] = {k: v for k in VIES if (v := _doux(k, vies.get(k))) is not None}
    for k, n in TEXTES.items():
        if str(b.get(k) or "").strip():
            out[k] = str(b[k]).strip()[:n]
    return out


def lire(dossier, film=None):
    f = os.path.join(dossier, FICHIER)
    if os.path.exists(f):
        try:
            return normaliser(lire_json(f))
        except ValueError:
            return normaliser({})
    if film is None:
        film = lire_json(os.path.join(dossier, "video.json"))
    return normaliser(film.get("publication"))


def _ecrire_json(f, d):
    with open(f + ".tmp", "w", encoding="utf-8", newline="\n") as s:
        json.dump(d, s, ensure_ascii=False, indent=1)
    remplacer(f + ".tmp", f)


def _poser(d, k, v):
    """None efface la valeur."""
    if v is None:
        d.pop(k, None)
    else:
        d[k] = v


def modifier(dossier, corps):
    """Ce qu'Alexis vient de noter : {date, lecon, paroles, vies: {…}, plateforme, chiffres: {…}, lien, date_plateforme}.
    null efface. Des chiffres notés sans date de publication : elle est publiée, aujourd'hui (modifiable)."""
    if not isinstance(corps, dict):
        raise Refus(400, "demande illisible")
    try:
        with _verrou:
            p = lire(dossier)
            if "date" in corps:
                p["date"] = _date(corps["date"])
            for k, n in TEXTES.items():
                if k in corps:
                    v = str(corps[k] or "").strip()[:n]
                    _poser(p, k, v or None)
            for k, v in (corps.get("vies") or {}).items():
                if k in VIES:
                    _poser(p["vies"], k, _nombre(k, v))
            plat = corps.get("plateforme")
            if plat is not None:
                if plat not in PLATEFORMES:
                    raise ValueError("plateforme inconnue")
                x = p["plateformes"].setdefault(plat, {})
                for k, v in (corps.get("chiffres") or {}).items():
                    if k in CHIFFRES:
                        _poser(x, k, _nombre(k, v))
                for cle, f, src in (("lien", _lien, "lien"), ("date", _date, "date_plateforme")):
                    if src in corps:
                        _poser(x, cle, f(corps[src]))
                if any(k in x for k in CHIFFRES):
                    x["maj"] = time.time()
                    p["date"] = p["date"] or x.get("date") or dt.date.today().isoformat()
                if not any(k in x for k in (*CHIFFRES, "lien", "date")):
                    p["plateformes"].pop(plat)
            _ecrire_json(os.path.join(dossier, FICHIER), p)
            return normaliser(p)
    except ValueError as e:
        raise Refus(400, str(e)) from e


def bilan(p, aujourdhui=None):
    """Les totaux d'une vidéo, toutes plateformes : vues, interactions, taux d'interaction (%), vies touchées, part
    regardée jusqu'au bout (moyenne pondérée par les vues), âge en jours."""
    plats = p["plateformes"].values()
    vues = sum(x.get("vues", 0) for x in plats)
    inter = sum(x.get(k, 0) for x in plats for k in INTERACTIONS)
    bout = [(x["jusqu_au_bout"], x.get("vues", 0)) for x in plats if "jusqu_au_bout" in x]
    poids = sum(v for _, v in bout)
    age = (aujourdhui or dt.date.today()) - dt.date.fromisoformat(p["date"]) if p.get("date") else None
    return {"vues": vues, "interactions": inter, "taux": round(100 * inter / vues, 1) if vues else None,
            "vies": sum(p["vies"].values()), "jusqu_au_bout": round(sum(b * v for b, v in bout) / poids, 1) if poids else (round(sum(b for b, _ in bout) / len(bout), 1) if bout else None),
            "age": age.days if age is not None else None}


# ---------------------------------------------------------------------- lire une capture d'écran des statistiques
CAPTURE = """Lis l'image {chemin} avec l'outil Read : c'est une capture des statistiques {plateforme} d'UNE vidéo. Relève
seulement les chiffres qu'on y VOIT, sans rien deviner ni calculer. Réponds UNIQUEMENT par un objet JSON (sans texte autour) :
{{"vues": n, "jaime": n, "commentaires": n, "partages": n, "enregistrements": n, "duree_moyenne": secondes,
"jusqu_au_bout": pourcentage, "date": "AAAA-MM-JJ"}}
null pour ce qui n'est pas sur l'image. Nombres abrégés : « 1,2 k » ou « 1.2K » = 1200 ; « 3,4 M » = 3400000. Durées :
« 12,3 s » = 12.3 ; « 1 min 5 s » = 65. « Lectures » / « Plays » / « Views » = vues ; « Enregistrements » / « Saves » /
« Favoris » = enregistrements ; « A regardé la vidéo en entier » / « Watched full video » = jusqu_au_bout."""


def lire_capture(racine, nom, plateforme, typ, octets):
    """Claude lit la capture (sur le forfait d'Alexis, n'ayant le droit de lire QUE cette image) ; on garde ce qui est un
    chiffre propre. Renvoie {chiffres, date, capture}."""
    if plateforme not in PLATEFORMES:
        raise Refus(400, "plateforme inconnue")
    ext = IMAGES.get((typ or "").split(";")[0].strip().lower())
    if not ext:
        raise Refus(415, "une image PNG, JPEG ou WebP (une capture d'écran)")
    if not octets or len(octets) > CAPTURE_MAX:
        raise Refus(413, "image vide ou trop grosse (15 Mo au plus)")
    d = os.path.join(racine, "videos", nom, ".atelier", "captures")
    os.makedirs(d, exist_ok=True)
    fichier = f"{time.strftime('%Y%m%d-%H%M%S')}-{plateforme}{ext}"
    with open(os.path.join(d, fichier), "wb") as f:
        f.write(octets)
    try:
        reponse = CL.repondre(CAPTURE.format(chemin=f"videos/{nom}/.atelier/captures/{fichier}", plateforme=PLATEFORMES[plateforme]),
                              racine, [f"Read(./videos/{nom}/.atelier/captures/**)"], tours=4, delai=DUREE_CAPTURE)
        brut = CL.extraire_json(reponse)
    except (RuntimeError, ValueError) as e:
        raise Refus(502, f"La capture n'a pas pu être lue : {e}") from e
    chiffres = {k: v for k in CHIFFRES if (v := _doux(k, brut.get(k))) is not None}
    if not chiffres:
        raise Refus(422, "Aucun chiffre lisible sur cette image : prends la page des statistiques de la vidéo, en entier.")
    return {"chiffres": chiffres, "date": _sans_erreur(_date, brut.get("date")), "capture": fichier}


# ---------------------------------------------------------------------- ce que Claude en retient
CONSIGNE = """Tu travailles pour la chaîne d'Alexis, dont le SEUL but est de faire connaître Dieu (skill videos-foi). Tu as
écrit ces vidéos avec lui ; voici, pour chacune, son texte et ce qu'elle a fait une fois publiée.

Comment lire (references/audit.md § 2) : les VIES TOUCHÉES d'abord (commentaires de foi, demandes de prière, messages,
partages, enregistrements), l'ATTENTION ensuite (durée moyenne, part regardée jusqu'au bout, la seconde où l'on décroche :
regarde ce que dit le texte à cet instant). Ne tire JAMAIS de leçon des vues seules ni des abonnés. Peu de vidéos, ou des
chiffres de moins de 3 jours : dis-le et reste prudent. Compare les vidéos entre elles (dosage, sujet, première phrase,
durée) seulement quand il y en a plusieurs.
{focus}
Réponds UNIQUEMENT par un objet JSON (sans texte autour) :
{{"resume": "2 à 4 phrases simples pour Alexis : ce qui se passe", "forces": ["ce qui marche, appuyé sur un chiffre ou une
phrase du texte"], "faiblesses": ["ce qui coince, avec la seconde ou la phrase en cause"], "lecons": ["une RÈGLE GÉNÉRALE
pour les prochaines vidéos (jamais une remarque sur une seule vidéo), en une phrase"], "par_video": {{"<nom du dossier>":
"une phrase sur cette vidéo"}}, "prochaine": "une idée de prochaine vidéo qui part de ce qui a touché : une situation et un passage"}}
Au plus {liste} éléments par liste. En français, simplement, sans jargon (« jusqu'au bout », pas « completion rate »).

LES VIDÉOS PUBLIÉES :
{videos}"""


def _fr(n):
    return f"{n:,.0f}".replace(",", " ") if float(n).is_integer() else f"{n:.1f}".replace(".", ",")


def decrire(dossier, nom, aujourdhui):
    """Une vidéo telle que Claude la lit : où elle en est, ses chiffres, ce qu'en disent les gens, son texte avec les temps."""
    film = lire_json(os.path.join(dossier, "video.json"))
    p, resolu = lire(dossier, film), os.path.join(dossier, "rendu", "film_resolu.json")
    b = bilan(p, aujourdhui)
    plans = lire_json(resolu)["plans"] if os.path.exists(resolu) else film.get("plans", [])
    texte = "\n".join(f"{i + 1}." + (f" ({_fr(x['debut'])} s)" if "debut" in x else "") + f" {x.get('texte', '')}" for i, x in enumerate(plans) if x.get("texte"))
    lignes = [f"— « {film.get('titre') or nom} » (dossier {nom} ; {film.get('dosage', 'recit')} ; {film.get('passage') or 'passage ?'} ; {len(plans)} plans)"
              + (f", publiée le {p['date']} (il y a {b['age']} jours)" if p.get("date") else ", pas encore publiée")]
    for k, x in p["plateformes"].items():
        lignes.append(f"{PLATEFORMES[k]} : " + ", ".join(f"{CHIFFRES[c].lower()} {_fr(x[c])}" for c in CHIFFRES if c in x))
    if p["vies"]:
        lignes.append("Vies touchées : " + ", ".join(f"{VIES[k].lower()} {v}" for k, v in p["vies"].items()))
    for k, quoi in (("paroles", "Ce que disent les gens"), ("lecon", "Ce qu'Alexis en retient")):
        if p.get(k):
            lignes.append(f"{quoi} : {p[k]}")
    lignes.append("Le texte, plan par plan (avec l'instant où il commence) :\n" + texte[:TEXTE_VIDEO_MAX])
    return "\n".join(lignes), bool(p.get("date"))


def consigne(videos, focus=None, aujourdhui=None):
    aujourdhui = aujourdhui or dt.date.today()
    blocs = []
    for nom in sorted(os.listdir(videos)):
        d = os.path.join(videos, nom)
        if os.path.exists(os.path.join(d, "video.json")) and not nom.startswith("."):
            texte, publiee = decrire(d, nom, aujourdhui)
            if publiee:
                blocs.append(texte)
    if not blocs:
        raise SystemExit("Aucune vidéo publiée : note d'abord sa date de publication et ses chiffres (page Analyse).")
    f = f"\nRegarde surtout la vidéo du dossier {focus}, en la comparant aux autres.\n" if focus else ""
    return CONSIGNE.format(focus=f, liste=LISTE_MAX, videos="\n\n".join(blocs)), len(blocs)


def couper(texte, n):
    """Au plus n caractères, coupés à la fin d'une phrase (jamais au milieu d'un mot)."""
    texte = " ".join(str(texte or "").split())
    if len(texte) <= n:
        return texte
    fin = max(texte.rfind(p, 0, n) for p in (". ", " ! ", " ? ", " ; "))
    return texte[:fin + 1] if fin > n // 3 else texte[:texte.rfind(" ", 0, n - 1)] + "…"


def nettoyer(brut, noms):
    phrase = lambda v, n=PHRASE_MAX: couper(v, n)
    liste = lambda v: [phrase(x) for x in (v if isinstance(v, list) else []) if phrase(x)][:LISTE_MAX]
    par = brut.get("par_video") if isinstance(brut.get("par_video"), dict) else {}
    out = {"resume": phrase(brut.get("resume"), RESUME_MAX), "forces": liste(brut.get("forces")), "faiblesses": liste(brut.get("faiblesses")),
           "lecons": [{"texte": x, "ajoutee": False} for x in liste(brut.get("lecons"))],
           "par_video": {k: phrase(v) for k, v in par.items() if k in noms and phrase(v)}, "prochaine": phrase(brut.get("prochaine"))}
    if not out["resume"]:
        raise SystemExit("La réponse de Claude n'a pas de résumé : relance l'analyse.")
    return out


def lire_analyses(videos):
    f = os.path.join(videos, ANALYSES)
    try:
        return lire_json(f).get("analyses", []) if os.path.exists(f) else []
    except ValueError:
        return []


def page(videos):
    """Ce que montre la page Analyse : les analyses (la plus récente d'abord) et les champs à noter — définis ICI seulement."""
    return {"analyses": lire_analyses(videos), "champs": {
        "plateformes": list(PLATEFORMES.items()), "vies": list(VIES.items()),
        "chiffres": [{"cle": k, "nom": v, "decimal": k in DECIMAUX, "max": 100 if k in POURCENT else None} for k, v in CHIFFRES.items()]}}


def garder_analyse(videos, a):
    with _verrou:
        _ecrire_json(os.path.join(videos, ANALYSES), {"analyses": [a, *lire_analyses(videos)][:ANALYSES_MAX]})


LECONS = re.compile(r"^\| Date \| Vidéo \| Chiffres \|", re.M)


def ajouter_lecon(videos, charte, ident, k):
    """Une leçon de Claude entre dans la charte (le tableau « Leçons apprises »), d'un clic d'Alexis."""
    if not charte or not os.path.exists(charte):
        raise Refus(409, "la charte du projet est introuvable")
    with _verrou:
        l = lire_analyses(videos)
        a = next((x for x in l if x.get("id") == ident), None)
        if not a or not isinstance(k, int) or not 0 <= k < len(a["lecons"]):
            raise Refus(404, "cette leçon n'existe plus")
        lecon = a["lecons"][k]
        if not lecon["ajoutee"]:
            with open(charte, encoding="utf-8") as f:
                texte = f.read()
            m = LECONS.search(texte)
            if not m:
                raise Refus(409, "le tableau des leçons est introuvable dans la charte")
            lignes, i = texte[m.start():].split("\n"), 0
            while i < len(lignes) and lignes[i].startswith("|"):
                i += 1
            propre = lambda s: s.replace("|", "/").replace("\n", " ").strip()
            jour = dt.datetime.fromtimestamp(a["quand"]).strftime("%d/%m/%Y")
            ligne = f"| {jour} | Analyse des chiffres ({a['nb_videos']} vidéo{'s' if a['nb_videos'] > 1 else ''}) | — | {propre(lecon['texte'])} |"
            fin = m.start() + len("\n".join(lignes[:i]))
            with open(charte + ".tmp", "w", encoding="utf-8", newline="\n") as s:
                s.write(texte[:fin] + "\n" + ligne + texte[fin:])
            remplacer(charte + ".tmp", charte)
            lecon["ajoutee"] = True
            _ecrire_json(os.path.join(videos, ANALYSES), {"analyses": l})
    return lire_analyses(videos)


def principal():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--racine", required=True)
    ap.add_argument("--video", help="regarder surtout cette vidéo (son dossier)")
    a = ap.parse_args()
    videos = os.path.join(a.racine, "videos")
    focus = a.video if a.video and re.match(r"^[a-z0-9][a-z0-9_-]{0,60}$", a.video) else None
    print("Je relis les vidéos publiées : leur texte, leurs chiffres, ce qu'en disent les gens…", flush=True)
    texte, n = consigne(videos, focus)
    print(f"{n} vidéo{'s' if n > 1 else ''} publiée{'s' if n > 1 else ''}. Je demande à Claude ce qu'on en retient (1 à 3 minutes)…", flush=True)
    t0 = time.time()
    try:
        reponse = CL.repondre(texte, a.racine, ["Read", "Grep", "Glob"], delai=DUREE_MAX)
        brut = CL.extraire_json(reponse)
    except (RuntimeError, ValueError) as e:
        raise SystemExit(str(e)) from e
    noms = [x for x in os.listdir(videos) if os.path.isdir(os.path.join(videos, x))]
    analyse = {"id": secrets.token_hex(4), "quand": time.time(), "video": focus, "nb_videos": n, **nettoyer(brut, noms)}
    garder_analyse(videos, analyse)
    print(f"Réponse en {int(time.time() - t0)} s.", flush=True)
    print(analyse["resume"], flush=True)
    for x in analyse["lecons"]:
        print("  · leçon :", x["texte"], flush=True)


if __name__ == "__main__":
    principal()
