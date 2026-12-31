# ui/pagini.py
#
# ===========================================================================
# PAGINI: Rezumat, Tranzactii si Model, in aceeasi fereastra
# ===========================================================================
#
# CE FACE
#   Rezumat      raspunde la «cat am cheltuit si ce s-a schimbat?», pe o luna.
#   Tranzactii   lista completa, cu filtre.
#   Model        cat economisesc regulile din cod si pasii rularii.
#   Paginile doar afiseaza rezultate.json: categoriile, detectia si procentele de
#   economie sunt calculate in TypeScript.

import tkinter as tk
from tkinter import ttk

from desen import (ANTERIOR, ATENTIE_FUNDAL, ATENTIE_SEMN, CARD, CERNEALA, LINIE, NORMAL, PAGINA, PESTE, SECUNDAR, SEMI,
                   Cadru, Camp, Panza, Segmente, bulina, cate, cu_derulare, culoare, lei, nume_categorie, nume_luna, numar,
                   procent)

TOATE = "toate"
TITLU_CARD = 13


class Pagina(tk.Frame):
    def __init__(self, parinte, app):
        super().__init__(parinte, bg=PAGINA)
        self.app, self.s = app, app.s

    def px(self, n):
        return round(n * self.s)

    def goleste(self):
        for copil in self.winfo_children():
            copil.destroy()


# --- Rezumat ---------------------------------------------------------------


class Total(Panza):
    """Suma lunii, scrisa mare, si diferenta fata de luna anterioara."""

    def __init__(self, parinte, scara, raport, anterior):
        self.raport, self.anterior = raport, anterior
        super().__init__(parinte, scara, 112)

    def deseneaza(self, latime):
        total = self.raport["total"]
        self.scrie(0, self.px(12), f"Cheltuit în {nume_luna(self.raport['luna'], cu_an=True)}", 11, culoare=SECUNDAR)
        suma = self.scrie(-self.px(2), self.px(52), lei(total), 34, SEMI)
        _, _, x, y = self.bbox(suma)
        self.scrie(x + self.px(8), y - self.px(13), "RON", 14, culoare=SECUNDAR, ancora="sw")
        self.scrie(0, self.px(96), self.scurteaza(self.diferenta(), latime, 11), 11)

    def diferenta(self):
        if self.anterior is None:
            return "Prima lună din extras, fără termen de comparație."
        d, luna = self.raport["total"] - self.anterior["total"], nume_luna(self.anterior["luna"])
        if abs(d) < 0.005:
            return f"La fel ca în {luna}."
        fata = f" ({procent(d / self.anterior['total'], semn=True)})" if self.anterior["total"] else ""
        return f"{lei(abs(d))} RON mai {'mult' if d > 0 else 'puțin'} decât în {luna}{fata}"


class Atentie(Panza):
    """Cheltuiala neobisnuita a lunii. Click: tranzactiile din categoria ei."""

    def __init__(self, parinte, scara, neobisnuite, prag, la_click):
        self.neobisnuite, self.prag = neobisnuite, prag
        super().__init__(parinte, scara, 112, cursor="hand2", takefocus=1)
        for eveniment in ("<Button-1>", "<Return>", "<space>"):
            self.bind(eveniment, lambda _e: la_click(neobisnuite[0]["categorie"]))
        for eveniment in ("<FocusIn>", "<FocusOut>"):
            self.bind(eveniment, lambda _e: self.redeseneaza())

    def deseneaza(self, latime):
        n = self.neobisnuite[0]
        self.rotund(0, 0, latime, self.winfo_height(), 12, ATENTIE_FUNDAL)
        x, loc = self.px(20), latime - self.px(40)
        restul = ", ".join(f"{nume_categorie(m['categorie'])} {procent(m['crestere'], semn=True)}" for m in self.neobisnuite[1:])
        self.scrie(x, self.px(27), self.scurteaza(
            f"{nume_categorie(n['categorie'])}: {procent(n['crestere'], semn=True)} față de {nume_luna(n['lunaAnterioara'])}",
            loc, 13, SEMI), 13, SEMI)
        self.scrie(x, self.px(54), self.scurteaza(
            f"{lei(n['totalAnterior'])} → {lei(n['total'])} RON, " + (f"apoi {restul}" if restul else
            f"peste pragul de {procent(self.prag)}"), loc), 10)
        legatura = self.scrie(x, self.px(84), "Vezi tranzacțiile", 10, SEMI, ATENTIE_SEMN)
        x0, _, x1, y1 = self.bbox(legatura)
        self.create_line(x0, y1, x1, y1, fill=ATENTIE_SEMN, width=2 if self.focus_get() is self else 1)


def inaltime_card(panza, categorii):
    """Cardurile din Rezumat umplu fereastra, dar nu cresc peste cat au nevoie. Ambele au aceeasi inaltime."""
    return min(panza.winfo_height(), panza.px(50 + 84 * len(categorii) + 12))


class Categorii(Panza):
    """Un rand pe categorie: luna aleasa in culoarea categoriei, luna anterioara dedesubt, gri."""

    SUS, RAND = 50, 62

    def __init__(self, parinte, scara, date, raport, anterior, la_click):
        self.categorii, self.raport, self.anterior, self.la_click = date["categorii"], raport, anterior, la_click
        self.semnalate = {n["categorie"] for n in date["neobisnuite"] if n["luna"] == raport["luna"]}
        self.activ = None
        super().__init__(parinte, scara, self.SUS + self.RAND * len(self.categorii) + 12, cursor="hand2")
        self.bind("<Motion>", lambda e: self._peste(self._rand(e.y)))
        self.bind("<Leave>", lambda _e: self._peste(None))
        self.bind("<Button-1>", self._click)

    def _inaltime_rand(self):
        loc = (inaltime_card(self, self.categorii) - self.px(self.SUS + 12)) / max(1, len(self.categorii))
        return max(self.px(50), loc)

    def _rand(self, y):
        i = int((y - self.px(self.SUS)) // self._inaltime_rand())
        return i if 0 <= i < len(self.categorii) else None

    def _peste(self, rand):
        if rand != self.activ:
            self.activ = rand
            self.redeseneaza()

    def _click(self, e):
        rand = self._rand(e.y)
        if rand is not None:
            self.la_click(self.categorii[rand])

    def deseneaza(self, latime):
        px = self.px
        self.fundal_card(latime, inaltime_card(self, self.categorii))
        self.scrie(px(20), px(28), "Pe categorii", TITLU_CARD, SEMI)
        if self.anterior:
            text = self.scrie(latime - px(20), px(29), nume_luna(self.anterior["luna"]), 9, culoare=SECUNDAR, ancora="e")
            x = self.bbox(text)[0] - px(26)
            self.rotund(x, px(27), x + px(20), px(32), 3, ANTERIOR, CARD)

        toate = [r["categorii"][c]["total"] for r in (self.raport, self.anterior) if r for c in self.categorii]
        maxim = max(toate, default=0) or 1
        stanga = px(150)
        dreapta = latime - px(196 if self.anterior else 124)
        inaltime = self._inaltime_rand()
        for i, c in enumerate(self.categorii):
            sus = px(self.SUS) + i * inaltime
            centru = sus + inaltime / 2
            fundal = PESTE if i == self.activ else CARD
            if i == self.activ:
                self.rotund(px(8), sus, latime - px(8), sus + inaltime, 8, PESTE, CARD)
            acum = self.raport["categorii"][c]
            self.punct(px(20), centru - px(9), culoare(c), fundal)
            self.scrie(px(38), centru - px(9), nume_categorie(c), 11, SEMI)
            self.scrie(px(38), centru + px(12), cate(acum["numar"], "tranzacție", "tranzacții"), 9, culoare=SECUNDAR)

            lung = lambda v: stanga + max(px(4), (dreapta - stanga) * v / maxim)
            if acum["total"] > 0:
                self.rotund(stanga, centru - px(12), lung(acum["total"]), centru + px(2), 4, culoare(c), fundal)
            x = latime - px(92 if self.anterior else 20)
            self.scrie(x, centru - px(9 if self.anterior else 0), lei(acum["total"]), 11, SEMI, ancora="e")
            if not self.anterior:
                continue
            inainte = self.anterior["categorii"][c]["total"]
            self.scrie(x, centru + px(12), lei(inainte), 9, culoare=SECUNDAR, ancora="e")
            if inainte > 0:
                self.rotund(stanga, centru + px(6), lung(inainte), centru + px(11), 3, ANTERIOR, fundal)
                schimbare = procent((acum["total"] - inainte) / inainte, semn=True)
                if c in self.semnalate:
                    self.rotund(latime - px(80), centru - px(13), latime - px(18), centru + px(13), 7, ATENTIE_FUNDAL, fundal)
                self.scrie(latime - px(26), centru, schimbare, 10, SEMI if c in self.semnalate else NORMAL,
                           ATENTIE_SEMN if c in self.semnalate else SECUNDAR, "e")


class Recurente(Panza):
    def __init__(self, parinte, scara, recurente, luna, categorii):
        self.categorii = categorii
        # Fiecare plata, cu suma din luna aleasa.
        self.plati = [(r, dict(zip(r["luni"], r["sume"]))[luna]) for r in recurente if luna in r["luni"]]
        super().__init__(parinte, scara, 1)

    def deseneaza(self, latime):
        px, inaltime = self.px, inaltime_card(self, self.categorii)
        self.fundal_card(latime, inaltime)
        self.scrie(px(20), px(28), "Plăți recurente", TITLU_CARD, SEMI)
        if not self.plati:
            self.scrie(px(20), px(62), "Nicio plată recurentă în această lună.", 10, culoare=SECUNDAR)
            return
        self.scrie(latime - px(20), px(28), lei(sum(s for _, s in self.plati)) + " RON", TITLU_CARD, SEMI, ancora="e")
        sus, jos = px(50), inaltime - px(12)
        rand = min(px(64), max(px(30), (jos - sus) / len(self.plati)))
        incap = max(1, int((jos - sus) / rand + 0.01))
        vizibile = self.plati if len(self.plati) <= incap else self.plati[:incap - 1]
        for i, (plata, suma) in enumerate(vizibile):
            y = sus + rand * (i + 0.5)
            if i:
                self.create_line(px(38), y - rand / 2, latime - px(20), y - rand / 2, fill=LINIE)
            text_suma = self.scrie(latime - px(20), y, lei(suma), 10, ancora="e")
            self.punct(px(20), y, culoare(plata["categorie"]), CARD)
            self.scrie(px(38), y, self.scurteaza(plata["comerciant"], self.bbox(text_suma)[0] - px(50)), 10)
        if len(vizibile) < len(self.plati):
            self.scrie(px(38), sus + rand * (len(vizibile) + 0.5), f"și încă {len(self.plati) - len(vizibile)}", 10, culoare=SECUNDAR)


class Rezumat(Pagina):
    luna = None

    def arata(self, date):
        self.date = date
        luni = [r["luna"] for r in date["raport"]]
        if self.luna not in luni:
            self.luna = luni[-1] if luni else None
        self.goleste()
        if self.luna is None:
            tk.Label(self, text="Extrasul nu are nicio tranzacție.", bg=PAGINA, fg=SECUNDAR, font=(NORMAL, 11)).pack(anchor="w")
            return
        self.alege_luna = Segmente(self, self.s, [(l, nume_luna(l).capitalize()) for l in luni], self._schimba_luna)
        self.alege_luna.valoare = self.luna
        self.alege_luna.pack(anchor="w", pady=(0, self.px(14)))
        self.continut = tk.Frame(self, bg=PAGINA)
        self.continut.pack(fill="both", expand=True)
        self._umple()

    def _schimba_luna(self, luna):
        self.luna = luna
        for copil in self.continut.winfo_children():
            copil.destroy()
        self._umple()

    def _umple(self):
        date, px, corp = self.date, self.px, self.continut
        i = next(i for i, r in enumerate(date["raport"]) if r["luna"] == self.luna)
        raport, anterior = date["raport"][i], date["raport"][i - 1] if i else None
        neobisnuite = [n for n in date["neobisnuite"] if n["luna"] == self.luna]
        spre_tranzactii = lambda categorie: self.app.arata_tranzactii(self.luna, categorie)

        corp.rowconfigure(1, weight=1)
        corp.columnconfigure(0, weight=62, uniform="c")
        corp.columnconfigure(1, weight=38, uniform="c")
        spatiu = (0, px(16))
        self.total = Total(corp, self.s, raport, anterior)
        self.total.grid(row=0, column=0, sticky="ew", padx=spatiu, pady=(0, px(18)))
        self.atentie = None
        if neobisnuite:
            self.atentie = Atentie(corp, self.s, neobisnuite, date["pragCrestere"], spre_tranzactii)
            self.atentie.grid(row=0, column=1, sticky="ew", pady=(0, px(18)))
        self.categorii = Categorii(corp, self.s, date, raport, anterior, spre_tranzactii)
        self.categorii.grid(row=1, column=0, sticky="nsew", padx=spatiu)
        self.recurente = Recurente(corp, self.s, date["recurente"], self.luna, date["categorii"])
        self.recurente.grid(row=1, column=1, sticky="nsew")


# --- Tranzactii ------------------------------------------------------------


def decis_de(t):
    """`regula "LIDL"` din JSON devine «Regulă: LIDL»."""
    return "Model" if t["sursa"] == "model" else "Regulă: " + t["decisDe"].partition('"')[2].rstrip('"')


class Tranzactii(Pagina):
    COLOANE = [  # (cheie de sortare, titlu, latime, ancora)
        ("descriere", "Comerciant", 300, "w"), ("categorie", "Categorie", 130, "w"), ("data", "Data", 110, "w"),
        ("decisDe", "Decis de", 190, "w"), ("suma", "Sumă (RON)", 130, "e"),
    ]

    def arata(self, date):
        self.goleste()
        self.date = date
        self.sortare = ("data", False)
        px, s = self.px, self.s
        luni = [(TOATE, "Toate lunile"), *((r["luna"], nume_luna(r["luna"]).capitalize()) for r in date["raport"])]
        categorii = [(TOATE, "Toate"), *((c, nume_categorie(c)) for c in date["categorii"])]
        aplica = lambda _v: self.filtreaza()
        self.cauta = tk.StringVar(self)
        self.cauta.trace_add("write", lambda *_: self.filtreaza())

        sus = tk.Frame(self, bg=PAGINA)
        sus.pack(fill="x", pady=(0, px(10)))
        self.luna = Segmente(sus, s, luni, aplica)
        self.luna.pack(side="left")
        self.camp = Camp(sus, s, self.cauta)
        self.camp.pack(side="right")
        tk.Label(sus, text="Caută comerciant", bg=PAGINA, fg=SECUNDAR, font=(NORMAL, 10)).pack(side="right", padx=px(10))

        jos = tk.Frame(self, bg=PAGINA)
        jos.pack(fill="x", pady=(0, px(14)))
        self.categorie = Segmente(jos, s, categorii, aplica, buline={c: culoare(c) for c in date["categorii"]})
        self.categorie.pack(side="left")
        self.sursa = Segmente(jos, s, [(TOATE, "Oricine"), ("regula", "Regulă"), ("model", "Model")], aplica)
        self.sursa.pack(side="right")
        tk.Label(jos, text="Decis de", bg=PAGINA, fg=SECUNDAR, font=(NORMAL, 10)).pack(side="right", padx=px(10))

        cadru = Cadru(self, s, margine=12)
        cadru.pack(fill="both", expand=True)
        card = cadru.interior
        self.sumar = tk.Label(card, bg=CARD, fg=CERNEALA, font=(SEMI, 10), anchor="w")
        self.sumar.pack(side="bottom", fill="x", padx=px(8), pady=(px(8), px(4)))
        tk.Frame(card, bg=LINIE, height=1).pack(side="bottom", fill="x")
        zona = tk.Frame(card, bg=CARD)
        zona.pack(fill="both", expand=True)
        self.tabel = ttk.Treeview(zona, columns=[c[0] for c in self.COLOANE[1:]], height=4, selectmode="browse")
        cu_derulare(zona, self.tabel)
        for i, (cheie, _, latime, ancora) in enumerate(self.COLOANE):
            coloana = "#0" if i == 0 else cheie
            self.tabel.heading(coloana, anchor=ancora, command=lambda k=cheie: self.sorteaza(k))
            self.tabel.column(coloana, width=px(latime), minwidth=px(70), anchor=ancora)
        self.buline = {c: bulina(self, self.s, culoare(c)) for c in date["categorii"]}
        self.filtreaza()

    def alege(self, luna, categorie):
        self.cauta.set("")
        self.sursa.alege(TOATE)
        self.luna.alege(luna)
        self.categorie.alege(categorie)

    def sorteaza(self, cheie):
        invers = not self.sortare[1] if self.sortare[0] == cheie else cheie == "suma"  # sumele: intai cele mari
        self.sortare = (cheie, invers)
        self.filtreaza()

    def filtreaza(self):
        cauta = self.cauta.get().strip().lower()
        alese = [
            t for t in self.date["tranzactii"]
            if (self.luna.valoare == TOATE or t["data"].startswith(self.luna.valoare))
            and self.categorie.valoare in (TOATE, t["categorie"])
            and self.sursa.valoare in (TOATE, t["sursa"])
            and cauta in t["descriere"].lower()
        ]
        cheie, invers = self.sortare
        alese.sort(key=lambda t: t[cheie], reverse=invers)
        self.tabel.delete(*self.tabel.get_children())
        for t in alese:
            an, luna, zi = t["data"].split("-")
            self.tabel.insert("", "end", text=t["descriere"], image=self.buline.get(t["categorie"], ""),
                              values=(nume_categorie(t["categorie"]), f"{zi}.{luna}.{an}", decis_de(t), lei(t["suma"])))
        for i, (c, titlu, _, _) in enumerate(self.COLOANE):
            self.tabel.heading("#0" if i == 0 else c, text=titlu + ((" ↓" if invers else " ↑") if c == cheie else ""))
        self.sumar.configure(
            text=f"{cate(len(alese), 'tranzacție', 'tranzacții')}, {lei(sum(t['suma'] for t in alese))} RON"
            if alese else "Nicio tranzacție nu se potrivește filtrelor.")


# --- Model -----------------------------------------------------------------


class Economie(Panza):
    def __init__(self, parinte, scara, date):
        self.date = date
        super().__init__(parinte, scara, 88)

    def deseneaza(self, latime):
        tranzactii = self.date["tranzactii"]
        la_model = sum(t["sursa"] == "model" for t in tranzactii)
        self.scrie(-self.px(1), self.px(28), f"{procent(self.date['procentTokeni'] / 100, zecimale=1)} mai puțini tokeni", 26, SEMI)
        self.scrie(0, self.px(70), self.scurteaza(
            f"Regulile din cod decid {len(tranzactii) - la_model} din {cate(len(tranzactii), 'tranzacție', 'tranzacții')}. "
            f"Doar restul de {la_model} ajung la {self.date['model']}.", latime, 11), 11)


class Comparatie(Panza):
    """Toate la model (Minim) fata de reguli + model (Bun)."""

    def __init__(self, parinte, scara, date):
        self.randuri = {r["varianta"]: r for r in date["comparatie"]}
        self.calitate = {c["varianta"]: c for c in date["calitate"]}
        super().__init__(parinte, scara, 372)

    def deseneaza(self, latime):
        px = self.px
        self.fundal_card(latime)
        self.scrie(px(20), px(28), "Minim față de Bun", TITLU_CARD, SEMI)
        minim, bun, economie = (self.randuri[v] for v in ("MINIM", "BUN", "ECONOMISIT"))
        tokeni = lambda r: r["tokeniIntrare"] + r["tokeniIesire"]
        y = px(62)
        for titlu, valoare in (("Apeluri la model", lambda r: r["apeluri"]), ("Tokeni", tokeni)):
            self.scrie(px(20), y, titlu, 10, culoare=SECUNDAR)
            maxim = max(valoare(minim), valoare(bun)) or 1
            for nume, r, culoarea in (("Minim", minim, ANTERIOR), ("Bun", bun, "#257de0")):
                y += px(22)
                self.scrie(px(20), y, nume, 10)
                x = px(72)
                capat = x + max(px(4), (latime - px(140) - x) * valoare(r) / maxim)
                self.rotund(x, y - px(7), capat, y + px(7), 4, culoarea, CARD)
                self.scrie(capat + px(8), y, numar(valoare(r)), 10, SEMI)
            y += px(30)

        coloane = [latime - px(20) - px(92) * i for i in (2, 1, 0)]
        for x, titlu in zip(coloane, ("Minim", "Bun", "Economisit")):
            self.scrie(x, y, titlu, 9, culoare=SECUNDAR, ancora="e")
        corecte = [f"{self.calitate[v]['corecte']}/{self.calitate[v]['total']}" for v in ("MINIM", "BUN")]
        for titlu, valori in (
            ("Tokeni trimiși", [numar(r["tokeniIntrare"]) for r in (minim, bun, economie)]),
            ("Tokeni primiți", [numar(r["tokeniIesire"]) for r in (minim, bun, economie)]),
            ("Cost", [r["cost"] for r in (minim, bun, economie)]),
            ("Categorii corecte", [*corecte, ""]),
        ):
            self.create_line(px(20), y + px(16), latime - px(20), y + px(16), fill=LINIE)
            y += px(32)
            self.scrie(px(20), y, titlu, 10)
            for x, v in zip(coloane, valori):
                self.scrie(x, y, v, 10, ancora="e")


class Model(Pagina):
    def arata(self, date):
        self.goleste()
        px = self.px
        self.economie = Economie(self, self.s, date)
        self.economie.pack(fill="x", pady=(0, px(16)))
        corp = tk.Frame(self, bg=PAGINA)
        corp.pack(fill="both", expand=True)
        corp.rowconfigure(0, weight=1)
        corp.columnconfigure(0, weight=1, uniform="c")
        corp.columnconfigure(1, weight=1, uniform="c")
        self.comparatie = Comparatie(corp, self.s, date)
        self.comparatie.grid(row=0, column=0, sticky="new", padx=(0, px(16)))

        cadru = Cadru(corp, self.s, margine=16)
        cadru.grid(row=0, column=1, sticky="nsew")
        card = cadru.interior
        tk.Label(card, text="Pașii rulării", bg=CARD, fg=CERNEALA, font=(SEMI, TITLU_CARD)).pack(anchor="w", pady=(0, px(6)))
        loc = tk.Frame(card, bg=CARD)
        loc.pack(fill="both", expand=True)
        self.zona = tk.Text(loc, wrap="word", bg=CARD, fg=CERNEALA, font=(NORMAL, 10), relief="flat", bd=0, height=4, width=20,
                            highlightthickness=0, state="disabled", cursor="arrow")
        cu_derulare(loc, self.zona)
        # Numarul pasului sta in margine, textul se aliniaza sub el insusi.
        self.zona.configure(tabs=(px(24),))
        self.zona.tag_configure("pas", lmargin2=px(24), spacing3=px(8))
        self.zona.tag_configure("numar", foreground=SECUNDAR)
        self.zona.tag_configure("varianta", font=(SEMI, 10), spacing1=px(6), spacing3=px(6))
        self.arata_pasi(date["pasi"])
        self.zona.yview_moveto(0)

    def arata_pasi(self, pasi):
        self.varianta = None
        self.zona.configure(state="normal")
        self.zona.delete("1.0", "end")
        self.zona.configure(state="disabled")
        for pas in pasi:
            self.adauga(pas)

    def adauga(self, rand):
        rand = rand.strip()
        if not rand or set(rand) == {"="}:
            return
        self.zona.configure(state="normal")
        eticheta, separator, rest = rand.partition(": ")
        parti = eticheta.split()  # "PAS 3 MINIM"
        if separator and len(parti) == 3 and parti[0] == "PAS":
            if parti[2] != self.varianta:
                self.varianta = parti[2]
                self.zona.insert("end", self.varianta.capitalize() + "\n", "varianta")
            self.zona.insert("end", parti[1] + "\t", ("pas", "numar"), rest + "\n", "pas")
        else:
            self.zona.insert("end", rand + "\n", "pas")
        self.zona.configure(state="disabled")
        self.zona.see("end")
