#!/usr/bin/env python3
"""La voix ElevenLabs, automatiquement, UN FICHIER PAR PLAN (synchro parfaite, rien à découper) :

    python3 scripts/voix.py videos/v03/video.json                 # génère les plans qui manquent ou qui ont changé
    python3 scripts/voix.py videos/v03/video.json --plan 7         # régénère une seule phrase (mal dite, mauvais ton)
    python3 scripts/voix.py videos/v03/video.json --modele eleven_v3   # le modèle le plus expressif (si dispo)
    python3 scripts/film.py videos/v03/video.json --bible charte.md --voix-plans videos/v03/voix_plans --sortie …

Clé : ELEVENLABS_API_KEY (variable d'environnement ou fichier .env du projet — JAMAIS dans git).
Voix : ELEVENLABS_VOICE_ID, sinon celle de « Mes voix » qui porte le nom --nom (défaut « Guillaume - Narrator », la voix
de la charte ; à défaut, la première dont le nom commence par lui, puis le contient).
Réglages « voix bien vivante » (charte) : stabilité 0,40, similarité 0,75, style 0,30, vitesse 1,0.
Chaque phrase connaît la précédente et la suivante (continuité de l'intonation). Un manifeste garde le texte et les
réglages de chaque fichier : relancer ne régénère QUE ce qui a changé (crédits économisés).
"""
import argparse
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from noyau import lire_json  # noqa: E402
from noyau import voix_plans as VP  # noqa: E402
from noyau import mots as TX                 # noqa: E402

API = os.environ.get("ELEVENLABS_API_URL", "https://api.elevenlabs.io/v1")


def lire_env(depart):
    """Charge le premier fichier .env trouvé en remontant depuis le dossier de la vidéo (puis le dossier courant)."""
    for base in (os.path.abspath(depart), os.getcwd()):
        d = base
        while True:
            f = os.path.join(d, ".env")
            if os.path.exists(f):
                for ligne in open(f, encoding="utf-8"):
                    ligne = ligne.strip()
                    if ligne and not ligne.startswith("#") and "=" in ligne:
                        k, v = ligne.split("=", 1)
                        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
                return f
            p = os.path.dirname(d)
            if p == d:
                break
            d = p
    return None


CREER_CLE = ("crée une clé sur elevenlabs.io (Developers → API Keys → Create API key), copie sa valeur complète, qui commence par "
             "« sk_ » (elle n'est montrée qu'une fois), et mets-la dans .env : ELEVENLABS_API_KEY=sk_…")


# les accès d'une clé restreinte, tels que les nomme la page « Modifier la clé API » d'ElevenLabs
ACCES = {"text_to_speech": "« Text to Speech » : Accès", "voices_read": "« Voix » : Lire", "user_read": "« Utilisateur » : Accès"}


def lire_refus(e):
    """La réponse d'ElevenLabs à un refus (son explication est dans le corps, pas dans l'erreur) : à lire une seule fois."""
    try:
        d = json.loads(e.read().decode("utf-8", "replace")).get("detail") or {}
    except (ValueError, AttributeError, OSError):
        d = {}
    d = d if isinstance(d, dict) else {"message": str(d)}
    message = str(d.get("message") or "")
    permission = re.search(r"missing the permission (\w+)", message)
    return {"code": e.code, "statut": str(d.get("status") or d.get("code") or ""), "message": message, "permission": permission.group(1) if permission else None}


def dire_refus(r):
    """Ce qu'ElevenLabs reproche, en français, avec quoi faire."""
    statut, message = r["statut"], r["message"]
    if statut == "api_key_id_used_as_api_key":
        return "La valeur mise dans .env est l'IDENTIFIANT de ta clé ElevenLabs, pas la clé elle-même : " + CREER_CLE
    if r["permission"] or "permission" in statut:                       # (avant la clé fausse : son message parle aussi de « key »)
        acces = ACCES.get(r["permission"], f"« {r['permission'] or '?'} »")
        return f"Il manque à ta clé ElevenLabs l'accès {acces} : sur elevenlabs.io (Developers → API Keys → ta clé → modifier), active-le et enregistre."
    if "library voices" in message.lower() or r["code"] == 402 and "upgrade" in message.lower():
        return ("Ton compte ElevenLabs est gratuit : ElevenLabs n'y autorise pas les voix de la bibliothèque (comme « Guillaume ») "
                "depuis l'outil. Deux solutions : passer au plus petit forfait payant (Starter) — l'atelier fait alors tout tout seul ; "
                "ou générer la voix sur le site elevenlabs.io (le texte prêt à coller est dans video_voix_elevenlabs.txt, à côté de la "
                "vidéo), puis « Importer ma voix » sur chaque plan.")
    if "quota" in statut or "credits" in message.lower():
        return f"Plus assez de caractères sur ton compte ElevenLabs ({message})."
    if "invalid_api_key" in statut or r["code"] == 401 and "key" in message.lower():
        return "ElevenLabs refuse la clé de .env (fausse, supprimée ou mal copiée) : " + CREER_CLE
    return f"ElevenLabs refuse ({r['code']}) : {message or statut or 'sans explication'}"


def expliquer(e):
    return dire_refus(lire_refus(e))


def etat_cle(depart):
    """La clé de .env, essayée auprès d'ElevenLabs avec ce dont la voix a besoin (lire tes voix : gratuit), puis ton forfait
    si elle en a l'accès (facultatif). (True, caractères restants ou None) ; (False, ce qu'il faut faire) ;
    (None, raison) si ElevenLabs ne répond pas ; (None, None) s'il n'y a pas de clé."""
    lire_env(depart)
    cle = os.environ.get("ELEVENLABS_API_KEY", "")
    if not cle or cle == "ta_cle_ici":
        return None, None
    try:
        requete("/voices", cle)
    except urllib.error.HTTPError as e:
        return False, expliquer(e)
    except (urllib.error.URLError, OSError):
        return None, "ElevenLabs ne répond pas"
    try:
        d = json.loads(requete("/user/subscription", cle))
        return True, max(0, int(d.get("character_limit") or 0) - int(d.get("character_count") or 0))
    except (urllib.error.URLError, OSError, ValueError):       # (sans l'accès « Utilisateur » : la voix marche quand même)
        return True, None


def requete(chemin, cle, donnees=None, accept="application/json"):
    req = urllib.request.Request(API + chemin, data=json.dumps(donnees).encode() if donnees is not None else None,
                                 headers={"xi-api-key": cle, "Content-Type": "application/json", "Accept": accept},
                                 method="POST" if donnees is not None else "GET")
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def trouver_voix(cle, nom):
    if os.environ.get("ELEVENLABS_VOICE_ID"):
        return os.environ["ELEVENLABS_VOICE_ID"], "(ELEVENLABS_VOICE_ID)"
    voix = json.loads(requete("/voices", cle)).get("voices", [])
    # le nom exact d'abord (« Guillaume – Narrator », la voix de la charte), puis ce qui commence par lui, puis ce qui le
    # contient : un compte peut avoir plusieurs « Guillaume » (vu le 29/11 : « Narration and voiceover » passait avant)
    pareil = lambda s: re.sub(r"\s+", " ", re.sub(r"[–—-]", "-", s or "")).strip().lower()
    for test in (lambda n: n == pareil(nom), lambda n: n.startswith(pareil(nom)), lambda n: pareil(nom) in n):
        for v in voix:
            if test(pareil(v.get("name"))):
                return v["voice_id"], v["name"]
    noms = ", ".join(v.get("name", "?") for v in voix[:30])
    sys.exit(f"Aucune voix « {nom} » dans tes voix ElevenLabs. Ajoute « Guillaume – Narrator » depuis la Voice Library "
             f"(bouton « Add to my voices »), ou mets ELEVENLABS_VOICE_ID dans .env. Tes voix : {noms}")


def importer_complete(chemin_film, audio):
    """Une voix COMPLÈTE enregistrée ailleurs (le site d'ElevenLabs avec le texte de video_voix_elevenlabs.txt, qui met une
    pause entre les phrases ; un téléphone) : découpée sur ses pauses, un morceau par plan, chacun posé comme une voix
    importée (jamais remplacée ni repayée tant que son texte ne change pas). Renvoie (plans posés, remarques)."""
    import subprocess
    import tempfile
    import film as FILM
    film = lire_json(chemin_film)
    dossier = os.path.join(os.path.dirname(os.path.abspath(chemin_film)), "voix_plans")
    with tempfile.TemporaryDirectory(prefix="voix_") as d:
        wav = os.path.join(d, "voix.wav")
        if subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", audio, "-vn", "-ac", "1", "-ar", "48000", wav], capture_output=True).returncode:
            raise ValueError("ce fichier ne se lit pas comme de l'audio")
        tms, _, remarques = FILM.timings(film, wav)
        poses = 0
        for i, (p, tm) in enumerate(zip(film["plans"], tms)):
            if not TX.nettoyer(p.get("texte", "")) or not tm.get("voix_src"):
                continue
            a, b = tm["voix_src"]
            mp3 = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-i", wav, "-codec:a", "libmp3lame", "-q:a", "2", "-f", "mp3", "-"],
                                 capture_output=True).stdout
            if mp3:
                VP.importer(dossier, i, p.get("texte", ""), mp3)
                poses += 1
    return poses, remarques


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument("film")
    ap.add_argument("--plan", type=int, action="append", help="numéro(s) de plan à régénérer (1 = le premier)")
    ap.add_argument("--dossier", help="dossier des fichiers (défaut : voix_plans/ à côté du JSON)")
    ap.add_argument("--modele", default=os.environ.get("ELEVENLABS_MODELE", "eleven_multilingual_v2"))
    ap.add_argument("--nom", default="Guillaume - Narrator")
    ap.add_argument("--stabilite", type=float, default=.40)
    ap.add_argument("--similarite", type=float, default=.75)
    ap.add_argument("--style", type=float, default=.30)
    ap.add_argument("--vitesse", type=float, default=1.0)
    ap.add_argument("--tout", action="store_true", help="tout régénérer")
    ap.add_argument("--importer", metavar="FICHIER", help="une voix complète enregistrée ailleurs : découpée sur ses pauses, un morceau par plan (rien à payer)")
    a = ap.parse_args()
    if a.importer:
        try:
            poses, remarques = importer_complete(a.film, a.importer)
        except ValueError as e:
            sys.exit(str(e))
        print(f"{poses} plan(s) ont leur voix (découpée sur les pauses du fichier)")
        for r in remarques:
            print("  !!", r)
        return
    lire_env(os.path.dirname(os.path.abspath(a.film)))
    cle = os.environ.get("ELEVENLABS_API_KEY")
    if not cle:
        sys.exit("ELEVENLABS_API_KEY manquante : copie .env.exemple en .env et mets ta clé (elevenlabs.io → Profile → API key).")
    film = lire_json(a.film)
    dossier = a.dossier or os.path.join(os.path.dirname(os.path.abspath(a.film)), "voix_plans")
    os.makedirs(dossier, exist_ok=True)
    man, connues = VP.manifeste(dossier), VP.deja_dites(dossier)          # une phrase déjà enregistrée se reprend, même si son plan a changé de numéro
    try:
        voice_id, nom = trouver_voix(cle, a.nom)
    except urllib.error.HTTPError as e:
        sys.exit(expliquer(e))
    except urllib.error.URLError as e:
        sys.exit(f"ElevenLabs ne répond pas ({e.reason}) : vérifie ta connexion, puis relance.")
    print(f"Voix : {nom} — modèle {a.modele}")
    plans = film["plans"]
    textes = [TX.nettoyer(p.get("texte", "")) for p in plans]
    if a.modele == "eleven_v3":      # v3 : stabilité par paliers (0 créatif, 0,5 naturel, 1 robuste) ; le ton se règle par [indications]
        reglages = {"stability": 0.0 if a.stabilite < .25 else .5 if a.stabilite < .75 else 1.0, "similarity_boost": a.similarite}
    else:
        reglages = {"stability": a.stabilite, "similarity_boost": a.similarite, "style": a.style, "use_speaker_boost": True,
                    "speed": a.vitesse}
    faits = reprises = 0

    def noter(i, txt, empreinte):
        man[VP.nom(i)] = {"empreinte": empreinte, "texte": VP.empreinte_texte(txt)}
        VP.ecrire_manifeste(dossier, man)
    for i, txt in enumerate(textes):
        if not txt:
            continue
        f = os.path.join(dossier, f"{i + 1:02d}.mp3")
        prev = next((textes[j] for j in range(i - 1, -1, -1) if textes[j]), "")
        nxt = next((textes[j] for j in range(i + 1, len(textes)) if textes[j]), "")
        empreinte = hashlib.sha1(json.dumps([txt, voice_id, a.modele, reglages]).encode()).hexdigest()[:12]
        demande = (a.plan and (i + 1) in a.plan) or a.tout
        deja = man.get(VP.nom(i), {})
        if not demande and os.path.exists(f) and deja.get("importee") and deja.get("texte") == VP.empreinte_texte(txt):
            continue                    # une voix importée par Alexis pour ce texte : on ne la remplace jamais (et on ne la paie pas)
        if not demande and os.path.exists(f) and man.get(VP.nom(i), {}).get("empreinte") == empreinte:
            noter(i, txt, empreinte)
            continue
        if not demande and empreinte in connues:
            with open(f, "wb") as fichier:
                fichier.write(connues[empreinte])
            noter(i, txt, empreinte)
            reprises += 1
            continue
        if a.plan and (i + 1) not in a.plan and os.path.exists(f):
            continue
        corps = {"text": txt, "model_id": a.modele, "voice_settings": reglages}
        if a.modele != "eleven_v3":
            corps.update({"previous_text": prev, "next_text": nxt})
        try:
            try:
                audio = requete(f"/text-to-speech/{voice_id}?output_format=mp3_44100_128", cle, corps, "audio/mpeg")
            except urllib.error.HTTPError as e:
                if e.code not in (400, 422) or "previous_text" not in corps:
                    raise
                corps.pop("previous_text"), corps.pop("next_text")             # réglage refusé par ce modèle : sans continuité
                audio = requete(f"/text-to-speech/{voice_id}?output_format=mp3_44100_128", cle, corps, "audio/mpeg")
        except urllib.error.HTTPError as e:
            sys.exit(f"Plan {i + 1} : {expliquer(e)}" + (" (les plans déjà faits sont gardés : relance, ils ne se repaieront pas)" if faits or reprises else ""))
        except urllib.error.URLError as e:
            sys.exit(f"Plan {i + 1} : ElevenLabs ne répond pas ({e.reason}). Les plans déjà faits sont gardés : relance.")
        with open(f, "wb") as fichier:
            fichier.write(audio)
        noter(i, txt, empreinte)
        faits += 1
        print(f"  plan {i + 1:02d} ✓  {txt[:70]}")
    print(f"{faits} fichier(s) générés dans {dossier}" + (f", {reprises} repris" if reprises else "") + ("" if faits or reprises else " (tout était à jour)"))


if __name__ == "__main__":
    principal()
