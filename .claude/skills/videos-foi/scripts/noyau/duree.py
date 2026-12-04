"""Durées : estimées (débit de la voix) ou calées sur la voix enregistrée (découpe sur les pauses), et texte pour
l'outil de voix (ElevenLabs)."""
import json
import re
import subprocess

from . import mots as TX

CIBLE_MIN, CIBLE_MAX = 60.0, 100.0     # réglable : "duree_cible" (charte ou vidéo)
CIBLE = 80.0
MOTS_PAR_SECONDE = 2.8       # ElevenLabs « Guillaume – Narrator » à vitesse 0,9 (charte)
ATTAQUE = .12                # silence avant la voix dans chaque plan
ATTAQUE_PREMIERE = .05       # l'accroche démarre tout de suite
PAUSE_DEFAUT = .30           # respiration après la voix
ATTENTE_FIN = 2.5            # écran de fin
ATTENTE_CHOIX = ATTENTE_DILEMME = 3.0
PAUSE_ECHEC = 1.4
ATTAQUE_REMBOBINE = .9


def charger_bible(chemin):
    """Lit bible.md et en extrait le bloc ```json de configuration (serie, palette, casting, jauges)."""
    if not chemin:
        return {}
    txt = open(chemin, encoding="utf-8").read()
    for bloc in re.findall(r"```json\s*(.*?)```", txt, re.S):
        try:
            d = json.loads(bloc)
        except json.JSONDecodeError as e:
            raise SystemExit(f"Bloc JSON invalide dans la bible : {e}")
        if any(k in d for k in ("palette", "casting", "serie")):
            return d
    return {}


def regler_cible(dmin, dmax):
    global CIBLE_MIN, CIBLE_MAX, CIBLE
    CIBLE_MIN, CIBLE_MAX = float(dmin), float(dmax)
    CIBLE = (CIBLE_MIN + CIBLE_MAX) / 2


_EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u26FF\u2700-\u27BF\uFE0F\u200D]")
_EMOJI_TEXTE = {"👇": "↓", "👉": "→", "✅": "✓", "❌": "✗", "⚠️": "⚠", "➡️": "→", "⬇️": "↓"}


def mots(scene):
    return len(TX.nettoyer(scene.get("texte", "")).split())


# ----------------------------------------------------------------------------- durées


def _ajuster(scenes, voix_len):
    """voix_len[i] = durée de la voix de la scène i (0 si muette). Calcule debut/duree de chaque scène et
    ajuste les respirations pour tomber dans la durée cible."""
    n = len(scenes)
    att = [ATTAQUE_PREMIERE if i == 0 else (ATTAQUE_REMBOBINE if s.get("entree") == "rembobinage" else ATTAQUE)
           for i, s in enumerate(scenes)]
    pause = []
    dernier = n - 1
    for i, s in enumerate(scenes):
        if s.get("type") in ("choix", "fin"):
            defaut = ATTENTE_CHOIX if i == dernier else ATTENTE_DILEMME
            if s.get("type") == "fin":
                defaut = ATTENTE_FIN
            pause.append(float(s.get("attente", defaut)))
        elif any(e.get("type") in ("echec", "arret") for e in s.get("evenements", [])):
            cause = (s.get("branche") or {}).get("cause") or s.get("cause") or \
                any(e.get("cause") for e in s.get("evenements", []) or [] if e.get("type") == "echec")
            pause.append(float(s.get("pause", PAUSE_ECHEC + (.9 if cause else 0))))   # le tampon (+ la raison) reste lisible
        elif voix_len[i] == 0:
            pause.append(float(s.get("duree", 1.5)))  # scène muette : durée explicite
            att[i] = 0
        else:
            pause.append(float(s.get("pause", PAUSE_DEFAUT)))
    total = sum(att) + sum(voix_len) + sum(pause)
    notes = []
    # le temps manquant va aux respirations des scènes racontées (jamais à l'écran de fin : une fin
    # statique fait partir les gens) ; seul un dernier écran de VOTE (type choix) peut un peu s'allonger
    choix = [dernier] if scenes[dernier].get("type") == "choix" else []
    souples = [i for i, s in enumerate(scenes) if voix_len[i] > 0 and s.get("type") not in ("choix", "fin")
               and "pause" not in s and not any(e.get("type") in ("echec", "arret") for e in s.get("evenements", []))]
    if total < CIBLE_MIN + .3:
        manque = CIBLE - total
        for i in choix:
            ajout = max(0, min(manque, 5.0 - pause[i]))
            pause[i] += ajout
            manque -= ajout
        if manque > 0 and souples:                 # audit du 06/11 : +1,2 s de silence par scène = 25 s de temps
            for i in souples:                      # morts sur 1:51 ; on n'étire presque plus (≤ 0,2 s par scène)
                pause[i] += min(manque / len(souples), .2)
        total = sum(att) + sum(voix_len) + sum(pause)
        if total < CIBLE_MIN:
            notes.append(f"TROP COURT : {total:.1f}s -> ajouter ~{(CIBLE_MIN - total) * MOTS_PAR_SECONDE:.0f} mots d'histoire "
                         "(jamais des silences : un temps mort fait partir les gens)")
    elif total > CIBLE_MAX - .2:
        exces = total - (CIBLE_MAX - .5)
        for i in souples:
            r = min(exces / max(len(souples), 1), pause[i] - .08)
            pause[i] -= max(r, 0)
        total = sum(att) + sum(voix_len) + sum(pause)
        for i in choix:
            if total > CIBLE_MAX - .3:
                r = min(total - (CIBLE_MAX - .5), pause[i] - 2.0)
                pause[i] -= max(r, 0)
                total = sum(att) + sum(voix_len) + sum(pause)
        if total > CIBLE_MAX:
            notes.append(f"TROP LONG : {total:.1f}s -> retirer ~{(total - CIBLE) * MOTS_PAR_SECONDE:.0f} mots "
                         f"ou régénérer la voix un peu plus vite.")
    timings, t = [], 0.0
    for i in range(n):
        d = att[i] + voix_len[i] + pause[i]
        timings.append(dict(debut=t, duree=d, voix_debut=att[i], voix_fin=att[i] + voix_len[i]))
        t += d
    return timings, t, notes


def estimer(ep):
    """Durées sans voix (brouillon) : nombre de mots / débit de narration."""
    vl = []
    for s in ep["scenes"]:
        m = mots(s)
        vl.append(0 if m == 0 else m / MOTS_PAR_SECONDE + .25 * TX.nettoyer(s.get("texte", "")).count("."))
    timings, total, notes = _ajuster(ep["scenes"], vl)
    return timings, total, notes


def silences(chemin, seuil=-36, mini=.22):
    out = subprocess.run(["ffmpeg", "-i", chemin, "-af", f"silencedetect=noise={seuil}dB:d={mini}", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    debuts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", out)]
    fins = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", out)]
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", chemin],
                               capture_output=True, text=True).stdout.strip())
    sil = []
    for i, d in enumerate(debuts):
        f = fins[i] if i < len(fins) else dur
        sil.append((d, f))
    return sil, dur


PAUSE_MINI, SEUIL_PAUSE = .12, 10 ** (-36 / 20)      # une pause dans une phrase : au moins 0,12 s sous −36 dB


def pauses_voix(x):
    """Les pauses à l'intérieur d'une voix ([(début, fin)] en secondes depuis son début) : elles calent les mots qui suivent
    une ponctuation (mots.temps_mots)."""
    import numpy as np
    from noyau import audio as AU
    pas = int(.01 * AU.SR)
    k = len(x) // pas
    if k < 3:
        return []
    silence = np.sqrt(np.mean(x[:k * pas].reshape(k, pas) ** 2, axis=1)) < SEUIL_PAUSE
    out, i = [], 0
    while i < k:
        j = i
        while j < k and silence[j]:
            j += 1
        if j > i and i > 0 and j < k and (j - i) * .01 >= PAUSE_MINI:
            out.append((round(i * .01, 3), round(j * .01, 3)))
        i = max(j, i + 1)
    return out


PAUSE_BONUS = 4.0          # une pause plus longue est un peu plus probablement un changement de plan (par seconde de pause)
ECART_DUREE, ECART_FIXE = .2, .25      # tolérance sur la durée d'un plan : 20 % de ce que demande son texte, + 0,25 s
DOUTE = 2.5                # au-delà de cet écart (en tolérances), un plan est signalé : à écouter


def poids_texte(texte):
    """Le temps que demande un texte, en unités de lettre : les lettres, et les pauses que font sa ponctuation."""
    t = TX.nettoyer(texte)
    return len(t) + 7 * len(re.findall(r"[.!?…:;](?=\s)", t)) + 3 * t.count(",") + 2


def _coupes(cands, parle_debut, parle_fin, poids):
    """Les coupes (une pause entre deux plans parlés, parmi les pauses détectées) qui donnent à CHAQUE plan la durée que
    demande son texte au débit de cette voix. Vu le 29/11 sur une voix faite sur le site d'ElevenLabs : les pauses voulues
    entre les phrases n'y sont pas plus longues que celles d'un point au milieu d'un plan — la longueur d'une pause ne
    départage presque rien, la durée de chaque plan si. Renvoie (coupes, rangs des morceaux dont la durée est douteuse)."""
    K, M = len(poids) - 1, len(cands)
    if K <= 0:
        return [], []
    moy = sum(b - a for a, b in cands) / M
    T = parle_fin - parle_debut - K * moy               # le temps parlé, sans les pauses entre les plans
    attendu = [T * p / sum(poids) for p in poids]
    ecart = [ECART_DUREE * e + ECART_FIXE for e in attendu]
    seg = lambda k, d0, d1: ((d1 - d0 - attendu[k]) / ecart[k]) ** 2
    INF = float("inf")
    cout, prev = [[INF] * M for _ in range(K)], [[-1] * M for _ in range(K)]
    for j, (a, b) in enumerate(cands):
        cout[0][j] = seg(0, parle_debut, a) - PAUSE_BONUS * (b - a)
    for k in range(1, K):
        for j, (a, b) in enumerate(cands):
            for jj in range(j):
                c = cout[k - 1][jj] + seg(k, cands[jj][1], a) - PAUSE_BONUS * (b - a)
                if c < cout[k][j]:
                    cout[k][j], prev[k][j] = c, jj
    j = min(range(M), key=lambda jj: cout[K - 1][jj] + seg(K, cands[jj][1], parle_fin))
    choix = []
    for k in range(K - 1, -1, -1):
        choix.append(j)
        j = prev[k][j]
    coupes = [cands[j] for j in reversed(choix)]
    bornes = [parle_debut] + [x for a, b in coupes for x in (a, b)] + [parle_fin]
    doutes = [abs(bornes[2 * k + 1] - bornes[2 * k] - attendu[k]) / ecart[k] for k in range(K + 1)]
    return coupes, [k for k, x in enumerate(doutes) if x > DOUTE]


def synchroniser(ep, chemin_voix):
    """Découpe une voix complète en un morceau par scène parlée (_coupes), puis recale."""
    sil, dur = silences(chemin_voix)
    parle_debut = sil[0][1] if sil and sil[0][0] < .05 else 0.0
    parle_fin = sil[-1][0] if sil and sil[-1][1] >= dur - .05 else dur
    idx = [i for i, s in enumerate(ep["scenes"]) if mots(s) > 0]
    poids = [poids_texte(ep["scenes"][i]["texte"]) for i in idx]
    cands = [(a, b) for (a, b) in sil if a > parle_debut + .05 and b < parle_fin - .05]
    notes, K = [], len(idx) - 1
    if K > 0 and len(cands) >= K:
        coupes, douteux = _coupes(cands, parle_debut, parle_fin, poids)
        if douteux:
            plans = ", ".join(str(idx[k] + 1) for k in douteux)
            notes.append(f"Synchro incertaine (plan{'s' if len(douteux) > 1 else ''} {plans}) : sa durée ne correspond pas à son "
                         "texte — écoute-le, et vérifie que la voix lit bien chaque plan, dans l'ordre, sans phrase en plus ou en moins.")
    elif K > 0:
        notes.append(f"Seulement {len(cands)} pauses détectées pour {K} coupes : découpe proportionnelle au texte. "
                     "Pour une synchro parfaite, régénère la voix avec une vraie pause entre chaque paragraphe.")
        T, acc, coupes = parle_fin - parle_debut, 0, []
        for p in poids[:-1]:
            acc += p
            e = parle_debut + T * acc / sum(poids)
            coupes.append((e - .01, e + .01))
    else:
        coupes = []
    morceaux = []
    d0 = parle_debut
    for (a, b) in coupes:
        morceaux.append((max(0, d0 - .03), a + .05))
        d0 = b
    morceaux.append((max(0, d0 - .03), min(dur, parle_fin + .08)))
    from noyau import audio as AU
    voix = AU.charger_audio(chemin_voix)
    vl = [0.0] * len(ep["scenes"])
    src, pauses = [None] * len(ep["scenes"]), [[] for _ in ep["scenes"]]
    for i, (a, b) in zip(idx, morceaux):
        vl[i] = b - a
        src[i] = (a, b)
        pauses[i] = pauses_voix(voix[int(a * AU.SR):int(b * AU.SR)])
    timings, total, n2 = _ajuster(ep["scenes"], vl)
    for tm, s, ps in zip(timings, src, pauses):
        tm["voix_src"], tm["pauses"] = s, ps
    return timings, total, notes + n2


def synchroniser_plans(ep, fichiers, sortie_wav):
    """Voix générée PLAN PAR PLAN (scripts/voix.py) : chaque fichier est déjà la phrase de son plan. On rogne les
    silences de début et de fin, on les met bout à bout dans un seul wav (avec un blanc), et chaque plan est calé
    exactement sur sa phrase — aucune détection de pauses, aucune erreur de découpe possible."""
    import numpy as np
    from noyau import audio as AU
    SR = AU.SR
    morceaux, src, vl, pos = [], [None] * len(ep["scenes"]), [0.0] * len(ep["scenes"]), 0.0
    pauses = [[] for _ in ep["scenes"]]
    blanc = np.zeros(int(SR * .5), np.float32)
    notes = []
    for i, s in enumerate(ep["scenes"]):
        f = fichiers.get(i)
        if mots(s) == 0:
            continue
        if not f:
            notes.append(f"plan {i + 1} : pas de fichier de voix (voix.py) — durée estimée, muet")
            vl[i] = mots(s) / MOTS_PAR_SECONDE
            continue
        x = AU.charger_audio(f)
        e = np.abs(x) > 10 ** (-40 / 20)
        if e.any():
            a, b = int(np.argmax(e)), len(e) - int(np.argmax(e[::-1]))
            x = x[max(0, a - int(.04 * SR)):min(len(x), b + int(.08 * SR))]
        morceaux += [x, blanc]
        src[i] = (pos, pos + len(x) / SR)
        vl[i] = len(x) / SR
        pauses[i] = pauses_voix(x)
        pos += (len(x) + len(blanc)) / SR
    voix = np.concatenate(morceaux) if morceaux else np.zeros(SR, np.float32)
    AU._ecrire_wav(sortie_wav, np.stack([voix, voix], 1))
    timings, total, n2 = _ajuster(ep["scenes"], vl)
    for tm, s_, ps in zip(timings, src, pauses):
        tm["voix_src"], tm["pauses"] = s_, ps
    return timings, total, notes + n2


# ----------------------------------------------------------------------------- texte pour la voix

LIMITE_CONVERSION = 450      # anciens outils de voix limités par conversion
LIMITE_ELEVENLABS = 2500     # une seule génération ElevenLabs par vidéo (au-delà : PARTIES)


def texte_voix(ep, balises=False):
    """Script à coller dans l'outil de voix : un paragraphe par scène parlée, séparés par une pause.
    Si le texte dépasse la limite par conversion, il est coupé en PARTIES (entre deux paragraphes)."""
    paras = [TX.nettoyer(s["texte"]) for s in ep["scenes"] if mots(s) > 0]
    sep = '\n<break time="0.8s" />\n' if balises else "\n\n"
    total = len(sep.join(paras))
    limite = LIMITE_ELEVENLABS if balises else LIMITE_CONVERSION   # ElevenLabs accepte un long texte d'un coup
    if total <= limite:
        return sep.join(paras)
    n = -(-total // limite)
    cible = total / n
    parties, cur = [], []
    for p in paras:
        if cur and len(sep.join(cur + [p])) > cible + 40 and len(parties) < n - 1:
            parties.append(cur)
            cur = []
        cur.append(p)
    parties.append(cur)
    blocs = []
    for i, pt in enumerate(parties, 1):
        txt = sep.join(pt)
        blocs.append(f"===== PARTIE {i}/{len(parties)} ({len(txt)} caractères) — une conversion, un fichier =====\n\n{txt}")
    return "\n\n\n".join(blocs)
