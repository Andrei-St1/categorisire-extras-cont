# ui/rezultate.py
#
# ===========================================================================
# REZULTATE: citeste date/rezultate.json si ruleaza din nou exportul
# ===========================================================================
#
# CE FACE
#   incarca   citeste fisierul scris de `pnpm exporta`; orice problema devine o
#             RezultateInvalide cu un mesaj pe care il poate arata interfata.
#   Rulare    porneste exportul intr-un proces separat. Un fir de executie citeste
#             consola lui si pune randurile intr-o coada, ca fereastra sa nu inghete.

import json
import queue
import shutil
import subprocess
import threading
from pathlib import Path

RADACINA = Path(__file__).resolve().parent.parent
CALE_REZULTATE = RADACINA / "date" / "rezultate.json"
CHEI = {
    "generat", "model", "categorii", "pasi", "tranzactii", "raport", "recurente",
    "neobisnuite", "pragCrestere", "comparatie", "procentTokeni", "calitate",
}


class RezultateInvalide(Exception):
    pass


def incarca(cale=CALE_REZULTATE):
    try:
        date = json.loads(Path(cale).read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise RezultateInvalide("Nu există încă rezultate. Apasă «Rulează din nou».") from None
    except (OSError, ValueError) as e:
        raise RezultateInvalide(f"Nu pot citi {Path(cale).name}: {e}") from e
    lipsa = CHEI - set(date) if isinstance(date, dict) else CHEI
    if lipsa:
        raise RezultateInvalide(f"{Path(cale).name} e incomplet (lipsesc: {', '.join(sorted(lipsa))}).")
    return date


def comanda_export():
    node = shutil.which("node")
    if node is None:
        raise RezultateInvalide("Nu găsesc `node`. Instalează Node.js, apoi repornește interfața.")
    if not (RADACINA / "node_modules" / "tsx").exists():
        raise RezultateInvalide("Lipsesc dependențele. Rulează întâi `pnpm install`.")
    # `node --import tsx`, nu `pnpm exporta`: un singur proces, deci «Opreste» il opreste sigur.
    return [node, "--import", "tsx", "src/comenzi/exporta.ts", "--evenimente"]


class Rulare:
    """Mesajele din coada: ("rand", text) pentru fiecare linie, apoi ("gata", cod)."""

    def __init__(self, comanda, cwd=RADACINA):
        self.coada = queue.Queue()
        self.oprita = False
        self.proces = subprocess.Popen(
            comanda, cwd=cwd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            encoding="utf-8", errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        threading.Thread(target=self._citeste, daemon=True).start()

    def _citeste(self):
        with self.proces.stdout as consola:
            for rand in consola:
                self.coada.put(("rand", rand.rstrip()))
        self.coada.put(("gata", self.proces.wait()))

    def opreste(self):
        self.oprita = True
        if self.proces.poll() is None:
            self.proces.terminate()
