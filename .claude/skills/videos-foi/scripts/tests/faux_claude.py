"""Un faux Claude Code (claude -p) pour les tests : il parle comme le vrai (stream-json : init, texte, outils, résultats,
result) et modifie VRAIMENT la vidéo. Ce qu'il fait se commande dans la demande :
    TITRE: …    met ce titre                     LENT / LENT:3   travaille 20 s (ou 3 s) avant de modifier la vidéo
    CASSE       abîme video.json                 DEHORS          essaie d'écrire hors de la vidéo (refusé)
    LIMITE      fait une partie (titre « Partiel ») puis bute sur la limite du forfait, comme le vrai
    COUPURE     fait une partie, puis travaille longtemps (le test le coupe net, comme un ordinateur qu'on éteint)
Repris (--resume + « Reprends EXACTEMENT ») : il garde sa session et finit (titre « Repris »).
Il note chaque appel (arguments et demande) dans claude_appels.jsonl, à la racine du projet (son dossier de travail)."""
import json
import os
import re
import sys
import time

PAUSE = float(os.environ.get("FAUX_CLAUDE_PAUSE", ".05"))
args, demande = sys.argv[1:], sys.stdin.read()
with open("claude_appels.jsonl", "a", encoding="utf-8") as f:
    f.write(json.dumps({"args": args, "demande": demande, "pid": os.getpid()}, ensure_ascii=False) + "\n")


def dire(ev):
    print(json.dumps(ev, ensure_ascii=False), flush=True)
    time.sleep(PAUSE)


def outil(n, nom, entree, resultat, erreur=False):
    dire({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": f"o{n}", "name": nom, "input": entree}]}})
    dire({"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": f"o{n}", "content": resultat, "is_error": erreur}]}})


def poser_titre(titre, casse=False):
    film = json.load(open(video, encoding="utf-8"))
    film["titre"] = titre
    with open(video, "w", encoding="utf-8") as f:
        f.write("{ abîmé" if casse else json.dumps(film, ensure_ascii=False, indent=1))
    outil(2, "Edit", {"file_path": video, "old_string": "a", "new_string": "b"}, "ok")
    return film


if "--output-format" in args and args[args.index("--output-format") + 1] == "json":       # une question, une réponse
    if "capture des statistiques" in demande:            # (lire une capture : il voit des chiffres, un pourcentage, une date ; pas les partages)
        reponse = 'Voici :\n{"vues": 1200, "jaime": 85, "commentaires": 7, "partages": null, "enregistrements": 12, "jusqu_au_bout": 31.5, "duree_moyenne": "beaucoup", "date": "2026-11-28"}'
    elif "LES VIDÉOS PUBLIÉES" in demande:               # (l'analyse des chiffres)
        reponse = json.dumps({"resume": "Une seule vidéo, encore jeune : prudence.", "forces": ["La première phrase retient : 31 % jusqu'au bout."],
                              "faiblesses": [], "lecons": ["Ouvrir sur le moment précis où ça fait mal.", "Laisser respirer la parole de Jésus."],
                              "par_video": {"essai": "Elle a touché.", "inconnue": "?"}, "prochaine": "Le lundi matin, Matthieu 6:34."}, ensure_ascii=False)
    else:                                                # (la recherche d'idées)
        reponse = "[]"
    print(json.dumps({"type": "result", "subtype": "success", "is_error": False, "result": reponse}))
    sys.exit(0)
reprise = args[args.index("--resume") + 1] if "--resume" in args else None
if reprise == "perdue":                                  # (une conversation qui n'existe plus : le vrai s'arrête sans rien dire)
    print("No conversation found with session ID: perdue", flush=True)
    sys.exit(1)
nom = next(m.group(1) for a in args for m in [re.match(r"Edit\(\./videos/([^/]+)/\*\*\)", a)] if m)
video = os.path.abspath(os.path.join("videos", nom, "video.json"))
session = reprise or f"faux-{int(time.time() * 1000)}"
dire({"type": "system", "subtype": "init", "session_id": session})
if reprise and "Reprends EXACTEMENT" in demande:
    dire({"type": "assistant", "message": {"content": [{"type": "text", "text": "Je reprends là où je m'étais arrêté."}]}})
    film = poser_titre("Repris")
    dire({"type": "result", "subtype": "success", "is_error": False, "result": "J'ai fini ce qui restait (titre « Repris »).", "session_id": session, "num_turns": 2})
    sys.exit(0)
dire({"type": "assistant", "message": {"content": [{"type": "text", "text": "Je regarde la vidéo."}]}})
outil(1, "Read", {"file_path": video}, "{…}")
lent = re.search(r"LENT(?::(\d+))?", demande)
if lent:
    time.sleep(int(lent.group(1) or 20))
if "LIMITE" in demande or "COUPURE" in demande:
    poser_titre("Partiel")
    if "COUPURE" in demande:
        time.sleep(120)
    limite = "You've hit your weekly limit · resets 7pm (Europe/Paris)"
    dire({"type": "assistant", "message": {"content": [{"type": "text", "text": limite}]}})
    dire({"type": "result", "subtype": "success", "is_error": True, "result": limite, "session_id": session})
    sys.exit(0)
titre = re.search(r"TITRE: ([^\n.]+)", demande)
film = poser_titre(titre.group(1).strip() if titre else json.load(open(video, encoding="utf-8")).get("titre", ""), casse="CASSE" in demande)
if "DEHORS" in demande:
    outil(3, "Write", {"file_path": os.path.abspath("ailleurs.txt"), "content": "x"}, "Permission to use Write has been denied because Claude Code is running in don't ask mode.", erreur=True)
outil(4, "PowerShell", {"command": f"python vf.py verifier videos/{nom}"}, "ALERTE : plan 2 : un peu long\nSCORE 95/100")
dire({"type": "result", "subtype": "success", "is_error": False, "result": f"J'ai mis le titre « {film.get('titre', '')} » (plan 1).", "session_id": session, "num_turns": 4, "duration_ms": 900})
