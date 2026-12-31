# ui/test_ui.py
#
# ===========================================================================
# VERIFICARE: interfata, fara chei si fara model
# ===========================================================================
#
# Rulare:  pnpm verifica:ui
#
# Construieste fereastra reala cu date mici si citeste ce arata. Rularea exportului
# este inlocuita cu un proces fals, deci niciun test nu cheama modelul.

import copy
import json
import sys
import tempfile
import time
import tkinter as tk
import unittest
from pathlib import Path

from app import Aplicatie
from desen import cate, lei, procent
from pagini import decis_de
from proces import Proces
from rezultate import CALE_REZULTATE, RezultateInvalide, incarca

CATEGORII = ["mancare", "transport"]


def luna(nume, mancare, transport):
    return {"luna": nume, "total": mancare + transport,
            "categorii": {"mancare": {"numar": 1, "total": mancare}, "transport": {"numar": 1, "total": transport}}}


DATE = {
    "generat": "2026-12-31T10:00:00.000Z", "model": "model-fals", "categorii": CATEGORII, "pasi": ["PAS 1 BUN: reguli in cod"],
    "tranzactii": [
        {"data": "2026-10-01", "descriere": "LIDL", "suma": 90.0, "categorie": "mancare", "sursa": "regula", "decisDe": 'regula "LIDL"'},
        {"data": "2026-10-02", "descriere": "BOLT RIDE", "suma": 100.0, "categorie": "transport", "sursa": "model", "decisDe": "model"},
        {"data": "2026-11-01", "descriere": "LIDL", "suma": 80.0, "categorie": "mancare", "sursa": "regula", "decisDe": 'regula "LIDL"'},
        {"data": "2026-11-02", "descriere": "BOLT RIDE", "suma": 237.5, "categorie": "transport", "sursa": "model", "decisDe": "model"},
    ],
    "raport": [luna("2026-10", 90.0, 100.0), luna("2026-11", 80.0, 237.5)],
    "recurente": [{"comerciant": "NETFLIX", "categorie": "abonamente", "luni": ["2026-10", "2026-11"], "sume": [49.0, 50.0]}],
    "neobisnuite": [{"categorie": "transport", "lunaAnterioara": "2026-10", "luna": "2026-11",
                     "totalAnterior": 100.0, "total": 237.5, "crestere": 1.375}],
    "pragCrestere": 0.5,
    "comparatie": [
        {"varianta": "MINIM", "apeluri": 4, "tokeniIntrare": 40, "tokeniIesire": 20, "cost": "n/a"},
        {"varianta": "BUN", "apeluri": 2, "tokeniIntrare": 20, "tokeniIesire": 10, "cost": "n/a"},
        {"varianta": "ECONOMISIT", "apeluri": 2, "tokeniIntrare": 20, "tokeniIesire": 10, "cost": "n/a"},
    ],
    "procentTokeni": 50.0,
    "calitate": [{"varianta": "MINIM", "corecte": 4, "total": 4, "procent": 100}, {"varianta": "BUN", "corecte": 4, "total": 4, "procent": 100}],
}


def ev(tip, **date):
    """Un rand, asa cum il scrie exporta.ts --evenimente."""
    return "@@" + json.dumps({"tip": tip, **date})


def primit(varianta, nr, tokeni, categorie="transport", ms=2000):
    return ev("primit", varianta=varianta, nr=nr, categorie=categorie, ms=ms, consum={"tokeniIntrare": tokeni, "tokeniIesire": 5})


PLAN = ev("plan", model="model-fals", minim=2, bun=1, concurenta=5, incercari=4)
RULARE = [
    ev("etapa", nume="citire"), PLAN, ev("etapa", nume="minim"),
    ev("trimis", varianta="minim", nr=0, descriere="LIDL", suma=90), ev("trimis", varianta="minim", nr=1, descriere="BOLT RIDE", suma=100),
    ev("reincercare", varianta="minim", nr=1, incercare=1, eroare="503 ocupat", pauzaMs=500),
    "  PAS 1 MINIM: rand obisnuit de consola",
    primit("minim", 0, 100, "mancare"), primit("minim", 1, 200),
    ev("etapa", nume="bun"), ev("trimis", varianta="bun", nr=0, descriere="BOLT RIDE", suma=100),
]
FINAL = [primit("bun", 0, 90), ev("etapa", nume="raport"), ev("etapa", nume="salvare")]


def comanda_falsa(randuri, dupa=""):
    cod = f"import time\nfor r in {randuri!r}: print(r, flush=True)\n{dupa}"
    return [sys.executable, "-X", "utf8", "-c", cod]


def texte(widget):
    """Tot textul desenat pe un Canvas sau scris in etichete, in widget si in copiii lui."""
    gasite = []
    if isinstance(widget, tk.Canvas):
        gasite += [widget.itemcget(i, "text") for i in widget.find_all() if widget.type(i) == "text"]
    elif isinstance(widget, tk.Label):
        gasite.append(widget.cget("text"))
    for copil in widget.winfo_children():
        gasite += texte(copil)
    return gasite


def comercianti(pagina):
    return [pagina.tabel.item(r, "text") for r in pagina.tabel.get_children()]


class TestInterfata(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.cale = Path(self.folder.name) / "rezultate.json"

    def aplicatie(self, date=DATE, comanda=None):
        if date is not None:
            self.cale.write_text(json.dumps(date), encoding="utf-8")
        p = Aplicatie(self.cale, lambda: comanda)
        self.addCleanup(p.inchide)
        p.update()
        return p

    def asteapta(self, p, conditie):
        limita = time.monotonic() + 15
        while not conditie():
            self.assertLess(time.monotonic(), limita, "a durat prea mult")
            p.update()
            time.sleep(0.01)

    # --- Rezumat ---

    def test_rezumatul_porneste_pe_ultima_luna(self):
        p = self.aplicatie()
        t = texte(p.pagini["rezumat"])
        for asteptat in ("317,50", "127,50 RON mai mult decât în octombrie (+67%)",  # total si diferenta
                         "Transport: +138% față de octombrie", "100,00 → 237,50 RON, peste pragul de 50%",
                         "80,00", "90,00", "−11%", "+138%",  # categoriile, luna aleasa si cea anterioara
                         "NETFLIX", "50,00 RON"):
            self.assertIn(asteptat, t)

    def test_prima_luna_nu_are_comparatie_nici_avertizare(self):
        p = self.aplicatie()
        rezumat = p.pagini["rezumat"]
        rezumat.alege_luna.alege("2026-10")
        p.update()
        t = texte(rezumat)
        self.assertIn("190,00", t)
        self.assertIn("Prima lună din extras, fără termen de comparație.", t)
        self.assertIn("49,00 RON", t)
        self.assertIsNone(rezumat.atentie)
        self.assertFalse([x for x in t if x.startswith(("+", "−"))])

    def test_click_pe_categorie_sau_pe_avertizare_deschide_tranzactiile_ei(self):
        p = self.aplicatie()
        rezumat, tranzactii = p.pagini["rezumat"], p.pagini["tranzactii"]
        rezumat.categorii.event_generate("<Button-1>", x=40, y=rezumat.categorii.px(60))  # primul rand: mancare
        p.update()
        self.assertEqual(p.taburi.valoare, "tranzactii")
        self.assertTrue(tranzactii.winfo_ismapped())
        self.assertEqual(comercianti(tranzactii), ["LIDL"])
        p.taburi.alege("rezumat")
        p.update()
        rezumat.atentie.event_generate("<Button-1>")
        self.assertEqual(comercianti(tranzactii), ["BOLT RIDE"])

    def test_toate_platile_recurente_se_vad_si_la_marimea_minima(self):
        date = copy.deepcopy(DATE)
        date["categorii"] = [*CATEGORII, "utilitati", "abonamente"]
        for r in date["raport"]:
            r["categorii"] |= {"utilitati": {"numar": 0, "total": 0}, "abonamente": {"numar": 0, "total": 0}}
        date["recurente"] = [{**date["recurente"][0], "comerciant": f"PLATA {i}"} for i in range(5)]
        p = self.aplicatie(date)
        p.geometry("{}x{}".format(*p.minsize()))
        p.spune("banda de mesaj ocupa si ea loc")
        p.update()
        rezumat = p.pagini["rezumat"]
        self.assertEqual(len([t for t in texte(rezumat.recurente) if t.startswith("PLATA")]), 5)
        for card in (rezumat.categorii, rezumat.recurente):
            jos = max(card.bbox(i)[3] for i in card.find_all() if card.type(i) == "text")
            self.assertLess(jos, card.winfo_height(), "text taiat jos")

    def test_extras_fara_plati_recurente_sau_fara_tranzactii(self):
        p = self.aplicatie({**DATE, "recurente": [], "neobisnuite": []})
        self.assertIn("Nicio plată recurentă în această lună.", texte(p.pagini["rezumat"]))
        gol = self.aplicatie({**DATE, "tranzactii": [], "raport": [], "recurente": [], "neobisnuite": []})
        self.assertIn("Extrasul nu are nicio tranzacție.", texte(gol.pagini["rezumat"]))

    # --- Tranzactii ---

    def test_filtrele_se_combina(self):
        t = self.aplicatie().pagini["tranzactii"]
        self.assertEqual(len(comercianti(t)), 4)
        t.sursa.alege("model")
        t.cauta.set("bolt")
        self.assertEqual(comercianti(t), ["BOLT RIDE", "BOLT RIDE"])
        self.assertEqual(t.sumar.cget("text"), "2 tranzacții, 337,50 RON")
        t.luna.alege("2026-10")
        self.assertEqual(t.sumar.cget("text"), "1 tranzacție, 100,00 RON")
        t.categorie.alege("mancare")
        self.assertEqual(t.sumar.cget("text"), "Nicio tranzacție nu se potrivește filtrelor.")

    def test_sortarea_sumelor_e_numerica(self):
        t = self.aplicatie().pagini["tranzactii"]
        sume = lambda: [t.tabel.set(r, "suma") for r in t.tabel.get_children()]
        t.sorteaza("suma")
        self.assertEqual(sume(), ["237,50", "100,00", "90,00", "80,00"])
        self.assertEqual(t.tabel.heading("suma", "text"), "Sumă (RON) ↓")
        t.sorteaza("suma")
        self.assertEqual(sume(), ["80,00", "90,00", "100,00", "237,50"])

    def test_cine_a_decis(self):
        self.assertEqual([decis_de(t) for t in DATE["tranzactii"][:2]], ["Regulă: LIDL", "Model"])

    # --- Model ---

    def test_pagina_model(self):
        p = self.aplicatie()
        p.taburi.alege("model")
        p.update()
        t = texte(p.pagini["model"])
        for asteptat in ("50,0% mai puțini tokeni", "Regulile din cod decid 2 din 4 tranzacții. Doar restul de 2 ajung la model-fals.",
                         "60", "30", "4/4", "n/a"):
            self.assertIn(asteptat, t)
        self.assertEqual(p.pagini["model"].zona.get("1.0", "end").strip(), "Bun\n1\treguli in cod")

    # --- fisier si rulare ---

    def test_fisier_lipsa_stricat_sau_incomplet(self):
        p = self.aplicatie(date=None)
        self.assertIn("Nu există încă rezultate", p.mesaj.cget("text"))
        for continut, mesaj in (("{", "Nu pot citi"), ("[]", "incomplet"), ('{"model": "x"}', "lipsesc")):
            self.cale.write_text(continut, encoding="utf-8")
            with self.assertRaisesRegex(RezultateInvalide, mesaj):
                incarca(self.cale)

    def test_prima_rulare_umple_paginile(self):
        cod = f"import pathlib; pathlib.Path({str(self.cale)!r}).write_text({json.dumps(DATE)!r})"
        p = self.aplicatie(date=None, comanda=comanda_falsa(RULARE + FINAL, cod))
        p.porneste_sau_opreste()
        self.assertEqual((p.buton.text, p.taburi.valoare), ("Oprește", "rulare"))
        self.asteapta(p, lambda: p.rulare is None)
        p.pagini["rulare"].buton_rezumat.comanda()
        p.update()
        self.assertIn("317,50", texte(p.pagini["rezumat"]))
        self.assertEqual((p.buton.text, p.mesaj.cget("text")), ("Rulează din nou", ""))

    # --- pagina Rulare ---

    def test_apelurile_apar_in_timpul_rularii(self):
        p = self.aplicatie(comanda=comanda_falsa(RULARE, "time.sleep(60)"))
        p.porneste_sau_opreste()
        self.asteapta(p, lambda: len(p.proces.apeluri) == 3)
        pagina = p.pagini["rulare"]
        self.asteapta(p, lambda: "2 din 3 apeluri" in texte(pagina.progres))
        t = texte(pagina)
        for asteptat in ("Minim  2 din 2", "Bun  0 din 1", "205", "1 din reguli, 0 din 1 de la model", "1 în așteptare, cel mult 5 deodată"):
            self.assertIn(asteptat, t)
        randuri = [(pagina.tabel.item(r, "text"), *pagina.tabel.item(r, "values")[:2]) for r in pagina.tabel.get_children()]
        self.assertEqual(randuri, [("BOLT RIDE", "Bun", "așteaptă…"), ("BOLT RIDE", "Minim", "Transport (din 2 încercări)"), ("LIDL", "Minim", "Mâncare")])
        self.assertEqual(p.detalii.cget("text"), "Rulează: 2 din 3")

        latimi = sum(pagina.tabel.column(c, "width") for c in ("#0", *pagina.tabel["columns"]))
        self.assertLessEqual(latimi, pagina.tabel.winfo_width(), "o coloana iese din tabel")

        p.taburi.alege("rezumat")  # se poate naviga in timpul rularii
        p.update()
        self.assertIn("317,50", texte(p.pagini["rezumat"]))
        p.porneste_sau_opreste()
        self.asteapta(p, lambda: p.rulare is None)
        self.assertEqual(pagina.tabel.item("bun-0", "values")[1], "întrerupt")

    def test_rulare_esuata_pastreaza_rezultatele_si_spune_de_ce(self):
        randuri = [*RULARE, ev("esuat", varianta="bun", nr=0, eroare="401 cheie gresita"), "Error: 401 cheie gresita"]
        p = self.aplicatie(comanda=comanda_falsa(randuri, "raise SystemExit(1)"))
        p.porneste_sau_opreste()
        self.asteapta(p, lambda: p.rulare is None)
        p.update()
        self.assertIn("Rularea a eșuat: Error: 401 cheie gresita", p.mesaj.cget("text"))
        self.assertIn("Rezultatele de dinainte au rămas neschimbate.", texte(p.pagini["rulare"].progres))
        self.assertEqual(p.pagini["rulare"].tabel.item("bun-0", "values")[1], "eșuat: 401 cheie gresita")
        self.assertEqual(p.date["procentTokeni"], 50.0)
        p.porneste_sau_opreste()  # o rulare noua porneste cu pagina goala
        self.assertEqual(p.pagini["rulare"].tabel.get_children(), ())

    def test_starea_procesului(self):
        acum = [0.0]
        p = Proces(ceas=lambda: acum[0])
        p.porneste()
        p.primeste(ev("etapa", nume="citire"))
        p.primeste(ev("plan", model="m", minim=20, bun=10, concurenta=5, incercari=4))
        acum[0] = 1
        p.primeste(ev("etapa", nume="minim"))
        for nr in range(10):
            p.primeste(ev("trimis", varianta="minim", nr=nr, descriere="X", suma=1))
            acum[0] += 2
            if nr == 5:
                self.assertIsNone(p.secunde_ramase())  # prea putine raspunsuri pentru o estimare
            p.primeste(primit("minim", nr, 100 * (nr + 1), ms=2000))
        self.assertEqual((p.primite(), p.total(), p.tokeni(), p.secunde_pe_apel()), (10, 30, 1005, 2))
        self.assertEqual(p.secunde_ramase(), 40)  # 20 de apeluri ramase, 2 s fiecare
        self.assertEqual(p.etape["citire"], [0, 1])
        self.assertIsNone(p.primeste("@@{stricat"))
        self.assertIsNone(p.primeste("rand obisnuit"))
        p.incheie("gata")
        acum[0] = 99
        self.assertEqual((p.secunde(), p.secunde_ramase()), (21, None))

    def test_opreste_inchide_procesul(self):
        p = self.aplicatie(comanda=[sys.executable, "-c", "import time; time.sleep(60)"])
        p.porneste_sau_opreste()
        proces = p.rulare.proces
        p.porneste_sau_opreste()
        self.asteapta(p, lambda: p.rulare is None)
        self.assertIsNotNone(proces.poll())
        p.update()
        self.assertTrue(any(t.startswith("Oprită după") for t in texte(p.pagini["rulare"].progres)))

    # --- texte ---

    def test_numere_scrise_romaneste(self):
        self.assertEqual([lei(4030.06), lei(1234567.5), procent(1.734, semn=True), procent(-0.148, semn=True), procent(0, semn=True)],
                         ["4.030,06", "1.234.567,50", "+173%", "−15%", "0%"])
        self.assertEqual([cate(n, "apel", "apeluri") for n in (0, 1, 19, 20, 101, 120)],
                         ["0 apeluri", "1 apel", "19 apeluri", "20 de apeluri", "101 apeluri", "120 de apeluri"])

    @unittest.skipUnless(CALE_REZULTATE.exists(), "ruleaza intai `pnpm exporta`")
    def test_fisierul_real_se_deschide(self):
        p = Aplicatie()
        self.addCleanup(p.inchide)
        for pagina in ("rezumat", "tranzactii", "model"):
            p.taburi.alege(pagina)
            p.update()
        self.assertEqual(len(comercianti(p.pagini["tranzactii"])), len(p.date["tranzactii"]))


if __name__ == "__main__":
    unittest.main()
