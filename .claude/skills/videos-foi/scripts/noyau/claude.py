"""Claude Code en ligne de commande (claude -p), sur le forfait d'Alexis — toujours CONFINÉ.

Le réglage par défaut d'Alexis autorise tout (bypassPermissions) et un Claude lancé par l'outil en hérite : avec seulement
--allowedTools, il écrivait hors de la vidéo et lançait n'importe quelle commande (essai du 26/11, aucun refus). Le mode
« dontAsk » renverse la règle : ce qui n'est pas autorisé ici est refusé d'office — un chemin hors de la vidéo, « ..», une
autre vidéo, une commande enchaînée (« a ; b ») sont refusés (même essai, témoins intacts)."""
import os
import shutil
import sys

PREFIXES_HERITES = ("CLAUDE_CODE_", "CLAUDECODE", "CLAUDE_PID", "CLAUDE_AGENT_SDK", "CLAUDE_EFFORT", "AI_AGENT")
SECRETS = ("Read(./.env)", "Read(./.env.*)", "Read(**/.env)", "Read(**/.env.*)")      # la clé ElevenLabs ne se lit jamais


def exe():
    """Le programme claude : VF_CLAUDE (les tests y mettent un faux Claude), sinon celui de l'installation."""
    for c in (os.environ.get("VF_CLAUDE"), shutil.which("claude"), os.path.expanduser("~/.local/bin/claude.exe"), os.path.expanduser("~/.local/bin/claude")):
        if c and os.path.exists(c):
            return c
    return None


def commande(programme, outils, autres=()):
    """La ligne de commande : la demande arrive par l'entrée standard (pas de limite de longueur, pas d'échappement)."""
    debut = [sys.executable, programme] if programme.endswith(".py") else [programme]
    return [*debut, "-p", "--permission-mode", "dontAsk", "--allowedTools", *outils, "--disallowedTools", *SECRETS, *autres]


def repondre(texte, racine, outils, tours=30, delai=900):
    """Une question, une réponse (texte) : Claude lancé dans le projet, n'ayant droit qu'à ces outils. Lève RuntimeError
    avec une phrase claire s'il n'est pas installé, ne répond pas, ou répond une erreur (la limite du forfait, par exemple)."""
    import json
    import subprocess
    programme = exe()
    if not programme:
        raise RuntimeError("Claude Code n'est pas installé en ligne de commande (claude) : installe-le, ou demande-le dans une conversation.")
    try:
        r = subprocess.run(commande(programme, outils, ["--output-format", "json", "--max-turns", str(tours)]), input=texte,
                           cwd=racine, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=delai, env=environnement())
    except subprocess.TimeoutExpired as e:
        raise RuntimeError(f"Claude n'a pas répondu en {delai // 60} minutes : réessaie.") from e
    try:
        sortie = json.loads(r.stdout)
    except ValueError as e:
        raise RuntimeError("Claude n'a pas répondu comme prévu : " + (r.stdout + r.stderr).strip()[-500:]) from e
    if r.returncode or sortie.get("is_error"):
        raise RuntimeError("Claude a renvoyé une erreur : " + str(sortie.get("result") or sortie.get("subtype") or r.stderr)[-500:])
    return sortie.get("result") or ""


def extraire_json(texte, genre=dict):
    """Le premier objet (ou tableau) JSON d'une réponse, même entouré de phrases ou de ```json. ValueError sinon."""
    import json
    import re
    m = re.search(r"\{.*\}" if genre is dict else r"\[.*\]", texte, re.S)
    if not m:
        raise ValueError("pas de JSON dans la réponse : " + texte[:300])
    x = json.loads(m.group(0))
    if not isinstance(x, genre):
        raise ValueError("la réponse n'a pas la forme attendue")
    return x


def lancer_detache(args, cwd, entree, sortie):
    """Claude, détaché de l'atelier : fermer l'atelier (ou sa fenêtre) ne le coupe pas ; sa sortie va dans un fichier que
    l'atelier relit, même après avoir été rouvert. Sous Windows : sa propre console, invisible, et son propre groupe (un
    Ctrl+C dans la fenêtre de l'atelier ne lui parvient pas)."""
    import subprocess
    with open(entree, "rb") as e, open(sortie, "wb") as s:          # (toujours neuf : un vieux fil au même nom serait relu comme le sien)
        options = {"creationflags": 0x08000000 | 0x00000200} if os.name == "nt" else {"start_new_session": True}     # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
        return subprocess.Popen(args, cwd=cwd, stdin=e, stdout=s, stderr=subprocess.STDOUT, env=environnement(), **options)


def environnement():
    """Sans les variables d'une session Claude Code qui aurait lancé l'atelier : ce Claude-ci est indépendant."""
    return {k: v for k, v in os.environ.items() if not k.startswith(PREFIXES_HERITES)} | {"PYTHONIOENCODING": "utf-8"}


def outils_video(nom):
    """Ce que Claude peut faire sur UNE vidéo : tout lire ; n'écrire que dans videos/<nom>/ ; ces commandes, telles quelles."""
    d = f"videos/{nom}"
    commandes = [f"python vf.py verifier {d}", f"python vf.py realiser {d}", f"python vf.py realiser {d} --appliquer",
                 f"python vf.py apercu {d}", f"python vf.py apercu {d} *", f"python vf.py livrables {d}",
                 "python vf.py vue", "python vf.py session", "python vf.py bible *"]
    return (["Read", "Glob", "Grep", "Skill", "TodoWrite", "WebSearch", "WebFetch", f"Edit(./{d}/**)", f"Write(./{d}/**)"]
            + [f"{shell}({c})" for c in commandes for shell in ("PowerShell", "Bash")])
