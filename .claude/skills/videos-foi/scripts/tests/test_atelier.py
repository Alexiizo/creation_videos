"""L'atelier : le serveur (rien ne sort de videos/, personne d'autre que la page ne peut écrire, deux écritures ne s'écrasent
pas) et l'interface elle-même, pilotée dans un vrai navigateur (déplacer, annuler, écrire, choisir un geste, suivre Claude)."""
import http.client
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse

SCRIPTS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RACINE = os.path.abspath(os.path.join(SCRIPTS, "..", "..", "..", ".."))
sys.path.insert(0, SCRIPTS)
import analyse as AN  # noqa: E402
import atelier as AT  # noqa: E402
import idees as ID  # noqa: E402
import voix as VOIX  # noqa: E402
from noyau import voix_plans as VP  # noqa: E402
from noyau import session as SE  # noqa: E402

MP3 = b"ID3\x03\x00\x00\x00\x00\x00\x00" + b"\xff\xfb\x90\x00" * 64          # (assez pour être un fichier ; jamais décodé ici)

# une doublure de vf.py : l'atelier ne connaît l'outil que par ses commandes
VF = '''import json, os, sys, time
cmd, reste = sys.argv[1], sys.argv[2:]
if cmd == "nouvelle":
    d = os.path.join("videos", reste[0]); os.makedirs(d)
    json.dump({"titre": "", "plans": [], "personnages": {}, "lieux": {}}, open(os.path.join(d, "video.json"), "w"))
elif cmd == "apercu":
    print("!! CADRAGE plan 2 \\u00b7 fils : corps coup\\u00e9 au bord du cadre", flush=True)
elif cmd == "rendu":
    print("plan 1", flush=True); time.sleep(60)
elif cmd == "docteur":
    print("Outils :"); print("  \u2713 Python 3"); print("  \u2717 ffmpeg  \u2192 installe ffmpeg"); print("  \u00b7 vrai piano"); sys.exit(1)
elif cmd == "idees":
    print("Je demande a Claude (2 a 4 minutes)", flush=True); time.sleep(1.5)
    idees = [{"id": "aaaa0001", "titre": "Quand tu attends", "dosage": "question", "situation": "Bus de 7 h 12, front contre la vitre.", "passage": "Psaumes 13:2-6",
              "cle": "Psaumes 13:6", "cle_texte": "Moi, j ai confiance en ta bonte", "premiere_phrase": "Huit mois.", "bascule": "David crie.", "pourquoi": "L Avent.", "source": ""},
             {"id": "aaaa0002", "titre": "Quand on est seul a Noel", "dosage": "vie", "situation": "Le 24 au soir, un seul couvert.", "passage": "Matthieu 1:21-23",
              "cle": "Matthieu 1:23", "cle_texte": "Emmanuel", "premiere_phrase": "", "bascule": "", "pourquoi": "Noel.", "source": "https://exemple.org/solitude"}]
    json.dump({"lots": [{"quand": time.time(), "theme": " ".join(reste), "idees": idees}], "ecartees": []}, open(os.path.join("videos", "propositions.json"), "w"))
    print("2 idee(s) pretes", flush=True)
'''


class Banc(unittest.TestCase):
    PORT = 8931

    @classmethod
    def setUpClass(cls):
        cls.racine = tempfile.mkdtemp(prefix="atelier_")
        cls.nom = "essai"
        d = os.path.join(cls.racine, "videos", cls.nom)
        os.makedirs(d)
        shutil.copy(os.path.join(SCRIPTS, "..", "assets", "exemple-film", "film.json"), os.path.join(d, "video.json"))
        with open(os.path.join(cls.racine, "vf.py"), "w", encoding="utf-8") as f:
            f.write(VF)
        with open(os.path.join(cls.racine, "secret.txt"), "w", encoding="utf-8") as f:
            f.write("secret")
        cls.srv, cls.atelier = AT.serveur(cls.racine, None, cls.PORT)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.atelier.travaux.arreter()
        cls.srv.shutdown()
        for d in list(cls.atelier.directs.values()):         # (un son en train de se composer : on le laisse finir avant d'effacer)
            with d.verrou_son:
                pass
        cls.srv.server_close()
        shutil.rmtree(cls.racine, ignore_errors=True)

    @property
    def json_video(self):
        return os.path.join(self.racine, "videos", self.nom, "video.json")

    def demande(self, methode, chemin, corps=None, hote=None, brut=None, **entetes):
        c = http.client.HTTPConnection("127.0.0.1", self.PORT, timeout=30)
        c.putrequest(methode, chemin, skip_host=True)
        c.putheader("Host", hote or f"localhost:{self.PORT}")
        donnees = brut if brut is not None else json.dumps(corps).encode() if corps is not None else b""
        entetes = {k.replace("_", "-"): v for k, v in entetes.items()}
        if methode == "POST":
            entetes = dict({"Origin": f"http://localhost:{self.PORT}", "X-Atelier": self.atelier.jeton}, **entetes)
        for k, v in entetes.items():
            if v is not None:
                c.putheader(k, v)
        c.putheader("Content-Length", str(len(donnees)))
        c.endheaders(donnees)
        r = c.getresponse()
        brut = r.read()
        c.close()
        try:
            return r.status, json.loads(brut)
        except ValueError:
            return r.status, brut


class Serveur(Banc):
    def test_la_page_et_la_scene(self):
        code, page = self.demande("GET", "/")
        self.assertEqual(code, 200)
        self.assertIn(self.atelier.jeton.encode(), page)
        code, scene = self.demande("GET", "/scene.html")
        for module in ("formes.js", "film.js", "animaux.js"):
            self.assertIn(module.encode(), scene)

    def test_rien_ne_sort_des_dossiers_servis(self):
        for chemin in ("/scripts/atelier/../../../../vf.py", "/scripts/atelier/..%2f..%2f..%2fvf.py", "/../secret.txt", "/scripts/atelier.py", "/api/video/..%2f..%2fsecret/media/rendu/x.mp4",
                       "/api/video/essai/media/..%2f..%2f..%2fsecret.txt", "/api/video/essai/media/video.json", "/.env", "/assets/../../../.env"):
            self.assertGreaterEqual(self.demande("GET", chemin)[0], 400, chemin)

    def test_un_autre_site_ne_peut_rien(self):
        film = {"film": {"plans": []}, "version": "x"}
        self.assertEqual(self.demande("GET", "/api/videos", hote="mechant.example")[0], 403)
        self.assertEqual(self.demande("POST", "/api/video/essai", film, Origin="http://mechant.example")[0], 403)
        self.assertEqual(self.demande("POST", "/api/video/essai", film, X_Atelier="faux")[0], 403)
        self.assertEqual(self.demande("POST", "/api/video/essai", film, X_Atelier=None)[0], 403)

    def test_enregistrer_et_conflit(self):
        _, d = self.demande("GET", "/api/video/essai")
        d["film"]["titre"] = "Nouveau titre"
        code, r = self.demande("POST", "/api/video/essai", {"film": d["film"], "version": d["version"]})
        self.assertEqual(code, 200)
        with open(self.json_video, encoding="utf-8") as f:
            self.assertEqual(json.load(f)["titre"], "Nouveau titre")
        # la même version de départ, une deuxième fois : quelqu'un a écrit entre-temps, on n'écrase pas
        code, conflit = self.demande("POST", "/api/video/essai", {"film": dict(d["film"], titre="Écrasé"), "version": d["version"]})
        self.assertEqual((code, conflit["film"]["titre"], conflit["version"]), (409, "Nouveau titre", r["version"]))
        self.assertTrue(self.demande("GET", "/api/video/essai/versions")[1], "la version d'avant est gardée")

    def test_un_film_casse_est_refuse(self):
        v = self.demande("GET", "/api/video/essai")[1]["version"]
        for film in (None, [], {"plans": "x"}, {"plans": [1]}):
            self.assertEqual(self.demande("POST", "/api/video/essai", {"film": film, "version": v})[0], 400)

    def test_noms_de_videos(self):
        for nom in ("", "../x", "Majuscule", "a b", "x" * 80):
            self.assertEqual(self.demande("POST", "/api/videos", {"nom": nom})[0], 400, nom)
        self.assertEqual(self.demande("POST", "/api/videos", {"nom": "v01-neuve", "titre": "Neuve"})[0], 201)
        self.assertEqual(self.demande("POST", "/api/videos", {"nom": "v01-neuve"})[0], 409)
        self.assertIn("v01-neuve", [v["nom"] for v in self.demande("GET", "/api/videos")[1]])

    def test_une_video_vide_se_lit(self):
        self.demande("POST", "/api/videos", {"nom": "v02-vide"})
        self.assertEqual(self.demande("GET", "/api/video/v02-vide/resolu")[1]["plans"], [])

    def test_une_commande_a_la_fois_et_on_l_arrete(self):
        self.assertEqual(self.demande("POST", "/api/video/essai/travail", {"quoi": "rm"})[0], 400)
        self.assertEqual(self.demande("POST", "/api/video/essai/travail", {"quoi": "rendu"})[0], 200)
        self.assertEqual(self.demande("POST", "/api/video/essai/travail", {"quoi": "apercu"})[0], 409)
        self.demande("POST", "/api/travail/arreter", {})
        for _ in range(60):
            if self.demande("GET", "/api/travail")[1]["fini"]:
                break
            time.sleep(.1)
        etat = self.demande("GET", "/api/travail")[1]
        self.assertTrue(etat["fini"] and etat["arrete"])

    def test_la_bible(self):
        r = self.demande("GET", "/api/bible?ref=Jean%203:16")[1]
        self.assertIn("Car Dieu a tant aimé le monde", r["texte"])
        self.assertEqual(self.demande("GET", "/api/bible?ref=Rien%203:16")[0], 404)

    def test_chercher_des_mots_dans_la_bible(self):
        trouves = lambda mots: [x["ref"] for x in self.demande("GET", "/api/bible?mots=" + urllib.parse.quote(mots))[1]["trouves"]]
        self.assertIn("Matthieu 14:29", trouves("marcher sur les eaux"))          # « marcha sur les eaux » : la forme ne compte pas
        self.assertEqual(trouves("Jésus pleura")[0], "Jean 11:35")                 # la phrase exacte d'abord
        self.assertEqual(trouves("xylophone"), [])

    def test_corbeille_supprimer_remettre_vider(self):
        self.demande("POST", "/api/videos", {"nom": "v30-a-jeter", "titre": "À jeter"})
        code, r = self.demande("POST", "/api/video/v30-a-jeter/supprimer", {})
        self.assertEqual(code, 200)
        self.assertNotIn("v30-a-jeter", [v["nom"] for v in self.demande("GET", "/api/videos")[1]])
        self.assertEqual(self.demande("GET", "/api/video/v30-a-jeter")[0], 404)
        self.assertIn(r["corbeille"], [x["cle"] for x in self.demande("GET", "/api/corbeille")[1]])
        # son nom a été repris entre-temps : elle revient à côté, rien n'est écrasé
        self.demande("POST", "/api/videos", {"nom": "v30-a-jeter"})
        code, revenue = self.demande("POST", "/api/corbeille/remettre", {"cle": r["corbeille"]})
        self.assertEqual((code, revenue["nom"]), (200, "v30-a-jeter-2"))
        self.assertEqual(self.demande("GET", "/api/video/v30-a-jeter-2")[1]["film"]["titre"], "À jeter")
        for cle in ("../../vf.py", "x__1", ""):
            self.assertEqual(self.demande("POST", "/api/corbeille/remettre", {"cle": cle})[0], 404, cle)
        self.demande("POST", "/api/video/v30-a-jeter-2/supprimer", {})
        self.assertEqual(self.demande("POST", "/api/corbeille/vider", {})[1]["videes"], 1)
        self.assertEqual(self.demande("GET", "/api/corbeille")[1], [])

    def test_on_ne_supprime_pas_une_video_au_travail(self):
        self.demande("POST", "/api/videos", {"nom": "v31-occupee"})
        self.demande("POST", "/api/video/v31-occupee/travail", {"quoi": "rendu"})
        try:
            self.assertEqual(self.demande("POST", "/api/video/v31-occupee/supprimer", {})[0], 409)
        finally:
            self.demande("POST", "/api/travail/arreter", {})
            for _ in range(60):
                if self.demande("GET", "/api/travail")[1]["fini"]:
                    break
                time.sleep(.1)

    def test_dupliquer(self):
        _, d = self.demande("GET", "/api/video/essai")
        film = dict(d["film"], publication={"date": "2026-11-20", "vues": 1200})
        self.demande("POST", "/api/video/essai", {"film": film, "version": d["version"]})
        code, r = self.demande("POST", "/api/video/essai/dupliquer", {})
        self.assertEqual(code, 200)
        self.assertRegex(r["nom"], r"^v\d{2}-essai$")
        copie = self.demande("GET", f"/api/video/{r['nom']}")[1]["film"]
        self.assertTrue(copie["titre"].endswith("(copie)"))
        self.assertNotIn("publication", copie)
        self.assertEqual(len(copie["plans"]), len(film["plans"]))
        self.assertIsNone(self.demande("GET", f"/api/video/{r['nom']}/resume")[1]["publication"]["date"], "la copie n'est pas publiée")
        r = self.demande("GET", "/api/video/essai/resume")[1]
        self.assertEqual((r["publication"]["plateformes"]["tiktok"]["vues"], r["chiffres"]["vues"]), (1200, 1200), "l'ancienne forme (dans video.json) se lit")

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg absent")
    def test_importer_sa_voix(self):
        son = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=220:duration=1", "-f", "wav", "-"], capture_output=True, check=True).stdout
        _, d = self.demande("GET", "/api/video/essai")
        n = next(i for i, p in enumerate(d["film"]["plans"], 1) if p.get("texte"))
        # un fichier abîmé est refusé à l'entrée : la vidéo reste lisible
        self.assertEqual(self.demande("POST", f"/api/video/essai/voix/{n}", brut=MP3, Content_Type="audio/mpeg")[0], 400)
        self.assertEqual(self.demande("GET", "/api/video/essai")[0], 200)
        # un enregistrement en wav (téléphone) devient un mp3 posé sur son plan
        code, r = self.demande("POST", f"/api/video/essai/voix/{n}", brut=son, Content_Type="audio/wav")
        self.assertEqual(code, 200, r)
        self.assertEqual(r["resume"]["voix"]["etats"][n - 1], "a_jour")
        code, mp3 = self.demande("GET", f"/api/video/essai/media/voix_plans/{n:02d}.mp3")
        self.assertEqual(code, 200)
        self.assertTrue(mp3[:3] == b"ID3" or mp3[:2] == b"\xff\xfb", mp3[:4])
        self.assertIsNone(self.demande("GET", "/api/video/essai/resolu")[1].get("erreur"))
        # le texte change : la voix importée devient « à refaire » (elle ne dit plus ce qui est écrit)
        _, d = self.demande("GET", "/api/video/essai")
        d["film"]["plans"][n - 1]["texte"] = "Un tout autre texte."
        self.demande("POST", "/api/video/essai", {"film": d["film"], "version": d["version"]})
        self.assertEqual(self.demande("GET", "/api/video/essai/resume")[1]["voix"]["etats"][n - 1], "perimee")
        self.assertEqual(self.demande("POST", f"/api/video/essai/voix/{n}", brut=b"texte", Content_Type="text/plain")[0], 415)
        self.assertEqual(self.demande("POST", "/api/video/essai/voix/999", brut=MP3, Content_Type="audio/mpeg")[0], 404)
        self.assertEqual(self.demande("POST", f"/api/video/essai/voix/{n}", brut=MP3, Content_Type="audio/mpeg", X_Atelier="faux")[0], 403)
        self.assertEqual(self.demande("GET", "/api/video/essai/media/voix_plans/manifeste.json")[0], 404)

    def test_couverture_sans_mp4(self):
        self.demande("POST", "/api/videos", {"nom": "v32-sans-rendu"})
        self.assertEqual(self.demande("POST", "/api/video/v32-sans-rendu/couverture", {"t": 2})[0], 409)

    def test_une_voix_abimee_ne_cache_pas_les_autres_videos(self):
        self.demande("POST", "/api/videos", {"nom": "v33-abimee"})
        d = os.path.join(self.racine, "videos", "v33-abimee")
        with open(os.path.join(d, "video.json"), "w", encoding="utf-8") as f:
            json.dump({"titre": "Abîmée", "plans": [{"texte": "Bonjour.", "lieu": "x"}], "personnages": {}, "lieux": {"x": {"couches": []}}}, f)
        os.makedirs(os.path.join(d, "voix_plans"))
        with open(os.path.join(d, "voix_plans", "01.mp3"), "wb") as f:
            f.write(MP3)
        code, l = self.demande("GET", "/api/videos")
        self.assertEqual(code, 200)
        self.assertIn("essai", [v["nom"] for v in l])
        if shutil.which("ffmpeg"):
            self.assertIn("ne se lit pas", next(v for v in l if v["nom"] == "v33-abimee")["erreur"])

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg absent")
    def test_couverture_prise_dans_le_mp4(self):
        d = os.path.join(self.racine, "videos", self.nom, "rendu")
        os.makedirs(d, exist_ok=True)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=0x223366:s=108x192:d=2", "-pix_fmt", "yuv420p", os.path.join(d, "video.mp4")], check=True)
        code, r = self.demande("POST", "/api/video/essai/couverture", {"t": 1.2})
        self.assertEqual((code, r["fichier"]), (200, "couverture.png"))
        self.assertTrue(self.demande("GET", "/api/video/essai/media/rendu/couverture.png")[1].startswith(b"\x89PNG"))
        self.assertTrue(self.demande("GET", "/api/video/essai/resume")[1]["couverture"])

    def test_carnet_d_idees(self):
        code, l = self.demande("POST", "/api/idees", {"idees": [{"texte": "  Rechute et prière  ", "dosage": "vie"}, {"texte": ""}, {"texte": "x", "dosage": "n'importe"}]})
        self.assertEqual(code, 200)
        self.assertEqual([(x["texte"], x["dosage"]) for x in l], [("Rechute et prière", "vie"), ("x", "recit")])
        self.assertEqual(self.demande("GET", "/api/idees")[1], l)
        self.assertEqual(self.demande("POST", "/api/idees", {"idees": "pas une liste"})[0], 400)

    def test_credits_sans_cle(self):
        avant, cle = AT.lire_env, os.environ.pop("ELEVENLABS_API_KEY", None)
        AT.lire_env = lambda d: None                    # (jamais la vraie clé du projet dans un test)
        self.atelier.credits.cache = None
        try:
            self.assertEqual(self.demande("GET", "/api/credits")[1], {"sans_cle": True})
        finally:
            AT.lire_env = avant
            if cle:
                os.environ["ELEVENLABS_API_KEY"] = cle

    def test_etat_de_l_installation(self):
        r = self.demande("GET", "/api/installation")[1]
        self.assertFalse(r["pret"])
        self.assertEqual([x["etat"] for x in r["lignes"]], ["ok", "manque", "option"])

    def test_deja_ouvert(self):
        self.assertTrue(AT.deja_ouvert(self.PORT))
        self.assertFalse(AT.deja_ouvert(1))

    def test_une_note_pour_claude_empeche_d_etre_prete(self):
        _, d = self.demande("GET", "/api/video/essai")
        d["film"]["plans"][0]["note"] = "Le père est trop petit"
        self.demande("POST", "/api/video/essai", {"film": d["film"], "version": d["version"]})
        points = self.demande("GET", "/api/video/essai/verifier")[1]["points"]
        self.assertIn((1, True), [(x["plan"], "Le père est trop petit" in x["texte"]) for x in points])
        self.assertEqual(self.demande("GET", "/api/video/essai/resume")[1]["notes"], 1)

    def test_ce_que_fait_alexis_arrive_a_claude(self):
        corps = {"page": "video", "video": "essai", "titre": "Essai", "enregistre": "À enregistrer",
                 "vue": {"onglet": "Texte", "plan": 2, "t": 4.3, "joue": False, "selection": {"genre": "acteur", "id": "theo"}},
                 "saisie": {"champ": "Note pour Claude", "texte": "Plus de lumière"}, "actions": [{"quoi": "déplacer theo (plan 2)", "quand": time.time()}]}
        self.assertEqual(self.demande("POST", "/api/session", corps)[0], 200)
        texte = SE.resume(os.path.join(self.racine, "videos"))
        for attendu in ("en direct", "videos/essai", "plan 2", "4,3 s", "personnage theo", "Note pour Claude", "Plus de lumière", "déplacer theo", "python vf.py vue"):
            self.assertIn(attendu, texte)
        # une page d'un autre site ne peut rien y écrire
        self.assertEqual(self.demande("POST", "/api/session", corps, X_Atelier="faux")[0], 403)

    def test_une_commande_se_note_pour_claude(self):
        self.demande("POST", "/api/video/essai/travail", {"quoi": "apercu"})
        for _ in range(60):
            if self.demande("GET", "/api/travail")[1]["fini"]:
                break
            time.sleep(.1)
        _, _, travail = SE.lire(os.path.join(self.racine, "videos"))
        self.assertEqual((travail["quoi"], travail["nom"], travail["fini"]), ("apercu", "essai", True))
        self.assertIn("corps coupé", " ".join(travail["lignes"]))

    def test_la_version_de_la_page(self):
        v = self.demande("GET", "/api/outil")[1]["version"]
        self.assertRegex(v, r"^[0-9a-f]{12}$")
        self.assertEqual(self.demande("GET", "/api/outil")[1]["version"], v)

    def test_morceaux_pour_les_lecteurs(self):
        code, brut = self.demande("GET", "/assets/identite/identite.css", Range="bytes=0-9")
        self.assertEqual((code, len(brut)), (206, 10))


class RefusElevenLabs(unittest.TestCase):
    """29/11 : l'identifiant de la clé mis à la place de la clé donnait une trace Python illisible (« HTTP Error 400 ») ;
    ElevenLabs dit pourtant ce qui ne va pas — on le traduit, avec quoi faire."""
    @staticmethod
    def refus(code, detail):
        import io
        import urllib.error
        return urllib.error.HTTPError("https://api.elevenlabs.io/v1/voices", code, "Bad Request", {}, io.BytesIO(json.dumps({"detail": detail}).encode()))

    def test_les_refus_dits_simplement(self):
        m = VOIX.expliquer(self.refus(400, {"type": "authentication_error", "code": "invalid_api_key", "status": "api_key_id_used_as_api_key",
                                            "message": "API key ID used as API key"}))
        self.assertIn("IDENTIFIANT de ta clé", m)
        self.assertIn("sk_", m)
        self.assertIn("ElevenLabs refuse la clé de .env", VOIX.expliquer(self.refus(401, {"status": "invalid_api_key", "message": "Invalid API key"})))
        self.assertIn("Plus assez de caractères", VOIX.expliquer(self.refus(401, {"status": "quota_exceeded", "message": "This request exceeds your quota"})))
        self.assertIn("l'accès « Voix » : Lire", VOIX.expliquer(self.refus(401, {"status": "missing_permissions", "message": "The API key is missing the permission voices_read"})))
        r = VOIX.lire_refus(self.refus(401, {"status": "missing_permissions", "message": "The API key you used is missing the permission user_read to execute this operation."}))
        self.assertEqual(r["permission"], "user_read", "l'accès « Utilisateur » (le forfait) se reconnaît : il ne bloque pas la voix")
        self.assertIn("« Utilisateur » : Accès", VOIX.dire_refus(r))
        self.assertEqual(VOIX.expliquer(self.refus(500, "panne")), "ElevenLabs refuse (500) : panne")
        m = VOIX.expliquer(self.refus(402, {"message": "Free users cannot use library voices via the API. Please upgrade your subscription to use this voice."}))
        self.assertIn("compte ElevenLabs est gratuit", m)
        self.assertIn("Importer ma voix", m, "29/11 : avec un compte gratuit, la voix se fait sur le site puis s'importe")

    def test_la_voix_de_la_charte_parmi_plusieurs_guillaume(self):
        """29/11 : le compte d'Alexis a « Guillaume - Narration and voiceover » AVANT « Guillaume - Narrator »."""
        voix = [{"name": "Guillaume - Narration and voiceover", "voice_id": "a"}, {"name": "Guillaume – Narrator", "voice_id": "b"}]
        requete = VOIX.requete
        VOIX.requete = lambda chemin, cle: json.dumps({"voices": voix}).encode()
        try:
            self.assertEqual(VOIX.trouver_voix("x", "Guillaume - Narrator")[0], "b")
            self.assertEqual(VOIX.trouver_voix("x", "Guillaume")[0], "a", "un nom partiel prend la première qui commence par lui")
        finally:
            VOIX.requete = requete


class Voix(unittest.TestCase):
    """Une voix ne joue jamais sur le texte d'un autre plan, et rien ne se paie deux fois."""
    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="voix_")
        self.film = {"plans": [{"texte": "Un."}, {"texte": "Deux."}, {}]}
        man = {}
        for i, p in enumerate(self.film["plans"][:2]):
            with open(os.path.join(self.d, VP.nom(i) + ".mp3"), "wb") as f:
                f.write(p["texte"].encode())
            man[VP.nom(i)] = {"empreinte": f"e{i}", "texte": VP.empreinte_texte(p["texte"])}
        with open(os.path.join(self.d, "manifeste.json"), "w", encoding="utf-8") as f:
            json.dump(man, f)

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def test_a_jour(self):
        self.assertEqual(VP.etat(self.film, self.d), ["a_jour", "a_jour", "muet"])

    def test_un_plan_insere_ne_prend_pas_la_voix_du_suivant(self):
        self.film["plans"].insert(0, {"texte": "Zéro."})
        self.assertEqual(VP.etat(self.film, self.d), ["perimee", "perimee", "absente", "muet"])
        self.assertEqual(VP.fichiers(self.film, self.d), {})
        self.assertEqual(VP.deja_dites(self.d)["e1"], b"Deux.")          # la phrase se retrouve, sans repayer

    def test_une_voix_importee_ne_se_repaie_jamais(self):
        """vf.py voix ne remplace pas une voix importée pour le même texte ; il la refait si on la demande, ou si le texte change."""
        film = os.path.join(self.d, "video.json")
        with open(film, "w", encoding="utf-8") as f:
            json.dump(self.film, f)
        voix = os.path.join(self.d, "voix_plans")
        VP.importer(voix, 0, "Un.", MP3)
        appels = []
        avant = (VOIX.requete, VOIX.lire_env, sys.argv, os.environ.get("ELEVENLABS_API_KEY"), os.environ.get("ELEVENLABS_VOICE_ID"))
        VOIX.requete = lambda chemin, cle, donnees=None, accept=None: appels.append(donnees["text"]) or b"audio"
        VOIX.lire_env = lambda d: None
        os.environ.update(ELEVENLABS_API_KEY="essai", ELEVENLABS_VOICE_ID="essai")
        try:
            def lancer(*args):
                appels.clear()
                sys.argv = ["voix.py", film, *args]
                VOIX.principal()
                return list(appels)
            self.assertEqual(lancer(), ["Deux."])                  # le plan 1 importé est gardé, seul le 2 se fait
            with open(os.path.join(voix, "01.mp3"), "rb") as f:
                self.assertEqual(f.read(), MP3)
            self.assertEqual(lancer("--plan", "1"), ["Un."])       # demandé exprès : on le refait
        finally:
            VOIX.requete, VOIX.lire_env, sys.argv = avant[:3]
            for k, v in (("ELEVENLABS_API_KEY", avant[3]), ("ELEVENLABS_VOICE_ID", avant[4])):
                if v is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = v

    def test_un_fichier_pose_a_la_main(self):
        os.remove(os.path.join(self.d, "manifeste.json"))
        self.assertEqual(VP.etat(self.film, self.d)[:2], ["a_jour", "a_jour"])


class Idees(Banc):
    """Claude trouve des idées : on les garde, les écarte, en fait une vidéo ; chaque passage est vérifié dans la Bible."""
    PORT = 8933

    def test_chercher_garder_ecarter(self):
        self.assertEqual(self.demande("POST", "/api/travail", {"quoi": "rendu"})[0], 400, "seule la recherche d'idées se lance hors d'une vidéo")
        self.assertEqual(self.demande("POST", "/api/travail", {"quoi": "idees", "options": {"theme": "un commentaire"}})[0], 200)
        for _ in range(100):
            if self.demande("GET", "/api/travail")[1]["fini"]:
                break
            time.sleep(.1)
        lots = self.demande("GET", "/api/propositions")[1]["lots"]
        self.assertEqual(lots[0]["theme"], "--theme un commentaire")
        self.assertEqual(self.demande("POST", "/api/propositions/garder", {"id": "zz"})[0], 400)
        self.assertEqual(self.demande("POST", "/api/propositions/garder", {"id": "ffffffff"})[0], 404)
        r = self.demande("POST", "/api/propositions/garder", {"id": "aaaa0001"})[1]
        self.assertEqual([x["id"] for x in r["lots"][0]["idees"]], ["aaaa0002"])
        self.assertIn("Quand tu attends", self.demande("GET", "/api/idees")[1][0]["texte"])
        r = self.demande("POST", "/api/propositions/ecarter", {"id": "aaaa0002"})[1]
        self.assertEqual((r["lots"], len(r["ecartees"])), ([], 1))
        self.assertIn("Quand on est seul", r["ecartees"][0])

    def test_verifier_dans_la_bible(self):
        bonnes, rejetees = ID.verifier([
            {"titre": "Bonne", "dosage": "vie", "situation": "Un soir.", "passage": "Jean 11:32-36", "cle": "Jean 11:35", "source": "javascript:alert(1)"},
            {"titre": "Inventée", "dosage": "recit", "situation": "Un jour.", "passage": "Jean 99:1", "cle": "Jean 99:1"},
            {"titre": "Clé fausse", "dosage": "n'importe", "situation": "Un matin.", "passage": "Luc 15:11-32", "cle": "Luc 15:999"}])
        self.assertEqual([x["titre"] for x in bonnes], ["Bonne", "Clé fausse"])
        self.assertEqual(bonnes[0]["cle_texte"], "Jésus pleura.")
        self.assertEqual(bonnes[0]["source"], "", "une adresse qui n'est pas du web est retirée")
        self.assertEqual((bonnes[1]["cle"], bonnes[1]["dosage"]), ("", "recit"))
        self.assertIn("Inventée", rejetees[0])

    def test_lire_la_reponse_de_claude(self):
        self.assertEqual(len(ID.extraire('Voici :\n```json\n[{"titre": "A"}, 3, {"titre": "B"}]\n```')), 2)
        with self.assertRaises(SystemExit):
            ID.extraire("Désolé, je n'ai pas d'idée.")

    def test_ce_que_claude_sait_avant_de_proposer(self):
        v = os.path.join(self.racine, "videos")
        ID.ecrire(v, {"lots": [], "ecartees": ["Quand tu as peur du noir — un enfant"]})
        t = ID.consigne(v, __import__("datetime").date(2026, 11, 26), 6, "Un commentaire : je n'arrive plus à prier", True)
        for attendu in ("29/11/2026 : Premier dimanche de l'Avent", "25/12/2026 : Noël", "Quand tu as peur du noir", "je n'arrive plus à prier", "recherches web", "2 « récit »"):
            self.assertIn(attendu, t)

    def test_paques(self):
        self.assertEqual([str(ID.paques(a)) for a in (2024, 2025, 2026, 2027)], ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28"])


FAUX_CLAUDE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "faux_claude.py")


class AvecFauxClaude(Banc):
    """Le serveur appelle un faux Claude (tests/faux_claude.py) : il parle comme le vrai et modifie vraiment la vidéo."""
    @classmethod
    def setUpClass(cls):
        cls.vf_claude = os.environ.get("VF_CLAUDE")
        os.environ["VF_CLAUDE"] = FAUX_CLAUDE
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        cls.atelier.assistant.arreter()
        super().tearDownClass()
        if cls.vf_claude is None:
            os.environ.pop("VF_CLAUDE", None)
        else:
            os.environ["VF_CLAUDE"] = cls.vf_claude


class Claude(AvecFauxClaude):
    """Claude dans l'atelier : la demande part avec ce qu'Alexis regarde, chaque étape se voit, tout se défait, rien ne
    s'écrit à la main pendant qu'il travaille, et il est confiné à la vidéo."""
    PORT = 8934

    def setUp(self):
        shutil.copy(os.path.join(SCRIPTS, "..", "assets", "exemple-film", "film.json"), self.json_video)
        for f in (os.path.join(self.racine, "videos", self.nom, ".atelier", "claude.json"), os.path.join(self.racine, "claude_appels.jsonl")):
            if os.path.exists(f):
                os.remove(f)

    def demander(self, texte, **corps):
        code, r = self.demande("POST", f"/api/video/{self.nom}/claude", dict({"texte": texte}, **corps))
        self.assertEqual(code, 200, r)
        return r

    def attendre(self, secondes=60):
        for _ in range(int(secondes * 10)):
            r = self.demande("GET", f"/api/video/{self.nom}/claude")[1]
            if not r["occupe"]:
                return r["echanges"][-1]
            time.sleep(.1)
        self.fail("Claude n'a pas fini")

    def appels(self):
        with open(os.path.join(self.racine, "claude_appels.jsonl"), encoding="utf-8") as f:
            return [json.loads(x) for x in f]

    def titre(self):
        with open(self.json_video, encoding="utf-8") as f:
            return json.load(f)["titre"]

    def test_une_demande_suivie_puis_defaite(self):
        avant = self.titre()
        self.demander("TITRE: Neuf", contexte={"plan": 2, "t": 4.1, "selection": {"genre": "acteur", "id": "fils", "nom": ""}, "point": {"x": 500, "y": 900, "sur": "fils"}})
        x = self.attendre()
        self.assertEqual((x["etat"], self.titre()), ("fait", "Neuf"))
        self.assertIn("Neuf", x["reponse"])
        etapes = [e["texte"] for e in x["etapes"]]
        for attendue in ("Je prends l'image que tu regardes", "Je regarde la vidéo.", "Lit la vidéo", "Modifie la vidéo", "Vérifie la vidéo : zéro erreur, 1 alerte (95/100)"):
            self.assertIn(attendue, etapes)
        # ce que Claude a reçu : la demande, ce qu'Alexis regarde, l'image figée avec le point entouré
        appel = self.appels()[-1]
        self.assertIn("il regarde le plan 2", appel["demande"])
        self.assertIn("il a choisi le personnage fils", appel["demande"])
        self.assertIn("il MONTRE un point de l'image : x 500, y 900", appel["demande"])
        self.assertTrue(os.path.exists(os.path.join(self.racine, "videos", self.nom, ".atelier", "claude", x["image"])), "l'image qu'il regardait est gardée")
        self.assertEqual(self.demande("GET", f"/api/video/{self.nom}/media/.atelier/claude/{x['image']}")[0], 200)
        # tout se défait : la version d'avant la demande est gardée, et l'historique de Claude n'est pas une version
        self.assertIn(x["avant"], [v["fichier"] for v in self.demande("GET", f"/api/video/{self.nom}/versions")[1]])
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/revenir", {"fichier": x["avant"]})[0], 200)
        self.assertEqual(self.titre(), avant)

    def test_confine_a_la_video(self):
        self.demander("TITRE: X")
        self.attendre()
        a = self.appels()[-1]["args"]
        self.assertEqual(a[a.index("--permission-mode") + 1], "dontAsk", "sans ce mode, le réglage d'Alexis (tout autoriser) passerait outre")
        outils = a[a.index("--allowedTools") + 1:a.index("--disallowedTools")]
        self.assertIn(f"Edit(./videos/{self.nom}/**)", outils)
        self.assertIn(f"PowerShell(python vf.py verifier videos/{self.nom})", outils)
        for large in ("Edit", "Write", "Bash", "PowerShell", "Bash(*)", "PowerShell(*)"):
            self.assertNotIn(large, outils)
        self.assertFalse(any(re.search(r"\b(voix|rendu|tout|git)\b", o) for o in outils), "jamais la voix, le rendu, git")
        self.assertIn("Read(**/.env)", a, "la clé ne se lit pas")
        x = self.demander("DEHORS")
        x = self.attendre()
        self.assertIn("Refusé (hors de cette vidéo, ou commande non permise)", [e["texte"] for e in x["etapes"]])

    def test_rien_a_la_main_pendant_qu_il_travaille(self):
        self.demander("LENT")
        time.sleep(.5)
        _, d = self.demande("GET", f"/api/video/{self.nom}")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}", {"film": d["film"], "version": d["version"]})[0], 423)
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/travail", {"quoi": "rendu"})[0], 423)
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/claude", {"texte": "autre chose"})[0], 423)
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/supprimer")[0], 423)
        self.assertTrue(self.demande("GET", f"/api/video/{self.nom}/resume")[1]["claude"])
        t0 = time.time()
        self.demande("POST", "/api/claude/arreter")
        x = self.attendre(10)
        self.assertLess(time.time() - t0, 8, "Claude s'arrête tout de suite")
        self.assertEqual(x["etat"], "arrete")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}", {"film": d["film"], "version": d["version"]})[0], 200, "après, on écrit de nouveau")

    def test_arrete_avant_meme_qu_il_parte(self):
        self.demander("LENT", contexte={"plan": 1, "t": 1})      # (il prend d'abord l'image : quelques secondes)
        self.demande("POST", "/api/claude/arreter")
        x = self.attendre(20)
        self.assertEqual(x["etat"], "arrete")
        self.assertFalse(os.path.exists(os.path.join(self.racine, "claude_appels.jsonl")), "Claude n'est jamais parti")

    def test_la_conversation_continue_puis_repart(self):
        self.demander("TITRE: Un")
        premier = self.attendre()
        session = self.atelier.assistant.lire(self.nom)["session"]
        self.demander("TITRE: Deux")
        self.attendre()
        a = self.appels()
        self.assertNotIn("--resume", a[0]["args"])
        self.assertEqual(a[1]["args"][a[1]["args"].index("--resume") + 1], session, "la deuxième demande poursuit la conversation")
        self.assertFalse(premier.get("nouvelle"))
        self.demande("POST", f"/api/video/{self.nom}/claude/oublier")
        self.demander("TITRE: Trois")
        x = self.attendre()
        self.assertNotIn("--resume", self.appels()[2]["args"])
        self.assertTrue(x["nouvelle"], "la conversation repartie se voit")

    def test_une_conversation_perdue_repart_seule(self):
        f = self.atelier.assistant._fichier(self.nom)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, "w", encoding="utf-8") as s:
            json.dump({"session": "perdue", "echanges": []}, s)
        self.demander("TITRE: Repris")
        x = self.attendre()
        self.assertEqual((x["etat"], self.titre()), ("fait", "Repris"), json.dumps(x, ensure_ascii=False)[:1500])
        self.assertIn("Je reprends sans l'ancienne conversation", [e["texte"] for e in x["etapes"]])

    def test_une_video_abimee_se_dit(self):
        self.demander("CASSE")
        x = self.attendre()
        self.assertEqual(x["etat"], "echec")
        self.assertIn("La vidéo ne se lit plus", x["reponse"])
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/revenir", {"fichier": x["avant"]})[0], 200)
        self.titre()                              # (elle se relit)

    def test_ecrire_toute_la_video(self):
        self.demander("Écris la vidéo", mode="ecrire", contexte={"plan": 1, "t": 1})
        x = self.attendre()
        a = self.appels()[-1]["args"]
        self.assertEqual(a[a.index("--max-turns") + 1], "250")
        self.assertIn("écrire toute la vidéo", a[a.index("--append-system-prompt") + 1])
        self.assertNotIn("image", x, "pour écrire, pas d'image à regarder")

    def test_demandes_refusees(self):
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/claude", {"texte": "  "})[0], 400)
        self.assertEqual(self.demande("POST", "/api/video/..%2fautre/claude", {"texte": "x"})[0], 400)
        self.assertEqual(self.demande("GET", "/api/video/inconnue/claude")[0], 404)
        c = self.atelier.assistant.contexte({"plans": [{}, {}]}, {"plan": 9, "t": -1, "point": {"x": 5000, "y": 3}, "selection": {"genre": "<script>"}})
        self.assertEqual(c, {}, "ce que la page envoie est vérifié")

    def test_ce_que_fait_claude_dit_simplement(self):
        import assistant as AS
        r = self.racine
        self.assertEqual(AS.decrire("Read", {"file_path": os.path.join(r, "videos", "v1", "apercu", "planche.png")}, r), ("regarde", "Regarde la planche des images"))
        self.assertEqual(AS.decrire("Read", {"file_path": os.path.join(r, ".claude", "skills", "videos-foi", "references", "ecriture.md")}, r), ("lit", "Lit la référence « ecriture »"))
        self.assertEqual(AS.decrire("PowerShell", {"command": 'python vf.py bible --jesus "Marc 5:21-43"'}, r), ("lit", "Lit les paroles de Jésus : Marc 5:21-43"))
        self.assertEqual(AS.decrire("Bash", {"command": "python vf.py realiser videos/v1 --appliquer"}, r)[1], "Le réalisateur complète la mise en scène")
        self.assertEqual(AS.decrire("WebSearch", {"query": "solitude noël"}, r), ("web", "Cherche sur le web : solitude noël"))
        self.assertEqual(AS.limite("You've hit your weekly limit · resets 7pm (Europe/Paris)"),
                         "ton forfait Claude a atteint sa limite de la semaine ; elle se renouvelle à 7pm (Europe/Paris). Réessaie à ce moment-là.")
        self.assertEqual(AS.limite("autre chose"), "autre chose")
        self.assertEqual(AS.limite("limit reached"), "ton forfait Claude a atteint sa limite. Reprends quand il est renouvelé.")

    def test_un_fichier_en_lecture_se_remplace_quand_meme(self):
        import noyau
        f = os.path.join(self.racine, "occupe.json")
        with open(f + ".tmp", "w", encoding="utf-8") as s:
            s.write("{}")
        vrai, refus = os.replace, [2]

        def occupe(a, b):                           # (Windows : « Accès refusé » tant qu'un autre le lit)
            if refus[0]:
                refus[0] -= 1
                raise PermissionError(5, "Accès refusé")
            vrai(a, b)
        os.replace = occupe
        try:
            noyau.remplacer(f + ".tmp", f)
        finally:
            os.replace = vrai
        self.assertTrue(os.path.exists(f) and not refus[0])

    # ------------------------------------------------------------ rien ne se perd : limite du forfait, atelier fermé, coupure
    def test_la_limite_en_pleine_creation_puis_la_reprise(self):
        avant = self.demander("LIMITE")
        x = self.attendre()
        self.assertEqual((x["etat"], x["pause"]["raison"], self.titre()), ("pause", "limite", "Partiel"), "ce qui est fait est gardé")
        self.assertTrue(x["pause"]["auto"] and x["pause"]["reprise"] > time.time(), "il sait quand reprendre")
        self.assertIn("se renouvelle à 7pm", x["reponse"])
        etapes = [e["texte"] for e in x["etapes"]]
        self.assertIn("Limite du forfait atteinte : en pause, rien n'est perdu", etapes)
        self.assertFalse(any("hit your" in e for e in etapes), "rien en anglais dans ses étapes")
        self.assertEqual(self.demande("GET", f"/api/video/{self.nom}/resume")[1]["claude"]["etat"], "pause")
        _, d = self.demande("GET", f"/api/video/{self.nom}")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}", {"film": d["film"], "version": d["version"]})[0], 200, "en pause, la vidéo se modifie à la main")
        session = x["session"]
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/claude/reprendre", {"id": x["id"]})[0], 200)
        y = self.attendre()
        self.assertEqual((y["id"], y["etat"], self.titre()), (x["id"], "fait", "Repris"), "la même demande, finie")
        appel = self.appels()[-1]
        self.assertEqual(appel["args"][appel["args"].index("--resume") + 1], session, "la même conversation : il sait où il en était")
        self.assertIn("Reprends EXACTEMENT", appel["demande"])
        self.assertIn("Reprise après la limite du forfait", [e["texte"] for e in y["etapes"]])
        self.assertEqual(y["avant"], avant["echanges"][-1]["avant"], "« Revenir à avant » défait toute la demande")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/claude/reprendre", {"id": x["id"]})[0], 409, "une demande finie ne se reprend pas")

    def test_la_reprise_toute_seule_a_l_heure_du_renouvellement(self):
        self.demander("LIMITE")
        x = self.attendre()
        a = self.atelier.assistant
        self.assertIsNone(a.reprendre_prevues(maintenant=x["pause"]["reprise"] - 100), "pas avant l'heure")
        self.demande("POST", f"/api/video/{self.nom}/claude/auto", {"id": x["id"], "auto": False})
        self.assertIsNone(a.reprendre_prevues(maintenant=x["pause"]["reprise"] + 1), "pas s'il ne le veut pas")
        self.demande("POST", f"/api/video/{self.nom}/claude/auto", {"id": x["id"], "auto": True})
        self.assertEqual(a.reprendre_prevues(maintenant=x["pause"]["reprise"] + 1), self.nom)
        y = self.attendre()
        self.assertEqual((y["etat"], self.titre()), ("fait", "Repris"))
        self.assertIn("Reprise après la limite du forfait, tout seul", [e["texte"] for e in y["etapes"]])

    def lancer_puis_fermer_l_atelier(self, texte):
        """Claude lancé par un atelier qu'on a fermé depuis : la demande « en cours » et son fil, sans personne pour les suivre."""
        import assistant as AS
        from noyau import claude as CL
        d = os.path.join(self.racine, "videos", self.nom, ".atelier", "claude")
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "demande-1-1.txt"), "w", encoding="utf-8") as s:
            s.write(texte)
        p = CL.lancer_detache(CL.commande(FAUX_CLAUDE, CL.outils_video(self.nom), ["--output-format", "stream-json"]), self.racine,
                              os.path.join(d, "demande-1-1.txt"), os.path.join(d, "flux-1-1.jsonl"))
        maintenant = time.time()
        x = {"id": 1, "demande": texte, "mode": "corriger", "contexte": {}, "debut": maintenant, "relance": maintenant, "fin": None, "etat": "en cours",
             "etapes": [], "reponse": "", "avant": None, "lancements": 1, "lancement": {"pid": p.pid, "depart": maintenant, "flux": "flux-1-1.jsonl", "lu": 0, "demarre": False}}
        with open(os.path.join(self.racine, "videos", self.nom, ".atelier", "claude.json"), "w", encoding="utf-8") as s:
            json.dump({"session": None, "echanges": [x]}, s)
        return p, AS

    def rouvrir(self, AS):
        a = AS.Assistant(self.racine, None, veille=False)
        for _ in range(300):
            if not a.courant:
                return a, a.lire(self.nom)["echanges"][-1]
            time.sleep(.1)
        self.fail("Claude n'a pas fini")

    def test_l_atelier_rouvert_retrouve_claude_au_travail(self):
        p, AS = self.lancer_puis_fermer_l_atelier("LENT:3 TITRE: Fini sans l'atelier")
        time.sleep(1)
        a = AS.Assistant(self.racine, None, veille=False)
        self.assertTrue(a.sur(self.nom), "l'atelier rouvert voit qu'il travaille encore (et la vidéo reste fermée à la main)")
        for _ in range(300):
            if not a.courant:
                break
            time.sleep(.1)
        x = a.lire(self.nom)["echanges"][-1]
        p.wait()
        self.assertEqual((x["etat"], self.titre()), ("fait", "Fini sans l'atelier"))
        self.assertIn("Modifie la vidéo", [e["texte"] for e in x["etapes"]], "tout ce qu'il a fait pendant ce temps se voit")

    def test_l_atelier_rouvert_rattrape_ce_qu_il_a_fini_seul(self):
        p, AS = self.lancer_puis_fermer_l_atelier("TITRE: Fini pendant la fermeture")
        p.wait()
        a, x = self.rouvrir(AS)
        self.assertEqual((x["etat"], self.titre()), ("fait", "Fini pendant la fermeture"))
        self.assertIn("Fini pendant la fermeture", x["reponse"])

    def test_coupe_net_il_se_reprend(self):
        from noyau import arreter_arbre
        p, AS = self.lancer_puis_fermer_l_atelier("COUPURE")
        for _ in range(100):                         # (il a commencé : la vidéo porte déjà son travail)
            if self.titre() == "Partiel":
                break
            time.sleep(.1)
        arreter_arbre(p.pid)                         # (l'ordinateur s'éteint)
        p.wait()
        a, x = self.rouvrir(AS)
        self.assertEqual((x["etat"], x["pause"]["raison"], self.titre()), ("pause", "coupure", "Partiel"))
        a.reprendre(self.nom, x["id"])
        for _ in range(300):
            if not a.courant:
                break
            time.sleep(.1)
        y = a.lire(self.nom)["echanges"][-1]
        self.assertEqual((y["etat"], self.titre()), ("fait", "Repris"))
        self.assertEqual(self.appels()[-1]["args"][self.appels()[-1]["args"].index("--resume") + 1], x["session"])
        self.assertIn("Reprise après la coupure", [e["texte"] for e in y["etapes"]])

    def test_l_heure_du_renouvellement(self):
        import assistant as AS
        ici = __import__("datetime").datetime(2026, 11, 28, 12, 0).timestamp()
        quand = lambda t: __import__("datetime").datetime.fromtimestamp(AS.quand_reprendre(t, ici) - AS.REPRISE_MARGE).strftime("%d/%m %H:%M")
        self.assertEqual(quand("You've hit your weekly limit · resets 7pm (Europe/Paris)"), "28/11 19:00")
        self.assertEqual(quand("limit · resets 9:30am"), "29/11 09:30", "déjà passée aujourd'hui : demain")
        self.assertEqual(quand("limit · resets Dec 2, 7pm"), "02/12 19:00")
        self.assertEqual(quand("limit · resets in 3 hours"), "28/11 15:00")
        self.assertIsNone(AS.quand_reprendre("limit reached, try later", ici), "illisible : on reprendra à la main")

    def test_claude_de_la_conversation_le_sait(self):
        self.demander("TITRE: Vu")
        self.attendre()
        SE.noter(os.path.join(self.racine, "videos"), {"page": "video", "video": self.nom, "vue": {"plan": 1, "t": 1}})
        t = SE.resume(os.path.join(self.racine, "videos"), court=True)
        self.assertIn("Claude DANS l'atelier", t)
        self.assertIn("« TITRE: Vu »", t)

    def test_la_recherche_d_idees_est_confinee_aussi(self):
        self.assertEqual(ID.demander("Propose", self.racine, web=False), "[]")
        a = self.appels()[-1]["args"]
        self.assertEqual(a[a.index("--permission-mode") + 1], "dontAsk")
        self.assertNotIn("WebSearch", a)


class Son(unittest.TestCase):
    """29/11 : plus aucun son fabriqué (Alexis trouvait mauvais la musique et les bruitages synthétisés). La voix seule ;
    dessous, un VRAI morceau s'il en a choisi un : stéréo, fondu d'entrée et de sortie, bouclé s'il est court."""
    def setUp(self):
        import numpy as np
        from noyau import audio as AU
        self.np, self.AU, self.d = np, AU, tempfile.mkdtemp(prefix="son_")
        t = np.arange(int(2 * AU.SR)) / AU.SR
        self.voix = (np.sin(2 * np.pi * 220 * t) * .3).astype(np.float32)          # 2 s de « voix »
        self.plan = [{"voix_src": (0, 2), "voix_pos": 3.0}]                        # posée de 3 s à 5 s, sur 10 s

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def lire(self, f):
        import wave
        with wave.open(f) as w:
            x = self.np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2) / 32767
        return x

    def niveau(self, x, t0, t1):
        sr = self.AU.SR
        return float(self.np.sqrt(self.np.mean(x[int(t0 * sr):int(t1 * sr)] ** 2)))

    def test_sans_morceau_la_voix_seule(self):
        f = self.AU.mixer(self.plan, 10, self.voix, None, os.path.join(self.d, "mix.wav"))
        x = self.lire(f)
        self.assertEqual(self.niveau(x, 0, 2.9), 0.0, "aucun son fabriqué : avant la voix, le silence")
        self.assertEqual(self.niveau(x, 5.2, 10), 0.0, "et après elle aussi")
        self.assertGreater(self.niveau(x, 3.5, 4.5), .1)

    def test_un_vrai_morceau_dessous(self):
        np, sr = self.np, self.AU.SR
        t = np.arange(int(3 * sr)) / sr                                            # un morceau de 3 s, stéréo (gauche ≠ droite)
        m = np.stack([np.sin(2 * np.pi * 330 * t), np.sin(2 * np.pi * 440 * t)], 1).astype(np.float32) * .5
        x = self.lire(self.AU.mixer(self.plan, 10, self.voix, m, os.path.join(self.d, "mix.wav")))
        self.assertGreater(self.niveau(x, 8, 9), 1e-3, "bouclé : il dure toute la vidéo")
        self.assertLess(self.niveau(x, 0, .1), self.niveau(x, 1.6, 2.6) / 4, "il entre en fondu")
        self.assertLess(self.niveau(x, 9.9, 10), self.niveau(x, 6, 6.9) / 4, "et sort en fondu, jamais coupé net")
        self.assertGreater(float(np.mean(np.abs(x[int(1.8 * sr):int(2.5 * sr), 0] - x[int(1.8 * sr):int(2.5 * sr), 1]))), 1e-3, "en stéréo")
        stats = lire_json(os.path.join(self.d, "mix.wav.json"))
        self.assertGreaterEqual(stats["ecart_voix_musique_db"], 14, "la voix reste bien devant")

    def test_un_morceau_court_se_raccorde_sans_trou(self):
        np = self.np
        m = np.ones((int(3 * self.AU.SR), 2), np.float32) * .2
        out = self.AU.preparer_musique(m, int(10 * self.AU.SR))
        milieu = out[int(2 * self.AU.SR):int(6.5 * self.AU.SR)]                     # (avant le fondu de sortie : les 3 dernières secondes)
        self.assertGreater(float(np.min(np.abs(milieu))), .15, "aux raccords, aucun trou de silence")

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg manque")
    def test_un_brouillon_muet_se_termine(self):
        """29/11 : sans voix ni morceau, le son est muet ; loudnorm refusait de régler −inf et la vidéo ne se créait pas."""
        import film as FILM
        wav = self.AU.mixer([], 2, None, None, os.path.join(self.d, "mix.wav"))
        self.assertEqual(FILM.loudnorm_2passes(wav, FILM.CIBLE_BROUILLON, FILM.CRETE_BROUILLON), "anull", "rien à régler")
        final = os.path.join(self.d, "muet.m4a")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-af", "anull", "-c:a", "aac", final], check=True)
        self.assertTrue(FILM.rapport_son(final, wav, None, self.d), "un brouillon muet est voulu, pas une faute")
        self.assertTrue(lire_json(os.path.join(self.d, "son.json"))["muet"])


from noyau import lire_json  # noqa: E402


class Musique(Banc):
    """Dans l'atelier : importer un morceau (n'importe quel format audio), l'entendre avec la vidéo, le retirer."""
    PORT = 8935

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg absent")
    def test_importer_ecouter_retirer(self):
        wav = os.path.join(self.racine, "essai.wav")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=4", "-ac", "2", wav], check=True)
        with open(wav, "rb") as f:
            octets = f.read()
        self.assertIsNone(self.demande("GET", f"/api/video/{self.nom}/resume")[1]["musique"], "au départ : aucune musique")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/musique", brut=b"pas du son", Content_Type="audio/mpeg")[0], 400, "un fichier qui ne se lit pas est refusé")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/musique", brut=octets, Content_Type="text/plain")[0], 415)
        code, r = self.demande("POST", f"/api/video/{self.nom}/musique", brut=octets, Content_Type="audio/wav", X_Nom_Fichier=urllib.parse.quote("Piano calme.wav"))
        self.assertEqual(code, 200, r)
        self.assertEqual((r["musique"]["nom"], round(r["musique"]["duree"])), ("Piano calme.wav", 4))
        self.assertEqual(self.demande("GET", f"/api/video/{self.nom}/media/musique.mp3")[0], 200, "elle s'écoute")
        sans = self.atelier.direct(self.nom).version()
        self.assertTrue(os.path.exists(os.path.join(self.racine, "videos", self.nom, "musique.mp3")))
        self.demande("POST", f"/api/video/{self.nom}/musique/retirer")
        self.assertIsNone(self.demande("GET", f"/api/video/{self.nom}/resume")[1]["musique"])
        self.assertNotEqual(self.atelier.direct(self.nom).version(), sans, "le son de la page se refait sans elle")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/travail", {"quoi": "livrables"})[0], 200)
        for _ in range(50):
            if self.demande("GET", "/api/travail")[1]["fini"]:
                break
            time.sleep(.1)
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/travail", {"quoi": "rendu"})[0], 200)
        try:
            self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/musique", brut=octets, Content_Type="audio/wav")[0], 409, "pas pendant que le rendu la mixe")
        finally:
            self.atelier.travaux.arreter()


class Synchro(unittest.TestCase):
    """29/11 : les sous-titres décalés d'Alexis. (1) Sur le site d'ElevenLabs, les pauses voulues entre les phrases ne sont
    pas plus longues que celle d'un point au milieu d'un plan : la découpe se fie à la durée que demande chaque texte.
    (2) Dans une phrase, le mot qui suit une ponctuation s'allume quand la voix reprend vraiment (avant : jusqu'à 0,65 s
    d'écart)."""
    def setUp(self):
        import numpy as np
        from noyau import audio as AU
        self.np, self.AU, self.d = np, AU, tempfile.mkdtemp(prefix="synchro_")

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def voix(self, phrases, pause_fin):
        """Une « voix » : chaque mot dure selon ses syllabes (0,19 s chacune) ; après une ponctuation, la pause donnée ;
        rend (le son, l'instant où chaque mot commence, phrase par phrase, depuis le début de sa phrase)."""
        from noyau import mots as TX
        np, sr = self.np, self.AU.SR
        sons, debuts = [np.zeros(int(.3 * sr), np.float32)], []
        for k, (texte, pauses) in enumerate(phrases):
            t, mots = 0.0, [m for m, _ in TX.mots_avec_accent(texte)]
            debuts.append([])
            for j, m in enumerate(mots):
                debuts[-1].append(t)
                n = int(.19 * TX.syllabes(m) * sr)
                sons.append((np.sin(2 * np.pi * (170 + 9 * j) * np.arange(n) / sr) * .3).astype(np.float32))
                blanc = pauses.get(j, .03)
                sons.append(np.zeros(int(blanc * sr), np.float32))
                t += n / sr + blanc
            sons.append(np.zeros(int(pause_fin * sr), np.float32))
        return np.concatenate(sons), debuts

    def test_la_decoupe_suit_la_duree_de_chaque_texte(self):
        from noyau import duree as EP
        phrases = [("Quatorze messages non lus. Ton ventre se serre.", {3: .45}), ("Tu relis trois fois le mail de ta cheffe.", {}),
                   ("La réunion de neuf heures. Le dossier en retard.", {4: .45}), ("Et cette peur de ne pas être à la hauteur.", {})]
        x, _ = self.voix(phrases, .45)                       # entre deux plans : 0,45 s, comme le point du milieu
        wav = os.path.join(self.d, "voix.wav")
        self.AU._ecrire_wav(wav, self.np.stack([x, x], 1))
        tms, _, notes = EP.synchroniser({"scenes": [{"texte": t} for t, _ in phrases]}, wav)
        durees = [b - a for a, b in (tm["voix_src"] for tm in tms)]
        for k, (d, v) in enumerate(zip(durees, self.durees_vraies(phrases))):
            self.assertLess(abs(d - v), .25, f"plan {k + 1} : {d:.2f} s au lieu de {v:.2f} s")
        self.assertFalse([n for n in notes if "incertaine" in n])

    def test_une_phrase_oubliee_dit_quel_plan_ecouter(self):
        from noyau import duree as EP
        lues = [("Quatorze messages non lus.", {}), ("Tu relis le mail.", {}), ("La réunion de neuf heures approche déjà.", {}),
                ("Et cette peur de ne pas être à la hauteur.", {})]
        x, _ = self.voix(lues, .45)
        wav = os.path.join(self.d, "voix.wav")
        self.AU._ecrire_wav(wav, self.np.stack([x, x], 1))
        script = [t for t, _ in lues]
        script[1] += " Trois fois, ligne par ligne, en cherchant ce que tu as mal fait, encore et encore."   # (la voix ne l'a pas lue)
        _, _, notes = EP.synchroniser({"scenes": [{"texte": t} for t in script]}, wav)
        douteuses = [n for n in notes if "incertaine" in n]
        self.assertTrue(douteuses, notes)
        self.assertRegex(douteuses[0], r"plans? [\d, ]*\b2\b", "le plan à écouter est nommé")

    def durees_vraies(self, phrases):
        from noyau import mots as TX
        out = []
        for texte, pauses in phrases:
            mots = [m for m, _ in TX.mots_avec_accent(texte)]
            out.append(sum(.19 * TX.syllabes(m) + pauses.get(j, .03) for j, m in enumerate(mots)))
        return out

    def test_le_mot_apres_une_ponctuation_s_allume_quand_la_voix_reprend(self):
        from noyau import duree as EP, mots as TX
        texte = "Dimanche soir. Tu ouvres tes mails du travail, juste pour voir."
        x, debuts = self.voix([(texte, {1: .55, 7: .35})], 0)
        x = x[int(.3 * self.AU.SR):]                         # la phrase seule, comme un fichier de plan
        pauses = EP.pauses_voix(x)
        self.assertEqual(len(pauses), 2, pauses)
        tps = TX.temps_mots(texte, 0, len(x) / self.AU.SR, pauses)
        for k in (2, 8):                                     # « Tu » et « juste » : juste après une pause
            self.assertLess(abs(tps[k][1] - debuts[0][k]), .05, f"« {tps[k][0]} » à {tps[k][1]:.2f} s au lieu de {debuts[0][k]:.2f} s")
        sans = TX.temps_mots(texte, 0, len(x) / self.AU.SR)
        self.assertGreater(abs(sans[2][1] - debuts[0][2]), .2, "(témoin : sans les pauses, l'écart était visible)")


class VoixComplete(Banc):
    """29/11 : un compte ElevenLabs gratuit ne peut pas utiliser « Guillaume » depuis l'outil ; la voix se fait alors sur
    le site, d'un seul coup (le texte à coller met une pause entre les phrases), et s'importe ici : découpée toute seule."""
    PORT = 8936

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg absent")
    def test_une_voix_complete_se_decoupe_plan_par_plan(self):
        import numpy as np
        from noyau import audio as AU, mots as TX
        with open(self.json_video, encoding="utf-8") as f:
            film = json.load(f)
        dits = [i for i, p in enumerate(film["plans"]) if TX.nettoyer(p.get("texte", ""))]
        sr, morceaux = AU.SR, [np.zeros(int(.3 * AU.SR), np.float32)]
        for k, i in enumerate(dits):                 # une « phrase » par plan, à la longueur de son texte, puis 0,8 s de pause
            n = int(sr * (.4 + len(film["plans"][i]["texte"]) / 15))
            t = np.arange(n) / sr
            morceaux += [(np.sin(2 * np.pi * (180 + 7 * k) * t) * .3).astype(np.float32), np.zeros(int(.8 * sr), np.float32)]
        wav = os.path.join(self.racine, "voix_complete.wav")
        v = np.concatenate(morceaux)
        AU._ecrire_wav(wav, np.stack([v, v], 1))
        with open(wav, "rb") as f:
            octets = f.read()
        code, r = self.demande("POST", f"/api/video/{self.nom}/voix-complete", brut=octets, Content_Type="audio/wav")
        self.assertEqual(code, 200, r)
        self.assertEqual((r["plans"], r["remarques"]), (len(dits), []), "chaque plan dit a son morceau, sans synchro incertaine")
        etats = r["resume"]["voix"]["etats"]
        self.assertEqual([etats[i] for i in dits], ["a_jour"] * len(dits))
        self.assertEqual(r["resume"]["voix"]["caracteres"], 0, "plus rien à payer")
        man = VP.manifeste(os.path.join(self.racine, "videos", self.nom, "voix_plans"))
        self.assertTrue(all(man[VP.nom(i)].get("importee") for i in dits), "posées comme des voix importées : jamais remplacées par ElevenLabs")
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/voix-complete", brut=b"pas du son", Content_Type="audio/mpeg")[0], 400)
        with open(os.path.join(self.racine, "videos", self.nom, "video_voix_elevenlabs.txt"), "w", encoding="utf-8") as f:
            f.write("Dimanche soir.\n<break time=\"0.8s\" />\nQuatorze messages.")
        code, texte = self.demande("GET", f"/api/video/{self.nom}/media/video_voix_elevenlabs.txt")
        self.assertEqual((code, texte.decode("utf-8")[:14]), (200, "Dimanche soir."), "le texte à coller sur le site se copie depuis l'atelier")


class Session(unittest.TestCase):
    """Ce que Claude lit : en direct, inactif, oublié."""
    def setUp(self):
        self.v = tempfile.mkdtemp(prefix="session_")
        os.makedirs(os.path.join(self.v, "v01"))
        with open(os.path.join(self.v, "v01", "video.json"), "w", encoding="utf-8") as f:
            json.dump({"titre": "Un", "plans": [{"texte": "Bonjour."}, {"texte": "Au revoir.", "note": "Trop sombre"}]}, f)
        SE.noter(self.v, {"page": "video", "video": "v01", "titre": "Un", "vue": {"plan": 2, "t": 3}})

    def tearDown(self):
        shutil.rmtree(self.v, ignore_errors=True)

    def test_en_direct(self):
        t = SE.resume(self.v, court=True)
        self.assertIn("en direct", t)
        self.assertIn("« Au revoir. »", t)
        self.assertIn("plan 2 : « Trop sombre »", t)

    def test_inactif_puis_oublie(self):
        quand = SE.lire(self.v)[0]["quand"]
        self.assertIn("fermé ou inactif", SE.resume(self.v, court=True, maintenant=quand + 600))
        self.assertEqual(SE.resume(self.v, court=True, maintenant=quand + 2 * 86400), "")
        self.assertIn("pas été ouvert", SE.resume(self.v, maintenant=quand + 2 * 86400))

    def test_rien_d_ouvert(self):
        self.assertEqual(SE.resume(tempfile.gettempdir() + "/rien_ici_jamais", court=True), "")

    def test_le_journal_reste_court(self):
        for k in range(SE.ACTIONS_MAX + 40):
            SE.noter(self.v, {"video": "v01", "actions": [{"quoi": f"geste {k}"}]})
        with open(SE.chemins(self.v)[2], encoding="utf-8") as j:
            lignes = j.readlines()
        self.assertEqual(len(lignes), SE.ACTIONS_MAX)
        self.assertIn(f"geste {SE.ACTIONS_MAX + 39}", lignes[-1])


class Relance(unittest.TestCase):
    """Claude change le code du serveur : l'atelier s'arrête pour être relancé — jamais pendant une commande, ni pendant
    que Claude travaille dans l'atelier."""
    def test_le_code_change(self):
        class Faux:
            relancer, arrete = False, False

            def shutdown(self):
                self.arrete = True
        srv, occupe, claude, appels = Faux(), [True], [True], []
        atelier = type("A", (), {"travaux": type("T", (), {"occupe": lambda self: occupe[0]})(),
                                 "assistant": type("C", (), {"occupe": lambda self: claude[0]})()})()
        avant = (AT.sources_python, AT.RELANCE_PAS)

        def sources():
            appels.append(1)
            if len(appels) == 4:
                occupe[0] = False              # (la commande finit…)
            if len(appels) == 6:
                claude[0] = False              # (… puis Claude)
            return {"a.py": 1 if len(appels) == 1 else 2}
        AT.sources_python, AT.RELANCE_PAS = sources, .01
        try:
            AT.guetter_le_code(srv, atelier)
        finally:
            AT.sources_python, AT.RELANCE_PAS = avant
        self.assertTrue(srv.relancer and srv.arrete)
        self.assertGreaterEqual(len(appels), 6, "il a attendu la fin de la commande, puis celle de Claude")

    def test_un_code_casse_ne_ferme_jamais_l_atelier(self):
        """29/11 : un octet nul glissé dans atelier.py l'a fermé (relancé sur un code qui ne démarrait pas)."""
        d = tempfile.mkdtemp(prefix="code_casse_")
        with open(os.path.join(d, "atelier.py"), "w", encoding="utf-8") as f:
            f.write("def oups(:\n")
        ici = AT.ICI
        AT.ICI = d
        try:
            self.assertFalse(AT.code_qui_demarre())
        finally:
            AT.ICI = ici
            shutil.rmtree(d, ignore_errors=True)
        self.assertTrue(AT.code_qui_demarre(), "le vrai code démarre")

        class Faux:
            relancer = False

            def shutdown(self):
                raise AssertionError("il ne fallait pas s'arrêter")
        atelier = type("A", (), {"travaux": type("T", (), {"occupe": lambda self: False})(), "assistant": type("C", (), {"occupe": lambda self: False})()})()
        appels = []

        def sources():
            appels.append(1)
            if len(appels) > 12:
                raise StopIteration                     # (assez attendu : il n'a pas relancé)
            return {"a.py": 1 if len(appels) == 1 else 2}
        avant = (AT.sources_python, AT.RELANCE_PAS, AT.code_qui_demarre)
        AT.sources_python, AT.RELANCE_PAS, AT.code_qui_demarre = sources, .01, lambda: False
        try:
            with self.assertRaises(StopIteration):
                AT.guetter_le_code(Faux(), atelier)
        finally:
            AT.sources_python, AT.RELANCE_PAS, AT.code_qui_demarre = avant


class Analyse(AvecFauxClaude):
    """30/11 : la page Analyse. Les chiffres vivent à part de video.json (les noter ne rend jamais le MP4 « à refaire ») ;
    TikTok et Instagram ; les vies touchées d'abord ; Claude lit une capture, puis tire des leçons qu'Alexis ajoute à la charte."""
    PORT = 8937

    def setUp(self):
        for f in ("publication.json",):
            p = os.path.join(self.racine, "videos", self.nom, f)
            if os.path.exists(p):
                os.remove(p)

    def noter(self, corps):
        return self.demande("POST", f"/api/video/{self.nom}/publication", corps)

    def test_les_chiffres_ne_touchent_jamais_la_video(self):
        avant = os.path.getmtime(self.json_video)
        code, p = self.noter({"plateforme": "tiktok", "chiffres": {"vues": 1200, "jaime": 80, "commentaires": 6, "jusqu_au_bout": 34.5}, "lien": "https://www.tiktok.com/@x/video/1"})
        self.assertEqual(code, 200, p)
        self.assertEqual(p["date"], time.strftime("%Y-%m-%d"), "des chiffres notés : elle est publiée, aujourd'hui")
        self.assertEqual(os.path.getmtime(self.json_video), avant, "video.json intact : le MP4 reste à jour")
        self.noter({"plateforme": "instagram", "chiffres": {"vues": 800, "jaime": 40, "jusqu_au_bout": 20}})
        self.noter({"vies": {"foi": 3, "prieres": 1}, "lecon": "La première phrase accroche."})
        r = self.demande("GET", f"/api/video/{self.nom}/resume")[1]
        self.assertEqual((r["chiffres"]["vues"], r["chiffres"]["vies"], r["chiffres"]["taux"]), (2000, 4, 6.3))
        self.assertEqual(r["chiffres"]["jusqu_au_bout"], 28.7, "moyenne pondérée par les vues : (34,5×1200 + 20×800) / 2000")
        self.assertEqual(r["publication"]["lecon"], "La première phrase accroche.")
        self.noter({"plateforme": "instagram", "chiffres": {"vues": None, "jaime": None, "jusqu_au_bout": None}})
        self.assertNotIn("instagram", self.demande("GET", f"/api/video/{self.nom}/resume")[1]["publication"]["plateformes"], "tout effacé : la plateforme part")

    def test_ce_qui_est_refuse(self):
        for corps in ({"plateforme": "tiktok", "chiffres": {"vues": -3}}, {"plateforme": "tiktok", "chiffres": {"jusqu_au_bout": 120}},
                      {"plateforme": "tiktok", "chiffres": {"vues": "beaucoup"}}, {"plateforme": "youtube", "chiffres": {"vues": 1}},
                      {"plateforme": "tiktok", "lien": "javascript:alert(1)"}, {"date": "2026-13-45"}, {"vies": {"foi": True}}):
            self.assertEqual(self.noter(corps)[0], 400, corps)
        self.assertFalse(os.path.exists(os.path.join(self.racine, "videos", self.nom, "publication.json")), "rien d'écrit")

    def test_une_reponse_trop_longue_se_coupe_a_la_fin_d_une_phrase(self):
        """30/11, vraie analyse : le résumé coupé à 600 caractères finissait sur « à l'unité près. C »."""
        texte = "Première phrase assez longue pour compter. " * 20 + "Fin"
        self.assertTrue(AN.couper(texte, 300).endswith("compter."), AN.couper(texte, 300)[-40:])
        self.assertEqual(AN.couper("un mot " * 100, 50)[-1], "…", "sans fin de phrase : coupé entre deux mots")
        self.assertEqual(AN.couper("  court  ", 50), "court")

    def test_l_ancienne_forme_se_lit(self):
        p = AN.normaliser({"date": "2026-11-20", "vues": 1200, "jaime": "x", "lien": "https://t.co/a", "lecon": "ok"})
        self.assertEqual(p["plateformes"], {"tiktok": {"vues": 1200, "lien": "https://t.co/a", "date": "2026-11-20"}}, "tout était TikTok ; « x » n'est pas un chiffre")
        self.assertEqual((p["date"], p["lecon"]), ("2026-11-20", "ok"))

    def test_claude_lit_une_capture(self):
        code, r = self.demande("POST", f"/api/video/{self.nom}/capture/tiktok", brut=b"\x89PNG\r\n\x1a\nfaux", Content_Type="image/png")
        self.assertEqual(code, 200, r)
        tk = r["publication"]["plateformes"]["tiktok"]
        self.assertEqual((tk["vues"], tk["enregistrements"], tk["jusqu_au_bout"], tk["date"]), (1200, 12, 31.5, "2026-11-28"))
        self.assertNotIn("duree_moyenne", tk, "« beaucoup » n'est pas un chiffre : laissé de côté")
        self.assertNotIn("partages", r["lus"])
        with open(os.path.join(self.racine, "claude_appels.jsonl"), encoding="utf-8") as f:
            appel = [json.loads(x) for x in f][-1]
        permis = appel["args"][appel["args"].index("--allowedTools") + 1:appel["args"].index("--disallowedTools")]
        self.assertEqual(permis, [f"Read(./videos/{self.nom}/.atelier/captures/**)"], "Claude ne peut lire QUE la capture")
        self.assertIn("dontAsk", appel["args"])
        self.assertEqual(self.demande("POST", f"/api/video/{self.nom}/capture/tiktok", brut=b"<svg/>", Content_Type="image/svg+xml")[0], 415)

    def test_claude_en_tire_des_lecons_pour_la_charte(self):
        self.noter({"plateforme": "tiktok", "chiffres": {"vues": 300, "jusqu_au_bout": 31}, "date_plateforme": "2026-11-28"})
        self.noter({"date": "2026-11-28", "paroles": "« Prie pour moi »"})
        texte, n = AN.consigne(os.path.join(self.racine, "videos"), aujourdhui=__import__("datetime").date(2026, 11, 30))
        self.assertEqual(n, 1)
        self.assertIn("il y a 2 jours", texte)
        self.assertIn("« Prie pour moi »", texte)
        self.assertIn("1.", texte, "le texte de la vidéo, plan par plan")
        r = subprocess.run([sys.executable, os.path.join(SCRIPTS, "analyse.py"), "--racine", self.racine], capture_output=True, text=True, encoding="utf-8", env=dict(os.environ, VF_CLAUDE=FAUX_CLAUDE))
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        a = self.demande("GET", "/api/analyses")[1]["analyses"][0]
        self.assertEqual(a["par_video"], {"essai": "Elle a touché."}, "une vidéo inconnue n'est pas gardée")
        charte = os.path.join(self.racine, "charte.md")
        with open(charte, "w", encoding="utf-8") as f:
            f.write("## Leçons apprises\n| Date | Vidéo | Chiffres | Ce qu'on en retient (règle générale) |\n|---|---|---|---|\n| 23/11/2026 | Lancement | — | Refonte |\n\n```json\n{}\n```\n")
        self.atelier.charte = charte
        for _ in range(2):                                 # (deux clics : une seule ligne)
            code, l = self.demande("POST", "/api/analyses/lecon", {"id": a["id"], "lecon": 1})
            self.assertEqual(code, 200, l)
        with open(charte, encoding="utf-8") as f:
            lignes = f.read().split("\n")
        self.assertEqual(lignes[4], "| " + time.strftime("%d/%m/%Y") + " | Analyse des chiffres (1 vidéo) | — | Laisser respirer la parole de Jésus. |")
        self.assertEqual(lignes[5], "", "la ligne entre dans le tableau, pas après")
        self.assertTrue(l[0]["lecons"][1]["ajoutee"])
        self.assertEqual(self.demande("POST", "/api/analyses/lecon", {"id": a["id"], "lecon": 9})[0], 404)


class NomsDeFichiers(unittest.TestCase):
    """30/11 : chez Alexis, l'atelier restait une page bleue — son bloqueur de publicité bloquait « analyse.js », pris pour un
    pistage, et un seul module bloqué empêche toute la page de se charger. Aucun fichier servi ne porte un tel nom."""
    BLOQUES = re.compile(r"analy|track|stat|metric|telemetr|pixel|beacon|advert|(^|[^a-z])ads?([^a-z]|$)|banner|counter|collect|tag-?manager|fingerprint", re.I)

    def test_aucun_nom_que_les_bloqueurs_bloquent(self):
        servis = [f for d in ("atelier", os.path.join("film", "web")) for f in os.listdir(os.path.join(SCRIPTS, d))]
        servis += os.listdir(os.path.join(SCRIPTS, "..", "assets", "identite"))
        self.assertEqual([f for f in servis if self.BLOQUES.search(f)], [])
        self.assertTrue(self.BLOQUES.search("analyse.js") and self.BLOQUES.search("ads.js"), "(témoin : le motif reconnaît le nom fautif)")


class Identite(unittest.TestCase):
    """30/11 : une seule identité. Les couleurs d'assets/identite/identite.css sont celles que dessinent les vidéos (le panneau
    « lumière », le filet de l'arche) et celles de la marque : si l'une change sans les autres, ce test le dit."""
    def couleurs(self):
        with open(os.path.join(SCRIPTS, "..", "assets", "identite", "identite.css"), encoding="utf-8") as f:
            return dict(re.findall(r"--id-([\w-]+):(#[0-9a-f]{6})", f.read()))

    def test_les_videos_ont_les_couleurs_de_l_identite(self):
        c = self.couleurs()
        with open(os.path.join(SCRIPTS, "film", "web", "film.js"), encoding="utf-8") as f:
            film = f.read()
        panneau = re.search(r"COUL_PANNEAU = \{ fond: '(#\w+)', fond2: '(#\w+)', texte: '(#\w+)', gris: '(#\w+)', actif: '(#\w+)'", film).groups()
        self.assertEqual(panneau, (c["nuit"], c["nuit-profonde"], c["ivoire"], c["brume"], c["lampe"]), "le panneau des vidéos")
        self.assertIn(f'stop-color="{c["filet"]}"', film, "le filet d'or de l'arche")
        with open(os.path.join(SCRIPTS, "..", "references", "moteur-film.md"), encoding="utf-8") as f:
            dore = f.read()
        for cle in ("aube", "aube-basse", "encre", "coeur"):
            self.assertIn(c[cle], dore, f"le panneau doré du moment clé : {cle}")

    def test_la_marque_a_les_couleurs_de_l_identite(self):
        c = self.couleurs()
        with open(os.path.join(SCRIPTS, "atelier", "marque.js"), encoding="utf-8") as f:
            m = dict(re.findall(r"(\w+): '(#[0-9a-f]{6})'", re.search(r"COULEURS = \{([^}]*)\}", f.read()).group(1)))
        self.assertEqual((m["nuitProfonde"], m["nuit"], m["filet"], m["lampe"], m["coeur"], m["aube"], m["ivoire"]),
                         (c["nuit-profonde"], c["nuit"], c["filet"], c["lampe"], c["coeur"], c["aube-basse"], c["ivoire"]))

    def test_le_nom_du_compte_s_ecrit_dans_la_charte_et_rien_d_autre(self):
        d = tempfile.mkdtemp(prefix="charte_")
        try:
            charte = os.path.join(d, "charte.md")
            avant = '# Charte\n\n```json\n{\n  "serie": "",\n  "duree_cible": [60, 100]\n}\n```\n'
            with open(charte, "w", encoding="utf-8") as f:
                f.write(avant)
            self.assertEqual(AT.poser_nom_du_compte(charte, {"nom": '  La  "Lampe"  '}), {"nom": 'La "Lampe"'})
            self.assertEqual(AT.nom_du_compte(charte), {"nom": 'La "Lampe"'})
            with open(charte, encoding="utf-8") as f:
                self.assertEqual(f.read(), avant.replace('"serie": ""', '"serie": "La \\"Lampe\\""'), "seul le nom a bougé")
            self.assertEqual(len(AT.poser_nom_du_compte(charte, {"nom": "x" * 99})["nom"]), AT.NOM_COMPTE_MAX)
        finally:
            shutil.rmtree(d, ignore_errors=True)


class Interface(AvecFauxClaude):
    PORT = 8932

    def test_dans_un_vrai_navigateur(self):
        r = subprocess.run(["node", "atelier_e2e.js", f"http://localhost:{self.PORT}", self.nom, self.json_video], cwd=os.path.join(SCRIPTS, "film", "test"),
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
        self.assertEqual(r.returncode, 0, "\n" + r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
