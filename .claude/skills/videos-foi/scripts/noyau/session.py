"""Ce qu'Alexis fait dans l'atelier, en direct : la vidéo ouverte, ce qu'il regarde, ce qu'il est en train d'écrire, ses
derniers gestes, la dernière commande. L'atelier l'écrit (videos/.atelier/) ; Claude le lit (python vf.py session) — et un
hook de Claude Code le lui donne à chaque message, pour qu'« ici », « ce plan », « là » veuillent dire quelque chose.

Rien ne sort de l'ordinateur : ce sont des fichiers à côté des vidéos (et hors de git)."""
import json
import os
import time

from . import lire_json, remplacer

DOSSIER = ".atelier"                           # dans videos/
ACTIONS_MAX = 300                              # gestes gardés dans le journal
LIGNES_TRAVAIL = 30                            # dernières lignes d'une commande gardées
EN_DIRECT, OUBLIE = 120, 24 * 3600             # s : l'atelier « est ouvert » s'il a parlé il y a moins de 2 min ; au-delà d'un jour, on n'en dit rien
TEXTE_MAX = 600                                # caractères d'une saisie en cours
PAGES = {"accueil": "l'accueil (la liste des vidéos)", "analyse": "la page Analyse (les chiffres des vidéos publiées, ce que Claude en retient)",
         "identite": "la page Identité (la marque, les couleurs, la photo de profil, l'aperçu des comptes)"}


def chemins(videos):
    d = os.path.join(videos, DOSSIER)
    return d, os.path.join(d, "session.json"), os.path.join(d, "journal.jsonl"), os.path.join(d, "travail.json")


def f_claude(videos):
    return os.path.join(videos, DOSSIER, "claude.json")


def _ecrire(f, donnees):
    os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f + ".tmp", "w", encoding="utf-8", newline="\n") as s:
        json.dump(donnees, s, ensure_ascii=False, indent=1)
    remplacer(f + ".tmp", f)


def _court(x, n=TEXTE_MAX):
    return str(x or "")[:n]


def noter(videos, corps):
    """La page dit où en est Alexis : on garde l'état (session.json) et on ajoute ses gestes au journal."""
    _, f_session, f_journal, _ = chemins(videos)
    vue = corps.get("vue") if isinstance(corps.get("vue"), dict) else {}
    etat = {"quand": time.time(), "page": _court(corps.get("page"), 20), "video": _court(corps.get("video"), 64) or None, "titre": _court(corps.get("titre"), 200),
            "vue": {k: vue[k] for k in ("onglet", "plan", "t", "joue", "selection", "dialogue") if k in vue and isinstance(vue[k], (str, int, float, bool, dict))},
            "enregistre": _court(corps.get("enregistre"), 40), "saisie": None}
    s = corps.get("saisie")
    if isinstance(s, dict) and str(s.get("texte") or "").strip():
        etat["saisie"] = {"champ": _court(s.get("champ"), 80), "texte": _court(s.get("texte"))}
    _ecrire(f_session, etat)
    actions = [a for a in corps.get("actions") or [] if isinstance(a, dict) and a.get("quoi")]
    if actions:
        os.makedirs(os.path.dirname(f_journal), exist_ok=True)
        anciennes = []
        if os.path.exists(f_journal):
            with open(f_journal, encoding="utf-8") as j:
                anciennes = j.readlines()[-(ACTIONS_MAX - len(actions)):]
        neuves = [json.dumps({"quand": float(a.get("quand") or time.time()), "video": etat["video"], "quoi": _court(a["quoi"], 200)}, ensure_ascii=False) + "\n" for a in actions]
        with open(f_journal + ".tmp", "w", encoding="utf-8", newline="\n") as j:
            j.writelines(anciennes + neuves)
        remplacer(f_journal + ".tmp", f_journal)
    return {"ok": True}


def noter_travail(videos, t):
    """Une commande lancée depuis l'atelier : ce qu'elle est, où elle en est, ses dernières lignes."""
    _ecrire(chemins(videos)[3], {k: t.get(k) for k in ("quoi", "nom", "fini", "code", "arrete", "debut", "duree")} | {"lignes": t.get("lignes", [])[-LIGNES_TRAVAIL:], "quand": time.time()})


def noter_claude(videos, nom, echange):
    """La dernière demande faite à Claude DANS l'atelier (pour le Claude de la conversation : il sait ce que l'autre a fait)."""
    _ecrire(f_claude(videos), {"nom": nom, "quand": time.time()} | {k: echange.get(k) for k in ("id", "demande", "etat", "debut", "fin", "reponse")})


# ---------------------------------------------------------------------- lire (Claude)
def lire(videos):
    _, f_session, f_journal, f_travail = chemins(videos)
    session = lire_json(f_session) if os.path.exists(f_session) else None
    travail = lire_json(f_travail) if os.path.exists(f_travail) else None
    actions = []
    if os.path.exists(f_journal):
        with open(f_journal, encoding="utf-8") as j:
            for ligne in j.readlines()[-40:]:
                try:
                    actions.append(json.loads(ligne))
                except ValueError:
                    continue
    return session, actions, travail


def _depuis(s):
    s = max(0, int(s))
    return f"{s} s" if s < 90 else f"{s // 60} min" if s < 5400 else f"{s // 3600} h"


def resume(videos, court=False, maintenant=None):
    """Le texte que lit Claude. court=True (le hook) : rien si l'atelier n'a pas servi depuis un jour."""
    maintenant = maintenant or time.time()
    session, actions, travail = lire(videos)
    if not session or maintenant - session["quand"] > OUBLIE:
        return "" if court else "L'atelier n'a pas été ouvert récemment (aucune session)."
    age, direct = maintenant - session["quand"], maintenant - session["quand"] < EN_DIRECT
    out = [f"[Atelier d'Alexis — {'ouvert, en direct' if direct else 'fermé ou inactif'} (dernier signe il y a {_depuis(age)})]"]
    nom = session.get("video")
    film = None
    if nom and os.path.exists(os.path.join(videos, nom, "video.json")):
        try:
            film = lire_json(os.path.join(videos, nom, "video.json"))
        except ValueError:
            film = None
    if not nom:
        ou = PAGES.get(session.get("page"), PAGES["accueil"])
        out.append(f"Il est sur {ou}." if direct else f"Il était sur {ou}.")
    else:
        v, plans = session.get("vue") or {}, (film or {}).get("plans", [])
        out.append(f"Vidéo {'ouverte' if direct else 'ouverte en dernier'} : « {session.get('titre') or nom} » (videos/{nom})" + (f", onglet {v['onglet']}" if v.get("onglet") else "") + ".")
        if v.get("plan"):
            n = int(v["plan"])
            texte = plans[n - 1].get("texte", "") if 0 < n <= len(plans) else ""
            sel = v.get("selection") or {}
            choisi = {"acteur": f"le personnage {sel.get('id', '')} dans ce plan", "objet": f"l'objet « {sel.get('nom', '')} »", "graphique": f"le signe « {sel.get('nom', '')} »",
                      "personnage": f"la fiche du personnage {sel.get('id', '')}", "lieu": f"le lieu {sel.get('nom', '')}"}.get(sel.get("genre"))
            ou = f"à {str(round(float(v['t']), 1)).replace('.', ',')} s" if isinstance(v.get("t"), (int, float)) else ""
            out.append(f"Il regarde le plan {n}" + (f" (« {texte[:90]} »)" if texte else "") + f", {ou}, {'en lecture' if v.get('joue') else 'en pause'}" + (f" ; choisi : {choisi}" if choisi else "") + ".")
        if v.get("dialogue"):
            out.append(f"Fenêtre ouverte : {v['dialogue']}.")
        if session.get("saisie"):
            s = session["saisie"]
            out.append(f"Il est en train d'écrire (pas encore enregistré) dans « {s.get('champ') or 'un champ'} » : « {s['texte']} »")
        if session.get("enregistre") and session["enregistre"] != "Enregistré":
            out.append(f"Enregistrement : {session['enregistre']}.")
        notes = [(i, str(p.get("note")).strip()) for i, p in enumerate(plans, 1) if str(p.get("note") or "").strip()]
        if notes:
            out.append("Notes pour Claude : " + " ; ".join(f"plan {i} : « {n[:140]} »" for i, n in notes[:8]) + ("…" if len(notes) > 8 else ""))
    recentes = [a for a in actions if maintenant - a["quand"] < 3600][-(8 if court else 25):]
    if recentes:
        out.append("Ses derniers gestes : " + " ; ".join(f"{time.strftime('%H:%M', time.localtime(a['quand']))} {a['quoi']}" + (f" [{a['video']}]" if a.get("video") and a["video"] != nom else "") for a in reversed(recentes)) + ".")
    if travail and maintenant - travail.get("quand", 0) < 3 * 3600:
        etat = "en cours" if not travail.get("fini") else "arrêtée" if travail.get("arrete") else "à corriger" if travail.get("code") else "faite"
        derniere = next((x for x in reversed(travail.get("lignes") or []) if x.strip()), "")
        out.append(f"Dernière commande : {travail.get('quoi')}" + (f" sur {travail['nom']}" if travail.get("nom") else "") + f" — {etat}" + (f" (dernière ligne : {derniere[:160]})" if derniere and (court is False or etat == 'à corriger') else "") + ".")
    c = lire_json(f_claude(videos)) if os.path.exists(f_claude(videos)) else None
    if c and maintenant - c.get("quand", 0) < 3 * 3600:
        etat = {"en cours": f"en cours depuis {_depuis(maintenant - (c.get('debut') or maintenant))}", "fait": "faite", "arrete": "arrêtée (elle se reprend)", "echec": "échouée", "pause": "EN PAUSE (limite du forfait ou coupure) : elle se reprend là où elle en était, depuis l'onglet Claude"}.get(c.get("etat"), c.get("etat"))
        out.append(f"Claude DANS l'atelier (claude -p, confiné à la vidéo) : demande « {str(c.get('demande') or '')[:160]} » sur {c.get('nom')} — {etat}"
                   + (f" ; sa réponse : « {str(c['reponse'])[:240]} »" if c.get("reponse") and c.get("etat") != "en cours" else "") + ". Historique : videos/" + str(c.get("nom")) + "/.atelier/claude.json")
    if nom and (session.get("vue") or {}).get("plan"):
        out.append("Pour voir exactement l'image qu'il regarde : python vf.py vue")
    return "\n".join(out)
