"""Noyau sans dessin : Bible, mots, durées, son."""
import json
import sys

# Sous Windows, une sortie redirigée (Claude Code, un pipe) est en cp1252 : « ✓ », « ≈ », « → » y font planter print().
# Tous les scripts du skill importent le noyau : la console passe en UTF-8 une fois pour toutes, ligne par ligne (sinon,
# redirigée, la sortie d'un script et celle des programmes qu'il lance arrivent dans le désordre).
for _flux in (sys.stdout, sys.stderr):
    if hasattr(_flux, "reconfigure"):
        _flux.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)


def lire_json(chemin):
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


REMPLACER_ESSAIS, REMPLACER_PAS = 20, .05       # ≈ 1 s au plus


def remplacer(tmp, f):
    """os.replace qui tient sous Windows : un fichier qu'un autre fil ou programme est en train de LIRE ne peut pas être
    remplacé (« Accès refusé », WinError 5) ; ça ne dure qu'un instant, on réessaie (vu le 27/11 : l'historique de Claude
    réécrit pendant que la page le relisait)."""
    import os
    import time
    for essai in range(REMPLACER_ESSAIS):
        try:
            os.replace(tmp, f)
            return
        except PermissionError:
            if essai == REMPLACER_ESSAIS - 1:
                raise
            time.sleep(REMPLACER_PAS)


class Refus(Exception):
    """Ce que l'atelier refuse : un code HTTP, un message pour Alexis, et des données (un conflit de versions : l'autre version)."""
    def __init__(self, code, message, **donnees):
        super().__init__(message)
        self.code, self.donnees = code, dict(donnees, erreur=message)


def arreter_arbre(p):
    """Arrête un programme ET ce qu'il a lancé (navigateurs, ffmpeg, les commandes de Claude) ; p : le programme ou son pid."""
    import os
    import signal
    import subprocess
    pid = p if isinstance(p, int) else p.pid
    if os.name == "nt":
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)], capture_output=True)
    else:
        try:
            os.killpg(pid, signal.SIGTERM)           # (lancé dans son propre groupe : lui et ses commandes)
        except OSError:
            try:
                os.kill(pid, signal.SIGTERM)
            except OSError:
                pass


PID_MEME_DEPART = 10                            # s : un pid repris plus tard par un autre programme n'a pas la même heure de départ


def vivant(pid, depart=None):
    """Ce programme tourne-t-il encore ? Avec l'heure où on l'a lancé, on ne le confond pas avec un autre qui aurait repris
    son numéro après un redémarrage de l'ordinateur."""
    import os
    if not pid:
        return False
    if os.name != "nt":
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return False
        except PermissionError:
            return True
        return True
    import ctypes
    from ctypes import wintypes
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.OpenProcess.restype = wintypes.HANDLE
    h = k.OpenProcess(0x1000, False, int(pid))      # PROCESS_QUERY_LIMITED_INFORMATION
    if not h:
        return False
    try:
        code = wintypes.DWORD()
        if not k.GetExitCodeProcess(h, ctypes.byref(code)) or code.value != 259:     # STILL_ACTIVE
            return False
        if depart:
            temps = [wintypes.FILETIME() for _ in range(4)]
            if k.GetProcessTimes(h, *map(ctypes.byref, temps)):
                cree = ((temps[0].dwHighDateTime << 32) + temps[0].dwLowDateTime) / 1e7 - 11644473600
                return abs(cree - depart) < PID_MEME_DEPART
        return True
    finally:
        k.CloseHandle(h)
