#!/usr/bin/env python3
"""L'atelier : l'interface de l'outil. La vidéo se joue et se corrige à la souris dans le navigateur ; un bouton par étape
(mise en scène, vérification, voix, contrôles, rendu, publication).

    python vf.py interface                 → ouvre l'atelier (toutes les vidéos)
    python vf.py studio videos/v04         → l'ouvre directement sur une vidéo

Le serveur n'écoute que cet ordinateur (127.0.0.1). Il n'écrit que dans videos/<nom>/ (video.json, et l'historique dans
.atelier/) ; tout le reste passe par les commandes de vf.py, une à la fois. La clé ElevenLabs ne passe jamais par lui.
Claude dans l'atelier (assistant.py) : claude -p, confiné à la vidéo ; pendant qu'il y travaille, elle ne s'écrit pas ici.
"""
import argparse
import glob
import hashlib
import http.server
import json
import mimetypes
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

ICI = os.path.dirname(os.path.abspath(__file__))
SKILL = os.path.dirname(ICI)
sys.path.insert(0, ICI)
import analyse as AN                        # noqa: E402
import idees as ID                          # noqa: E402
from assistant import Assistant              # noqa: E402
import livrables as LV                       # noqa: E402
from direct import FilmDirect                # noqa: E402
from film import MUSIQUE as FILM_MUSIQUE, videos_finies  # noqa: E402
from noyau.audio import NIVEAU_MUSIQUE_DB     # noqa: E402
from noyau import Refus, arreter_arbre, lire_json, remplacer  # noqa: E402
from noyau import bible as BIB               # noqa: E402
from noyau import voix_plans as VP           # noqa: E402
from noyau import session as SE              # noqa: E402
from voix import API as ELEVENLABS, lire_env, lire_refus, dire_refus, importer_complete as importer_voix_complete  # noqa: E402

NOM = re.compile(r"^[a-z0-9][a-z0-9_-]{0,60}$")
STATIQUES = ("scripts/atelier/", "scripts/film/web/", "assets/polices/", "assets/identite/")          # les seuls dossiers servis tels quels
MEDIAS = re.compile(r"^((apercu|rendu|reference)/[\w.-]+\.(png|jpg|mp4|txt)|voix_plans/\d{2}\.mp3|musique\.mp3|video_voix_elevenlabs\.txt|\.atelier/claude/vue-\d+\.png)$")        # ce qu'on peut lire dans le dossier d'une vidéo
VERSION = re.compile(r"^\d{8}-\d{6}\.json$")      # une version gardée (dans .atelier/, à côté de l'historique de Claude)
CORPS_MAX = 8 * 1024 * 1024                  # octets
VOIX_MAX = 40 * 1024 * 1024                  # octets : un fichier de voix importé
MUSIQUE_MAX = 60 * 1024 * 1024               # octets : un morceau de musique importé
AUDIO = {"audio/mpeg": ".mp3", "audio/mp3": ".mp3", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/wave": ".wav", "audio/mp4": ".m4a",
         "audio/x-m4a": ".m4a", "audio/aac": ".aac", "audio/ogg": ".ogg", "audio/webm": ".webm", "audio/flac": ".flac"}
CORBEILLE = ".corbeille"                     # dans videos/ : ce qu'on supprime s'y range, et s'en ressort
DANS_CORBEILLE = re.compile(r"^([a-z0-9][a-z0-9_-]{0,60})__(\d{8}-\d{6})$")
IDEE_MAX, IDEES_MAX = 2000, 300               # caractères par idée ; idées gardées
CREDITS_CACHE = 60                           # s : on ne redemande pas ses crédits à ElevenLabs à chaque clic
NOTER_PAS = 5                                # s entre deux nouvelles d'une commande en cours, pour Claude
RELANCE, RELANCE_PAS = 75, 1.5               # code de sortie « relance-moi » (vf.py interface) ; s entre deux regards sur le code
FRONT = ("atelier/*.js", "atelier/*.css", "atelier/*.html", "film/web/*.js", "film/web/*.css", "../assets/identite/*.css")      # ce que la page charge : changé → elle se recharge
HISTORIQUE, ENTRE_VERSIONS = 40, 60          # versions gardées ; secondes entre deux versions gardées
LIGNES_MAX = 2000
COMMANDES = {                                # ce que l'interface peut lancer : nom → arguments de vf.py
    "realiser": lambda d, o: ["realiser", d, "--appliquer"],
    "apercu": lambda d, o: ["apercu", d] + ([str(int(o["plan"]))] if o.get("plan") else []),
    "voix": lambda d, o: ["voix", d] + (["--plan", str(int(o["plan"]))] if o.get("plan") else []),
    "rendu": lambda d, o: ["rendu", d],
    "finir": lambda d, o: ["finir", d] + (["--forcer"] if o.get("forcer") else []),          # « Créer la vidéo » : images contrôlées → MP4 → textes
    "livrables": lambda d, o: ["livrables", d],
    "idees": lambda d, o: ["idees"] + (["--theme", str(o["theme"]).strip()[:1000]] if str(o.get("theme") or "").strip() else []),
    "analyser": lambda d, o: ["analyser"] + (["--video", o["video"]] if NOM.match(str(o.get("video") or "")) else []),
}
GLOBALES = {"idees", "analyser"}             # les commandes qui ne portent sur aucune vidéo
IDENT = re.compile(r"^[0-9a-f]{8}$")


def empreinte(chemin):
    with open(chemin, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()[:12]


def moteur_modifie():
    return max(os.path.getmtime(x) for x in glob.glob(os.path.join(ICI, "film", "web", "*.js")) + glob.glob(os.path.join(ICI, "film", "web", "*.css")))


# ---------------------------------------------------------------------- les travaux (une commande à la fois)
class Travaux:
    def __init__(self, racine):
        self.racine, self.verrou, self.courant, self.processus, self.numero = racine, threading.Lock(), None, None, 0
        self.videos = os.path.join(racine, "videos")

    def occupe(self):
        return bool(self.courant and not self.courant["fini"])

    def noter(self, t):
        try:
            SE.noter_travail(self.videos, t)
        except OSError as e:                             # (Claude ne saura pas où en est la commande : ce n'est pas grave pour elle)
            print(f"!! session : {e}", file=sys.stderr)

    def lancer(self, quoi, nom, dossier, options):
        with self.verrou:
            if self.courant and not self.courant["fini"]:
                raise Refus(409, f"« {self.courant['quoi']} » est déjà en cours sur {self.courant['nom']} : attends la fin ou arrête-le")
            self.numero += 1
            self.courant = {"id": self.numero, "quoi": quoi, "nom": nom, "lignes": [], "oubliees": 0, "fini": False, "code": None, "debut": time.time(), "arrete": False}
            args = [sys.executable, "-u", os.path.join(self.racine, "vf.py"), *COMMANDES[quoi](dossier, options)]
            self.processus = subprocess.Popen(args, cwd=self.racine, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                              text=True, encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONUNBUFFERED="1", PYTHONIOENCODING="utf-8"))
            threading.Thread(target=self._suivre, args=(self.courant, self.processus), daemon=True).start()
            self.noter(self.courant)
            return self.courant

    def _suivre(self, t, p):
        note = time.time()
        with p.stdout:
            for ligne in p.stdout:
                ligne = ligne.rstrip()
                if time.time() - note > NOTER_PAS:          # (Claude voit une commande longue avancer)
                    self.noter(t)
                    note = time.time()
                if ligne:
                    t["lignes"].append(ligne)
                    trop = max(0, len(t["lignes"]) - LIGNES_MAX)
                    t["oubliees"] += trop
                    del t["lignes"][:trop]
        t["code"] = p.wait()
        t["duree"] = time.time() - t["debut"]
        t["fini"] = True
        self.noter(t)

    def arreter(self):
        t, p = self.courant, self.processus
        if not t or t["fini"]:
            return
        t["arrete"] = True
        arreter_arbre(p)

    def etat(self, depuis=0):
        t = self.courant
        if not t:
            return {"id": 0, "fini": True, "lignes": []}
        return dict({k: v for k, v in t.items() if k != "lignes"}, lignes=t["lignes"][max(0, depuis - t["oubliees"]):], total_lignes=t["oubliees"] + len(t["lignes"]), ecoule=t.get("duree") or time.time() - t["debut"])


# ---------------------------------------------------------------------- les vidéos
class Atelier:
    def __init__(self, racine, charte):
        self.racine, self.charte = racine, charte
        self.videos = os.path.join(racine, "videos")
        self.travaux, self.jeton, self.directs = Travaux(racine), os.environ.get("ATELIER_JETON") or secrets.token_urlsafe(24), {}      # (le même jeton après une relance : la page ouverte continue)
        self.carnet, self.credits, self.assistant = Carnet(self.videos), Credits(racine), Assistant(racine, charte)
        self.assistant.peut = lambda nom: not self.commande_sur(nom)        # (une reprise tout seul n'arrive jamais au milieu d'un rendu)
        self.verrou = threading.Lock()

    def dossier(self, nom):
        if not NOM.match(nom or ""):
            raise Refus(400, "nom de vidéo invalide (lettres minuscules, chiffres, tirets)")
        d = os.path.join(self.videos, nom)
        if not os.path.exists(os.path.join(d, "video.json")):
            raise Refus(404, f"la vidéo « {nom} » n'existe pas")
        return d

    def fichier(self, nom):
        return os.path.join(self.dossier(nom), "video.json")

    def direct(self, nom):
        f = self.fichier(nom)
        return self.directs.setdefault(nom, FilmDirect(f, self.charte))

    # ---------------------------------------------------------------- lire
    def liste(self):
        out = []
        for f in sorted(glob.glob(os.path.join(self.videos, "*", "video.json"))):
            nom = os.path.basename(os.path.dirname(f))
            if NOM.match(nom):
                try:
                    out.append(self.resume(nom))
                except Exception as e:                   # noqa: BLE001 (une vidéo abîmée ne cache jamais les autres)
                    out.append({"nom": nom, "titre": nom, "erreur": f"{type(e).__name__} : {e}", "plans": 0, "modifie": os.path.getmtime(f), "images": [], "videos": [], "voix": None})
        return sorted(out, key=lambda v: -v["modifie"])

    def resume(self, nom):
        d, f = self.dossier(nom), self.fichier(nom)
        try:
            film = lire_json(f)
        except ValueError as e:
            return {"nom": nom, "titre": nom, "erreur": f"video.json illisible : {e}", "plans": 0, "modifie": os.path.getmtime(f), "images": [], "videos": []}
        direct = self.direct(nom)
        resolu = direct.resolu()
        images = [os.path.basename(x) for x in sorted(glob.glob(os.path.join(d, "apercu", "t_*.png")))]
        mp4 = videos_finies(os.path.join(d, "rendu"))
        voix, neuf, pub = VP.etat(film, direct.voix), max(os.path.getmtime(f), moteur_modifie()), AN.lire(d, film)      # un MP4 d'avant le texte OU d'avant le moteur est à refaire
        return {"nom": nom, "titre": film.get("titre") or nom, "passage": film.get("passage", ""), "dosage": film.get("dosage", "recit"),
                "plans": len(film.get("plans", [])), "duree": resolu.get("_total") if not resolu.get("erreur") else None, "erreur": resolu.get("erreur"),
                "modifie": os.path.getmtime(f), "images": images,
                "videos": [{"fichier": os.path.basename(x), "modifie": os.path.getmtime(x), "a_jour": os.path.getmtime(x) >= neuf, "octets": os.path.getsize(x)} for x in mp4],
                "voix": {"etats": voix, "a_dire": sum(e != "muet" for e in voix), "a_jour": voix.count("a_jour"),
                         "caracteres": sum(len(p.get("texte", "")) for p, e in zip(film.get("plans", []), voix) if e in ("absente", "perimee"))},
                "livrables": os.path.exists(os.path.join(d, "livrables.txt")), "version": empreinte(f),
                "publication": pub, "chiffres": AN.bilan(pub),
                "notes": sum(bool(str(p.get("note") or "").strip()) for p in film.get("plans", [])), "claude": self.assistant.en_bref(nom),
                "couverture": os.path.getmtime(os.path.join(d, "rendu", "couverture.png")) if os.path.exists(os.path.join(d, "rendu", "couverture.png")) else None,
                "musique": self.musique(nom)}

    def film(self, nom):
        f = self.fichier(nom)
        return {"nom": nom, "film": lire_json(f), "version": empreinte(f), "resume": self.resume(nom)}

    def verifier(self, nom):
        lignes, out = self.direct(nom).verifier().splitlines(), {"points": [], "score": None, "bilan": ""}
        for x in lignes:
            m = re.match(r"(ERREUR|ALERTE) : (.*)", x)
            if m:
                plan = re.search(r"\bplans? (\d+)", m.group(2))
                out["points"].append({"niveau": m.group(1).lower(), "texte": m.group(2), "plan": int(plan.group(1)) if plan else None})
            elif x.startswith("SCORE"):
                out["score"] = int(re.search(r"(\d+)/100", x).group(1))
        if out["score"] is None:
            out["bilan"] = "\n".join(lignes[-12:])
        return out

    def publier(self, nom):
        texte, err, manque = LV.livrables(lire_json(self.fichier(nom)))
        blocs, courant = {}, None
        for ligne in texte.splitlines():
            if ligne in ("DESCRIPTION", "HASHTAGS", "COMMENTAIRE À ÉPINGLER", "RAPPEL", "JOURNAL"):
                courant = ligne
                blocs[courant] = ""
            elif courant and ligne:
                blocs[courant] += ("\n" if blocs[courant] else "") + ligne
        return {"blocs": blocs, "erreurs": err, "manque": manque}

    # ---------------------------------------------------------------- écrire
    def enregistrer(self, nom, corps):
        film, f = corps.get("film"), self.fichier(nom)
        if not isinstance(film, dict) or not isinstance(film.get("plans"), list) or not all(isinstance(p, dict) for p in film["plans"]):
            raise Refus(400, "ce n'est pas un film (il manque la liste des plans)")
        self.pas_pendant_claude(nom)
        with self.verrou:
            if corps.get("version") != empreinte(f):
                raise Refus(409, "la vidéo a été modifiée ailleurs (par Claude ou dans un éditeur)", **self.film(nom))
            self._garder_version(f)
            tmp = f + ".tmp"
            with open(tmp, "w", encoding="utf-8", newline="\n") as s:
                json.dump(film, s, ensure_ascii=False, indent=1)
            remplacer(tmp, f)
        return {"version": empreinte(f)}

    @staticmethod
    def _versions(d):
        return sorted(os.path.join(d, x) for x in os.listdir(d) if VERSION.match(x)) if os.path.isdir(d) else []

    def _garder_version(self, f, force=False):
        """Une version de plus (au plus une par minute, sauf avant une demande à Claude) ; renvoie son nom."""
        d = os.path.join(os.path.dirname(f), ".atelier")
        os.makedirs(d, exist_ok=True)
        versions = self._versions(d)
        if versions and time.time() - os.path.getmtime(versions[-1]) < ENTRE_VERSIONS and not force:
            return None
        nom = time.strftime("%Y%m%d-%H%M%S") + ".json"
        shutil.copyfile(f, os.path.join(d, nom))
        for vieux in [v for v in versions if os.path.basename(v) != nom][:max(0, len(versions) + 1 - HISTORIQUE)]:
            os.remove(vieux)
        return nom

    def versions(self, nom):
        d = os.path.join(self.dossier(nom), ".atelier")
        out = []
        for f in reversed(self._versions(d)):
            film = lire_json(f)
            out.append({"fichier": os.path.basename(f), "quand": os.path.getmtime(f), "plans": len(film.get("plans", [])), "titre": film.get("titre", "")})
        return out

    def revenir(self, nom, corps):
        v = str(corps.get("fichier") or "")
        if not re.match(r"^\d{8}-\d{6}\.json$", v):
            raise Refus(400, "version inconnue")
        source, f = os.path.join(self.dossier(nom), ".atelier", v), self.fichier(nom)
        if not os.path.exists(source):
            raise Refus(404, "cette version n'existe plus")
        self.pas_pendant_claude(nom)
        with self.verrou:
            film = lire_json(source)
            shutil.copyfile(f, os.path.join(os.path.dirname(source), time.strftime("%Y%m%d-%H%M%S") + ".json"))      # on peut revenir du retour
            with open(f, "w", encoding="utf-8", newline="\n") as s:
                json.dump(film, s, ensure_ascii=False, indent=1)
        return self.film(nom)

    def creer(self, corps):
        nom = str(corps.get("nom") or "")
        if not NOM.match(nom):
            raise Refus(400, "nom invalide : lettres minuscules, chiffres et tirets (par exemple v09-pardon)")
        if os.path.exists(os.path.join(self.videos, nom)):
            raise Refus(409, f"« {nom} » existe déjà")
        r = subprocess.run([sys.executable, os.path.join(self.racine, "vf.py"), "nouvelle", nom], cwd=self.racine, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode:
            raise Refus(500, (r.stdout + r.stderr).strip())
        f = self.fichier(nom)
        film = lire_json(f)
        for cle in ("titre", "passage", "dosage"):
            if isinstance(corps.get(cle), str):
                film[cle] = corps[cle].strip()
        with open(f, "w", encoding="utf-8", newline="\n") as s:
            json.dump(film, s, ensure_ascii=False, indent=1)
        return {"nom": nom}

    def commande_sur(self, nom):
        t = self.travaux.courant
        return bool(t and not t["fini"] and t["nom"] == nom)

    def occupee(self, nom):
        """Une commande ou Claude travaillent sur cette vidéo : on n'y lance rien d'autre."""
        t = self.travaux.courant
        if self.commande_sur(nom):
            raise Refus(409, f"« {t['quoi']} » est en cours sur cette vidéo : attends la fin ou arrête-le")
        self.pas_pendant_claude(nom)

    def pas_pendant_claude(self, nom):
        if self.assistant.sur(nom):
            raise Refus(423, "Claude travaille sur cette vidéo : attends qu'il ait fini, ou arrête-le")

    # ---------------------------------------------------------------- Claude dans l'atelier (assistant.py)
    def claude(self, nom, corps):
        f = self.fichier(nom)
        self.occupee(nom)
        return self.assistant.demander(nom, f, corps, garder=lambda: self._garder_version(f, force=True))

    def claude_etat(self, nom):
        self.dossier(nom)
        return self.assistant.etat(nom)

    def claude_reprendre(self, nom, corps):
        self.dossier(nom)
        self.occupee(nom)
        return self.assistant.reprendre(nom, self._ident(corps))

    def claude_auto(self, nom, corps):
        self.dossier(nom)
        return self.assistant.reprise_auto(nom, self._ident(corps), bool(corps.get("auto")))

    @staticmethod
    def _ident(corps):
        if not isinstance(corps.get("id"), int):
            raise Refus(400, "demande inconnue")
        return corps["id"]

    def claude_oublier(self, nom):
        self.dossier(nom)
        return self.assistant.oublier(nom)

    # ---------------------------------------------------------------- la corbeille (supprimer se rattrape)
    def supprimer(self, nom):
        d = self.dossier(nom)
        self.occupee(nom)
        with self.verrou:
            c = os.path.join(self.videos, CORBEILLE)
            os.makedirs(c, exist_ok=True)
            cle = f"{nom}__{time.strftime('%Y%m%d-%H%M%S')}"
            shutil.move(d, os.path.join(c, cle))
            self.directs.pop(nom, None)
        return {"corbeille": cle}

    def corbeille(self):
        out, c = [], os.path.join(self.videos, CORBEILLE)
        for cle in sorted(os.listdir(c), reverse=True) if os.path.isdir(c) else []:
            m, f = DANS_CORBEILLE.match(cle), os.path.join(c, cle, "video.json")
            if not m or not os.path.exists(f):
                continue
            try:
                titre = lire_json(f).get("titre") or m.group(1)
            except ValueError:
                titre = m.group(1)
            out.append({"cle": cle, "nom": m.group(1), "titre": titre, "quand": os.path.getmtime(os.path.join(c, cle))})
        return out

    def remettre(self, corps):
        cle = str(corps.get("cle") or "")
        m = DANS_CORBEILLE.match(cle)
        source = os.path.join(self.videos, CORBEILLE, cle)
        if not m or not os.path.isdir(source):
            raise Refus(404, "elle n'est plus dans la corbeille")
        with self.verrou:
            nom = m.group(1)
            for k in range(2, 100):                          # son nom a été repris entre-temps : on en prend un voisin
                if not os.path.exists(os.path.join(self.videos, nom)):
                    break
                nom = f"{m.group(1)}-{k}"
            shutil.move(source, os.path.join(self.videos, nom))
        return {"nom": nom}

    def vider_corbeille(self):
        c = os.path.join(self.videos, CORBEILLE)
        n = 0
        for cle in os.listdir(c) if os.path.isdir(c) else []:
            if DANS_CORBEILLE.match(cle):
                shutil.rmtree(os.path.join(c, cle))
                n += 1
        return {"videes": n}

    def prochain_nom(self, reste):
        n = max([int(m.group(1)) for x in os.listdir(self.videos) for m in [re.match(r"^v(\d+)", x)] if m] + [0]) + 1
        return f"v{n:02d}" + (f"-{reste}" if reste else "")

    def dupliquer(self, nom, corps):
        """Une nouvelle vidéo qui part de celle-ci (ses personnages, ses lieux, son texte) — sans sa voix, ses rendus, sa publication."""
        film = lire_json(self.fichier(nom))
        with self.verrou:
            neuf = self.prochain_nom(re.sub(r"^v\d+-?", "", nom)[:40].strip("-"))
            os.makedirs(os.path.join(self.videos, neuf))
            film.pop("publication", None)
            film["titre"] = (film.get("titre") or nom) + " (copie)"
            with open(os.path.join(self.videos, neuf, "video.json"), "w", encoding="utf-8", newline="\n") as s:
                json.dump(film, s, ensure_ascii=False, indent=1)
        return {"nom": neuf}

    # ---------------------------------------------------------------- un vrai morceau de musique, sous la voix (rien de fabriqué)
    def pas_pendant_le_rendu(self, nom):
        """La musique ne change pas pendant que le rendu la mixe (pendant le reste — les textes de publication, Claude —, si)."""
        t = self.travaux.courant
        if t and not t["fini"] and t["nom"] == nom and t["quoi"] in ("rendu", "finir"):
            raise Refus(409, "le rendu est en cours : change la musique quand il aura fini")

    def musique(self, nom):
        """Le morceau choisi pour cette vidéo (son nom d'origine, sa durée), ou None : la musique s'ajoute alors dans TikTok."""
        f = os.path.join(self.dossier(nom), FILM_MUSIQUE)
        if not os.path.exists(f):
            return None
        info = os.path.join(self.dossier(nom), FILM_MUSIQUE + ".json")
        try:
            d = lire_json(info) if os.path.exists(info) else {}
        except ValueError:
            d = {}
        return {"nom": d.get("nom") or "musique.mp3", "duree": d.get("duree"), "modifie": os.path.getmtime(f), "niveau_defaut": NIVEAU_MUSIQUE_DB}

    def importer_musique(self, nom, typ, octets, nom_fichier):
        d = self.dossier(nom)
        self.pas_pendant_le_rendu(nom)
        if (typ or "").split(";")[0].strip().lower() not in AUDIO:
            raise Refus(415, "envoie un fichier audio (mp3, wav, m4a…)")
        if not octets:
            raise Refus(400, "le fichier est vide")
        if not shutil.which("ffmpeg"):
            raise Refus(500, "ffmpeg manque (python vf.py docteur)")
        entree = os.path.join(d, ".import-musique")
        with open(entree, "wb") as s:
            s.write(octets)
        try:                                       # en mp3 stéréo 48 kHz : un fichier abîmé est refusé ICI, pas au rendu
            r = subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", entree, "-vn", "-ac", "2", "-ar", "48000", "-codec:a", "libmp3lame", "-q:a", "2", "-f", "mp3", "-"],
                               capture_output=True)
            duree = re.search(r"Duration: (\d+):(\d+):([\d.]+)", subprocess.run(["ffmpeg", "-i", entree], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr)
        finally:
            os.remove(entree)
        if r.returncode or not r.stdout:
            raise Refus(400, "ce fichier ne se lit pas comme de l'audio")
        with open(os.path.join(d, FILM_MUSIQUE), "wb") as s:
            s.write(r.stdout)
        secondes = int(duree.group(1)) * 3600 + int(duree.group(2)) * 60 + float(duree.group(3)) if duree else None
        with open(os.path.join(d, FILM_MUSIQUE + ".json"), "w", encoding="utf-8") as s:
            json.dump({"nom": re.sub(r"[\x00-\x1f]", "", nom_fichier or "")[:120] or "musique", "duree": secondes}, s, ensure_ascii=False)
        return {"musique": self.musique(nom), "resume": self.resume(nom)}

    def retirer_musique(self, nom):
        d = self.dossier(nom)
        self.pas_pendant_le_rendu(nom)
        for f in (FILM_MUSIQUE, FILM_MUSIQUE + ".json"):
            if os.path.exists(os.path.join(d, f)):
                os.remove(os.path.join(d, f))
        return {"musique": None, "resume": self.resume(nom)}

    # ---------------------------------------------------------------- une voix enregistrée ailleurs, pour un plan
    def importer_voix_complete(self, nom, typ, octets):
        """La voix de toute la vidéo en UN fichier (le site d'ElevenLabs, un téléphone) : découpée sur ses pauses, plan par plan."""
        d = self.dossier(nom)
        self.occupee(nom)
        ext = AUDIO.get((typ or "").split(";")[0].strip().lower())
        if not ext:
            raise Refus(415, "envoie un fichier audio (mp3, wav, m4a…)")
        if not octets:
            raise Refus(400, "le fichier est vide")
        entree = os.path.join(d, ".import-voix" + ext)
        with open(entree, "wb") as s:
            s.write(octets)
        try:
            poses, remarques = importer_voix_complete(self.fichier(nom), entree)
        except ValueError as e:
            raise Refus(400, str(e)) from e
        finally:
            os.remove(entree)
        return {"plans": poses, "remarques": remarques, "resume": self.resume(nom)}

    def importer_voix(self, nom, n, typ, octets):
        film, d = lire_json(self.fichier(nom)), self.dossier(nom)
        self.occupee(nom)
        if not str(n).isdigit() or not 1 <= int(n) <= len(film.get("plans", [])):
            raise Refus(404, "ce plan n'existe pas")
        i, texte = int(n) - 1, film["plans"][int(n) - 1].get("texte", "")
        if not texte.strip():
            raise Refus(400, "ce plan ne dit rien : pas de voix à poser")
        ext = AUDIO.get((typ or "").split(";")[0].strip().lower())
        if not ext:
            raise Refus(415, "envoie un fichier audio (mp3, wav, m4a…)")
        if not octets:
            raise Refus(400, "le fichier est vide")
        # tout passe par ffmpeg : un enregistrement de téléphone devient un mp3, et un fichier abîmé est refusé ICI (pas au rendu)
        if not shutil.which("ffmpeg") and ext != ".mp3":
            raise Refus(415, "sans ffmpeg, seul un mp3 peut s'importer (python vf.py docteur)")
        if shutil.which("ffmpeg"):
            entree = os.path.join(d, f".import{ext}")
            with open(entree, "wb") as s:
                s.write(octets)
            try:
                r = subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", entree, "-codec:a", "libmp3lame", "-q:a", "2", "-f", "mp3", "-"], capture_output=True)
            finally:
                os.remove(entree)
            if r.returncode or not r.stdout:
                raise Refus(400, "ce fichier ne se lit pas comme de l'audio")
            octets = r.stdout
        VP.importer(os.path.join(d, "voix_plans"), i, texte, octets)
        return {"plan": int(n), "resume": self.resume(nom)}

    # ---------------------------------------------------------------- l'image de couverture (tirée du MP4 tel qu'il sera posté)
    def couverture(self, nom, corps):
        d = self.dossier(nom)
        mp4 = videos_finies(os.path.join(d, "rendu"))
        if not mp4:
            raise Refus(409, "rends d'abord la vidéo : la couverture se prend dans le MP4")
        if not shutil.which("ffmpeg"):
            raise Refus(500, "ffmpeg manque (python vf.py docteur)")
        try:
            t = max(0.0, float(corps.get("t", 0)))
        except (TypeError, ValueError) as e:
            raise Refus(400, "instant invalide") from e
        sortie = os.path.join(d, "rendu", "couverture.png")
        r = subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{t:.3f}", "-i", mp4[0], "-frames:v", "1", sortie], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode or not os.path.exists(sortie):
            raise Refus(500, "l'image n'a pas pu être tirée du MP4 : " + r.stderr.strip()[-300:])
        return {"fichier": "couverture.png", "modifie": os.path.getmtime(sortie)}

    def travail_global(self, corps):
        quoi = corps.get("quoi")
        if quoi not in GLOBALES:
            raise Refus(400, f"commande inconnue : {quoi}")
        self.travaux.lancer(quoi, None, None, corps.get("options") or {})
        return self.travaux.etat()

    # ---------------------------------------------------------------- les idées proposées par Claude
    def proposition(self, corps, garder):
        ident = str(corps.get("id") or "")
        if not IDENT.match(ident):
            raise Refus(400, "proposition inconnue")
        utilisee = bool(corps.get("utilisee"))           # (elle est devenue une vidéo : ni au carnet, ni écartée)
        x = ID.retirer(self.videos, ident, ecarter=not garder and not utilisee)
        if not x:
            raise Refus(404, "cette proposition n'est plus là")
        if garder and not utilisee:                      # au carnet, avec tout ce qu'il faut pour en faire une vidéo
            idee = {"texte": f"{x['titre']} — {x['situation']}" + (f" Première phrase : « {x['premiere_phrase']} »" if x.get("premiere_phrase") else ""),
                    "dosage": x["dosage"], "passage": x["passage"], "quand": time.time()}
            self.carnet.ecrire({"idees": [idee] + self.carnet.lire()})
        return ID.lire(self.videos)

    def travail(self, nom, corps):
        quoi = corps.get("quoi")
        if quoi not in COMMANDES or quoi in GLOBALES:
            raise Refus(400, f"commande inconnue : {quoi}")
        d = self.dossier(nom)
        self.pas_pendant_claude(nom)
        self.travaux.lancer(quoi, nom, d, corps.get("options") or {})
        return self.travaux.etat()

    def lire_capture(self, nom, plateforme, typ, octets):
        """Claude lit les chiffres sur la capture ; ils sont notés aussitôt (Alexis les voit et peut les corriger)."""
        d = self.dossier(nom)
        lu = AN.lire_capture(self.racine, nom, plateforme, typ, octets)
        corps = {"plateforme": plateforme, "chiffres": lu["chiffres"]} | ({"date_plateforme": lu["date"]} if lu["date"] else {})
        return {"publication": AN.modifier(d, corps), "lus": sorted(lu["chiffres"]), "date": lu["date"]}

    def ouvrir(self, nom):
        d = self.dossier(nom)
        if os.name == "nt":
            os.startfile(d)                      # noqa: S606 (le dossier d'une vidéo, vérifié plus haut)
        else:
            subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", d])
        return {"ouvert": True}


# ---------------------------------------------------------------------- le nom du compte (dans la charte : "serie")
SERIE = re.compile(r'("serie"\s*:\s*)"((?:[^"\\]|\\.)*)"')
NOM_COMPTE_MAX = 30                          # caractères : le nom affiché sur TikTok et Instagram


def nom_du_compte(charte):
    if not charte or not os.path.exists(charte):
        return {"nom": ""}
    with open(charte, encoding="utf-8") as f:
        m = SERIE.search(f.read())
    return {"nom": json.loads(f'"{m.group(2)}"') if m else ""}


def poser_nom_du_compte(charte, corps):
    """Le nom s'écrit à sa place dans la charte (le bloc de réglages), rien d'autre n'y bouge."""
    nom = " ".join(str(corps.get("nom") or "").split())[:NOM_COMPTE_MAX]
    if not charte or not os.path.exists(charte):
        raise Refus(409, "la charte du projet est introuvable")
    with open(charte, encoding="utf-8") as f:
        texte = f.read()
    m = SERIE.search(texte)
    if not m:
        raise Refus(409, "la charte n'a pas de réglage « serie »")
    with open(charte + ".tmp", "w", encoding="utf-8", newline="\n") as s:
        s.write(texte[:m.start()] + m.group(1) + json.dumps(nom, ensure_ascii=False) + texte[m.end():])
    remplacer(charte + ".tmp", charte)
    return {"nom": nom}


# ---------------------------------------------------------------------- le carnet d'idées, les crédits de voix, l'installation
class Carnet:
    """Les idées de vidéos (videos/idees.json) : une phrase, un dosage, un passage si on le sait déjà."""
    def __init__(self, videos):
        self.f, self.verrou = os.path.join(videos, "idees.json"), threading.Lock()

    def lire(self):
        return lire_json(self.f) if os.path.exists(self.f) else []

    def ecrire(self, corps):
        idees = corps.get("idees")
        if not isinstance(idees, list) or len(idees) > IDEES_MAX:
            raise Refus(400, "ce n'est pas une liste d'idées")
        propres = []
        for x in idees:
            if not isinstance(x, dict) or not isinstance(x.get("texte"), str) or not x["texte"].strip():
                continue
            propres.append({"id": str(x.get("id") or secrets.token_hex(4))[:16], "texte": x["texte"].strip()[:IDEE_MAX],
                            "dosage": x.get("dosage") if x.get("dosage") in ("recit", "vie", "question") else "recit",
                            "passage": str(x.get("passage") or "").strip()[:80], "quand": float(x.get("quand") or time.time())})
        with self.verrou:
            os.makedirs(os.path.dirname(self.f), exist_ok=True)
            with open(self.f + ".tmp", "w", encoding="utf-8", newline="\n") as s:
                json.dump(propres, s, ensure_ascii=False, indent=1)
            remplacer(self.f + ".tmp", self.f)
        return propres


class Credits:
    """Ce qu'il reste de caractères sur le compte ElevenLabs (la clé reste dans .env : elle ne sort que vers ElevenLabs)."""
    def __init__(self, racine):
        self.racine, self.cache, self.quand = racine, None, 0

    def lire(self):
        if self.cache and time.time() - self.quand < CREDITS_CACHE:
            return self.cache
        lire_env(self.racine)
        cle = os.environ.get("ELEVENLABS_API_KEY", "")
        if not cle or cle == "ta_cle_ici":
            return {"sans_cle": True}
        try:
            req = urllib.request.Request(ELEVENLABS + "/user/subscription", headers={"xi-api-key": cle, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=8) as r:
                d = json.loads(r.read())
        except urllib.error.HTTPError as e:                  # (la clé refusée : on le dit AVANT qu'il lance la voix, avec quoi faire)
            r = lire_refus(e)
            if r["permission"] == "user_read":               # (seulement le forfait qui ne se lit pas : la voix, elle, marche)
                return {"inconnu": True, "raison": "pour voir ici tes caractères restants, donne à ta clé l'accès « Utilisateur » (facultatif)"}
            return {"inconnu": True, "cle_refusee": e.code in (400, 401, 403), "raison": dire_refus(r)}
        except (urllib.error.URLError, OSError, ValueError):
            return {"inconnu": True, "raison": "ElevenLabs ne répond pas"}
        limite, compte = int(d.get("character_limit") or 0), int(d.get("character_count") or 0)
        self.cache, self.quand = {"restants": max(0, limite - compte), "limite": limite, "renouvellement": d.get("next_character_count_reset_unix")}, time.time()
        return self.cache


def installation(racine):
    """Ce que dit python vf.py docteur, ligne par ligne : ✓ prêt, ✗ manque, · optionnel."""
    r = subprocess.run([sys.executable, os.path.join(racine, "vf.py"), "docteur"], cwd=racine, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env=dict(os.environ, PYTHONIOENCODING="utf-8"), timeout=120)
    lignes = []
    for x in (r.stdout + r.stderr).splitlines():
        m = re.match(r"\s*([✓✗·])\s+(.*)", x)
        if m:
            lignes.append({"etat": {"✓": "ok", "✗": "manque", "·": "option"}[m.group(1)], "texte": m.group(2)})
    return {"lignes": lignes, "pret": r.returncode == 0 and not any(x["etat"] == "manque" for x in lignes)}


# ---------------------------------------------------------------------- la Parole et les icônes
def bible(q):
    ref = q.get("ref", [""])[0]
    if ref:
        try:
            return {"ref": BIB.joli(ref), "texte": BIB.texte(ref), "jesus": BIB.paroles_jesus(ref)}
        except BIB.RefInvalide as e:
            raise Refus(404, str(e)) from e
    mots = q.get("mots", [""])[0].strip()
    return {"trouves": [{"ref": BIB.joli(r), "texte": BIB.texte(r)} for r in (BIB.chercher(mots, 20) if len(mots) > 2 else [])]}


def icones(q):
    mot, noms = q.get("mot", [""])[0].strip().lower(), lire_json(os.path.join(SKILL, "assets", "icones", "lucide.json"))
    return {k: v for k, v in noms.items() if not mot or mot in k} if mot else {k: noms[k] for k in list(noms)[:60]}


def lieux_carte():
    geo = lire_json(os.path.join(SKILL, "assets", "geographie", "palestine_1er_siecle.json"))
    return {"lieux": sorted(x["nom"] for x in geo["lieux"]), "cadres": sorted(geo["cadres"])}


def page_scene():
    """La scène : le moteur du rendu, ses modules lus dans tout.js (la même liste partout)."""
    with open(os.path.join(ICI, "film", "web", "tout.js"), encoding="utf-8") as f:
        modules = re.findall(r"'(\w+)'", re.search(r"MODULES = \[(.*?)\]", f.read(), re.S).group(1)) + ["film"]
    scripts = "".join(f'<script src="/scripts/film/web/{m}.js"></script>' for m in modules)
    return ('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Scène</title><link rel="stylesheet" href="/scripts/film/web/film.css">'
            f'<link rel="stylesheet" href="/scripts/atelier/scene.css">{scripts}</head><body><div id="scene"><svg id="monde" width="1080" height="1920" viewBox="0 0 1080 1920" '
            'xmlns="http://www.w3.org/2000/svg"></svg><div id="grain_illus"></div><div id="sous_papier"></div><div id="papier"></div><div id="textes"></div></div></body></html>').encode()


# ---------------------------------------------------------------------- le serveur
CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'"


def gestionnaire(atelier, port):
    hotes = {f"localhost:{port}", f"127.0.0.1:{port}"}
    origines = {f"http://{h}" for h in hotes}

    class H(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):
            pass

        def envoyer(self, corps, typ, code=200):
            """Avec les morceaux (Range) que demandent les lecteurs audio et vidéo pour sauter dans le temps."""
            debut, fin = 0, len(corps) - 1
            rg = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range") or "")
            if rg and corps and code == 200:
                debut = int(rg.group(1)) if rg.group(1) else max(0, len(corps) - int(rg.group(2) or 0))
                fin = min(int(rg.group(2)), len(corps) - 1) if rg.group(1) and rg.group(2) else len(corps) - 1
                code = 206
            morceau = corps[debut:fin + 1]
            try:
                self.send_response(code)
                for k, v in (("Content-Type", typ), ("Content-Length", str(len(morceau))), ("Accept-Ranges", "bytes"), ("Cache-Control", "no-store"),
                             ("Content-Security-Policy", CSP), ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer"),
                             ("X-Frame-Options", "SAMEORIGIN")):
                    self.send_header(k, v)
                if code == 206:
                    self.send_header("Content-Range", f"bytes {debut}-{fin}/{len(corps)}")
                self.end_headers()
                self.wfile.write(morceau)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass                                 # le lecteur a déjà demandé un autre morceau

        def json(self, o, code=200):
            self.envoyer(json.dumps(o, ensure_ascii=False).encode(), "application/json; charset=utf-8", code)

        def fichier(self, base, rel):
            chemin = os.path.realpath(os.path.join(base, *rel.split("/")))
            if not chemin.startswith(os.path.realpath(base) + os.sep) or not os.path.isfile(chemin):
                raise Refus(404, "introuvable")
            typ = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}.get(os.path.splitext(chemin)[1]) or mimetypes.guess_type(chemin)[0] or "application/octet-stream"
            with open(chemin, "rb") as f:
                self.envoyer(f.read(), typ)

        def traiter(self, methode):
            try:
                if self.headers.get("Host") not in hotes:        # (un site malveillant ne peut pas se faire passer pour l'atelier)
                    raise Refus(403, "hôte refusé")
                url = urllib.parse.urlsplit(self.path)
                parts = [urllib.parse.unquote(x) for x in url.path.strip("/").split("/")]
                if methode == "GET":
                    return self.lire(url, parts, urllib.parse.parse_qs(url.query))
                if self.headers.get("Origin") not in origines or self.headers.get("X-Atelier") != atelier.jeton:
                    raise Refus(403, "demande refusée : recharge la page")
                n = int(self.headers.get("Content-Length") or 0)
                if len(parts) == 4 and parts[:2] == ["api", "video"] and parts[3] == "voix-complete":    # toute la voix, en un fichier
                    if n > MUSIQUE_MAX:
                        raise Refus(413, "fichier trop gros (60 Mo au plus)")
                    return self.json(atelier.importer_voix_complete(parts[2], self.headers.get("Content-Type"), self.rfile.read(n)))
                if len(parts) == 4 and parts[:2] == ["api", "video"] and parts[3] == "musique":    # un morceau, tel quel
                    if n > MUSIQUE_MAX:
                        raise Refus(413, "fichier trop gros (60 Mo au plus)")
                    return self.json(atelier.importer_musique(parts[2], self.headers.get("Content-Type"), self.rfile.read(n), urllib.parse.unquote(self.headers.get("X-Nom-Fichier") or "")))
                if len(parts) == 5 and parts[:2] == ["api", "video"] and parts[3] == "capture":    # une capture des statistiques
                    if n > AN.CAPTURE_MAX:
                        raise Refus(413, "image trop grosse (15 Mo au plus)")
                    return self.json(atelier.lire_capture(parts[2], parts[4], self.headers.get("Content-Type"), self.rfile.read(n)))
                if len(parts) == 5 and parts[:2] == ["api", "video"] and parts[3] == "voix":       # un fichier audio, tel quel
                    if n > VOIX_MAX:
                        raise Refus(413, "fichier trop gros (40 Mo au plus)")
                    return self.json(atelier.importer_voix(parts[2], parts[4], self.headers.get("Content-Type"), self.rfile.read(n)))
                if n > CORPS_MAX:
                    raise Refus(413, "trop volumineux")
                try:
                    corps = json.loads(self.rfile.read(n) or b"{}")
                except ValueError as e:
                    raise Refus(400, f"JSON illisible : {e}") from e
                return self.ecrire(parts, corps)
            except Refus as e:
                self.json(e.donnees, e.code)
            except Exception as e:                       # noqa: BLE001 (une requête qui échoue ne doit pas arrêter l'atelier)
                print(f"!! {self.path} : {type(e).__name__} : {e}", file=sys.stderr)
                self.json({"erreur": f"{type(e).__name__} : {e}"}, 500)

        def lire(self, url, parts, q):
            chemin = url.path.lstrip("/")
            if chemin in ("", "index.html"):
                with open(os.path.join(ICI, "atelier", "index.html"), encoding="utf-8") as f:
                    return self.envoyer(f.read().replace("{{JETON}}", atelier.jeton).encode(), "text/html; charset=utf-8")
            if chemin == "scene.html":
                return self.envoyer(page_scene(), "text/html; charset=utf-8")
            if chemin.startswith(STATIQUES):
                return self.fichier(SKILL, chemin)
            if parts[0] != "api":
                raise Refus(404, "introuvable")
            simples = {"videos": atelier.liste, "bible": lambda: bible(q), "icones": lambda: icones(q), "carte": lieux_carte,
                       "travail": lambda: atelier.travaux.etat(int(q.get("depuis", ["0"])[0])), "corbeille": atelier.corbeille,
                       "idees": atelier.carnet.lire, "credits": atelier.credits.lire, "installation": lambda: installation(atelier.racine),
                       "outil": lambda: {"version": version_front()}, "propositions": lambda: ID.lire(atelier.videos),
                       "analyses": lambda: AN.page(atelier.videos), "identite": lambda: nom_du_compte(atelier.charte)}
            if len(parts) == 2 and parts[1] in simples:
                return self.json(simples[parts[1]]())
            if len(parts) < 3 or parts[1] != "video":
                raise Refus(404, "introuvable")
            nom, quoi = parts[2], parts[3] if len(parts) > 3 else ""
            if quoi == "audio.wav":
                return self.envoyer(atelier.direct(nom).audio(), "audio/wav")
            if quoi == "media":
                rel = "/".join(parts[4:])
                if not MEDIAS.match(rel):
                    raise Refus(404, "introuvable")
                return self.fichier(atelier.dossier(nom), rel)
            actions = {"": lambda: atelier.film(nom), "resolu": lambda: atelier.direct(nom).resolu(), "verifier": lambda: atelier.verifier(nom),
                       "resume": lambda: atelier.resume(nom), "publier": lambda: atelier.publier(nom), "versions": lambda: atelier.versions(nom), "claude": lambda: atelier.claude_etat(nom),
                       "version": lambda: {"json": empreinte(atelier.fichier(nom)), "resolu": atelier.direct(nom).version()}}
            if quoi not in actions:
                raise Refus(404, "introuvable")
            return self.json(actions[quoi]())

        def ecrire(self, parts, corps):
            if parts == ["api", "videos"]:
                return self.json(atelier.creer(corps), 201)
            if parts == ["api", "travail", "arreter"]:
                atelier.travaux.arreter()
                return self.json({"arrete": True})
            globales = {"corbeille/remettre": lambda: atelier.remettre(corps), "corbeille/vider": atelier.vider_corbeille, "idees": lambda: atelier.carnet.ecrire(corps),
                        "session": lambda: SE.noter(atelier.videos, corps), "travail": lambda: atelier.travail_global(corps),
                        "propositions/garder": lambda: atelier.proposition(corps, True), "propositions/ecarter": lambda: atelier.proposition(corps, False),
                        "propositions/utilisee": lambda: atelier.proposition(corps, False), "claude/arreter": atelier.assistant.arreter,
                        "analyses/lecon": lambda: AN.ajouter_lecon(atelier.videos, atelier.charte, corps.get("id"), corps.get("lecon")),
                        "identite": lambda: poser_nom_du_compte(atelier.charte, corps)}
            if parts[0] == "api" and "/".join(parts[1:]) in globales:
                return self.json(globales["/".join(parts[1:])]())
            if len(parts) >= 3 and parts[:2] == ["api", "video"]:
                nom, quoi = parts[2], "/".join(parts[3:])
                actions = {"": atelier.enregistrer, "travail": atelier.travail, "revenir": atelier.revenir, "ouvrir": lambda n, c: atelier.ouvrir(n),
                           "supprimer": lambda n, c: atelier.supprimer(n), "dupliquer": atelier.dupliquer, "couverture": atelier.couverture,
                           "claude": atelier.claude, "claude/oublier": lambda n, c: atelier.claude_oublier(n),
                           "claude/reprendre": atelier.claude_reprendre, "claude/auto": atelier.claude_auto,
                           "musique/retirer": lambda n, c: atelier.retirer_musique(n),
                           "publication": lambda n, c: AN.modifier(atelier.dossier(n), c)}
                if quoi in actions:
                    return self.json(actions[quoi](nom, corps))
            raise Refus(404, "introuvable")

        def do_GET(self):
            self.traiter("GET")

        def do_POST(self):
            self.traiter("POST")
    return H


_FRONT = {"vu": None, "sure": None}


def imports_manquants():
    """Ce que les modules de l'atelier importent et qui n'existe pas (node --check ne le voit pas, mais la page entière
    tombe : un module qui manque une seule fonction ne se charge pas)."""
    sources = {os.path.basename(f): open(f, encoding="utf-8").read() for f in glob.glob(os.path.join(ICI, "atelier", "*.js"))}
    exports = {f: set(re.findall(r"export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)", s))
                  | {n.strip().split(" as ")[-1] for liste in re.findall(r"export\s*\{([^}]*)\}", s) for n in liste.split(",") if n.strip()}
               for f, s in sources.items()}
    manque = []
    for f, s in sources.items():
        for noms, module in re.findall(r"import\s*\{([^}]+)\}\s*from\s*'\./([\w.]+)'", s):
            manque += [f"{f} : {n} ({module})" for n in (x.strip().split(" as ")[0] for x in noms.split(",")) if n and n not in exports.get(module, ())]
        corps = re.sub(r"^import .*$", "", s, flags=re.M)          # (« from './etat.js' » n'est pas un appel à etat.js)
        for alias, module in re.findall(r"import \* as (\w+) from '\./([\w.]+)'", s):
            manque += [f"{f} : {alias}.{n} ({module})" for n in set(re.findall(rf"(?<![\w.]){alias}\.(\w+)", corps)) if n not in exports.get(module, ())]
    return manque


def front_lisible():
    """Chaque script de la page se lit-il ? (node --check ; les modules de l'atelier sous leur vrai nom de module ; et tout
    ce qu'ils importent existe)"""
    manque = imports_manquants()
    if manque:
        print(f"!! la page ne se recharge pas : il manque {', '.join(manque[:3])}", file=sys.stderr)
        return False
    if not shutil.which("node"):
        return True
    with tempfile.TemporaryDirectory(prefix="front_") as d:
        for f in glob.glob(os.path.join(ICI, "atelier", "*.js")) + glob.glob(os.path.join(ICI, "film", "web", "*.js")):
            copie = os.path.join(d, os.path.basename(f) + (".mjs" if os.sep + "atelier" + os.sep in f else ".js"))
            shutil.copyfile(f, copie)
            if subprocess.run(["node", "--check", copie], capture_output=True).returncode:
                print(f"!! la page ne se recharge pas : {os.path.relpath(f, ICI)} ne se lit pas", file=sys.stderr)
                return False
    return True


def version_front():
    """La version de la page que les onglets ouverts suivent : elle ne change que si le nouveau code se lit (sinon, une faute
    de frappe pendant une retouche rechargerait l'atelier d'Alexis sur une page blanche)."""
    v = hashlib.sha1("".join(f"{f}:{os.path.getmtime(f)}" for motif in FRONT for f in sorted(glob.glob(os.path.join(ICI, motif)))).encode()).hexdigest()[:12]
    if v != _FRONT["vu"]:
        _FRONT["vu"] = v
        if front_lisible() or not _FRONT["sure"]:
            _FRONT["sure"] = v
    return _FRONT["sure"]


def sources_python():
    return {f: os.path.getmtime(f) for f in glob.glob(os.path.join(ICI, "*.py")) + glob.glob(os.path.join(ICI, "noyau", "*.py"))}


def code_qui_demarre():
    """Le nouveau code du serveur se charge-t-il ? (importé dans un programme à part.) Sinon, on ne se relance pas : une
    faute de frappe ou un import cassé ne doit jamais fermer l'atelier d'Alexis (vu le 29/11 : un octet nul glissé dans
    atelier.py pendant une retouche l'a fermé)."""
    r = subprocess.run([sys.executable, "-c", f"import sys; sys.path.insert(0, {ICI!r}); import atelier"], cwd=ICI,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        print("!! le nouveau code de l'atelier ne démarre pas : il garde l'ancien jusqu'à ce qu'il soit réparé", file=sys.stderr)
        print(r.stderr.strip()[-600:], file=sys.stderr)
    return r.returncode == 0


def guetter_le_code(srv, atelier):
    """Claude a changé le code du serveur : on s'arrête (sans couper une commande en cours) et vf.py relance l'atelier —
    seulement si ce nouveau code démarre."""
    avant, refuse = sources_python(), None
    while True:
        time.sleep(RELANCE_PAS)
        neuf = sources_python()
        if neuf not in (avant, refuse) and not atelier.travaux.occupe() and not atelier.assistant.occupe():      # (Claude au travail : on attend qu'il ait fini)
            time.sleep(RELANCE_PAS)                      # (un fichier en cours d'écriture : on laisse finir)
            neuf = sources_python()
            if not code_qui_demarre():
                refuse = neuf                            # (on regardera de nouveau dès qu'il changera encore)
                continue
            srv.relancer = True
            srv.shutdown()
            return


class Serveur(http.server.ThreadingHTTPServer):
    daemon_threads = True
    relancer = False

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], ConnectionError):      # un onglet fermé coupe ses connexions : ce n'est pas une erreur
            super().handle_error(request, client_address)


def serveur(racine, charte, port):
    atelier = Atelier(racine, charte)
    return Serveur(("127.0.0.1", port), gestionnaire(atelier, port)), atelier


def deja_ouvert(port):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=3) as r:
            return b'name="jeton"' in r.read(4096)
    except (urllib.error.URLError, OSError):
        return False


def principal():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--racine", required=True, help="la racine du projet (là où sont vf.py et videos/)")
    ap.add_argument("--bible", help="la charte du projet")
    ap.add_argument("--video", help="ouvrir directement cette vidéo")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--sans-navigateur", action="store_true")
    a = ap.parse_args()
    try:
        srv, atelier = serveur(os.path.abspath(a.racine), a.bible, a.port)
    except OSError:
        url = f"http://localhost:{a.port}/" + (f"#/{a.video}" if a.video else "")
        if deja_ouvert(a.port):
            print(f"L'atelier est déjà ouvert : {url}")
            if not a.sans_navigateur:
                webbrowser.open(url)
            return
        sys.exit(f"Le port {a.port} est pris par un autre programme : python vf.py interface --port {a.port + 1}")
    url = f"http://localhost:{a.port}/" + (f"#/{a.video}" if a.video else "")
    print(f"Atelier : {url}   (Ctrl+C pour fermer)")
    if not a.sans_navigateur and not os.environ.get("ATELIER_RELANCE"):
        threading.Timer(.5, lambda: webbrowser.open(url)).start()
    if os.environ.get("ATELIER_JETON"):                 # (lancé par vf.py interface, qui sait le relancer)
        threading.Thread(target=guetter_le_code, args=(srv, atelier), daemon=True).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    srv.server_close()
    if srv.relancer:
        sys.exit(RELANCE)


if __name__ == "__main__":
    principal()
