# ui/proces.py
#
# ===========================================================================
# PROCES: starea unei rulari, tinuta la zi din evenimentele exportului
# ===========================================================================
#
# CE FACE
#   exporta.ts --evenimente scrie randuri `@@{json}`: plan, etapa, trimis,
#   reincercare, primit, esuat. Clasa Proces le aduna si raspunde la: cat s-a facut,
#   cat mai este, ce asteapta acum. Nu stie nimic despre ferestre, deci se
#   testeaza singura.

import json
import time

ETAPE = ["citire", "minim", "bun", "raport", "salvare"]
PREFIX = "@@"
# Sub atatea raspunsuri, estimarea timpului ramas ar sari prea mult.
MINIM_PENTRU_ESTIMARE = 8


class Proces:
    def __init__(self, ceas=time.monotonic):
        self.ceas = ceas
        self.stare = "neinceput"  # apoi: ruleaza, gata, oprit, esuat
        self.plan = None
        self.etape = {}  # nume -> [inceput, sfarsit sau None]
        self.apeluri = {}  # (varianta, nr) -> detalii, in ordinea trimiterii
        self.consum = {}  # varianta -> consumul de pana acum
        self.inceput = self.sfarsit = None

    def porneste(self):
        self.stare, self.inceput = "ruleaza", self.ceas()

    def primeste(self, rand):
        """Un rand din consola. Intoarce cheia apelului schimbat, daca e cazul."""
        if not rand.startswith(PREFIX):
            return None
        try:
            e = json.loads(rand[len(PREFIX):])
        except ValueError:
            return None
        tip, acum = e.get("tip"), self.ceas()
        if tip == "plan":
            self.plan = e
        elif tip == "etapa":
            self._incheie_etapa(acum)
            self.etape[e["nume"]] = [acum, None]
        elif tip == "trimis":
            cheie = (e["varianta"], e["nr"])
            self.apeluri[cheie] = {"descriere": e["descriere"], "suma": e["suma"], "stare": "asteapta", "trimis": acum,
                                   "incercari": 1, "categorie": None, "secunde": None, "eroare": ""}
            return cheie
        elif tip in ("reincercare", "primit", "esuat"):
            cheie = (e["varianta"], e["nr"])
            apel = self.apeluri.get(cheie)
            if apel is None:
                return None
            if tip == "reincercare":
                apel.update(stare="reincearca", incercari=e["incercare"] + 1, eroare=e["eroare"])
            elif tip == "primit":
                apel.update(stare="primit", categorie=e["categorie"], secunde=e["ms"] / 1000)
                self.consum[e["varianta"]] = e["consum"]
            else:
                apel.update(stare="esuat", eroare=e["eroare"], secunde=acum - apel["trimis"])
            return cheie
        return None

    def _incheie_etapa(self, acum):
        for interval in self.etape.values():
            if interval[1] is None:
                interval[1] = acum

    def incheie(self, stare):
        self.stare, self.sfarsit = stare, self.ceas()
        self._incheie_etapa(self.sfarsit)
        for apel in self.apeluri.values():
            if apel["stare"] in ("asteapta", "reincearca"):
                apel.update(stare="intrerupt", secunde=self.sfarsit - apel["trimis"])

    # --- intrebari ---

    def secunde(self):
        return 0 if self.inceput is None else (self.sfarsit or self.ceas()) - self.inceput

    def etapa_curenta(self):
        return next(reversed(self.etape), None)

    def total(self, varianta=None):
        if self.plan is None:
            return 0
        return self.plan[varianta] if varianta else self.plan["minim"] + self.plan["bun"]

    def primite(self, varianta=None):
        return sum(a["stare"] == "primit" and varianta in (None, v) for (v, _), a in self.apeluri.items())

    def in_asteptare(self):
        return [c for c, a in self.apeluri.items() if a["stare"] in ("asteapta", "reincearca")]

    def reincercari(self):
        return sum(a["incercari"] - 1 for a in self.apeluri.values())

    def tokeni(self, varianta=None):
        return sum(c["tokeniIntrare"] + c["tokeniIesire"] for v, c in self.consum.items() if varianta in (None, v))

    def secunde_pe_apel(self):
        durate = [a["secunde"] for a in self.apeluri.values() if a["stare"] == "primit"]
        return sum(durate) / len(durate) if durate else None

    def secunde_ramase(self):
        """Din ritmul de pana acum (raspunsuri pe secunda, cu apelurile in paralel deja socotite)."""
        primite = self.primite()
        if self.stare != "ruleaza" or primite < MINIM_PENTRU_ESTIMARE:
            return None
        de_la = self.etape["minim"][0] if "minim" in self.etape else self.inceput
        return (self.total() - primite) * (self.ceas() - de_la) / primite
