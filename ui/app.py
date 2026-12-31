# ui/app.py
#
# ===========================================================================
# INTERFATA: o singura fereastra, cu patru pagini
# ===========================================================================
#
# Rulare:  pnpm ui      (sau: python ui/app.py)
#
# CE FACE
#   Citeste date/rezultate.json, scris de `pnpm exporta`, si il arata in paginile
#   Rezumat, Tranzactii si Model (pagini.py); pagina Rulare (rulare.py) arata
#   exportul in timp ce lucreaza.
#   La pornire nu cheama modelul. Doar «Ruleaza din nou» porneste exportul real.
#   Merge cu Python simplu (tkinter), fara pip install.
#
# CE TREBUIE SA VEZI
#   Rezumat: totalul lunii, scris mare, si avertizarea pentru transport (+173%).
#   Click pe o categorie: se deschid tranzactiile ei din luna aleasa.
#   «Ruleaza din nou»: se deschide pagina Rulare, iar apelurile apar unul cate unul.

import ctypes
import queue
import sys
import tkinter as tk
from datetime import datetime
from tkinter import ttk

from desen import ATENTIE_FUNDAL, CARD, CERNEALA, LINIE, NORMAL, PAGINA, PESTE, SECUNDAR, SEMI, SINA, Buton, Segmente
from pagini import Model, Rezumat, Tranzactii
from proces import PREFIX, Proces
from rezultate import CALE_REZULTATE, RezultateInvalide, Rulare as ProcesExport, comanda_export, incarca
from rulare import Rulare

LATIME_CONTINUT = 1160  # pe ecrane late, continutul ramane centrat, nu se intinde
PAGINI = [("rezumat", "Rezumat", Rezumat), ("tranzactii", "Tranzacții", Tranzactii), ("model", "Model", Model),
          ("rulare", "Rulare", Rulare)]
PAUZA_MS = 150  # cat de des se improspateaza pagina Rulare


class Aplicatie(tk.Tk):
    def __init__(self, cale=CALE_REZULTATE, comanda=comanda_export):
        super().__init__()
        self.cale, self.comanda = cale, comanda
        self.s = self.winfo_fpixels("1i") / 96
        self.date = None
        self.rulare = None
        self.proces = Proces()
        self.title("Extras de cont")
        self.configure(bg=PAGINA)
        self.geometry(f"{self.px(1160)}x{self.px(700)}")
        self.minsize(self.px(960), self.px(620))
        self.protocol("WM_DELETE_WINDOW", self.inchide)
        self._stiluri()
        self._construieste()
        self.incarca()

    def px(self, n):
        return round(n * self.s)

    def _stiluri(self):
        stil = ttk.Style(self)
        stil.theme_use("clam")  # singura tema fara chenare impuse de Windows
        stil.layout("Treeview", [("Treeview.treearea", {"sticky": "nswe"})])
        stil.layout("Treeview.Item", [("Treeitem.padding", {"sticky": "nswe", "children": [
            ("Treeitem.image", {"side": "left", "sticky": ""}), ("Treeitem.text", {"side": "left", "sticky": ""})]})])
        stil.configure("Treeview.Item", padding=(self.px(8), 0))
        stil.configure("Treeview", background=CARD, fieldbackground=CARD, foreground=CERNEALA, borderwidth=0,
                       rowheight=self.px(34), font=(NORMAL, 10))
        stil.map("Treeview", background=[("selected", PAGINA)], foreground=[("selected", CERNEALA)])
        stil.configure("Treeview.Heading", background=CARD, foreground=SECUNDAR, relief="flat", borderwidth=0,
                       font=(NORMAL, 9), padding=(self.px(4), self.px(6)))
        stil.map("Treeview.Heading", background=[("active", PESTE)], relief=[("active", "flat")])
        stil.layout("Vertical.TScrollbar", [("Vertical.Scrollbar.trough", {"sticky": "ns", "children": [
            ("Vertical.Scrollbar.thumb", {"expand": "1", "sticky": "nswe"})]})])
        stil.configure("Vertical.TScrollbar", background=SINA, troughcolor=CARD, bordercolor=CARD, lightcolor=SINA,
                       darkcolor=SINA, borderwidth=0, width=self.px(8), arrowsize=self.px(8), gripcount=0)
        stil.map("Vertical.TScrollbar", background=[("disabled", CARD), ("active", "#b9c2cc")])

    def _construieste(self):
        px = self.px
        banda = tk.Frame(self, bg=CARD)
        banda.pack(fill="x")
        tk.Frame(self, bg=LINIE, height=1).pack(fill="x")
        antet = tk.Frame(banda, bg=CARD)
        antet.pack(fill="x", pady=(px(8), 0))
        tk.Label(antet, text="Extras de cont", bg=CARD, fg=CERNEALA, font=(SEMI, 14)).pack(side="left", padx=(0, px(20)))
        self.taburi = Segmente(antet, self.s, [(cheie, titlu) for cheie, titlu, _ in PAGINI], self._arata_pagina, "tab", CARD)
        self.taburi.pack(side="left")
        self.buton = Buton(antet, self.s, "Rulează din nou", self.porneste_sau_opreste, fundal=CARD)
        self.buton.pack(side="right")
        self.detalii = tk.Label(antet, bg=CARD, fg=SECUNDAR, font=(NORMAL, 9))
        self.detalii.pack(side="right", padx=px(12))

        self.mesaj = tk.Label(self, bg=ATENTIE_FUNDAL, fg=CERNEALA, font=(NORMAL, 10), anchor="w", justify="left", pady=px(8))
        self.corp = tk.Frame(self, bg=PAGINA)
        self.corp.pack(fill="both", expand=True, pady=px(20))
        self.pagini = {cheie: clasa(self.corp, self) for cheie, _, clasa in PAGINI}

        def centreaza(_e=None):
            margine = max(px(28), (self.winfo_width() - px(LATIME_CONTINUT)) // 2)
            antet.pack_configure(padx=margine)
            self.corp.pack_configure(padx=margine)
            self.mesaj.configure(padx=margine, wraplength=max(px(200), self.winfo_width() - 2 * margine))

        self.bind("<Configure>", lambda e: centreaza() if e.widget is self else None)
        self.bind("<Control-f>", lambda _e: self._cauta())

    # --- pagini si date ---

    def _arata_pagina(self, cheie):
        for pagina in self.pagini.values():
            pagina.pack_forget()
        if self.date is not None or cheie == "rulare":  # fara rezultate, doar Rulare are ce arata
            self.pagini[cheie].pack(fill="both", expand=True)

    def arata_tranzactii(self, luna, categorie):
        self.pagini["tranzactii"].alege(luna, categorie)
        self.taburi.alege("tranzactii")

    def _cauta(self):
        if self.date is not None:
            self.taburi.alege("tranzactii")
            self.pagini["tranzactii"].camp.intrare.focus_set()

    def spune(self, text):
        """Banda de sub antet: doar cand e ceva de spus."""
        self.mesaj.configure(text=text)
        if text:
            self.mesaj.pack(fill="x", before=self.corp)
        else:
            self.mesaj.pack_forget()

    def incarca(self):
        """Reciteste fisierul si reumple paginile. Daca nu se poate, raman datele vechi."""
        try:
            self.date = incarca(self.cale)
        except RezultateInvalide as e:
            self.spune(str(e))
            return
        self.spune("")
        self._arata_detalii()
        for cheie in ("rezumat", "tranzactii", "model"):
            self.pagini[cheie].arata(self.date)
        self._arata_pagina(self.taburi.valoare)

    def _arata_detalii(self):
        """Textul mic din antet: progresul, cat timp ruleaza; altfel, de cand sunt datele."""
        text = ""
        if self.rulare is not None:
            text = f"Rulează: {self.proces.primite()} din {self.proces.total() or '…'}"
        elif self.date is not None:
            text = f"Date sintetice, rulate {datetime.fromisoformat(self.date['generat']).astimezone():%d.%m.%Y, %H:%M}"
        if text != self.detalii.cget("text"):
            self.detalii.configure(text=text)

    # --- rulare ---

    def porneste_sau_opreste(self):
        if self.rulare is not None:
            self.rulare.opreste()
            return
        try:
            self.rulare = ProcesExport(self.comanda())
        except (RezultateInvalide, OSError) as e:
            self.spune(str(e))
            return
        self.spune("")
        self.iesire = []
        self.proces = Proces()
        self.proces.porneste()
        self.buton.schimba("Oprește")
        self.pagini["rulare"].arata_proces(self.proces)
        self.taburi.alege("rulare")
        self._verifica_rularea()

    def _verifica_rularea(self):
        pagina = self.pagini["rulare"]
        while True:
            try:
                tip, valoare = self.rulare.coada.get_nowait()
            except queue.Empty:
                break
            if tip == "gata":
                self._rulare_gata(valoare)
                return
            cheie = self.proces.primeste(valoare)
            if cheie is not None:
                pagina.actualizeaza_apel(cheie)
            elif not valoare.startswith(PREFIX):
                self.iesire.append(valoare)
        pagina.improspateaza()
        self._arata_detalii()
        self.urmatoarea = self.after(PAUZA_MS, self._verifica_rularea)

    def _rulare_gata(self, cod):
        oprita, self.rulare = self.rulare.oprita, None
        self.buton.schimba("Rulează din nou")
        if oprita:
            self.proces.incheie("oprit")
            if self.taburi.valoare != "rulare":  # pagina Rulare o spune deja
                self.spune("Rulare oprită. Rezultatele de dinainte au rămas neschimbate.")
        elif cod == 0:
            self.proces.incheie("gata")
            self.incarca()
        else:
            eroare = next((r.strip() for r in self.iesire if "Error" in r or "eroare" in r.lower()), "")
            eroare = eroare or next((r.strip() for r in reversed(self.iesire) if r.strip()), f"cod {cod}")
            self.proces.incheie("esuat")
            self.spune(f"Rularea a eșuat: {eroare}")
        self.pagini["rulare"].incheie()
        self._arata_detalii()

    def inchide(self):
        if self.rulare is not None:
            self.rulare.opreste()
            self.after_cancel(self.urmatoarea)
        self.destroy()


def main():
    if sys.platform == "win32":
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)  # text clar pe ecrane scalate (125%, 150%)
        except OSError:
            pass
    Aplicatie().mainloop()


if __name__ == "__main__":
    main()
