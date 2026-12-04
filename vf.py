#!/usr/bin/env python3
"""vf — les commandes du projet « Faire connaître Dieu » (Windows, macOS, Linux).

    python vf.py docteur                      vérifie que tout est installé
    python vf.py nouvelle v04                 crée videos/v04/ avec un video.json de départ
    python vf.py realiser videos/v04 [--appliquer]   le réalisateur propose cadrages, gestes, visages, signes (à relire)
    python vf.py verifier videos/v04          la Parole, le message, la structure (avant tout)
    python vf.py interface                    l'ATELIER : tout l'outil dans le navigateur (ou double-clic sur « Ouvrir l'atelier »)
    python vf.py studio videos/v04            l'atelier, ouvert sur cette vidéo
    python vf.py idees [--theme "…"]          Claude propose des idées de vidéos (calendrier, déjà fait, web) → videos/propositions.json
    python vf.py analyser [--video v01]       Claude relit les vidéos publiées et leurs chiffres → videos/analyses.json (page Analyse)
    python vf.py session [--court]          ce qu'Alexis fait dans l'atelier en ce moment (pour Claude)
    python vf.py vue                          l'image exacte qu'il regarde → videos/.atelier/vue.png
    python vf.py bible "Marc 5:21-43"         la Segond 1910 (aussi --jesus, --chercher "…", --verifier "Jean 3:16" "texte")
    python vf.py apercu videos/v04 [3,5]      images de contrôle (planche.png) + cadrage contrôlé sur tout le plan
    python vf.py voix videos/v04 [--plan 7] [--modele eleven_v3]   la voix ElevenLabs, un fichier par plan
    python vf.py rendu videos/v04 [--musique fond.mp3]             le MP4 final (videos/v04/rendu/video.mp4) : la voix, et un vrai morceau dessous s'il y en a un
    python vf.py livrables videos/v04         description, hashtags, commentaire à épingler, ligne de journal
    python vf.py tout videos/v04 [--forcer]   vérifier → voix → aperçu + contrôles → rendu → livrables (s'arrête au 1er souci)
    python vf.py finir videos/v04 [--forcer]  la même chose sans la voix (l'atelier : « Créer la vidéo »)
    python vf.py empaqueter                   dist/videos-foi.skill (à téléverser sur claude.ai)

Améliorer le moteur sans rien casser :
    python vf.py banc etreinte                un banc d'essai d'animation (scripts/film/test/bancs/) → bancs/etreinte.png
    python vf.py tests                        les tests du moteur (chaque défaut connu a son témoin)
    python vf.py atlas [--figer]              l'atlas de précision : toutes les poses × 3 vues × 3 personnages + les meubles → bancs/atlas/
    python vf.py reference                    fige les images de contrôle de l'exemple (exemple/reference/), après les avoir REGARDÉES
    python vf.py comparer                     refait l'aperçu de l'exemple et montre ce qui a changé depuis la référence

Le moteur et le savoir-faire sont dans .claude/skills/videos-foi/ (le skill, chargé tout seul par Claude Code).
La charte vivante du projet (DA, voix, leçons apprises) : charte.md, à la racine.
"""
import os
import shutil
import subprocess
import sys
import zipfile

RACINE = os.path.dirname(os.path.abspath(__file__))
SKILL = os.path.join(RACINE, ".claude", "skills", "videos-foi")
S = os.path.join(SKILL, "scripts")
BANCS = os.path.join(S, "film", "test", "bancs")
CHARTE = os.path.join(RACINE, "charte.md")
# l'exemple de référence du moteur (« Trop loin pour revenir ? ») : hors de videos/, il n'est ni dans la liste de l'atelier,
# ni à un clic de la corbeille ; ses images figées (exemple/reference/) disent ce qu'un changement du moteur a changé
EXEMPLE = os.path.join(RACINE, "exemple")
PY = sys.executable
MOMENTS_APERCU = "0.35,0.9"
# rendu : 4 navigateurs suffisent (mesuré le 24/11 : la carte graphique sature, 4, 6 ou 8 workers vont aussi vite)
WORKERS = max(2, min(4, (os.cpu_count() or 4) - 1))

sys.path.insert(0, S)
import noyau  # noqa: E402,F401  (console UTF-8 sous Windows : voir noyau/__init__.py)


def lancer(*args, arret=True):
    r = subprocess.run([PY, *map(str, args)], cwd=RACINE)
    if r.returncode and arret:
        sys.exit(r.returncode)
    return r.returncode


def dossier_video(arg):
    d = os.path.abspath(arg)
    if d.endswith(".json"):
        return os.path.dirname(d), d
    return d, os.path.join(d, "video.json")


def docteur():
    ok = True
    def test(nom, cond, aide):
        nonlocal ok
        print(("  ✓ " if cond else "  ✗ ") + nom + ("" if cond else f"  → {aide}"))
        ok &= bool(cond)
    print("Outils :")
    test("Python ≥ 3.9", sys.version_info >= (3, 9), "installe Python 3")
    for m in ("numpy", "scipy", "PIL"):
        try:
            __import__(m)
            test(f"module {m}", True, "")
        except ImportError:
            test(f"module {m}", False, "pip install numpy scipy pillow")
    test("ffmpeg", shutil.which("ffmpeg"), "installe ffmpeg (voir DEMARRAGE.md) ; s'il vient d'être installé : ferme et rouvre le terminal")
    test("node", shutil.which("node"), "installe Node.js ≥ 18")
    pw = shutil.which("node") and subprocess.run(["node", "-e", "require('playwright')"], cwd=os.path.join(S, "film"),
                                                  capture_output=True).returncode == 0
    test("Playwright + Chromium", pw, "relance l'installateur (npm install && npx playwright install chromium)")
    print("Optionnels :")
    from voix import etat_cle                   # (la clé essayée pour de vrai : présente ne veut pas dire valable)
    valable, info = etat_cle(RACINE)
    if valable:
        print(f"  ✓ clé ElevenLabs valable ({info:,} caractères restants)".replace(",", " ") if info is not None
              else "  ✓ clé ElevenLabs valable (pour voir tes caractères restants, donne-lui aussi l'accès « Utilisateur » : facultatif)")
    elif valable is False:
        print(f"  ✗ clé ElevenLabs refusée → {info}")
    else:
        print("  · clé ElevenLabs " + (f"dans .env, pas vérifiée : {info}" if info else "absente — sinon voix sur le site ElevenLabs, puis « Importer ma voix »"))
    from noyau import claude as CL
    print(("  ✓ " if CL.exe() else "  · ") + "Claude Code en ligne de commande (Claude dans l'atelier, idées)" + ("" if CL.exe() else " — sinon on lui écrit dans une conversation"))
    print("Prêt." if ok else "Il manque des outils obligatoires.")


def cle_elevenlabs():
    """Une clé ElevenLabs est-elle renseignée dans .env ? (on ne lit que sa présence, jamais sa valeur)"""
    env = os.path.join(RACINE, ".env")
    if not os.path.exists(env):
        return False
    texte = open(env, encoding="utf-8").read()
    return "ELEVENLABS_API_KEY=" in texte and "ta_cle" not in texte


def nouvelle(nom):
    d = os.path.join(RACINE, "videos", nom)
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, "video.json")
    if os.path.exists(f):
        sys.exit(f"{f} existe déjà")
    open(f, "w", encoding="utf-8").write('{\n "titre": "",\n "type_video": "recit",\n "passage": "",\n "pont": {"ref": ""},\n'
                                          ' "style": {"format": "lumiere", "grain": 0.05},\n'
                                          ' "mots_par_seconde": 3.0,\n "personnages": {},\n "lieux": {},\n "plans": []\n}\n')
    print(f"Créé : {f} — demande à Claude d'écrire la vidéo (skill videos-foi).")


def empaqueter():
    os.makedirs(os.path.join(RACINE, "dist"), exist_ok=True)
    # la charte du projet (avec les leçons apprises) part avec le skill
    shutil.copy(CHARTE, os.path.join(SKILL, "assets", "charte.md"))
    # l'exemple du skill EST celui du projet (une seule source : il ne peut plus prendre de retard)
    ex = EXEMPLE
    for src, dst in (("video.json", "film.json"), ("video_voix.txt", "film_voix.txt"), ("video_voix_elevenlabs.txt", "film_voix_elevenlabs.txt")):
        if os.path.exists(os.path.join(ex, src)):
            shutil.copy(os.path.join(ex, src), os.path.join(SKILL, "assets", "exemple-film", dst))
    out = os.path.join(RACINE, "dist", "videos-foi.skill")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for racine, dirs, fichiers in os.walk(SKILL):
            dirs[:] = [x for x in dirs if x not in ("node_modules", "__pycache__", ".studio")]
            for f in fichiers:
                if f.endswith((".pyc",)):
                    continue
                p = os.path.join(racine, f)
                z.write(p, os.path.join("videos-foi", os.path.relpath(p, SKILL)))
    print("Skill empaqueté :", out, "→ claude.ai › Réglages › Capacités › Skills › Importer")


def banc(nom):
    """Un banc d'essai : un chemin vers un cas, ou le nom d'un cas de scripts/film/test/bancs/."""
    cas = nom if os.path.exists(nom) else os.path.join(BANCS, nom + ".json")
    if not os.path.exists(cas):
        dispo = ", ".join(sorted(f[:-5] for f in os.listdir(BANCS) if f.endswith(".json")))
        sys.exit(f"Banc inconnu : {nom} — bancs : {dispo}")
    base = os.path.join(RACINE, "bancs", os.path.splitext(os.path.basename(cas))[0])
    # la planche, et chaque image en taille réelle à côté (bancs/<nom>/t_….png) : le dessin se juge en taille réelle
    return lancer(os.path.join(S, "banc.py"), cas, "--sortie", base + ".png", "--images", base, arret=False)


def apercu(d, f, plans=None):
    """Les images de contrôle + les contrôles (cadrage, sauts…) ; renvoie les alertes (lignes « !! »)."""
    vp = os.path.join(d, "voix_plans")
    r = subprocess.run([PY, os.path.join(S, "film.py"), f, "--bible", CHARTE, "--apercu", os.path.join(d, "apercu"), "--moments", MOMENTS_APERCU,
                        *(["--plans", plans] if plans else []), *(["--voix-plans", vp] if os.path.isdir(vp) else [])],
                       cwd=RACINE, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(r.stdout, end="")
    print(r.stderr, end="", file=sys.stderr)
    if r.returncode:
        sys.exit(r.returncode)
    return [x.strip() for x in r.stdout.splitlines() if "!!" in x]


RELANCE = 75                                     # l'atelier sort avec ce code quand son code a changé : on le relance aussitôt


def interface(autres):
    """L'atelier ; quand Claude change son code, il se relance tout seul (même adresse, même onglet, même jeton)."""
    import secrets
    env = dict(os.environ, ATELIER_JETON=os.environ.get("ATELIER_JETON") or secrets.token_urlsafe(24))
    while True:
        r = subprocess.run([PY, os.path.join(S, "atelier.py"), "--racine", RACINE, "--bible", CHARTE, *autres], cwd=RACINE, env=env)
        if r.returncode != RELANCE:
            sys.exit(r.returncode)
        print("Le code de l'atelier a changé : je le relance.")
        env["ATELIER_RELANCE"] = "1"                 # (sans rouvrir d'onglet : la page se reconnecte toute seule)


def rendu(d, f, autres):
    vp = os.path.join(d, "voix_plans")
    mp3 = sorted(x for x in os.listdir(d) if x.lower().endswith((".mp3", ".wav")) and x.startswith("voix"))
    voix = ["--voix-plans", vp] if os.path.isdir(vp) else (["--voix", *[os.path.join(d, x) for x in mp3]] if mp3 else [])
    if not voix:
        print("Pas de voix (voix_plans/ ou voix*.mp3) : brouillon aux durées estimées.")
    lancer(os.path.join(S, "film.py"), f, "--bible", CHARTE, "--sortie", os.path.join(d, "rendu"),
           "--workers", str(WORKERS), *voix, *autres)


def finir(d, f, autres, avec_voix=False):
    """Jusqu'au MP4 et à ses textes de publication, en s'arrêtant à la première chose à corriger (--forcer : rendre malgré
    les alertes des images). « finir » (l'atelier : « Créer la vidéo ») ne touche pas à la voix, qui est payante et se
    demande à part ; « tout » la génère aussi."""
    forcer = "--forcer" in autres
    autres = [x for x in autres if x != "--forcer"]
    n, total = iter(range(1, 6)), 5 if avec_voix else 4
    print(f"== {next(n)}/{total} Vérifier (la Parole, le message, la structure)")
    lancer(os.path.join(S, "verifier_film.py"), f, "--bible", CHARTE)
    if avec_voix and cle_elevenlabs():
        print(f"== {next(n)}/{total} Voix (ElevenLabs : seuls les plans changés sont refaits)")
        lancer(os.path.join(S, "voix.py"), f)
    elif avec_voix:
        print(f"== {next(n)}/{total} Voix : pas de clé ElevenLabs dans .env — voix à générer à la main, sinon brouillon aux durées estimées")
    print(f"== {next(n)}/{total} Contrôle des images (cadrage, sauts)")
    alertes = apercu(d, f)
    if alertes and not forcer:
        sys.exit(f"{len(alertes)} image(s) à revoir avant le MP4 (ou : python vf.py {'tout' if avec_voix else 'finir'} {os.path.relpath(d, RACINE)} --forcer)")
    print(f"== {next(n)}/{total} Le MP4 (seuls les plans changés sont refaits)")
    rendu(d, f, autres)
    print(f"== {next(n)}/{total} Les textes de publication")
    lancer(os.path.join(S, "livrables.py"), f, arret=False)


def principal():
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help", "aide"):
        print(__doc__)
        return
    cmd, reste = sys.argv[1], sys.argv[2:]
    if cmd == "docteur":
        return docteur()
    if cmd == "nouvelle":
        return nouvelle(reste[0])
    if cmd == "empaqueter":
        return empaqueter()
    if cmd == "interface":
        return interface(reste)
    if cmd == "idees":
        sys.exit(lancer(os.path.join(S, "idees.py"), "--racine", RACINE, *reste, arret=False))
    if cmd == "analyser":
        sys.exit(lancer(os.path.join(S, "analyse.py"), "--racine", RACINE, *reste, arret=False))
    if cmd == "session":
        sys.exit(lancer(os.path.join(S, "session.py"), "--racine", RACINE, *reste, arret=False))
    if cmd == "vue":
        sys.exit(lancer(os.path.join(S, "session.py"), "--racine", RACINE, "--bible", CHARTE, "--vue", arret=False))
    if cmd == "bible":
        sys.exit(lancer(os.path.join(S, "bible.py"), *reste, arret=False))
    if cmd == "tests":
        sys.exit(subprocess.run([PY, "-m", "unittest", "discover", "-s", os.path.join(S, "tests"), *reste], cwd=RACINE).returncode)
    if cmd == "atlas":
        sys.exit(lancer(os.path.join(S, "atlas.py"), *reste))
    if cmd == "banc":
        if not reste:
            sys.exit("Indique le banc, ex. : python vf.py banc etreinte")
        sys.exit(banc(reste[0]))
    if not reste and cmd in ("reference", "comparer"):
        reste = [EXEMPLE]
    if not reste:
        sys.exit("Indique le dossier de la vidéo, ex. : python vf.py studio videos/v04")
    d, f = dossier_video(reste[0])
    autres = reste[1:]
    if cmd == "verifier":
        lancer(os.path.join(S, "verifier_film.py"), f, "--bible", CHARTE)
    elif cmd == "studio":
        interface(["--video", os.path.basename(d), *autres])
    elif cmd == "apercu":
        plans = [x for x in autres if not x.startswith("-")]
        apercu(d, f, plans[0] if plans else None)
        print("Regarde :", os.path.join(d, "apercu", "planche.png"))
    elif cmd == "realiser":
        lancer(os.path.join(S, "realisateur.py"), f, *autres)
    elif cmd == "livrables":
        lancer(os.path.join(S, "livrables.py"), f)
    elif cmd == "tout":
        finir(d, f, autres, avec_voix=True)
    elif cmd == "finir":
        finir(d, f, autres)
    elif cmd == "reference":
        apercu(d, f)
        lancer(os.path.join(S, "non_regression.py"), "figer", os.path.join(d, "apercu"), os.path.join(d, "reference"))
    elif cmd == "comparer":
        apercu(d, f)
        lancer(os.path.join(S, "non_regression.py"), "comparer", os.path.join(d, "reference"), os.path.join(d, "apercu"),
               "--sortie", os.path.join(d, "apercu", "comparaison.png"))
    elif cmd == "voix":
        lancer(os.path.join(S, "voix.py"), f, *autres)
    elif cmd == "rendu":
        rendu(d, f, autres)
    else:
        sys.exit(f"Commande inconnue : {cmd}\n{__doc__}")


if __name__ == "__main__":
    principal()
