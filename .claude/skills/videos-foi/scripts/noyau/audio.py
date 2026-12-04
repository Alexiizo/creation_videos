"""Le son des vidéos : la voix, et rien de fabriqué. Alexis trouvait mauvais la musique et les bruitages synthétisés
(29/11) : ils sont retirés. La musique, c'est un VRAI morceau — ajouté dans TikTok au moment de publier (licence,
choix à l'oreille), ou un fichier qu'Alexis a choisi (videos/<nom>/musique.mp3, ou `--musique`), mixé sous la voix : en
stéréo, avec un fondu au début et à la fin, bouclé s'il est plus court que la vidéo, et qui s'efface un peu quand on parle.
"""
import json
import subprocess

import numpy as np
from scipy import signal

SR = 48000
NIVEAU_MUSIQUE_DB = -15.0                       # la musique, sous la voix (moyenne contre moyenne)
ATTENUATION_SOUS_VOIX = .38                     # quand on parle, la musique baisse encore (≈ −4 dB)
FONDU_DEBUT, FONDU_FIN, RACCORD = 1.5, 3.0, 2.0  # s : la musique entre, sort, et se raccorde à elle-même si on la boucle


# ----------------------------------------------------------------------------- bases
def passe_bas(x, f, ordre=2):
    b, a = signal.butter(ordre, min(f, SR / 2 - 100) / (SR / 2), "low")
    return signal.lfilter(b, a, x, axis=0).astype(np.float32)


def norm(x, pic=1.0):
    m = np.max(np.abs(x)) or 1
    return (x / m * pic).astype(np.float32)


def fondu(x, d_in=.05, d_out=.05):
    n = len(x)
    a, b = min(n, int(d_in * SR)), min(n, int(d_out * SR))
    forme = (slice(None),) + (None,) * (x.ndim - 1)            # (une voix mono comme une musique stéréo)
    if a:
        x[:a] *= np.linspace(0, 1, a)[forme]
    if b:
        x[n - b:] *= np.linspace(1, 0, b)[forme]
    return x


def enveloppe(x, fenetre=.03):
    w = max(1, int(SR * fenetre))
    c = np.concatenate([[0.0], np.cumsum(x.astype(np.float64) ** 2)])
    m = (c[w:] - c[:-w]) / w
    m = np.concatenate([np.full(w // 2, m[0]), m, np.full(len(x) - len(m) - w // 2, m[-1])])
    e = np.sqrt(np.maximum(m, 0)).astype(np.float32)
    return passe_bas(e, 6, 1)


# ----------------------------------------------------------------------------- lire, écrire
def charger_audio(chemin, stereo=False):
    """Décode n'importe quel fichier audio en float32 48 kHz : mono (N,), ou stéréo (N, 2) pour une musique."""
    canaux = 2 if stereo else 1
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", chemin, "-ac", str(canaux), "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(out, np.float32).copy()
    return x.reshape(-1, 2) if stereo else x


def _ecrire_wav(chemin, st):
    import wave
    pcm = (np.clip(st, -1, 1) * 32767).astype("<i2")
    with wave.open(chemin, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def assembler_voix(chemins, sortie, silence=1.0):
    """Plusieurs fichiers de voix (outil limité en caractères par conversion) → un seul wav,
    avec une vraie pause entre chaque morceau pour que la synchro voie la coupure."""
    if isinstance(chemins, str):
        chemins = [chemins]
    if len(chemins) == 1:
        return chemins[0]
    blanc_ = np.zeros(int(SR * silence), np.float32)
    morceaux = []
    for i, c in enumerate(chemins):
        x = charger_audio(c)
        morceaux += [x] if i == 0 else [blanc_, x]
    v = np.concatenate(morceaux)
    _ecrire_wav(sortie, np.stack([v, v], 1))
    return sortie


# ----------------------------------------------------------------------------- un vrai morceau, à la longueur de la vidéo
def preparer_musique(m, n):
    """Le morceau à la longueur voulue (n échantillons, stéréo) : bouclé avec un raccord en fondu s'il est trop court,
    puis un fondu d'entrée et un fondu de sortie (jamais coupé net)."""
    m = m if m.ndim == 2 else np.stack([m, m], 1)
    r = min(int(RACCORD * SR), len(m) // 4)         # (un morceau très court se raccorde sur un quart de sa longueur)
    out = m[:n].copy()
    while len(out) < n and r > 0:                   # la fin de l'un se fond dans le début du suivant
        k = np.linspace(0, 1, r)[:, None]
        raccord = out[-r:] * (1 - k) + m[:r] * k
        out = np.concatenate([out[:-r], raccord, m[r:]])[:n]
    if len(out) < n:
        out = np.concatenate([out, np.zeros((n - len(out), 2), np.float32)])
    return fondu(out.astype(np.float32), FONDU_DEBUT, FONDU_FIN)


# ----------------------------------------------------------------------------- le mixage
def mixer(plan, total, voix=None, musique=None, chemin_wav="mix.wav", niveau_musique_db=NIVEAU_MUSIQUE_DB):
    """La voix, placée plan par plan ; un vrai morceau dessous si Alexis en a choisi un ; rien d'autre.
    plan : [{voix_src: (début, fin) dans le fichier de la voix, voix_pos: instant où la placer}] ; musique : (N,) ou (N, 2)."""
    N = int(total * SR) + SR
    vx = np.zeros(N, np.float32)
    for s in plan:
        if voix is not None and s.get("voix_src"):
            v0, v1 = s["voix_src"]
            seg = fondu(voix[int(v0 * SR):int(v1 * SR)].copy(), .012, .03)
            j = int(s["voix_pos"] * SR)
            k = min(N, j + len(seg))
            vx[j:k] += seg[:k - j]
    a_voix, ev = bool(np.any(np.abs(vx) > 1e-4)), None
    if a_voix:
        vx = norm(vx, .9)
        ev = enveloppe(vx, .05)
        rms_v = float(np.sqrt(np.mean(vx[ev > .05] ** 2))) if np.any(ev > .05) else .1
    else:
        rms_v = .12
    mus = np.zeros((N, 2), np.float32)
    if musique is not None:
        mus = preparer_musique(musique, int(total * SR))
        mus = np.concatenate([mus, np.zeros((N - len(mus), 2), np.float32)])
        rm = float(np.sqrt(np.mean(mus[mus.any(axis=1)] ** 2))) + 1e-9 if mus.any() else 1
        mus *= (rms_v * 10 ** (niveau_musique_db / 20)) / rm
        if a_voix:                                 # la musique s'efface un peu quand on parle
            e = passe_bas(np.clip(enveloppe(vx, .08) / (np.percentile(ev[ev > 1e-3], 90) + 1e-9), 0, 1), 3, 1)
            mus *= (1 - ATTENUATION_SOUS_VOIX * e)[:, None]
    st = mus + vx[:, None]
    st = np.tanh(st * 1.05) * .97
    st = st[:int(total * SR)]
    _ecrire_wav(chemin_wav, st)
    stats = {}                                     # la voix doit rester intelligible : son écart avec la musique, là où l'on parle
    if a_voix and musique is not None:
        parle = ev > .05
        rm = float(np.sqrt(np.mean(mus.mean(axis=1)[parle] ** 2))) + 1e-9
        stats["ecart_voix_musique_db"] = round(20 * np.log10(rms_v / rm), 1)
    with open(chemin_wav + ".json", "w", encoding="utf-8") as f:
        json.dump(stats, f)
    return chemin_wav
