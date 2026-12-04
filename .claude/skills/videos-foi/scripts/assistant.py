"""Claude dans l'atelier. Alexis écrit à Claude depuis la vidéo ouverte (« le père est trop petit ici »), avec ce qu'il
regarde : le plan, l'instant, ce qu'il a choisi, le point qu'il montre sur l'image. Claude Code (claude -p, sur son
forfait, CONFINÉ à cette vidéo : noyau/claude.py) fait la retouche, vérifie, regarde les images ; l'atelier montre chaque
étape en direct, et la vidéo qui change. Ou bien il écrit toute la vidéo, de l'idée au dernier plan.

Rien ne se perd. Claude tourne DÉTACHÉ de l'atelier et écrit tout ce qu'il fait dans un fichier (videos/<nom>/.atelier/
claude/flux-*.jsonl) : fermer l'atelier ne le coupe pas, et l'atelier rouvert le retrouve et rattrape ce qu'il a fait
entre-temps. S'il est coupé (ordinateur éteint, limite du forfait atteinte, « Arrêter »), la demande se met en pause avec
tout ce qui est déjà fait ; « Reprendre » relance LA MÊME conversation (claude --resume) : il repart exactement d'où il en
était, sans refaire ce qui est fait (vérifié le 28/11 en le coupant en pleine commande). Après la limite du forfait, il
reprend tout seul à l'heure du renouvellement si l'atelier est ouvert.

Une conversation par vidéo (elle se poursuit : « non, plus grand ») ; avant chaque demande, la vidéo est gardée (« Revenir
à avant cette demande ») ; une seule demande à la fois. L'historique : videos/<nom>/.atelier/claude.json."""
import datetime as dt
import glob
import json
import os
import re
import threading
import time

from noyau import Refus, arreter_arbre, lire_json, remplacer, vivant
from noyau import claude as CL
from noyau import session as SE
import session as VUE

MODES = {"corriger": (80, 20 * 60), "ecrire": (250, 60 * 60)}       # tours de Claude au plus ; durée au plus (s) d'un passage
ECHANGES_MAX, ETAPES_MAX = 40, 400
DEMANDE_MAX, DIT_MAX, BRUIT_MAX = 4000, 500, 30                     # caractères ; lignes non JSON gardées (pour dire une panne)
FICHIER, IMAGES, IMAGES_GARDEES = "claude.json", "claude", 20     # dans videos/<nom>/.atelier/ ; images des dernières demandes
LARGEUR, HAUTEUR = 1080, 1920
SUIVI_PAS, VEILLE_PAS = .3, 30                 # s : regards sur le fichier de Claude ; sur les reprises prévues
REPRISE_MARGE, REPRISE_MIN = 60, 15 * 60       # s : après l'heure annoncée du renouvellement ; une reprise tout seul retombée sur la limite attend au moins ça
REPRENABLES = ("pause", "arrete", "echec")

CONSIGNE = """Tu es Claude, dans l'atelier d'Alexis : l'outil de ses vidéos TikTok animées dont le seul but est de faire
connaître Dieu. Tu travailles sur UNE vidéo : videos/{nom} (son fichier : videos/{nom}/video.json). Alexis te parle depuis
l'atelier, où la vidéo se met à jour toute seule pendant que tu l'écris.

La méthode est le skill videos-foi (.claude/skills/videos-foi/SKILL.md et ses references/) : lis ce qu'il faut pour la
demande, pas plus. Les règles du projet (CLAUDE.md) valent toutes : la Bible Louis Segond 1910 mot pour mot, aucune parole
de Jésus inventée, Dieu le Père jamais représenté, Jésus toujours digne, aucun appât.

Ce que tu peux faire :
- lire tout le projet ; modifier SEULEMENT les fichiers de videos/{nom}/ (surtout video.json, avec Edit ou Write) ;
- ces commandes, écrites exactement ainsi :
    python vf.py verifier videos/{nom}
    python vf.py realiser videos/{nom}            (ajoute --appliquer pour compléter le JSON)
    python vf.py apercu videos/{nom} 3,5          (sans numéros : tous les plans ; puis regarde videos/{nom}/apercu/planche.png avec Read)
    python vf.py livrables videos/{nom}
    python vf.py bible "Marc 5:21-43"             (aussi : --jesus "…", --chercher "…", --verifier "Jean 3:16" "le texte")
- chercher sur le web (requêtes générales, jamais rien de personnel sur Alexis).
Tout le reste est refusé d'office : n'essaie pas de contourner un refus. La voix (ElevenLabs, payante) et le rendu du MP4,
c'est Alexis qui les lance depuis l'atelier. Le moteur (scripts/) ne se change pas d'ici : si la demande l'exige, dis-le
simplement (« Ça demande de changer le moteur : demande-le à Claude Code. »). Mais rien n'est limité à ce qui existe déjà :
un objet, un meuble, une machine, une façade qu'aucun générateur ne fait se CONSTRUIT pour cette vidéo, dans video.json
("gen": "construction", en cm, references/moteur-film.md § 3 bis) — ne renonce jamais à une chose, ni ne change l'histoire,
parce qu'elle n'est pas « en stock » ; construis-la, puis regarde-la en grand.

Chaque fois que tu as modifié la vidéo : python vf.py verifier videos/{nom} jusqu'à zéro ERREUR, puis l'aperçu des plans
touchés, et REGARDE la planche ; corrige ce qui cloche. Une note d'Alexis (« note » sur un plan) se fait, puis s'efface.
{mode}
Ta réponse finale s'affiche dans l'atelier : 1 à 4 phrases simples, en français, sans titres ni listes — ce que tu as
changé (avec les numéros des plans) et ce qu'il doit regarder ou décider. S'il te pose une question, réponds-y simplement."""

ECRIRE = """
CETTE DEMANDE : écrire toute la vidéo, de l'idée au dernier plan, selon le skill (les 6 lignes, le script plan par plan au
rythme « qui enseigne », les personnages et les lieux composés pour ce script, les plans et leurs acteurs, puis
python vf.py realiser videos/{nom} --appliquer, ta relecture, la vérification, l'aperçu de TOUS les plans regardé en entier).
Enregistre video.json tôt et à chaque étape : Alexis la regarde s'écrire, et si tu es interrompu, rien n'est perdu.
Ne lance ni la voix ni le rendu."""

REPRISE = """Tu as été interrompu en plein travail ({pourquoi}). Reprends EXACTEMENT là où tu t'es arrêté, dans cette même
demande : ne refais pas ce qui est déjà fait. Alexis a peut-être retouché la vidéo entre-temps : relis d'abord
videos/{nom}/video.json et garde ses retouches. Puis termine ce qui reste, vérifie, regarde les images des plans touchés, et
réponds comme prévu."""
DEJA_COMMENCE = """

Attention : un premier passage sur cette demande a été interrompu, et sa conversation est perdue. Une partie est peut-être
déjà faite : regarde d'abord où en est videos/{nom}/video.json, garde ce qui est bon, ne refais pas ce qui est fait."""
POURQUOI = {"limite": "la limite du forfait Claude d'Alexis était atteinte ; elle est renouvelée", "coupure": "l'atelier ou l'ordinateur s'est fermé",
            "arrete": "Alexis t'avait arrêté ; il te demande maintenant de continuer", "echec": "une erreur t'avait arrêté"}
TITRE_REPRISE = {"limite": "Reprise après la limite du forfait", "coupure": "Reprise après la coupure", "arrete": "Reprise après l'arrêt", "echec": "Reprise après l'erreur"}


def _court(x, n):
    return re.sub(r"\s+", " ", str(x or "")).strip()[:n]


def _texte_resultat(c):
    """Le contenu d'un résultat d'outil : une chaîne, ou des morceaux (texte, image)."""
    v = c.get("content")
    if isinstance(v, list):
        return "\n".join(x.get("text", "") for x in v if isinstance(x, dict) and x.get("type") == "text")
    return str(v or "")


class Assistant:
    def __init__(self, racine, charte, veille=True):
        self.racine, self.charte, self.videos = racine, charte, os.path.join(racine, "videos")
        self.verrou, self.courant, self.rev = threading.Lock(), None, 0
        self.peut = lambda nom: True                 # (l'atelier dit si une autre commande occupe la vidéo : pas de reprise tout seul alors)
        self._rattacher()
        if veille:
            threading.Thread(target=self._veiller, daemon=True).start()

    # ---------------------------------------------------------------- l'historique (un fichier par vidéo)
    def _fichier(self, nom):
        return os.path.join(self.videos, nom, ".atelier", FICHIER)

    def _dossier(self, nom):
        return os.path.join(self.videos, nom, ".atelier", IMAGES)

    def lire(self, nom):
        f = self._fichier(nom)
        try:
            d = lire_json(f) if os.path.exists(f) else {}
        except ValueError:                           # (abîmé : on repart d'une conversation neuve plutôt que de bloquer)
            d = {}
        return {"session": d.get("session"), "echanges": d.get("echanges") or []}

    def _ecrire(self, nom, d):
        f = self._fichier(nom)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f + ".tmp", "w", encoding="utf-8", newline="\n") as s:
            json.dump({"session": d["session"], "echanges": d["echanges"][-ECHANGES_MAX:]}, s, ensure_ascii=False, indent=1)
        remplacer(f + ".tmp", f)
        self.rev += 1

    def _maj(self, nom, echange, session=None):
        """L'échange, tel qu'il est maintenant (la page le relit chaque seconde ; l'atelier rouvert repart de lui)."""
        with self.verrou:
            d = self.lire(nom)
            d["echanges"] = [echange if x.get("id") == echange["id"] else x for x in d["echanges"]]
            if session is not None:
                d["session"] = session
            self._ecrire(nom, d)
        try:
            SE.noter_claude(self.videos, nom, echange)
        except OSError:                              # (le Claude de la conversation ne le saura pas : rien de grave)
            pass

    # ---------------------------------------------------------------- ce que voit la page
    def occupe(self):
        return bool(self.courant)

    def sur(self, nom):
        """Claude travaille-t-il sur cette vidéo ? (l'atelier refuse alors d'y écrire)"""
        c = self.courant
        return bool(c and c["nom"] == nom)

    def en_bref(self, nom):
        """Pour l'accueil : il y travaille, ou sa demande est en pause (et quand il reprendra)."""
        if self.sur(nom):
            return {"etat": "travaille"}
        x = (self.lire(nom)["echanges"] or [None])[-1]
        if x and x.get("etat") == "pause":
            p = x.get("pause") or {}
            return {"etat": "pause", "raison": p.get("raison"), "reprise": p.get("reprise") if p.get("auto") else None}
        return None

    def etat(self, nom):
        with self.verrou:                            # (jamais pendant qu'il s'écrit)
            echanges = self.lire(nom)["echanges"]
        c = self.courant
        for x in echanges:                           # (un passage qu'aucun atelier ne suit : coupé, il se reprend)
            if x.get("etat") == "en cours" and not (c and c["nom"] == nom and c["echange"]["id"] == x.get("id")):
                x.update(etat="pause", pause={"raison": "coupure"})
        return {"rev": self.rev, "echanges": echanges, "disponible": bool(CL.exe()),
                "occupe": {"nom": c["nom"], "id": c["echange"]["id"]} if c else None}

    def oublier(self, nom):
        """Une nouvelle conversation : la prochaine demande repart de zéro (l'historique reste affiché)."""
        if self.sur(nom):
            raise Refus(409, "Claude travaille sur cette vidéo : attends qu'il ait fini, ou arrête-le")
        with self.verrou:
            d = self.lire(nom)
            d["session"] = None
            self._ecrire(nom, d)
        return self.etat(nom)

    # ---------------------------------------------------------------- demander
    def demander(self, nom, video_json, corps, garder):
        texte = str(corps.get("texte") or "").strip()[:DEMANDE_MAX]
        if not texte:
            raise Refus(400, "écris ce que tu veux demander à Claude")
        mode = corps.get("mode") if corps.get("mode") in MODES else "corriger"
        exe = CL.exe()
        if not exe:
            raise Refus(503, "Claude Code n'est pas installé en ligne de commande (claude) : installe-le, puis relance l'atelier")
        film = lire_json(video_json)
        contexte = self.contexte(film, corps.get("contexte"))
        with self.verrou:
            if self.courant:
                raise Refus(409, f"Claude travaille déjà sur {self.courant['nom']} : attends qu'il ait fini, ou arrête-le")
            d = self.lire(nom)
            maintenant = time.time()
            echange = {"id": max([x.get("id", 0) for x in d["echanges"]] + [0]) + 1, "demande": texte, "mode": mode, "contexte": contexte,
                       "debut": maintenant, "relance": maintenant, "fin": None, "etat": "en cours", "etapes": [], "reponse": "",
                       "avant": garder(), "nouvelle": not d["session"] and bool(d["echanges"]), "lancements": 0}
            d["echanges"].append(echange)
            self._ecrire(nom, d)
            c = self.courant = {"nom": nom, "echange": echange, "arrete": False}
        self._nettoyer(nom, echange["id"], fil_de=echange["id"])
        threading.Thread(target=self._travailler, args=(c, video_json, exe, d["session"]), daemon=True).start()
        return self.etat(nom)

    def contexte(self, film, c):
        """Ce que regarde Alexis, vérifié (jamais tel quel : c'est la page qui l'envoie)."""
        c, plans, out = c if isinstance(c, dict) else {}, film.get("plans") or [], {}
        if str(c.get("plan", "")).isdigit() and 1 <= int(c["plan"]) <= len(plans):
            out["plan"] = int(c["plan"])
        if isinstance(c.get("t"), (int, float)) and c["t"] >= 0:
            out["t"] = round(float(c["t"]), 2)
        s = c.get("selection") if isinstance(c.get("selection"), dict) else {}
        if s.get("genre") in ("acteur", "objet", "graphique", "personnage", "lieu"):
            out["selection"] = {"genre": s["genre"], "id": _court(s.get("id"), 60), "nom": _court(s.get("nom"), 80)}
        p = c.get("point") if isinstance(c.get("point"), dict) else {}
        if all(isinstance(p.get(k), (int, float)) for k in ("x", "y")) and 0 <= p["x"] <= LARGEUR and 0 <= p["y"] <= HAUTEUR:
            out["point"] = {"x": round(p["x"]), "y": round(p["y"]), "sur": _court(p.get("sur"), 80)}
        return out

    @staticmethod
    def phrase_contexte(film, c):
        bouts, plans = [], film.get("plans") or []
        if c.get("plan"):
            texte = _court(plans[c["plan"] - 1].get("texte"), 160) if c["plan"] <= len(plans) else ""
            bouts.append(f"il regarde le plan {c['plan']}" + (f" (« {texte} »)" if texte else "") + (f", à {str(c['t']).replace('.', ',')} s" if "t" in c else ""))
        s = c.get("selection")
        if s and s["genre"] != "plan":
            bouts.append({"acteur": f"il a choisi le personnage {s['id']}", "objet": f"il a choisi l'objet « {s['nom']} »", "graphique": f"il a choisi le signe « {s['nom']} »",
                          "personnage": f"la fiche du personnage {s['id']} est ouverte", "lieu": f"le lieu {s['nom'] or s['id']} est ouvert"}[s["genre"]])
        if c.get("point"):
            p = c["point"]
            bouts.append(f"il MONTRE un point de l'image : x {p['x']}, y {p['y']} (sur {LARGEUR} × {HAUTEUR})" + (f", sur « {p['sur']} »" if p.get("sur") else ""))
        return " ; ".join(bouts)

    # ---------------------------------------------------------------- reprendre (même conversation, même demande)
    def reprendre(self, nom, ident, auto=False):
        exe = CL.exe()
        if not exe:
            raise Refus(503, "Claude Code n'est pas installé en ligne de commande (claude) : installe-le, puis relance l'atelier")
        with self.verrou:
            if self.courant:
                raise Refus(409, f"Claude travaille déjà sur {self.courant['nom']} : attends qu'il ait fini, ou arrête-le")
            d = self.lire(nom)
            x = (d["echanges"] or [None])[-1]
            if not x or x.get("id") != ident or x.get("etat") not in REPRENABLES + ("en cours",):
                raise Refus(409, "seule la dernière demande, interrompue, se reprend")
            raison = (x.get("pause") or {}).get("raison") or ("coupure" if x["etat"] == "en cours" else x["etat"])
            maintenant = time.time()
            x.update(etat="en cours", pause=None, relance=maintenant, fin=None, reponse="", reprises=(x.get("reprises") or 0) + 1, auto=auto)
            x["etapes"].append({"t": round(maintenant - x["debut"], 1), "genre": "reprise", "texte": TITRE_REPRISE[raison] + (", tout seul" if auto else "")})
            d["echanges"][-1] = x
            self._ecrire(nom, d)
            c = self.courant = {"nom": nom, "echange": x, "arrete": False}
        threading.Thread(target=self._reprendre_travail, args=(c, exe, raison), daemon=True).start()
        return self.etat(nom)

    def reprise_auto(self, nom, ident, oui):
        """Reprendre tout seul à l'heure du renouvellement, ou attendre qu'Alexis le demande."""
        with self.verrou:
            d = self.lire(nom)
            x = (d["echanges"] or [None])[-1]
            if not x or x.get("id") != ident or x.get("etat") != "pause":
                raise Refus(409, "cette demande n'est plus en pause")
            x["pause"]["auto"] = bool(oui)
            self._ecrire(nom, d)
        return self.etat(nom)

    # ---------------------------------------------------------------- le travail (un fil à part)
    def _etape(self, c, genre, texte):
        x = c["echange"]
        x["etapes"].append({"t": round(time.time() - x["debut"], 1), "genre": genre, "texte": _court(texte, DIT_MAX)})
        del x["etapes"][:-ETAPES_MAX]
        self._maj(c["nom"], x)

    def _travailler(self, c, video_json, exe, session):
        x = c["echange"]
        try:
            film = lire_json(video_json)
            message = x["demande"]
            phrase = self.phrase_contexte(film, x["contexte"])
            if phrase:
                message += f"\n\n— Ce que voit Alexis dans l'atelier en envoyant sa demande : {phrase}."
            image = self._image(c) if x["mode"] == "corriger" and film.get("plans") and "t" in x["contexte"] else None
            if image:
                message += f"\n— L'image exacte qu'il regarde{' (le point qu’il montre y est entouré d’or)' if x['contexte'].get('point') else ''} : {image} (regarde-la avec Read si la demande porte sur l'image)."
            r = None
            if not c["arrete"]:                      # (arrêté pendant qu'on prenait l'image : Claude ne part même pas)
                demarre, r = self._partir(c, exe, message, session)
                if not demarre and session and not c["arrete"]:      # (la conversation d'avant n'existe plus : on repart d'une neuve)
                    self._etape(c, "info", "Je reprends sans l'ancienne conversation")
                    demarre, r = self._partir(c, exe, message, None)
            self._finir(c, r)
        except Exception as e:                       # noqa: BLE001 (une panne ici ne doit jamais laisser Claude « occupé » pour toujours)
            self._panne(c, e)
        finally:
            self.courant = None
            self.rev += 1

    def _reprendre_travail(self, c, exe, raison):
        x, nom = c["echange"], c["nom"]
        repartir = x["demande"] + DEJA_COMMENCE.format(nom=nom)
        try:
            if x.get("session"):                     # la même conversation : il sait exactement où il en était
                demarre, r = self._partir(c, exe, REPRISE.format(pourquoi=POURQUOI[raison], nom=nom), x["session"])
                if not demarre and not c["arrete"]:  # (sa conversation est perdue : il repart de la demande, en gardant ce qui est fait)
                    self._etape(c, "info", "Sa conversation d'avant est perdue : il repart de ta demande, en gardant ce qui est déjà fait")
                    demarre, r = self._partir(c, exe, repartir, None)
            else:                                    # (coupé avant même d'avoir commencé : il part de la demande)
                demarre, r = self._partir(c, exe, repartir, None)
            self._finir(c, r)
        except Exception as e:                       # noqa: BLE001
            self._panne(c, e)
        finally:
            self.courant = None
            self.rev += 1

    def _panne(self, c, e):
        c["echange"].update(etat="echec", reponse=f"Panne de l'atelier : {type(e).__name__} : {e}", fin=time.time())
        self._maj(c["nom"], c["echange"])

    def _image(self, c):
        """L'instant qu'il regardait en envoyant sa demande, figé (il peut continuer à bouger dans l'atelier)."""
        x, d = c["echange"], self._dossier(c["nom"])
        sortie = os.path.join(d, f"vue-{x['id']}.png")
        self._etape(c, "regarde", "Je prends l'image que tu regardes")
        try:
            p = x["contexte"].get("point")
            VUE.image_instant(self.videos, c["nom"], x["contexte"]["t"], self.charte, sortie, (p["x"], p["y"]) if p else None)
        except (VUE.PasDImage, OSError) as e:
            self._etape(c, "info", f"Pas d'image : {e}")
            return None
        x["image"] = os.path.basename(sortie)
        return sortie

    def _nettoyer(self, nom, dernier, fil_de=None):
        """Les images des dernières demandes restent ; le fil de Claude (lourd : il contient les images qu'il regarde) ne reste
        que pour la demande `fil_de`, la seule qui puisse avoir à reprendre (aucune : None)."""
        for f in glob.glob(os.path.join(self._dossier(nom), "*")):
            m = re.match(r"(vue|flux|demande)-(\d+)", os.path.basename(f))
            if m and ((m.group(1) == "vue" and int(m.group(2)) <= dernier - IMAGES_GARDEES) or (m.group(1) != "vue" and int(m.group(2)) != fil_de)):
                try:
                    os.remove(f)
                except OSError:                      # (encore ouvert par un Claude qui finit : la prochaine fois)
                    pass

    def _partir(self, c, exe, message, session):
        """Un passage de Claude, détaché ; renvoie (a-t-il démarré, l'événement « result » ou None)."""
        x, nom = c["echange"], c["nom"]
        tours, duree = MODES[x["mode"]]
        consigne = CONSIGNE.format(nom=nom, mode=ECRIRE.format(nom=nom) if x["mode"] == "ecrire" else "")
        args = CL.commande(exe, CL.outils_video(nom), ["--output-format", "stream-json", "--verbose", "--max-turns", str(tours), "--append-system-prompt", consigne]
                           + (["--resume", session] if session else []))
        d = self._dossier(nom)
        os.makedirs(d, exist_ok=True)
        x["lancements"] = (x.get("lancements") or 0) + 1
        entree, flux = (os.path.join(d, f"{genre}-{x['id']}-{x['lancements']}.{ext}") for genre, ext in (("demande", "txt"), ("flux", "jsonl")))
        with open(entree, "w", encoding="utf-8") as s:
            s.write(message)
        p = CL.lancer_detache(args, self.racine, entree, flux)
        x["lancement"] = {"pid": p.pid, "depart": time.time(), "flux": os.path.basename(flux), "lu": 0, "demarre": False}
        self._maj(nom, x)
        if c["arrete"]:                              # (arrêté juste avant qu'il parte)
            arreter_arbre(p.pid)
        try:
            return self._suivre(c, duree - (time.time() - x["relance"]))
        finally:
            p.wait()                                 # (il est fini : on le range)

    def _suivre(self, c, reste):
        """Relit le fichier de Claude au fil de l'eau, jusqu'à ce qu'il ait fini (ou ait été coupé)."""
        x, nom = c["echange"], c["nom"]
        l = x["lancement"]
        f, outils, bruit, resultat = os.path.join(self._dossier(nom), l["flux"]), {}, [], None
        garde = threading.Timer(max(1, reste), self._trop_long, args=(c,))
        garde.daemon = True
        garde.start()
        try:
            while True:
                fini = not vivant(l["pid"], l["depart"])        # (regardé AVANT de lire : ce qu'il a écrit avant de finir est lu)
                with open(f, "rb") as s:
                    s.seek(l["lu"])
                    bloc = s.read()
                fin = bloc.rfind(b"\n") + 1
                for ligne in bloc[:fin].split(b"\n")[:-1]:
                    r = self._evenement(c, ligne.decode("utf-8", "replace"), outils, bruit)
                    resultat = r or resultat
                if fin:
                    l["lu"] += fin
                    self._maj(nom, x)
                elif fini:
                    break
                else:
                    time.sleep(SUIVI_PAS)
        finally:
            garde.cancel()
        x["bruit"] = bruit[-6:]
        return l["demarre"], resultat

    def _evenement(self, c, ligne, outils, bruit):
        x, nom = c["echange"], c["nom"]
        try:
            ev = json.loads(ligne)
        except ValueError:
            if ligne.strip():
                bruit.append(ligne.strip())
                del bruit[:-BRUIT_MAX]
            return None
        typ = ev.get("type")
        if typ == "system" and ev.get("subtype") == "init":
            x["lancement"]["demarre"], x["session"] = True, ev.get("session_id")
            self._maj(nom, x, session=ev.get("session_id"))
        elif typ == "assistant":
            for b in (ev.get("message") or {}).get("content") or []:
                if b.get("type") == "text" and est_limite(b.get("text")) and len(b["text"]) < 200:
                    self._etape(c, "limite", "Limite du forfait atteinte : en pause, rien n'est perdu")
                elif b.get("type") == "text" and b.get("text", "").strip():
                    self._etape(c, "dit", b["text"])
                elif b.get("type") == "tool_use":
                    genre, texte = decrire(b.get("name", ""), b.get("input") or {}, self.racine)
                    outils[b.get("id")] = genre
                    if texte:
                        self._etape(c, genre, texte)
        elif typ == "user":
            for b in (ev.get("message") or {}).get("content") or []:
                if isinstance(b, dict) and b.get("type") == "tool_result":
                    self._resultat(c, outils.get(b.get("tool_use_id")), b)
        elif typ == "result":
            return ev
        return None

    def _resultat(self, c, genre, b):
        x, texte = c["echange"], _texte_resultat(b)
        if b.get("is_error") and "denied" in texte:
            self._etape(c, "refus", "Refusé (hors de cette vidéo, ou commande non permise)")
        elif genre == "verifie" and x["etapes"]:
            erreurs, alertes = len(re.findall(r"^ERREUR", texte, re.M)), len(re.findall(r"^ALERTE", texte, re.M))
            score = re.search(r"SCORE\D*(\d+)/100", texte)
            bilan = ("zéro erreur" if not erreurs else f"{erreurs} erreur{'s' * (erreurs > 1)}") + (f", {alertes} alerte{'s' * (alertes > 1)}" if alertes else "") + (f" ({score.group(1)}/100)" if score else "")
            derniere = next((e for e in reversed(x["etapes"]) if e["genre"] == "verifie"), None)
            if derniere:
                derniere["texte"] = f"Vérifie la vidéo : {bilan}"
                self._maj(c["nom"], x)

    def _trop_long(self, c):
        if self.courant is c and (c["echange"].get("lancement") or {}).get("pid"):
            c["arrete"] = "trop long"
            arreter_arbre(c["echange"]["lancement"]["pid"])

    def _finir(self, c, r):
        x, nom = c["echange"], c["nom"]
        x["fin"] = time.time()
        if r:
            x["tours"] = (x.get("tours") or 0) + (r.get("num_turns") or 0)
        lisible = True
        try:
            lire_json(os.path.join(self.videos, nom, "video.json"))
        except (ValueError, OSError):
            lisible = False
        texte = str((r or {}).get("result") or "").strip()
        borne = next((t for t in (texte, " ".join(x.get("bruit") or [])) if est_limite(t)), None)
        if not borne and x["etapes"] and x["etapes"][-1]["genre"] == "limite":
            borne = "limit reached"                  # (vue dans ses mots, sans heure de renouvellement lisible)
        demarre = (x.get("lancement") or {}).get("demarre")
        if c["arrete"]:
            x.update(etat="arrete", reponse="Arrêté : c'était trop long." if c["arrete"] == "trop long" else "Arrêté à ta demande. Tout ce qu'il a fait est gardé.")
        elif r and not r.get("is_error") and r.get("subtype") == "success":
            x.update(etat="fait", reponse=texte)
        elif borne:                                  # la limite du forfait : en pause, il reprendra exactement d'ici
            reprise = quand_reprendre(borne)
            if reprise and x.get("auto"):            # (une reprise tout seul retombée sur la limite : on ne réessaie pas en boucle)
                reprise = max(reprise, time.time() + REPRISE_MIN)
            x.update(etat="pause", pause={"raison": "limite", "reprise": reprise, "auto": True, "message": limite(borne)}, reponse=limite(borne))
        elif not r and demarre:                      # coupé net (l'ordinateur s'est éteint, il a été tué) : en pause
            x.update(etat="pause", pause={"raison": "coupure"}, reponse="Coupé en plein travail. Tout ce qu'il a fait est gardé.")
        else:
            pourquoi = texte or {"error_max_turns": "il a atteint le nombre d'étapes permis"}.get((r or {}).get("subtype")) or " ".join(x.get("bruit") or [])[-300:] or "Claude n'a pas répondu"
            x.update(etat="echec", reponse=f"Ça n'a pas abouti : {pourquoi}")
        if not lisible:
            x.update(etat="echec", reponse=x["reponse"] + " La vidéo ne se lit plus : reviens à avant cette demande.")
        if x["etapes"] and x["etapes"][-1]["genre"] == "dit" and x["etapes"][-1]["texte"] == _court(x["reponse"], DIT_MAX):
            x["etapes"].pop()                        # (sa dernière phrase EST la réponse)
        self._maj(nom, x)
        if x["etat"] == "fait":                      # (plus rien à reprendre : son fil ne sert plus)
            self._nettoyer(nom, x["id"], fil_de=None)

    def arreter(self):
        """Tout de suite, à n'importe quelle étape (même avant que Claude soit parti : il ne partira pas)."""
        c = self.courant
        if c:
            c["arrete"] = c["arrete"] or True
            pid = (c["echange"].get("lancement") or {}).get("pid")
            if pid and vivant(pid, c["echange"]["lancement"].get("depart")):
                arreter_arbre(pid)
        return {"arrete": bool(c)}

    # ---------------------------------------------------------------- l'atelier rouvert ; les reprises prévues
    def _rattacher(self):
        """Au démarrage : un Claude qui travaille encore (l'atelier a été fermé) est retrouvé et suivi ; un Claude qui a fini
        entre-temps voit sa fin rattrapée ; un Claude coupé (ordinateur éteint) met sa demande en pause, prête à reprendre."""
        for f in sorted(glob.glob(os.path.join(self.videos, "*", ".atelier", FICHIER))):
            nom = os.path.basename(os.path.dirname(os.path.dirname(f)))
            x = (self.lire(nom)["echanges"] or [None])[-1]
            if not x or x.get("etat") != "en cours":
                continue
            l = x.get("lancement") or {}
            c = {"nom": nom, "echange": x, "arrete": False}
            if l and not self.courant and vivant(l.get("pid"), l.get("depart")):
                self.courant = c
                threading.Thread(target=self._continuer, args=(c,), daemon=True).start()
                continue
            try:
                r = None
                if l and os.path.exists(os.path.join(self._dossier(nom), l["flux"])):
                    r = self._suivre(c, 1)[1] or self._dernier_resultat(c)
                else:
                    x["lancement"] = dict(l, demarre=True)     # (coupé avant même de partir : il se reprend quand même)
                self._finir(c, r)
            except Exception as e:                   # noqa: BLE001 (une demande abîmée ne doit pas empêcher l'atelier de s'ouvrir)
                self._panne(c, e)

    def _continuer(self, c):
        x = c["echange"]
        try:
            r = self._suivre(c, MODES[x["mode"]][1] - (time.time() - x["relance"]))[1]
            self._finir(c, r or self._dernier_resultat(c))
        except Exception as e:                       # noqa: BLE001
            self._panne(c, e)
        finally:
            self.courant = None
            self.rev += 1

    def _dernier_resultat(self, c):
        """Le « result » de ce passage, s'il y en a un (relu dans le fichier : un passage retrouvé a commencé avant nous)."""
        f = os.path.join(self._dossier(c["nom"]), c["echange"]["lancement"]["flux"])
        r = None
        with open(f, encoding="utf-8", errors="replace") as s:
            for ligne in s:
                if '"type":"result"' in ligne.replace(" ", ""):
                    try:
                        r = json.loads(ligne)
                    except ValueError:
                        pass
        return r

    def _veiller(self):
        """Toutes les 30 s : une demande en pause sur la limite du forfait, dont l'heure de renouvellement est passée, reprend
        toute seule (une à la fois ; jamais sur une vidéo où une autre commande tourne)."""
        while True:
            time.sleep(VEILLE_PAS)
            try:
                self.reprendre_prevues()
            except Exception as e:                   # noqa: BLE001 (la veille ne s'arrête jamais)
                print(f"!! reprise de Claude : {type(e).__name__} : {e}")

    def reprendre_prevues(self, maintenant=None):
        maintenant = maintenant or time.time()
        if self.courant:
            return None
        for f in sorted(glob.glob(os.path.join(self.videos, "*", ".atelier", FICHIER))):
            nom = os.path.basename(os.path.dirname(os.path.dirname(f)))
            x = (self.lire(nom)["echanges"] or [None])[-1]
            p = (x or {}).get("pause") or {}
            if x and x.get("etat") == "pause" and p.get("raison") == "limite" and p.get("auto") and p.get("reprise") and maintenant >= p["reprise"] and self.peut(nom):
                try:
                    self.reprendre(nom, x["id"], auto=True)
                    return nom
                except Refus:
                    continue
        return None


# ---------------------------------------------------------------------- la limite du forfait
LIMITE = re.compile(r"hit your (\w+ )?limit|usage limit|limit reached|rate limit", re.I)
MOIS = {m: i for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}


def est_limite(texte):
    return bool(texte and LIMITE.search(texte))


def quand_reprendre(texte, maintenant=None):
    """L'heure annoncée du renouvellement (« resets 7pm (Europe/Paris) », « resets Nov 30, 7:30pm », « resets in 3 hours »),
    plus une minute de marge ; None si elle n'est pas lisible (alors on reprend à la main). L'heure est celle d'Alexis : son
    compte et son ordinateur sont à la même heure (Europe/Paris)."""
    maintenant = maintenant or time.time()
    m = re.search(r"resets\s+in\s+(\d+)\s*(h|hour|hr|m|min|minute)", texte, re.I)
    if m:
        return maintenant + int(m.group(1)) * (3600 if m.group(2).lower().startswith("h") else 60) + REPRISE_MARGE
    m = re.search(r"resets\s+(?:on\s+)?(?:([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)", texte, re.I)
    if not m:
        return None
    heure = int(m.group(3)) % 12 + (12 if m.group(5).lower() == "pm" else 0)
    ici = dt.datetime.fromtimestamp(maintenant)
    jour = ici.replace(hour=heure, minute=int(m.group(4) or 0), second=0, microsecond=0)
    if m.group(1) and m.group(1).lower() in MOIS:
        jour = jour.replace(month=MOIS[m.group(1).lower()], day=int(m.group(2)))
        if jour.timestamp() < maintenant - 86400:
            jour = jour.replace(year=jour.year + 1)
    elif jour.timestamp() <= maintenant:
        jour += dt.timedelta(days=1)
    return jour.timestamp() + REPRISE_MARGE


def limite(texte):
    """« You've hit your weekly limit · resets 7pm (Europe/Paris) » (le forfait d'Alexis est épuisé pour un temps), en français."""
    m = re.search(r"hit your (\w+ )?limit(?:\s*·\s*resets\s+(.+))?", texte, re.I)
    if not m:
        return "ton forfait Claude a atteint sa limite. Reprends quand il est renouvelé." if est_limite(texte) else texte
    quand = {"weekly ": "de la semaine", "daily ": "du jour"}.get((m.group(1) or "").lower(), "")
    return (f"ton forfait Claude a atteint sa limite{' ' + quand if quand else ''}"
            + (f" ; elle se renouvelle à {m.group(2).strip()}" if m.group(2) else "") + ". Réessaie à ce moment-là.")


# ---------------------------------------------------------------------- ce que fait Claude, dit simplement
COMMANDES = [(r"vf\.py verifier", "verifie", "Vérifie la vidéo"), (r"vf\.py realiser\b.*--appliquer", "ecrit", "Le réalisateur complète la mise en scène"),
             (r"vf\.py realiser", "lit", "Le réalisateur propose la mise en scène"), (r"vf\.py apercu", "regarde", "Fabrique les images de contrôle"),
             (r"vf\.py livrables", "ecrit", "Écrit les textes de publication"), (r"vf\.py vue", "regarde", "Regarde ce que tu regardes"),
             (r"vf\.py session", "lit", "Regarde ce que tu fais dans l'atelier")]


def decrire(outil, e, racine):
    """(genre, phrase) pour une étape de Claude ; phrase vide : rien à montrer."""
    chemin = str(e.get("file_path") or e.get("path") or "")
    rel = os.path.relpath(chemin, racine).replace("\\", "/") if chemin and os.path.isabs(chemin) else chemin.replace("\\", "/")
    base = os.path.basename(rel)
    if rel.startswith("../"):                        # (hors du projet, ou par un autre chemin : son nom suffit)
        rel = base
    if outil == "Read":
        if base.lower().endswith((".png", ".jpg", ".jpeg")):
            return "regarde", "Regarde la planche des images" if base == "planche.png" else "Regarde l'image que tu lui montres" if base.startswith("vue") else f"Regarde l'image {base}"
        return "lit", ("Lit la vidéo" if base == "video.json" else "Lit le savoir-faire des vidéos" if base == "SKILL.md" else "Lit la charte" if base == "charte.md"
                       else f"Lit la référence « {base[:-3]} »" if "/references/" in rel and base.endswith(".md") else f"Lit {rel}")
    if outil in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
        return "ecrit", "Modifie la vidéo" if base == "video.json" else f"Écrit {base}"
    if outil in ("Glob", "Grep"):
        return "cherche", "Cherche dans le projet" + (f" : {_court(e.get('pattern'), 60)}" if e.get("pattern") else "")
    if outil in ("PowerShell", "Bash"):
        cmd = str(e.get("command") or "")
        m = re.search(r'vf\.py bible\s+(?:--(\w+)\s+)?"([^"]+)"', cmd)
        if m:
            return "lit", {"jesus": "Lit les paroles de Jésus : ", "chercher": "Cherche dans la Bible : ", "verifier": "Vérifie mot pour mot : "}.get(m.group(1), "Lit la Bible : ") + m.group(2)[:60]
        for motif, genre, texte in COMMANDES:
            if re.search(motif, cmd):
                return genre, texte
        return "outil", f"Lance : {_court(cmd, 80)}"
    if outil == "WebSearch":
        return "web", f"Cherche sur le web : {_court(e.get('query'), 80)}"
    if outil == "WebFetch":
        hote = re.match(r"https?://([^/]+)", str(e.get("url") or ""))
        return "web", f"Lit une page web{f' ({hote.group(1)})' if hote else ''}"
    if outil == "Skill":
        return "lit", "Ouvre le savoir-faire des vidéos"
    if outil == "TodoWrite":
        return "plan", "Prépare son plan de travail"
    return "outil", outil
