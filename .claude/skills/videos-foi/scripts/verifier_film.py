#!/usr/bin/env python3
"""Vérifie une vidéo du moteur de film (JSON à « plans ») AVANT tout rendu.

    python3 scripts/verifier_film.py video.json --bible charte.md

Deux familles de contrôles :
1. LA PAROLE ET LE MESSAGE (les mêmes que pour toute vidéo de la chaîne, verifier.py § verifier_foi) : chaque « … »
   vérifié mot pour mot dans la Segond 1910, les paroles de Jésus vraiment les siennes, rien d'inventé, passage et
   pont, appâts / argent / menaces / promesses interdits, Dieu le Père jamais un personnage, une porte ouverte.
2. LE FILM : chaque plan a son lieu et ce qu'il montre, chaque personnage et chaque lieu existent, les fichiers SVG
   sont valides, chaque « mot » est bien dit dans le plan, une phrase = une image (rythme), durée dans la cible.
Écrit aussi le texte pour la voix (_voix.txt, _voix_elevenlabs.txt).
"""
import argparse
import json
import os
import re
import sys
import xml.dom.minidom

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import film as FILM                       # noqa: E402
from noyau import lire_json  # noqa: E402
from noyau import foi as V                # noqa: E402
from noyau import duree as EP             # noqa: E402

DIVINS = V.PERSONNES_DIVINES


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument("film")
    ap.add_argument("--bible")
    a = ap.parse_args()
    bible = EP.charger_bible(a.bible)
    brut = lire_json(a.film)
    donnes = {(i, j) for i, p in enumerate(brut.get("plans", [])) for j, g in enumerate(p.get("graphiques", []) or [])
              if g.get("type") in ("verset", "citation") and g.get("texte")}
    err, alerte = [], []
    try:
        film = FILM.charger(a.film, bible)
    except Exception as e:                                   # noqa: BLE001
        sys.exit(f"ERREUR : chargement impossible — {e}")
    plans = film.get("plans", [])
    if not plans:
        sys.exit("ERREUR : aucun plan")
    tms, total, notes = FILM.timings(film)
    manq = FILM.resoudre(film, tms)
    err += [f"mot introuvable : {m}" for m in manq]
    perso, lieux = film.get("personnages", {}), film.get("lieux", {})
    for k in perso:
        if k.lower() in DIVINS:
            err.append(f"personnage « {k} » : Dieu le Père et le Saint-Esprit ne sont JAMAIS des personnages "
                       "(la lumière, une voix citée, le vent, le feu, la colombe)")
    # ce qu'un personnage tient ou porte, construit sur mesure : décrit comme un ouvrage (sans la règle du sol : il est en main)
    tenus = [(f"personnage « {k} »", d.get(c)) for k, d in perso.items() for c in ("tient", "tient_ar")]
    tenus += [(f"personnage « {k} », accessoire", a) for k, d in perso.items() for a in d.get("accessoires") or []]
    tenus += [(f"plan {i}, {ac.get('id')}", x.get(c)) for i, p in enumerate(plans, 1) for ac in p.get("acteurs") or [] for x in ac.get("actions") or [] for c in ("tient", "tient_ar")]
    for qui, t in tenus:
        if isinstance(t, dict) and "pieces" in t:
            controle_construction(qui, dict(t, suspendu=True), err, alerte)
    for nom, l in list(lieux.items()) + [(f"plan {i + 1}", p) for i, p in enumerate(plans)]:
        for c in (l.get("couches") or []) + (l.get("objets") or []):
            if c.get("svg"):
                try:
                    xml.dom.minidom.parseString(c["svg"] if c["svg"].lstrip().startswith("<") else "<g/>")
                except Exception as e:                       # noqa: BLE001
                    err.append(f"{nom} : SVG invalide ({c.get('fichier', 'svg')}) — {e}")
    for nom, l in list(lieux.items()) + [(f"plan {i + 1}", p) for i, p in enumerate(plans)]:
        for c in (l.get("couches") or []) + (l.get("objets") or []):
            if c.get("gen") and c["gen"] not in GENERATEURS:
                err.append(f"{nom} : générateur « {c['gen']} » inconnu — générateurs : {', '.join(sorted(GENERATEURS))}")
            if c.get("gen") == "objet" and c.get("type") not in OBJETS:
                err.append(f"{nom} : objet « {c.get('type')} » inconnu — construis-le sur mesure ({{\"gen\": \"construction\", \"pieces\": […]}}, "
                           f"moteur-film.md § 3 bis) ; objets déjà prêts : {', '.join(sorted(OBJETS))}")
            if c.get("gen") == "construction":
                controle_construction(nom, c, err, alerte)
            if not c.get("gen") and not c.get("svg") and not c.get("fichier"):
                err.append(f"{nom} : une couche/un objet sans « gen » ni « svg »")
    for nom, l in lieux.items():
        couches = l.get("couches") or []
        if any(c.get("gen") == "piece" and c.get("plafond") is False for c in couches) and not any(c.get("gen") == "ciel" for c in couches):
            alerte.append(f"lieu {nom} : une pièce sans plafond ni ciel — on voit du vide au-dessus du mur (\"plafond\": \"#…\", ou un ciel si c'est une cour)")
    for nom, l in lieux.items():                     # une clé que le moteur ne lit pas serait ignorée sans bruit
        for k in sorted(set(l) - CLES_LIEU):
            err.append(f"lieu {nom} : « {k} » n'est pas une clé de lieu (le moteur l'ignorerait) — clés : {', '.join(sorted(CLES_LIEU))}")
    controle_repetitions(a.film, brut, alerte)
    controle_types(lieux, plans, err)
    controle_monde(lieux, plans, alerte)
    controle_ouvertures(lieux, plans, alerte)
    controle_sources(lieux, plans, alerte)
    controle_cadres(plans, alerte)
    sans_texte = 0
    for i, p in enumerate(plans, 1):
        if str(p.get("note") or "").strip():          # une demande d'Alexis, laissée dans l'atelier : Claude la fait, puis efface la note
            alerte.append(f"plan {i} : note d'Alexis à traiter : « {str(p['note']).strip()[:160]} »")
        if p.get("lieu") and p["lieu"] not in lieux:
            err.append(f"plan {i} : lieu « {p['lieu']} » non défini dans \"lieux\"")
        if not p.get("lieu") and not p.get("couches"):
            err.append(f"plan {i} : ni lieu ni couches — le plan serait vide")
        for ac in p.get("acteurs", []) or []:
            if ac.get("id") not in perso:
                err.append(f"plan {i} : personnage « {ac.get('id')} » non décrit dans \"personnages\"")
            for x in ac.get("actions", []) or []:
                if isinstance(x.get("pose"), str) and x["pose"] not in FILM_POSES:
                    alerte.append(f"plan {i} : pose « {x['pose']} » inconnue (poses : moteur-film.md) — ou donner les "
                                  "angles dans \"angles\"")
        ids = {a.get("id") for a in p.get("acteurs", []) or []}
        for g in p.get("graphiques", []) or []:
            if g.get("type") not in TYPES_GRAPHIQUES:
                err.append(f"plan {i} : graphisme « {g.get('type')} » inconnu — types : {', '.join(sorted(TYPES_GRAPHIQUES))}")
            if g.get("sur") and g["sur"] not in ids:
                err.append(f"plan {i} : graphisme « {g.get('type')} » sur « {g['sur']} », qui n'est pas un acteur de ce plan")
            if g.get("type") in ("pensee",) and isinstance(g.get("acteur"), dict) and g["acteur"].get("id") not in perso:
                err.append(f"plan {i} : bulle de pensée avec « {g['acteur'].get('id')} », personnage non décrit")
            for cle in ("photo", "scene"):                       # une image dans l'image : une scène figée, comme un plan
                if isinstance(g.get(cle), dict):
                    controle_scene(f"plan {i}, {g.get('type')} ({cle})", g[cle], lieux, perso, err)
        choses = choses_cadrables(lieux.get(p.get("lieu")) or {}, p)
        for key in p.get("camera") or []:
            for c in ([key["cadre"]] if isinstance(key.get("cadre"), str) else key.get("cadre") or []):
                if c not in ids and c not in choses:
                    err.append(f"plan {i} : la caméra cadre « {c} », qui n'est ni un acteur ni une chose (avec un \"id\") de ce plan"
                               + (f" — choses : {', '.join(sorted(choses))}" if choses else ""))
            if key.get("plan") and key["plan"] not in PLANS_CAMERA:
                err.append(f"plan {i} : plan de caméra « {key['plan']} » inconnu — plans : {', '.join(PLANS_CAMERA)}")
        jesus = {c.get("ref") for c in p.get("cite") or [] if c.get("qui") == "jesus"}
        for g in p.get("graphiques") or []:
            if g.get("type") in ("verset", "citation") and "JÉSUS" in (g.get("entete") or "").upper() and g.get("ref") not in jesus:
                err.append(f"plan {i} : la carte « {g.get('entete')} » attribue à Jésus {g.get('ref')} — déclarer "
                           f"\"cite\": [{{\"ref\": \"{g.get('ref')}\", \"qui\": \"jesus\"}}] si ce sont ses paroles, sinon changer l'en-tête")
        if not p.get("texte"):
            sans_texte += 1
            continue
        phrases = V._phrases(p["texte"])
        if len(phrases) > 2:
            alerte.append(f"plan {i} : {len(phrases)} phrases — une phrase = une image (couper en plans, ou ajouter "
                          "des coupes de caméra / gestes au mot)")
        d = p["duree"]
        if d > 5.5 and len(p.get("camera") or []) < 2 and not any(len((x.get("actions") or [])) > 1
                                                                  for x in p.get("acteurs", []) or [])                 and not any(anime_a_la_voix(g) for g in p.get("graphiques", []) or []):
            alerte.append(f"plan {i} : {d:.1f} s sans mouvement de caméra ni geste — l'image doit vivre")
        if not (p.get("acteurs") or p.get("objets") or p.get("graphiques")):
            alerte.append(f"plan {i} : aucun personnage, objet ni graphisme — ce que dit la phrase doit se VOIR")
    # le message : on réutilise les contrôles de la chaîne (citations, Jésus, appâts, porte ouverte…)
    sc = []
    for i, p in enumerate(plans):
        evs = [{"t": 0, "type": "_film"}]
        for j, g in enumerate(p.get("graphiques", []) or []):
            if g.get("type") in ("verset", "citation"):
                evs.append({"type": "verset", "ref": g.get("ref"), "texte": g.get("texte", ""), "_texte_donne": (i, j) in donnes})
        # les plans d'aujourd'hui (la vie du spectateur) et l'invitation ne racontent pas la Bible : pas d'« appui »
        hors_recit = p.get("registre") in ("aujourdhui", "invitation") or p.get("fin")
        sc.append({"texte": p.get("texte", ""), "cite": p.get("cite"), "appui": p.get("appui"),
                   "pont": p.get("pont") or hors_recit,
                   "type": "fin" if p.get("fin") else None, "evenements": evs, "acteurs": [],
                   "fin": p.get("fin") if isinstance(p.get("fin"), dict) else {}})
    ep = {"type_video": film.get("type_video", "recit"), "passage": film.get("passage"), "pont": film.get("pont"),
          "casting": {k: {} for k in perso}, "temoignage": film.get("temoignage")}
    V.verifier_foi(ep, sc, tms, total, err, alerte)
    alerte = [x for x in alerte if "rien ne bouge" not in x]
    nb = len(plans) - sans_texte
    moy = total / max(nb, 1)
    print(f"{len(plans)} plans · {sum(EP.mots(s) for s in sc)} mots · durée estimée {total:.1f} s "
          f"(cible {EP.CIBLE_MIN:.0f}–{EP.CIBLE_MAX:.0f} s) · une image toutes les {moy:.1f} s")
    alerte += notes
    for e in err:
        print("ERREUR :", e)
    for x in alerte:
        print("ALERTE :", x)
    if not err and not alerte:
        print("Tout est bon.")
    score = max(0, 100 - 25 * len(err) - min(40, 4 * len(alerte)))
    print(f"SCORE : {score}/100  " + ("✅ prêt pour l'aperçu puis le rendu" if not err and score >= 80 else
                                       "❌ corriger les erreurs" if err else "⚠ relire les alertes"))
    if not err:
        base = os.path.splitext(os.path.abspath(a.film))[0]
        epv = {"scenes": [{"texte": p.get("texte", "")} for p in plans]}
        open(base + "_voix.txt", "w", encoding="utf-8").write(EP.texte_voix(epv))
        open(base + "_voix_elevenlabs.txt", "w", encoding="utf-8").write(EP.texte_voix(epv, balises=True))
        print(f"Texte pour la voix : {base}_voix_elevenlabs.txt")
    sys.exit(1 if err else 0)


# ------------------------------------------------------------------ jamais deux fois la même chose (Alexis, 30/11)
GARDE_SON_VISAGE = re.compile(r"jesus|jésus", re.I)        # Jésus se reconnaît d'une vidéo à l'autre : on ne le réinvente pas


def controle_repetitions(chemin, film, alerte):
    """Un personnage, un lieu ou un ouvrage recopié tel quel d'une autre vidéo : chaque vidéo invente les siens."""
    ici = os.path.dirname(os.path.abspath(chemin))
    autres = os.path.dirname(ici)
    cle = lambda x: json.dumps(x, sort_keys=True, ensure_ascii=False)
    def pieces(f):
        return {cle(o.get("pieces")): o.get("nom") or "?" for l in list((f.get("lieux") or {}).values()) + (f.get("plans") or [])
                for o in (l.get("couches") or []) + (l.get("objets") or []) if o.get("gen") == "construction" and o.get("pieces")}
    persos = {cle(d): k for k, d in (film.get("personnages") or {}).items() if not GARDE_SON_VISAGE.search(k)}
    lieux = {cle(l.get("couches")): k for k, l in (film.get("lieux") or {}).items() if l.get("couches")}
    ouvrages = pieces(film)
    for nom in sorted(os.listdir(autres)) if os.path.isdir(autres) else []:
        f_ = os.path.join(autres, nom, "video.json")
        if nom.startswith(".") or os.path.join(autres, nom) == ici or not os.path.exists(f_):
            continue
        try:
            autre = lire_json(f_)
        except ValueError:
            continue
        titre = autre.get("titre") or nom
        for d in (autre.get("personnages") or {}).values():
            if cle(d) in persos:
                alerte.append(f"personnage « {persos[cle(d)]} » : le même que dans « {titre} » — chaque vidéo invente les siens (âge, visage, habits)")
        for l in (autre.get("lieux") or {}).values():
            if l.get("couches") and cle(l["couches"]) in lieux:
                alerte.append(f"lieu « {lieux[cle(l['couches'])]} » : le même que dans « {titre} » — composer celui de CETTE histoire")
        for k in pieces(autre):
            if k in ouvrages:
                alerte.append(f"construction « {ouvrages[k]} » : la même que dans « {titre} » — la construire pour cette vidéo")


# ------------------------------------------------------------------ ce qui est construit sur mesure (construire.js)
# ce que chaque forme demande : les clés et la longueur de leurs listes de nombres (0 : une liste de points)
MESURES_FORME = {"boite": {"a": 3, "t": 3}, "plaque": {"points": 0}, "extrusion": {"a": 3, "contour": 0}, "cylindre": {"a": 3},
                 "tour": {"a": 3, "profil": 0}, "sphere": {"a": 3}, "tube": {"points": 0}, "anneau": {"a": 3},
                 "coussin": {"a": 3, "t": 3}, "etoffe": {"a": 3, "t": 3}, "texte": {"a": 3}}
POSE_AU_SOL_CM = 3                    # cm : plus haut que ça sans être « suspendu », un ouvrage flotte
TAILLE_MAX_CM = 3000                  # cm : au-delà, une unité s'est sans doute trompée (des px pour des cm)


def _nombres(v, n):
    nb = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
    if n:
        return isinstance(v, list) and len(v) == n and all(nb(x) for x in v)
    return isinstance(v, list) and len(v) >= 2 and all(isinstance(q, list) and 2 <= len(q) <= 3 and all(nb(x) for x in q) for q in v)


def bas_construction(c):
    """Le point le plus bas d'un ouvrage (cm au-dessus du sol), sans le dessiner."""
    bas = []
    for pc in c.get("pieces") or []:
        n = (pc.get("repeter") or {}).get("n", 1)
        dy = ((pc.get("repeter") or {}).get("pas") or [0, 0, 0])[1]
        r = pc.get("r") if isinstance(pc.get("r"), (int, float)) else (pc["r"][1] if isinstance(pc.get("r"), list) and len(pc["r"]) == 3 else 0)
        if isinstance(pc.get("points"), list):
            ys = [q[1] for q in pc["points"] if isinstance(q, list) and len(q) == 3]
        elif isinstance(pc.get("a"), list) and len(pc["a"]) == 3:
            ys = [pc["a"][1] - (r + (pc.get("epaisseur") or 0) if pc.get("forme") in ("sphere", "anneau") or (pc.get("forme") == "cylindre" and pc.get("axe", "y") != "y") else 0)]
        else:
            ys = []
        bas += [y + dy * k for y in ys for k in range(max(1, n))]
    return min(bas) if bas else 0


def largeur_construction(c):
    xs = [q[0] for pc in c.get("pieces") or [] for q in ([pc["a"]] if isinstance(pc.get("a"), list) else []) + (pc.get("points") or []) if isinstance(q, list) and q]
    xs += [pc["a"][0] + pc["t"][0] for pc in c.get("pieces") or [] if isinstance(pc.get("a"), list) and isinstance(pc.get("t"), list)]
    return (max(xs) - min(xs)) if xs else 0


def controle_construction(nom, c, err, alerte):
    """Chaque pièce a une forme connue, ses mesures, une couleur ou une matière ; l'ouvrage tient au sol (ou se dit suspendu)."""
    qui = f"{nom} : construction « {c.get('nom') or '?'} »"
    pieces = c.get("pieces")
    if not isinstance(pieces, list) or not pieces:
        err.append(f"{qui} sans pièces (\"pieces\": [{{\"forme\": \"boite\", \"a\": [0, 0, 0], \"t\": [l, h, p]}}, …])")
        return
    matieres = set(CONSTRUCTION_MATIERES) | set((c.get("matieres") or {}).keys())
    for k, pc in enumerate(pieces, 1):
        forme = pc.get("forme")
        if forme not in MESURES_FORME:
            err.append(f"{qui}, pièce {k} : forme « {forme} » inconnue — formes : {', '.join(sorted(MESURES_FORME))}")
            continue
        for cle, n in MESURES_FORME[forme].items():
            if not _nombres(pc.get(cle), n):
                err.append(f"{qui}, pièce {k} ({forme}) : « {cle} » manque ou n'est pas {'[x, y, z]' if n == 3 else 'une liste de points'} (en cm)")
        coul = pc.get("c", pc.get("matiere"))
        if coul is not None and not re.match(r"^#[0-9a-fA-F]{6}$", str(coul)) and coul not in matieres:
            err.append(f"{qui}, pièce {k} : couleur « {coul} » — un code (#a1b2c3) ou une matière : {', '.join(sorted(CONSTRUCTION_MATIERES))}")
    bas = bas_construction(c)
    if bas > POSE_AU_SOL_CM and not c.get("suspendu"):
        alerte.append(f"{qui} flotte à {bas:.0f} cm du sol — la poser (y = 0 en bas) ou dire \"suspendu\": true (au mur, au plafond)")
    if largeur_construction(c) > TAILLE_MAX_CM:
        alerte.append(f"{qui} fait {largeur_construction(c) / 100:.0f} m de large — les mesures sont en cm (un adulte ≈ 175)")


# ------------------------------------------------------------------ le monde logique (sans rien dessiner)
POSES_AU_SOL = {"meuble", "arbre", "rochers", "batiment", "volume", "animal", "auge", "feu", "accessoire", "puits", "tombeau",
                "croix", "temple", "construction"}
# longueur habituelle d'un animal (px, au y de référence, un adulte debout ≈ 460 px) ; alerte hors de ×0,5 – ×2
# un graphisme qui vit avec la voix (des lieux qui s'allument, un trajet qui se dessine, des points qui arrivent) : l'image vit
ANIMES_A_LA_VOIX = {"frise", "liste", "texte", "compare", "chiffre"}


def anime_a_la_voix(g):
    return g.get("type") in ANIMES_A_LA_VOIX or (g.get("type") == "carte" and bool(g.get("lieux") or g.get("trajet")))


# hauteur habituelle des meubles à y_ref (un adulte ≈ 460 px ≈ 175 cm) : une assise doit être à la hauteur où un
# personnage s'assoit, sinon il flotte au-dessus ou s'enfonce dedans
HAUTEUR_MEUBLE = {"canape": 224, "chaise": 237, "banc": 118, "table": 197, "bureau": 197, "lit": 170, "commode": 237, "etagere": 470}
ECHELLE_MEUBLE = (.8, 1.25)
SIEGES = {"canape", "chaise", "banc", "lit", "caisse", "boite"}
SIEGES_OBJETS = {"banc_eglise": 250, "siege_bus": 48, "lit_hopital": 205, "abribus": 320}      # largeur en cm
CM = 460 / 175                        # px par centimètre à y_ref (decors.js)
POSES_SUR_SIEGE = {"assis", "pleure_assis"}
CLES_LIEU = {"heure", "sol", "lumiere", "couches", "objets", "panneau", "etalonnage", "couvert", "ambiance", "nom", "note"}
TAILLE_ANIMAL = {"coq": 80, "poule": 65, "porc": 300, "mouton": 300, "agneau": 180, "chevre": 280, "ane": 400, "cheval": 560, "chien": 200, "boeuf": 560,
                 "chameau": 700}
ECHELLE_PERSO = (.75, 1.3)          # un adulte vaut 1 ; un enfant se décrit par son âge, pas par son échelle


MEMES_CADRES = 3                      # autant de plans de suite avec la même image = une vidéo figée
# "detail" : une chose seule, de près (un plan de détail) ; les autres valent aussi pour une chose
PLANS_CAMERA = ("ensemble", "large", "moyen", "americain", "serre", "visage", "detail")


def controle_scene(nom, sc, lieux, perso, err):
    """Une image dans l'image (la photo d'un téléphone, la scène d'une bulle) : un lieu défini (ou ses propres couches),
    des personnages décrits, une caméra qui cadre ce qui y est."""
    if sc.get("lieu") and sc["lieu"] not in lieux:
        err.append(f"{nom} : lieu « {sc['lieu']} » non défini dans \"lieux\"")
    if not sc.get("lieu") and not sc.get("couches"):
        err.append(f"{nom} : ni lieu ni couches — l'image serait vide")
    ids = {a.get("id") for a in sc.get("acteurs") or []}
    for a in sc.get("acteurs") or []:
        if a.get("id") not in perso:
            err.append(f"{nom} : personnage « {a.get('id')} » non décrit dans \"personnages\"")
    choses = choses_cadrables(lieux.get(sc.get("lieu")) or {}, sc)
    for key in sc.get("camera") or []:
        for c in ([key["cadre"]] if isinstance(key.get("cadre"), str) else key.get("cadre") or []):
            if c not in ids and c not in choses:
                err.append(f"{nom} : la caméra cadre « {c} », qui n'est ni un acteur ni une chose de cette image")


def choses_cadrables(lieu, p):
    """Ce que la caméra peut cadrer en plus des acteurs : chaque objet ou couche (du lieu ou du plan) qui a un "id"."""
    return {o["id"] for o in (lieu.get("couches") or []) + (lieu.get("objets") or []) + (p.get("couches") or [])
            + (p.get("objets") or []) if isinstance(o, dict) and o.get("id")}


def controle_cadres(plans, alerte):
    """Trois plans de suite dans le même lieu, sur les mêmes personnes, au même cadre : l'œil s'endort."""
    suite, prec = [], None
    for i, p in enumerate(plans, 1):
        k0 = (p.get("camera") or [{}])[0]
        cadre = k0.get("cadre")
        cle = (p.get("lieu"), tuple(sorted([cadre] if isinstance(cadre, str) else cadre)), k0.get("plan")) if cadre else None
        suite = suite + [i] if cle and cle == prec else [i]
        prec = cle
        if len(suite) == MEMES_CADRES:
            alerte.append(f"plans {suite[0]} à {i} : {MEMES_CADRES} fois la même image ({k0.get('plan')} sur {', '.join(cle[1])}) — "
                          "varier le cadre (celui qui parle, celui qui écoute, un détail)")


def controle_monde(lieux, plans, alerte):
    """Ce qui flotte (posé sur l'horizon ou au-dessus : dans le ciel) et les échelles qui ne tiennent pas."""
    def objets(nom, sol, liste):
        h = sol.get("horizon")
        for o in liste:
            y = o.get("y")
            if h is not None and y is not None and o.get("gen") in POSES_AU_SOL and y <= h + 5 and not o.get("y_sol"):
                alerte.append(f"{nom} : {o['gen']} posé à y {y}, sur l'horizon ({h}) ou au-dessus — il flotte dans le ciel")
            if o.get("gen") == "meuble" and o.get("type") in HAUTEUR_MEUBLE and o.get("h"):
                r = o["h"] / HAUTEUR_MEUBLE[o["type"]]
                if not ECHELLE_MEUBLE[0] <= r <= ECHELLE_MEUBLE[1]:
                    alerte.append(f"{nom} : {o['type']} de hauteur {o['h']} (habituel ≈ {HAUTEUR_MEUBLE[o['type']]} à y_ref) — "
                                  "un personnage assis flotterait au-dessus ou s'y enfoncerait")
            if o.get("gen") == "animal" and o.get("espece") in TAILLE_ANIMAL and o.get("taille"):
                r = o["taille"] / TAILLE_ANIMAL[o["espece"]]
                if not .5 <= r <= 2:
                    alerte.append(f"{nom} : {o['espece']} de taille {o['taille']} (habituel ≈ {TAILLE_ANIMAL[o['espece']]}) — "
                                  "échelle incohérente avec les personnages")
    for nom, l in lieux.items():
        objets(f"lieu {nom}", l.get("sol") or {}, (l.get("couches") or []) + (l.get("objets") or []))
    # assis sur une chaise (pas par terre) : il faut un siège sous lui, sinon il est assis dans le vide
    for i, p in enumerate(plans, 1):
        lieu = lieux.get(p.get("lieu")) or {}
        sieges = [o for o in (lieu.get("couches") or []) + (lieu.get("objets") or []) + (p.get("objets") or [])
                  if (o.get("gen") == "meuble" and o.get("type") in SIEGES) or o.get("gen") in ("rochers", "volume")
                  or (o.get("gen") == "objet" and o.get("type") in SIEGES_OBJETS) or (o.get("gen") == "construction" and o.get("siege"))]
        for a in p.get("acteurs") or []:
            x = a.get("x", 540)
            for act in a.get("actions") or []:
                ang = act.get("angles") or {}
                sur_siege = act.get("pose") in POSES_SUR_SIEGE or (ang.get("assise") and ang.get("hanche_av", 90) < 120)
                if sur_siege and not any(o.get("x", 0) - 60 <= x <= o.get("x", 0) + o.get("l", largeur_construction(o) if o.get("gen") == "construction" else SIEGES_OBJETS.get(o.get("type"), 300 / CM) * CM) + 60 for o in sieges):
                    alerte.append(f"plan {i} : {a.get('id')} est assis sans siège sous lui (pose « {act.get('pose')} ») — "
                                  "ajouter un meuble (banc, chaise, canapé, lit), des rochers, une construction avec \"siege\": true, ou l'asseoir par terre (assis_sol…)")
                    break
    for i, p in enumerate(plans, 1):
        sol = dict((lieux.get(p.get("lieu")) or {}).get("sol") or {}, **(p.get("sol") or {}))
        objets(f"plan {i}", sol, (p.get("objets") or []) + (p.get("couches") or []))
        h = sol.get("horizon")
        for a in p.get("acteurs", []) or []:
            ys = [a.get("y")] + [x.get("y") for x in a.get("actions", []) or []]
            if h is not None and not a.get("porte_par") and a.get("perspective", True) is not False                     and any(y is not None and y <= h + 5 for y in ys):
                alerte.append(f"plan {i} : {a.get('id')} posé sur l'horizon ({h}) ou au-dessus — il flotte")
            e = a.get("echelle")
            if e is not None and not ECHELLE_PERSO[0] <= e <= ECHELLE_PERSO[1]:
                alerte.append(f"plan {i} : {a.get('id')} à l'échelle {e} — un adulte vaut 1 (un enfant se décrit par \"age\")")


# hauteurs d'un vrai lieu, en cm (un adulte ≈ 175) : une fenêtre au-dessus des têtes, une porte de quatre mètres, un cadre
# au plafond se voient tout de suite
APPUI_FENETRE, HAUT_FENETRE = (30, 125), 330
HAUT_PORTE, LARGE_PORTE = (185, 255), (65, 260)
ACCROCHES = {"cadre": 45, "horloge": 38, "miroir": 95, "tableau": 120}                   # ce qui se pend au mur : hauteur par défaut (cm)
CENTRE_ACCROCHE = (100, 270)
ECART_HORIZON = 8                     # px


def controle_ouvertures(lieux, plans, alerte):
    """Fenêtres, portes et cadres à hauteur d'homme ; l'eau qui va jusqu'au bout finit sur la ligne d'horizon du lieu."""
    def px_cm(sol, y):
        h, yr = sol.get("horizon"), sol.get("y_ref", 1060)
        return CM * (y - h) / max(1, yr - h) if h is not None and y > h else None

    def controle(nom, sol, liste):
        for o in liste:
            if o.get("gen") == "piece" and o.get("fond"):
                y1 = o["fond"][3]
                k = px_cm(sol, y1)
                if not k:
                    continue
                for fe in o.get("fenetres") or []:
                    bas, haut = (y1 - fe["y"] - fe["h"]) / k, (y1 - fe["y"]) / k
                    if not APPUI_FENETRE[0] <= bas <= APPUI_FENETRE[1] or haut > HAUT_FENETRE:
                        alerte.append(f"{nom} : fenêtre de {bas:.0f} à {haut:.0f} cm du sol (appui normal : {APPUI_FENETRE[0]}–{APPUI_FENETRE[1]} cm) — "
                                      f"par exemple \"y\": {y1 - 90 * k - 190 * k:.0f}, \"h\": {190 * k:.0f}")
                for po in o.get("portes") or []:
                    if po.get("h") and not HAUT_PORTE[0] <= po["h"] / k <= HAUT_PORTE[1] or po.get("l") and not LARGE_PORTE[0] <= po["l"] / k <= LARGE_PORTE[1]:
                        alerte.append(f"{nom} : porte de {po.get('l', 0) / k:.0f} × {po.get('h', 0) / k:.0f} cm — retirer \"l\" et \"h\" (taille réelle) ou écrire \"l\": {90 * k:.0f}, \"h\": {208 * k:.0f}")
            if o.get("gen") == "objet" and o.get("type") in ACCROCHES and o.get("y_sol") and o.get("y") is not None:
                k = px_cm(sol, o["y_sol"])
                if k:
                    haut = o["h"] / CM if o.get("h") else ACCROCHES[o["type"]]
                    centre = (o["y_sol"] - o["y"]) / k + haut / 2
                    if not CENTRE_ACCROCHE[0] <= centre <= CENTRE_ACCROCHE[1]:
                        alerte.append(f"{nom} : {o['type']} accroché à {centre:.0f} cm du sol (son milieu) — à hauteur d'homme : \"y\": {o['y_sol'] - (165 - haut / 2) * k:.0f}")
            h = sol.get("horizon")
            if o.get("gen") == "eau" and h is not None and o.get("profondeur", 1) >= 1 and abs(o.get("y", h) - h) > ECART_HORIZON:
                alerte.append(f"{nom} : l'eau s'arrête à y {o['y']} mais l'horizon du lieu est à {h} — une étendue d'eau finit sur l'horizon (une seule ligne d'horizon par lieu)")

    for nom, l in lieux.items():
        controle(f"lieu {nom}", l.get("sol") or {}, (l.get("couches") or []) + (l.get("objets") or []))
    for i, p in enumerate(plans, 1):
        controle(f"plan {i}", dict((lieux.get(p.get("lieu")) or {}).get("sol") or {}, **(p.get("sol") or {})), (p.get("objets") or []) + (p.get("couches") or []))


# un halo vient de quelque chose : une lampe, un feu, une fenêtre, un écran
SOURCES_OBJETS = {"applique", "abribus", "lampe_pied", "suspension", "tv", "ordinateur", "cierge", "vitrail", "guirlande", "moniteur"}
PORTEE_HALO = 330                     # px
TAILLE_ACCESSOIRE = {"coupe": 38, "pieces": 44, "lampe": 40, "bougie": 34, "pain": 46, "cruche": 110, "bourse": 50, "assiette": 50, "tasse": 28, "livre": 60, "telephone": 42, "panier": 100}


def controle_sources(lieux, plans, alerte):
    """Dans une pièce, une lumière sans lampe ; un accessoire trop grand pour une main."""
    for nom, l in lieux.items():
        tout = (l.get("couches") or []) + (l.get("objets") or [])
        ici = [o for p in plans if p.get("lieu") == nom for o in p.get("objets") or []]
        if not any(o.get("gen") == "piece" for o in tout):
            continue
        centres = [(o.get("x", 540), o.get("y", 1000)) for o in tout + ici if o.get("gen") in ("feu", "lampadaire") or o.get("gen") == "objet" and o.get("type") in SOURCES_OBJETS or o.get("gen") == "accessoire" and o.get("type") in ("lampe", "bougie") or o.get("gen") == "construction" and o.get("lumiere")]
        for o in tout:
            for fe in o.get("fenetres") or []:
                centres.append((fe["x"] + fe["l"] / 2, fe["y"] + fe["h"] / 2))
        for o in tout:
            if o.get("gen") == "lumiere" and o.get("pos") and not any(((x - o["pos"][0]) ** 2 + (y - o["pos"][1]) ** 2) ** .5 < PORTEE_HALO for x, y in centres):
                alerte.append(f"lieu {nom} : un halo de lumière en {o['pos']} sans lampe, feu ni fenêtre — d'où vient-il ? (objet « applique », « lampe_pied », « suspension »…)")
    for i, p in enumerate(plans, 1):
        for o in (p.get("objets") or []) + ((lieux.get(p.get("lieu")) or {}).get("objets") or []):
            if o.get("gen") == "accessoire" and o.get("type") in TAILLE_ACCESSOIRE and o.get("taille"):
                r = o["taille"] / TAILLE_ACCESSOIRE[o["type"]]
                if not .5 <= r <= 1.7:
                    alerte.append(f"plan {i} : {o['type']} de taille {o['taille']} (habituel ≈ {TAILLE_ACCESSOIRE[o['type']]}) — trop {'grand' if r > 1 else 'petit'} pour une main")


MATIERES_MUR = {"enduit", "pierre", "brique", "bois", "lambris", "papier", "carrelage"}


def controle_types(lieux, plans, err):
    """Un type que le moteur ne connaît pas serait remplacé sans bruit par un autre (une boîte, un chêne, un mouton)."""
    for nom, l in [(f"lieu {n}", x) for n, x in lieux.items()] + [(f"plan {i}", p) for i, p in enumerate(plans, 1)]:
        for o in (l.get("couches") or []) + (l.get("objets") or []):
            g = o.get("gen")
            for cle, connus, quand in (("type", MEUBLES | {"boite"}, g == "meuble"), ("espece", ARBRES, g == "arbre"), ("espece", ANIMAUX, g == "animal"), ("matiere", MATIERES_SOL, g == "sol")):
                if quand and o.get(cle) and o[cle] not in connus:
                    err.append(f"{nom} : {g} « {o[cle]} » inconnu — {', '.join(sorted(connus))}")
            if g == "piece":
                for partie, connus in (("mur", MATIERES_MUR), ("sol", MATIERES_SOL)):
                    m = (o.get(partie) or {}).get("matiere")
                    if m and m not in connus:
                        err.append(f"{nom} : matière de {partie} « {m} » inconnue — {', '.join(sorted(connus))}")


def _poses():
    js = open(os.path.join(ICI, "film", "web", "rig.js"), encoding="utf-8").read()
    bloc = js[js.index("const POSES = {"):js.index("const MAINS")]
    return set(re.findall(r"^\s{4}(\w+):", bloc, re.M)) | set(re.findall(r"[{,]\s*(\w+): \{", bloc))


def _js(nom):
    with open(os.path.join(ICI, "film", "web", nom), encoding="utf-8") as f_:
        return f_.read()


def _generateurs():
    gens = set()
    for f_ in sorted(os.listdir(os.path.join(ICI, "film", "web"))):
        if f_.endswith(".js"):
            gens |= set(re.findall(r"GEN\.(\w+) = ", _js(f_)))
    return gens


def _cles(nom, debut):
    """Les clés (une par ligne, retrait de 4) d'un tableau du moteur : rien n'est recopié ici."""
    js = _js(nom)
    bloc = js[js.index(debut):]
    return set(re.findall(r"^    (\w+)(?:: |\()", bloc[:bloc.index("\n  };")], re.M))


GENERATEURS = _generateurs()
CONSTRUCTION_MATIERES = set(re.findall(r"(\w+): \['#[0-9a-f]{6}'", _js("construire.js")))      # les matières (couleur, fini) de construire.js
CONSTRUCTION_FORMES = set(re.findall(r"'(\w+)'", re.search(r"const FORMES = \[(.*?)\]", _js("construire.js")).group(1)))
OBJETS = _cles("decors.js", "const OBJETS = {")
MEUBLES = _cles("interieur.js", "const MEUBLES = {")
ARBRES = (_cles("nature.js", "const ESPECES = {") - {"defaut"}) | {"chene", "pin", "figuier"}
ANIMAUX = _cles("animaux.js", "const ESPECES = {") | {"colombe", "oiseau", "coq", "poule"}
MATIERES_SOL = _cles("sols.js", "const MATIERES = {")
TYPES_GRAPHIQUES = {"verset", "citation", "titre", "lieu", "mot", "texte", "liste", "compare", "icone", "note", "cercle", "fleche",
                    "chiffre", "etiquette", "html", "badge", "ruban", "bulle", "pensee", "ondes", "goutte", "coeur", "traits",
                    "telephone", "fin", "carte", "frise", "definition"}
FILM_POSES = _poses()

if __name__ == "__main__":
    principal()
