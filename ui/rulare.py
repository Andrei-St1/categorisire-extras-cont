# ui/rulare.py
#
# ===========================================================================
# PAGINA RULARE: ce face exportul, in timp ce face
# ===========================================================================
#
# CE FACE
#   Progres     cate raspunsuri au venit din total, timpul, tokenii, reincercarile.
#   Etape       cei 5 pasi ai exportului: gata, in lucru, in asteptare.
#   Apelurile   fiecare tranzactie trimisa la model: ce categorie a primit si in cat timp.
#   Datele vin din proces.py; pagina doar le deseneaza.

import tkinter as tk
from tkinter import ttk

from desen import (ATENTIE_SEMN, CARD, CERNEALA, FOCUS, LINIE, NORMAL, PAGINA, SECUNDAR, SEMI, SINA, Buton, Cadru, Panza,
                   bulina, cate, cu_derulare, culoare, lei, nume_categorie, numar)
from proces import ETAPE, Proces

EROARE = "#c22f30"
CULORI_VARIANTE = {"minim": "#8b97a4", "bun": "#257de0"}  # ca in pagina Model
NUME_VARIANTE = {"minim": "Minim", "bun": "Bun"}


def durata(secunde):
    """0:23, 1:14."""
    return f"{int(secunde) // 60}:{int(secunde) % 60:02d}"


def zecimi(secunde):
    return "sub 0,1 s" if secunde < 0.1 else f"{numar(secunde, 1)} s"


class Progres(Panza):
    def __init__(self, parinte, scara):
        self.proces = Proces()
        self.capat_titlu = 0  # unde se termina titlul: acolo sta butonul «Vezi rezumatul»
        super().__init__(parinte, scara, 156)

    def titluri(self):
        p = self.proces
        if p.stare == "neinceput":
            return "Gata de rulare", "«Rulează din nou» trimite tranzacțiile la model: ~104 apeluri, peste un minut."
        if p.stare == "gata":
            return f"Gata în {durata(p.secunde())}", "Rezultatele noi sunt în Rezumat, Tranzacții și Model."
        if p.stare in ("oprit", "esuat"):  # eroarea intreaga e in banda de sub antet
            cum = "Oprită" if p.stare == "oprit" else "Eșuată"
            return f"{cum} după {durata(p.secunde())}", "Rezultatele de dinainte au rămas neschimbate."
        if p.plan is None:
            return "Pornește…", "Se încarcă exportul și se citește extrasul."
        return f"{p.primite()} din {cate(p.total(), 'apel', 'apeluri')}", {
            "citire": "Se citește extrasul.",
            "minim": f"Minim: toate tranzacțiile merg la {p.plan['model']}.",
            "bun": f"Bun: doar ce nu știu regulile merge la {p.plan['model']}.",
            "raport": "Se calculează raportul și comparația, în cod.",
            "salvare": "Se scrie fișierul cu rezultate.",
        }.get(p.etapa_curenta(), "")

    def cifre(self):
        p = self.proces
        ramase, pe_apel = p.secunde_ramase(), p.secunde_pe_apel()
        return [
            ("Timp", durata(p.secunde())),
            # Rotunjit la 5 secunde: e o estimare, nu un cronometru.
            *([("Mai durează", f"~{durata(5 * round(ramase / 5))}" if ramase is not None else "–")] if p.stare == "ruleaza" else []),
            ("Tokeni", numar(p.tokeni())),
            ("Pe apel", zecimi(pe_apel) if pe_apel else "–"),
            ("Reîncercări", str(p.reincercari())),
        ]

    def deseneaza(self, latime):
        px, p = self.px, self.proces
        mare, mic = self.titluri()
        loc = latime
        if p.stare != "neinceput":
            pas = px(96)
            cifre = self.cifre()
            for i, (eticheta, valoare) in enumerate(reversed(cifre)):
                x = latime - i * pas
                self.scrie(x, px(16), eticheta, 9, culoare=SECUNDAR, ancora="e")
                self.scrie(x, px(40), valoare, 14, SEMI, ancora="e")
            loc = latime - len(cifre) * pas
        titlu = self.scrie(-px(1), px(26), self.scurteaza(mare, loc, 24, SEMI), 24, SEMI)
        self.capat_titlu = self.bbox(titlu)[2]
        self.scrie(0, px(68), self.scurteaza(mic, latime, 11), 11)

        # O bara pentru Minim si una pentru Bun, late cat numarul lor de apeluri.
        totaluri = [(v, p.total(v) or implicit) for v, implicit in (("minim", 2), ("bun", 1))]
        spatiu, x = px(6), 0
        for varianta, n in totaluri:
            lat = (latime - spatiu) * n / sum(t for _, t in totaluri)
            self.rotund(x, px(94), x + lat, px(106), 6, SINA)
            primite = p.primite(varianta)
            if primite:
                self.rotund(x, px(94), x + max(px(12), lat * primite / n), px(106), 6, CULORI_VARIANTE[varianta], SINA
                            if primite < n else PAGINA)
            text = NUME_VARIANTE[varianta] + (f"  {primite} din {n}" if p.plan else "")
            self.scrie(x, px(124), text, 10, culoare=SECUNDAR)
            x += lat + spatiu


class Etape(Panza):
    TITLURI = {"citire": "Citește extrasul", "minim": "Minim: toate la model", "bun": "Bun: reguli, apoi model",
               "raport": "Raport și detecție", "salvare": "Salvează rezultatele"}

    def __init__(self, parinte, scara):
        self.proces = Proces()
        super().__init__(parinte, scara, 1)

    def detaliu(self, etapa):
        p = self.proces
        if etapa in ("minim", "bun") and p.plan:
            inceput = etapa in p.etape
            tokeni = f", {numar(p.tokeni(etapa))} tokeni" if p.tokeni(etapa) else ""
            reguli = f"{p.plan['minim'] - p.plan['bun']} din reguli, " if etapa == "bun" else ""
            if inceput:
                return f"{reguli}{p.primite(etapa)} din {p.total(etapa)} de la model{tokeni}"
            return f"{reguli}{p.total(etapa)} la model"
        return {
            "citire": cate(p.total("minim"), "tranzacție", "tranzacții") if p.plan else "date/tranzactii.csv",
            "minim": "Fiecare tranzacție, un apel",
            "bun": "Comercianții cunoscuți nu mai ajung la model",
            "raport": "Recurente, neobișnuite, comparație; fără model",
            "salvare": "date/rezultate.json",
        }[etapa]

    def deseneaza(self, latime):
        px, p = self.px, self.proces
        inaltime = min(self.winfo_height(), px(50 + 66 * len(ETAPE) + 10))
        self.fundal_card(latime, inaltime)
        self.scrie(px(20), px(28), "Etape", 13, SEMI)
        rand = (inaltime - px(60)) / len(ETAPE)
        d = 2 * px(9)
        for i, etapa in enumerate(ETAPE):
            y = px(50) + rand * (i + 0.5)
            interval = p.etape.get(etapa)
            curenta = interval is not None and etapa == p.etapa_curenta()
            if i:
                self.create_line(px(20) + d // 2, y - rand + d / 2 + px(3), px(20) + d // 2, y - d / 2 - px(3), fill=SINA, width=px(2))
            sus, x = round(y - d / 2), px(20)
            if interval is None:
                self.rotund(x, sus, x + d, sus + d, 9, CARD, CARD, inel=SINA)
            elif curenta and p.stare == "ruleaza":
                self.rotund(x, sus, x + d, sus + d, 9, CARD, CARD, inel=FOCUS)
                self.punct(x + d / 2 - px(4), y, FOCUS, CARD, 8)
            elif curenta and p.stare in ("esuat", "oprit"):
                self.rotund(x, sus, x + d, sus + d, 9, EROARE if p.stare == "esuat" else SECUNDAR, CARD)
                self.scrie(x + d / 2, y, "!" if p.stare == "esuat" else "–", 9, SEMI, "#ffffff", "center")
            else:
                self.rotund(x, sus, x + d, sus + d, 9, CERNEALA, CARD)
                self.create_line(x + d * .28, y + d * .02, x + d * .44, y + d * .18, x + d * .73, y - d * .16,
                                 fill="#ffffff", width=px(2), capstyle="round", joinstyle="round")
            loc = latime - px(48) - px(20)
            if interval is not None:
                timp = self.scrie(latime - px(20), y - px(9), zecimi((interval[1] or p.ceas()) - interval[0]), 9,
                                  culoare=SECUNDAR, ancora="e")
                loc = self.bbox(timp)[0] - px(56)
            self.scrie(px(48), y - px(9), self.scurteaza(self.TITLURI[etapa], loc, 10, SEMI), 10, SEMI,
                       SECUNDAR if interval is None else CERNEALA)
            self.scrie(px(48), y + px(10), self.scurteaza(self.detaliu(etapa), latime - px(68), 9), 9, culoare=SECUNDAR)


class Rulare(tk.Frame):
    COLOANE = [("#0", "Comerciant", 240, "w"), ("varianta", "Variantă", 65, "w"), ("raspuns", "Răspuns", 145, "w"),
               ("suma", "Sumă", 65, "e"), ("durata", "Durată", 75, "e")]

    def __init__(self, parinte, app):
        super().__init__(parinte, bg=PAGINA)
        self.app, self.s = app, app.s
        self.proces = Proces()
        px = lambda n: round(n * self.s)
        self.progres = Progres(self, self.s)
        self.progres.pack(fill="x", pady=(0, px(4)))
        corp = tk.Frame(self, bg=PAGINA)
        corp.pack(fill="both", expand=True)
        corp.rowconfigure(0, weight=1)
        corp.columnconfigure(0, weight=37, uniform="c")
        corp.columnconfigure(1, weight=63, uniform="c")
        self.etape = Etape(corp, self.s)
        self.etape.grid(row=0, column=0, sticky="nsew", padx=(0, px(16)))

        cadru = Cadru(corp, self.s, margine=12)
        cadru.grid(row=0, column=1, sticky="nsew")
        sus = tk.Frame(cadru.interior, bg=CARD)
        sus.pack(fill="x", padx=px(8), pady=(0, px(4)))
        tk.Label(sus, text="Apeluri la model", bg=CARD, fg=CERNEALA, font=(SEMI, 13)).pack(side="left")
        self.stare_apeluri = tk.Label(sus, bg=CARD, fg=SECUNDAR, font=(NORMAL, 9))
        self.stare_apeluri.pack(side="right")
        self.zona = tk.Frame(cadru.interior, bg=CARD)
        self.zona.pack(fill="both", expand=True)
        self.tabel = ttk.Treeview(self.zona, columns=[c[0] for c in self.COLOANE[1:]], height=3, selectmode="none")
        for cheie, titlu, latime, ancora in self.COLOANE:
            self.tabel.heading(cheie, text=titlu, anchor=ancora)
            self.tabel.column(cheie, width=px(latime), minwidth=px(50), anchor=ancora)
        self.tabel.bind("<Configure>", self._latimi)
        self.tabel.tag_configure("asteapta", foreground=SECUNDAR)
        self.tabel.tag_configure("reincearca", foreground=ATENTIE_SEMN)
        self.tabel.tag_configure("esuat", foreground=EROARE)
        self.tabel.tag_configure("intrerupt", foreground=SECUNDAR)
        self.gol = tk.Label(self.zona, text="Aici apare fiecare tranzacție trimisă la model,\ncu răspunsul și durata ei.",
                            bg=CARD, fg=SECUNDAR, font=(NORMAL, 10))
        self.buline = {}
        self.fara_bulina = bulina(self, self.s, SINA)
        self.buton_rezumat = Buton(self, self.s, "Vezi rezumatul", lambda: app.taburi.alege("rezumat"), latime=150)
        self.arata_proces(self.proces)

    def _latimi(self, e):
        """Coloanele isi impart latimea proportional, ca «Durată» sa nu iasa din tabel."""
        intreg = sum(latime for _, _, latime, _ in self.COLOANE)
        for cheie, _, latime, _ in self.COLOANE:
            self.tabel.column(cheie, width=int(e.width * latime / intreg))

    def arata_proces(self, proces):
        """Porneste de la zero cu alt proces."""
        self.proces = self.progres.proces = self.etape.proces = proces
        self.tabel.delete(*self.tabel.get_children())
        self.tabel.place_forget()
        self.buton_rezumat.place_forget()
        self.gol.place(relx=0.5, rely=0.42, anchor="center")
        self.improspateaza()

    def _raspuns(self, apel):
        incercari = self.proces.plan["incercari"] if self.proces.plan else "?"
        return {
            "asteapta": "așteaptă…",
            "reincearca": f"reia {apel['incercari']}/{incercari}: {apel['eroare']}",
            "primit": nume_categorie(apel["categorie"] or "") + (
                f" (din {cate(apel['incercari'], 'încercare', 'încercări')})" if apel["incercari"] > 1 else ""),
            "esuat": f"eșuat: {apel['eroare']}",
            "intrerupt": "întrerupt",
        }[apel["stare"]]

    def actualizeaza_apel(self, cheie):
        apel, iid = self.proces.apeluri[cheie], f"{cheie[0]}-{cheie[1]}"
        if not self.tabel.exists(iid):
            if not self.tabel.get_children():
                self.gol.place_forget()
                cu_derulare(self.zona, self.tabel)
            self.tabel.insert("", 0, iid=iid)  # cele mai noi sus
        categorie = apel["categorie"]
        if categorie and categorie not in self.buline:
            self.buline[categorie] = bulina(self, self.s, culoare(categorie))
        secunde = apel["secunde"] if apel["secunde"] is not None else self.proces.ceas() - apel["trimis"]
        self.tabel.item(iid, text=apel["descriere"], image=self.buline.get(categorie, self.fara_bulina), tags=(apel["stare"],),
                        values=(NUME_VARIANTE[cheie[0]], self._raspuns(apel), lei(apel["suma"]), zecimi(secunde)))

    def improspateaza(self):
        """Ceasurile si barele: de cateva ori pe secunda, cat timp ruleaza."""
        p = self.proces
        asteapta = p.in_asteptare()
        for cheie in asteapta:
            self.actualizeaza_apel(cheie)
        self.stare_apeluri.configure(
            text=f"{len(asteapta)} în așteptare, cel mult {p.plan['concurenta']} deodată" if asteapta and p.plan else "")
        self.progres.redeseneaza()
        self.etape.redeseneaza()

    def incheie(self):
        for cheie in self.proces.apeluri:
            self.actualizeaza_apel(cheie)
        self.improspateaza()
        if self.proces.stare == "gata":
            self.buton_rezumat.place(x=self.progres.capat_titlu + round(20 * self.s), y=round(9 * self.s))
