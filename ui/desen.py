# ui/desen.py
#
# ===========================================================================
# DESEN: culori, texte in romana si piesele din care e facuta interfata
# ===========================================================================
#
# CE FACE
#   lei, procent, cate, nume_luna   numere si date scrise romaneste (4.030,06).
#   Panza      un Canvas care se redeseneaza singur si stie forme cu colturi netede.
#   Buton, Segmente, Camp   controale desenate, care merg si din tastatura.
#   Cadru      card cu colturi netede, in care intra controale obisnuite.
#
# CAPCANA
#   Canvas-ul tkinter nu netezeste marginile: un cerc iese zimtat. Colturile sunt
#   deci imagini mici, calculate pixel cu pixel si pastrate in memorie. Asa
#   interfata ramane fara pip install.

import math
import tkinter as tk
from tkinter import font as tkfont
from tkinter import ttk

PAGINA = "#f2f4f7"
CARD = "#ffffff"
CERNEALA = "#17202a"
SECUNDAR = "#5b6673"
LINIE = "#e4e8ed"
SINA = "#e3e7ec"
ANTERIOR = "#c9d0d8"
PESTE = "#f5f7f9"
FOCUS = "#257de0"
ATENTIE_FUNDAL = "#fff1d1"
ATENTIE_SEMN = "#8a5a00"

# Culoarea tine de categorie, nu de locul ei in lista. Ordinea e verificata pentru daltonism.
CULORI = {"mancare": "#257de0", "transport": "#f47230", "utilitati": "#00b894", "abonamente": "#f2a600"}
NUME = {"mancare": "Mâncare", "transport": "Transport", "utilitati": "Utilități", "abonamente": "Abonamente"}
LUNI = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie",
        "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"]

NORMAL, SEMI = "Segoe UI", "Segoe UI Semibold"


def culoare(categorie):
    return CULORI.get(categorie, SECUNDAR)


def nume_categorie(categorie):
    return NUME.get(categorie, categorie.capitalize())


def numar(valoare, zecimale=0):
    return f"{valoare:,.{zecimale}f}".translate(str.maketrans(",.", ".,"))


def lei(valoare):
    return numar(valoare, 2)


def procent(fractie, semn=False, zecimale=0):
    text = numar(abs(fractie) * 100, zecimale)
    if not semn or text.strip("0,") == "":
        return f"{text}%"
    return f"{'+' if fractie > 0 else '−'}{text}%"


def cate(n, unu, multe):
    """1 tranzacție, 12 tranzacții, 34 de tranzacții."""
    if n == 1:
        return f"1 {unu}"
    return f"{numar(n)} {'de ' if n % 100 >= 20 or (n and n % 100 == 0) else ''}{multe}"


def nume_luna(luna, cu_an=False):
    an, nr = luna.split("-")
    return LUNI[int(nr) - 1] + (f" {an}" if cu_an else "")


def _amesteca(sus, jos, alfa):
    parti = [(int(sus[i:i + 2], 16), int(jos[i:i + 2], 16)) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(a * alfa + b * (1 - alfa)):02x}" for a, b in parti)


class Panza(tk.Canvas):
    """Suprafata desenata. Clasele derivate scriu `deseneaza(latime)`."""

    _colturi = {}

    def __init__(self, parinte, scara, inaltime, fundal=PAGINA, **optiuni):
        self.s = scara
        super().__init__(parinte, bg=fundal, highlightthickness=0, bd=0, width=1, height=round(inaltime * scara), **optiuni)
        self.fundal = fundal
        self.bind("<Configure>", lambda _e: self.redeseneaza())

    def px(self, n):
        return round(n * self.s)

    def redeseneaza(self):
        self.delete("all")
        if self.winfo_width() > 1:
            self.deseneaza(self.winfo_width())

    def deseneaza(self, latime):
        raise NotImplementedError

    def scrie(self, x, y, text, marime=10, familie=NORMAL, culoare=CERNEALA, ancora="w", **optiuni):
        return self.create_text(x, y, text=text, font=(familie, marime), fill=culoare, anchor=ancora, **optiuni)

    def scurteaza(self, text, latime, marime=10, familie=NORMAL):
        """Taie textul cu «…» cand nu incape."""
        masura = tkfont.Font(self, font=(familie, marime)).measure
        if masura(text) <= latime:
            return text
        while text and masura(text + "…") > latime:
            text = text[:-1]
        return text.rstrip() + "…"

    def _colt(self, raza, culoare, fundal, dreapta, jos, inel=None, grosime=0):
        cheie = (str(self.tk), raza, culoare, fundal, dreapta, jos, inel, grosime)
        if cheie not in self._colturi:
            acopera = lambda r, distanta: min(1, max(0, r - distanta + 0.5))
            randuri = []
            for y in range(raza):
                rand = []
                for x in range(raza):
                    distanta = math.hypot(x + 0.5 if dreapta else raza - x - 0.5, y + 0.5 if jos else raza - y - 0.5)
                    plin = _amesteca(culoare, inel, acopera(raza - grosime, distanta)) if inel else culoare
                    rand.append(_amesteca(plin, fundal, acopera(raza, distanta)))
                randuri.append("{" + " ".join(rand) + "}")
            imagine = tk.PhotoImage(master=self._root(), width=raza, height=raza)
            imagine.put(" ".join(randuri))
            self._colturi[cheie] = imagine
        return self._colturi[cheie]

    def rotund(self, x0, y0, x1, y1, raza, culoare, fundal=None, inel=None):
        """Dreptunghi cu colturi netede peste `fundal`, eventual cu un contur (`inel`)."""
        x0, y0, x1, y1 = (round(v) for v in (x0, y0, x1, y1))
        r = max(0, min(round(raza * self.s), (x1 - x0) // 2, (y1 - y0) // 2))
        g = self.px(2) if inel else 0
        for margine, plin in ((0, inel), (g, culoare)) if inel else ((0, culoare),):
            self.create_rectangle(x0 + r, y0 + margine, x1 - r, y1 - margine, fill=plin, outline="", width=0)
            self.create_rectangle(x0 + margine, y0 + r, x1 - margine, y1 - r, fill=plin, outline="", width=0)
        if r:
            for dreapta in (False, True):
                for jos in (False, True):
                    self.create_image(x1 - r if dreapta else x0, y1 - r if jos else y0, anchor="nw",
                                      image=self._colt(r, culoare, fundal or self.fundal, dreapta, jos, inel, g))

    def punct(self, x, y, culoare, fundal=None, diametru=10):
        d = 2 * round(diametru * self.s / 2)
        self.rotund(x, y - d / 2, x + d, y + d / 2, diametru, culoare, fundal)

    def fundal_card(self, latime, inaltime=None):
        self.rotund(0, 0, latime, inaltime or self.winfo_height(), 12, CARD)


class Buton(Panza):
    """Se apasa cu mouse-ul, cu Space sau cu Enter."""

    def __init__(self, parinte, scara, text, comanda, latime=140, fundal=PAGINA):
        super().__init__(parinte, scara, 36, fundal, takefocus=1, cursor="hand2")
        self.configure(width=self.px(latime))
        self.text, self.comanda, self.deasupra = text, comanda, False
        for eveniment in ("<Button-1>", "<space>", "<Return>"):
            self.bind(eveniment, lambda _e: self.comanda())
        for eveniment in ("<FocusIn>", "<FocusOut>"):
            self.bind(eveniment, lambda _e: self.redeseneaza())
        self.bind("<Enter>", lambda _e: self._peste(True))
        self.bind("<Leave>", lambda _e: self._peste(False))

    def _peste(self, da):
        self.deasupra = da
        self.redeseneaza()

    def schimba(self, text):
        self.text = text
        self.redeseneaza()

    def deseneaza(self, latime):
        inaltime = self.winfo_height()
        self.rotund(0, self.px(2), latime, inaltime - self.px(2), 9, "#d5dbe2" if self.deasupra else SINA,
                    inel=FOCUS if self.focus_get() is self else None)
        self.scrie(latime / 2, inaltime / 2, self.text, 10, SEMI, ancora="center")


class Segmente(Panza):
    """O alegere din cateva. stil "pastila" pentru filtre, "tab" pentru pagini. Sageti stanga/dreapta."""

    def __init__(self, parinte, scara, optiuni, la_schimbare, stil="pastila", fundal=PAGINA, buline=None):
        """optiuni: [(valoare, text)]; buline: {valoare: culoare}."""
        super().__init__(parinte, scara, 48 if stil == "tab" else 34, fundal, takefocus=1, cursor="hand2")
        self.optiuni, self.la_schimbare, self.stil, self.buline = optiuni, la_schimbare, stil, buline or {}
        self.valoare = optiuni[0][0]
        self.marime = 11 if stil == "tab" else 10
        masura = tkfont.Font(self, font=(SEMI, self.marime)).measure
        # Locul fiecarei optiuni, dupa textul ei.
        self.locuri, x = [], self.px(3)
        for valoare, text in optiuni:
            latime = masura(text) + self.px(28) + (self.px(16) if valoare in self.buline else 0)
            self.locuri.append((x, x + latime))
            x += latime
        self.configure(width=x + self.px(3))
        self.bind("<Button-1>", self._click)
        self.bind("<Left>", lambda _e: self._muta(-1))
        self.bind("<Right>", lambda _e: self._muta(1))
        for eveniment in ("<FocusIn>", "<FocusOut>"):
            self.bind(eveniment, lambda _e: self.redeseneaza())

    def alege(self, valoare):
        if valoare != self.valoare:
            self.valoare = valoare
            self.redeseneaza()
            self.la_schimbare(valoare)

    def _click(self, e):
        for (x0, x1), (valoare, _) in zip(self.locuri, self.optiuni):
            if x0 <= e.x < x1:
                self.alege(valoare)

    def _muta(self, pas):
        valori = [v for v, _ in self.optiuni]
        self.alege(valori[(valori.index(self.valoare) + pas) % len(valori)])

    def deseneaza(self, latime):
        inaltime, m = self.winfo_height(), self.px(3)
        focus = self.focus_get() is self
        if self.stil == "pastila":
            self.rotund(0, 0, latime, inaltime, 9, SINA, inel=FOCUS if focus else None)
        for (x0, x1), (valoare, text) in zip(self.locuri, self.optiuni):
            ales = valoare == self.valoare
            if ales and self.stil == "pastila":
                self.rotund(x0, m, x1, inaltime - m, 7, CARD, SINA)
            elif ales:
                self.rotund(x0 + self.px(14), inaltime - self.px(3), x1 - self.px(14), inaltime, 1, FOCUS if focus else CERNEALA)
            x = x0 + self.px(14)
            if valoare in self.buline:
                self.punct(x, inaltime / 2, self.buline[valoare], CARD if ales else SINA, 9)
                x += self.px(16)
            self.scrie(x, inaltime / 2, text, self.marime, SEMI if ales else NORMAL, CERNEALA if ales else SECUNDAR)


class Cadru(Panza):
    """Card cu colturi netede; controalele se pun in `interior`."""

    def __init__(self, parinte, scara, margine=14):
        super().__init__(parinte, scara, 1)
        self.interior = tk.Frame(self, bg=CARD)
        m = self.px(margine)
        self.interior.place(x=m, y=m, relwidth=1, relheight=1, width=-2 * m, height=-2 * m)

    def deseneaza(self, latime):
        self.fundal_card(latime)


class Camp(Panza):
    """Camp de text in aceeasi forma cu filtrele."""

    def __init__(self, parinte, scara, variabila, latime=230):
        super().__init__(parinte, scara, 34)
        self.configure(width=self.px(latime))
        self.intrare = tk.Entry(self, textvariable=variabila, bg=CARD, fg=CERNEALA, font=(NORMAL, 10), relief="flat", bd=0,
                                highlightthickness=0, insertbackground=CERNEALA)
        self.intrare.place(x=self.px(12), y=self.px(6), relwidth=1, width=-self.px(24), height=self.px(22))
        for eveniment in ("<FocusIn>", "<FocusOut>"):
            self.intrare.bind(eveniment, lambda _e: self.redeseneaza())
        self.bind("<Button-1>", lambda _e: self.intrare.focus_set())

    def deseneaza(self, latime):
        inaltime = self.winfo_height()
        self.rotund(0, 0, latime, inaltime, 9, CARD, inel=FOCUS if self.focus_get() is self.intrare else SINA)


def cu_derulare(parinte, control):
    """Pune controlul in parinte, cu o bara de derulare care apare doar cand e nevoie."""
    bara = ttk.Scrollbar(parinte, orient="vertical", command=control.yview)

    def potriveste(sus, jos):
        bara.set(sus, jos)
        if float(sus) <= 0 and float(jos) >= 1:
            bara.place_forget()
        else:
            bara.place(relx=1, rely=0, relheight=1, anchor="ne")

    control.configure(yscrollcommand=potriveste)
    # Locul barei e pastrat mereu, ca textul sa nu se mute cand apare.
    control.place(x=0, y=0, relwidth=1, relheight=1, width=-bara.winfo_reqwidth() - 6)


def bulina(parinte, scara, culoarea):
    """Bulina unei categorii ca imagine, cu loc liber in dreapta, pentru randurile unui tabel."""
    raza, unelte = round(5 * scara), Panza(parinte, scara, 1, CARD)
    imagine = tk.PhotoImage(master=parinte, width=round(20 * scara), height=2 * raza)
    for dreapta in (False, True):
        for jos in (False, True):
            imagine.tk.call(imagine, "copy", unelte._colt(raza, culoarea, CARD, dreapta, jos), "-to", raza * dreapta, raza * jos)
    unelte.destroy()
    return imagine
