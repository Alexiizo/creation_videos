"""Les mots du texte dit : nettoyage, mots avec accent (*mot*), instant où chaque mot est dit."""
import re


def nettoyer(texte):
    """Texte pour la voix : retire les marqueurs *accent*."""
    return re.sub(r"\*", "", texte or "").strip()


def mots_avec_accent(texte):
    """[(mot, accent_bool)] ; *mots entre étoiles* = en couleur d'accent."""
    res = []
    accent = False
    ouvre = False
    for brut in (texte or "").split():
        debut = brut.startswith("*")
        fin = brut.rstrip(".,!?…;:»\"").endswith("*")
        if debut:
            accent = True
        m = brut.replace("*", "")
        if res and m and all(c in ":;!?»…." for c in m):
            # ponctuation française détachée (« fin : ») : la coller au mot précédent, jamais en début de groupe
            res[-1] = (res[-1][0] + " " + m, res[-1][1])
            continue
        if m == "«":
            ouvre = True                      # le guillemet ouvrant se colle au mot suivant (« Homme…) : la
            continue                          # citation se voit ouverte ET fermée dans les sous-titres
        if ouvre:
            m, ouvre = "« " + m, False
        res.append((m, accent))
        if fin:
            accent = False
    return res


def _norm(m):
    return re.sub(r"[^A-ZÀ-ÖØ-Ý0-9'Œ]", "", m.replace("’", "'").upper())


VOYELLES = re.compile(r"[aeiouyàâäéèêëîïôöùûüœæ]+")
FIN_DE_GROUPE = re.compile(r"[.!?…:;,»”\"]$")          # là où la voix peut s'arrêter
ECART_PAUSE, PAUSE_SANS_PONCTUATION, PONCTUATION_SANS_PAUSE = .8, .5, .15      # s (le coût d'un appariement manqué)


def syllabes(mot):
    """Le nombre de syllabes dites (groupes de voyelles ; le e muet final ne se dit pas) : le temps d'un mot."""
    m = re.sub(r"[^a-zàâäéèêëîïôöùûüœæç'-]", "", mot.lower())
    n = len(VOYELLES.findall(m))
    if n > 1 and re.search(r"[^aeiouyàâäéèêëîïôöùûü]es?$", m):
        n -= 1
    return max(1, n)


def _apparier(pauses_parle, attendus, fortes):
    """Quelle pause de la voix tombe après quel mot ponctué : un appariement dans l'ordre, au plus près du temps attendu
    (une pause peut être une simple respiration, une virgule peut se dire sans pause). Renvoie {pause: candidat}."""
    P, C, INF = len(pauses_parle), len(attendus), float("inf")
    cout = [[INF] * (C + 1) for _ in range(P + 1)]
    choix = [[None] * (C + 1) for _ in range(P + 1)]
    cout[0][0] = 0.0
    for x in range(P + 1):
        for y in range(C + 1):
            if cout[x][y] == INF:
                continue
            if x < P and cout[x][y] + PAUSE_SANS_PONCTUATION < cout[x + 1][y]:
                cout[x + 1][y], choix[x + 1][y] = cout[x][y] + PAUSE_SANS_PONCTUATION, (x, y, False)
            if y < C:
                c = cout[x][y] + (PONCTUATION_SANS_PAUSE if fortes[y] else 0)
                if c < cout[x][y + 1]:
                    cout[x][y + 1], choix[x][y + 1] = c, (x, y, False)
            if x < P and y < C and abs(pauses_parle[x] - attendus[y]) < ECART_PAUSE:
                c = cout[x][y] + abs(pauses_parle[x] - attendus[y])
                if c < cout[x + 1][y + 1]:
                    cout[x + 1][y + 1], choix[x + 1][y + 1] = c, (x, y, True)
    paires, x, y = {}, P, C
    while (x, y) != (0, 0):
        px, py, apparie = choix[x][y]
        if apparie:
            paires[px] = py
        x, y = px, py
    return paires


def temps_mots(texte, debut, fin, pauses=()):
    """[(mot normalisé, instant)] : quand chaque mot est dit (même calcul que les sous-titres). Le temps d'un mot suit ses
    syllabes ; les PAUSES de la vraie voix (s'il y en a : [(début, fin)] dans le même temps) calent le mot qui suit une
    ponctuation sur l'instant où la voix reprend — sans elles, le mot après une virgule s'allumait trop tôt ou trop tard."""
    mots = [m for m, _ in mots_avec_accent(texte)]
    if not mots:
        return []
    fin = max(fin, debut + .3)
    poids = [syllabes(m) + .4 for m in mots]
    pauses = sorted((a, b) for a, b in pauses if debut < a < b < fin)
    parle = (fin - debut) - sum(b - a for a, b in pauses)             # le temps où la voix parle vraiment
    total = sum(poids)
    cands = [i for i, m in enumerate(mots[:-1]) if FIN_DE_GROUPE.search(m)]
    cumul, acc = [], 0.0
    for p in poids:
        acc += p
        cumul.append(acc)
    attendus = [parle * cumul[i] / total for i in cands]                # le temps parlé attendu à la fin du mot i
    deja, pauses_parle = 0.0, []
    for a, b in pauses:
        pauses_parle.append(a - debut - deja)                             # le temps parlé au début de la pause
        deja += b - a
    paires = _apparier(pauses_parle, attendus, [not mots[i].endswith(",") for i in cands])
    # les tranches : de la reprise après une pause appariée à la pause appariée suivante ; dedans, les mots se répartissent
    # sur le temps parlé (les autres pauses sautées), selon leurs syllabes
    bornes = sorted((cands[y], pauses[x]) for x, y in paires.items())
    tranches, i0, t0 = [], 0, debut
    for i, (a, b) in bornes:
        tranches.append((i0, i, t0, a))
        i0, t0 = i + 1, b
    tranches.append((i0, len(mots) - 1, t0, fin))
    out = []
    for i0, i1, t0, t1 in tranches:
        dedans = [(a, b) for a, b in pauses if t0 < a and b < t1]
        dispo = (t1 - t0) - sum(b - a for a, b in dedans)
        w = sum(poids[i0:i1 + 1]) or 1
        acc = 0.0
        for k in range(i0, i1 + 1):
            t = t0 + dispo * acc / w                                      # en temps parlé, puis on saute les pauses
            for a, b in dedans:
                if t >= a:
                    t += b - a
            out.append((_norm(mots[k]), t))
            acc += poids[k]
    return out
