// src/verificare/test-extras.ts
//
// ===========================================================================
// VERIFICARE: categorisirea extrasului de cont. Fara chei, cu un model fals.
// ===========================================================================
//
// Rulare:  pnpm verifica
//
// Comenzile minim / bun / avansat cer un model real. Aici verificam tot restul:
// CSV-ul, generatorul, regulile, MECANISMUL clasificarii (batch, includeRaw,
// tokeni, cost), raportul si detectia. Modelul fals alege categoria dupa
// cuvinte cheie din descriere, deci calitatea unui model real NU se verifica aici.

import { readFileSync } from "node:fs";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessageChunk, type BaseMessage } from "@langchain/core/messages";
import type { ChatResult } from "@langchain/core/outputs";
import { calculeazaEconomie, CONSUM_ZERO, type Consum } from "../lib/consum.js";
import { CALE_CSV, laCsv, parseazaCsv } from "../extras/csv.js";
import { categoriiCorecte, genereazaTranzactii } from "../extras/generator.js";
import { gasesteRegula, regulaComerciant } from "../extras/reguli.js";
import { categoriseazaBun, categoriseazaMinim, clasificaCuModel, MAX_INCERCARI } from "../extras/clasificare.js";
import { evalueaza } from "../extras/evaluare.js";
import { decisDe, raportLunar, type RaportLuna } from "../extras/raport.js";
import { detecteazaNeobisnuite, detecteazaRecurente } from "../extras/detectie.js";
import { CATEGORII, type Categorie, type TranzactieClasificata } from "../extras/schema.js";

let trecute = 0;
let picate = 0;
function verifica(nume: string, conditie: boolean, detaliu?: unknown) {
  if (conditie) {
    trecute++;
    console.log(`  ok    ${nume}`);
  } else {
    picate++;
    console.log(`  PICAT ${nume}${detaliu !== undefined ? `   (${JSON.stringify(detaliu)})` : ""}`);
  }
}

function arunca(f: () => unknown, fragment: string): boolean {
  try {
    f();
    return false;
  } catch (e) {
    return String((e as Error).message).includes(fragment);
  }
}

const aproape = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// Categoria aleasa de modelul fals, dupa cuvinte cheie din descriere.
const CUVINTE: [string, Categorie][] = [
  ["MEGA", "mancare"], ["LIDL", "mancare"], ["KAUFLAND", "mancare"], ["BRUTARIA", "mancare"],
  ["FOOD", "mancare"], ["PIATA", "mancare"], ["BISTRO", "mancare"],
  ["OMV", "transport"], ["METROREX", "transport"], ["RIDE", "transport"], ["PARCARE", "transport"],
  ["CFR", "transport"], ["ROVINIETA", "transport"], ["TAXI", "transport"],
  ["ENEL", "utilitati"], ["ENGIE", "utilitati"], ["APA NOVA", "utilitati"], ["ASOCIATIA", "utilitati"], ["RCS", "utilitati"],
  ["NETFLIX", "abonamente"], ["SPOTIFY", "abonamente"], ["FITNESS", "abonamente"], ["ICLOUD", "abonamente"],
];
const dupaCuvinte = (text: string): string => CUVINTE.find(([c]) => text.includes(c))?.[1] ?? "mancare";

/** Model fals, ca in Lab 14: raspunde cu un tool call "clasificare" si un usage_metadata fix. */
class ModelFals extends BaseChatModel {
  apeluri = 0;
  constructor(private alege: (text: string) => string = dupaCuvinte) {
    super({});
  }
  _llmType() {
    return "fals-clasificare";
  }
  bindTools() {
    return this;
  }
  async _generate(mesaje: BaseMessage[]): Promise<ChatResult> {
    this.apeluri++;
    const text = mesaje.find((m) => m.getType() === "human")?.text ?? "";
    // AIMessageChunk, nu AIMessage: implementarea de baza a lui withStructuredOutput accepta doar chunk-uri.
    const mesaj = new AIMessageChunk({
      content: "",
      tool_calls: [{ name: "clasificare", args: { categorie: this.alege(text) }, id: crypto.randomUUID(), type: "tool_call" }],
      id: crypto.randomUUID(),
      usage_metadata: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
      response_metadata: { model_name: "claude-haiku-4-5-20251001" },
    });
    return { generations: [{ text: "", message: mesaj }] };
  }
}

const NUME_IMPLICIT = "claude-haiku-4-5";
const COST_APEL = 0.000035; // 10 tokeni in x $1/M + 5 tokeni out x $5/M (claude-haiku-4-5)

const T = (data: string, descriere: string, suma: number, categorie: Categorie): TranzactieClasificata => ({
  data, descriere, suma, categorie, sursa: "regula",
});

const luna = (nume: string, totaluri: Partial<Record<Categorie, number>>): RaportLuna => {
  const categorii = {} as RaportLuna["categorii"];
  for (const c of CATEGORII) categorii[c] = { numar: totaluri[c] ? 1 : 0, total: totaluri[c] ?? 0 };
  return { luna: nume, categorii, total: Object.values(totaluri).reduce((s, x) => s + (x ?? 0), 0) };
};

async function main() {
  const tranzactii = genereazaTranzactii();

  console.log("\nA. CSV");
  {
    const crlf = "data,descriere,suma\r\n2026-10-01,LIDL,10.50\r\n2026-10-02,PIATA OBOR,20\r\n";
    const r = parseazaCsv(crlf);
    verifica("citeste CSV cu CRLF", r.length === 2 && r[1].descriere === "PIATA OBOR" && r[0].suma === 10.5, r);
    verifica("virgula intr-un camp: eroare cu numarul liniei", arunca(() => parseazaCsv("data,descriere,suma\n2026-10-01,LIDL, SRL,10"), "linia 2"));
    verifica("suma nenumerica: eroare", arunca(() => parseazaCsv("data,descriere,suma\n2026-10-01,LIDL,abc"), "suma invalida"));
    verifica("suma <= 0: eroare", arunca(() => parseazaCsv("data,descriere,suma\n2026-10-01,LIDL,0"), "suma invalida"));
    verifica("antet gresit: eroare", arunca(() => parseazaCsv("data;descriere;suma\n"), "Antet invalid"));
    verifica("scriere apoi citire: aceleasi randuri", JSON.stringify(parseazaCsv(laCsv(tranzactii))) === JSON.stringify(tranzactii));
  }

  console.log("\nB. Generator");
  {
    verifica("aceeasi samanta: acelasi CSV", laCsv(genereazaTranzactii()) === laCsv(genereazaTranzactii(42)));
    verifica("exact 70 de tranzactii", tranzactii.length === 70, tranzactii.length);
    const luni = [...new Set(tranzactii.map((t) => t.data.slice(0, 7)))];
    verifica("exact 2 luni", JSON.stringify(luni) === '["2026-10","2026-11"]', luni);
    let dinFisier: unknown = null;
    try {
      dinFisier = parseazaCsv(readFileSync(CALE_CSV, "utf8"));
    } catch (e) {
      dinFisier = String(e);
    }
    verifica(`${CALE_CSV} este identic cu generatorul (ruleaza pnpm genereaza)`, JSON.stringify(dinFisier) === JSON.stringify(tranzactii));
  }

  console.log("\nC. Reguli");
  {
    verifica("mega image (litere mici) -> mancare", regulaComerciant("mega image bucuresti") === "mancare");
    verifica("BOLT FOOD -> null (decide modelul)", regulaComerciant("BOLT FOOD COMANDA") === null);
    verifica("gasesteRegula intoarce si cheia (pentru jurnal)",
      gasesteRegula("OMV PETROM STATIA")?.cheie === "OMV PETROM" && gasesteRegula("BOLT RIDE CURSA") === null);
    const prinse = tranzactii.filter((t) => regulaComerciant(t.descriere) !== null).length;
    verifica("36 de tranzactii prinse de reguli, 34 raman pentru model", prinse === 36 && tranzactii.length - prinse === 34, prinse);
  }

  console.log("\nD. Clasificare (model fals)");
  {
    const mMinim = new ModelFals();
    const minim = await categoriseazaMinim(mMinim, tranzactii, NUME_IMPLICIT);
    verifica("Minim: 70 de apeluri, toate cu sursa model",
      mMinim.apeluri === 70 && minim.consum.apeluri === 70 && minim.clasificate.every((t) => t.sursa === "model"), mMinim.apeluri);

    const mBun = new ModelFals();
    const pasi: string[] = [];
    const bun = await categoriseazaBun(mBun, tranzactii, NUME_IMPLICIT, (p) => pasi.push(p));
    const reguli = bun.clasificate.filter((t) => t.sursa === "regula").length;
    verifica("Bun: 34 de apeluri, 36 din reguli / 34 din model", mBun.apeluri === 34 && bun.consum.apeluri === 34 && reguli === 36, { apeluri: mBun.apeluri, reguli });
    verifica("jurnal Bun: pasii reguli -> model -> validare, cu cifrele corecte",
      pasi.length === 3 && pasi[0].includes("36 tranzactii prinse") && pasi[0].includes("34 ambigue") &&
        pasi[1].includes(".batch cu 34") && pasi[2].includes("34 raspunsuri validate"), pasi);
    verifica("jurnal tranzactii: DECIS DE arata cheia regulii sau model",
      decisDe(bun.clasificate.find((t) => t.descriere === "NETFLIX.COM")!) === 'regula "NETFLIX"' &&
        decisDe(bun.clasificate.find((t) => t.descriere.startsWith("BOLT"))!) === "model");
    verifica("Bun pastreaza ordinea initiala",
      bun.clasificate.every((t, i) => t.descriere === tranzactii[i].descriere && t.data === tranzactii[i].data));

    const c = bun.consum;
    verifica("tokeni din usage_metadata: 10 in + 5 out pe apel", c.tokeniIntrare === 340 && c.tokeniIesire === 170, c);
    verifica("cost din model_name brut (claude-haiku-4-5-20251001) = apeluri x 0.000035",
      aproape(c.cost, 34 * COST_APEL) && aproape(minim.consum.cost, 70 * COST_APEL), c.cost);

    const mGol = new ModelFals();
    const gol = await clasificaCuModel(mGol, [], NUME_IMPLICIT);
    verifica("lista goala: 0 apeluri, consum zero", mGol.apeluri === 0 && JSON.stringify(gol.consum) === JSON.stringify(CONSUM_ZERO));

    let eroare = "";
    try {
      await clasificaCuModel(new ModelFals(() => "altele"), tranzactii.slice(0, 2), NUME_IMPLICIT);
    } catch (e) {
      eroare = String((e as Error).message);
    }
    verifica("categorie invalida de la model: eroare", eroare.includes("Modelul nu a intors o categorie valida"), eroare);

    const e = calculeazaEconomie(minim.consum, bun.consum);
    verifica("economie: 36 apeluri, 540 tokeni (51.4%), cost 36 x 0.000035 (51.4%)",
      e.apeluri === 36 && e.tokeni === 540 && aproape(e.cost, 36 * COST_APEL) &&
      aproape(e.procentTokeni, (36 / 70) * 100) && aproape(e.procent, (36 / 70) * 100), e);
    const faraPret: Consum = { apeluri: 2, tokeniIntrare: 20, tokeniIesire: 10, cost: 0 };
    const e0 = calculeazaEconomie(faraPret, { ...faraPret, apeluri: 1, tokeniIntrare: 10, tokeniIesire: 5 });
    verifica("economie fara pret (cost 0): procent cost 0, procent tokeni 50", e0.procent === 0 && aproape(e0.procentTokeni, 50), e0);
  }

  console.log("\nE. Raport");
  {
    const r = raportLunar([
      T("2026-11-02", "LIDL", 10.111, "mancare"),
      T("2026-10-01", "LIDL", 10, "mancare"),
      T("2026-10-05", "PIATA", 5.5, "mancare"),
      T("2026-10-07", "OMV", 100, "transport"),
      T("2026-11-03", "NETFLIX", 49.99, "abonamente"),
    ]);
    verifica("luni sortate", r.map((x) => x.luna).join(",") === "2026-10,2026-11", r.map((x) => x.luna));
    verifica("totaluri corecte pe categorie si pe luna",
      r[0].categorii.mancare.numar === 2 && r[0].categorii.mancare.total === 15.5 && r[0].categorii.transport.total === 100 && r[0].total === 115.5, r[0]);
    verifica("toate cele 4 categorii apar, cu 0 unde lipsesc",
      CATEGORII.every((c) => c in r[1].categorii) && r[1].categorii.utilitati.numar === 0 && r[1].categorii.utilitati.total === 0);
    verifica("sume rotunjite la 2 zecimale", r[1].categorii.mancare.total === 10.11 && r[1].total === 60.1, r[1]);
  }

  console.log("\nF. Detectie");
  {
    const cheie = (rec: { comerciant: string }[]) => rec.map((x) => x.comerciant);
    verifica("recurenta in toleranta de 10%: detectata",
      cheie(detecteazaRecurente([T("2026-10-05", "X", 100, "abonamente"), T("2026-11-05", "X", 108, "abonamente")])).join() === "X");
    verifica("diferenta de 15%: nu e recurenta",
      detecteazaRecurente([T("2026-10-05", "X", 100, "abonamente"), T("2026-11-05", "X", 115, "abonamente")]).length === 0);
    verifica("de doua ori in aceeasi luna: nu e recurenta",
      detecteazaRecurente([T("2026-10-05", "X", 100, "abonamente"), T("2026-10-20", "X", 100, "abonamente"), T("2026-11-05", "X", 100, "abonamente")]).length === 0);
    verifica("o singura luna: nu e recurenta", detecteazaRecurente([T("2026-10-05", "X", 100, "abonamente")]).length === 0);

    const neob = (a: number, b: number) => detecteazaNeobisnuite([luna("2026-10", { transport: a }), luna("2026-11", { transport: b })]);
    verifica("100 -> 160: neobisnuita (+60%)", neob(100, 160).length === 1 && aproape(neob(100, 160)[0].crestere, 0.6));
    verifica("100 -> 150, 0 -> 50 si scaderea: nu se semnaleaza",
      neob(100, 150).length === 0 && neob(0, 50).length === 0 && neob(200, 100).length === 0);

    const { clasificate } = await categoriseazaBun(new ModelFals(), tranzactii, NUME_IMPLICIT);
    const recurente = cheie(detecteazaRecurente(clasificate));
    const asteptate = ["ICLOUD STORAGE", "NETFLIX.COM", "RCS RDS INTERNET SI TV", "SALA FITNESS 18GYM", "SPOTIFY AB"];
    verifica("cap-coada: cele 5 plati recurente asteptate", JSON.stringify(recurente) === JSON.stringify(asteptate), recurente);
    const neobisnuite = detecteazaNeobisnuite(raportLunar(clasificate));
    verifica("cap-coada: doar transport e neobisnuit",
      neobisnuite.length === 1 && neobisnuite[0].categorie === "transport",
      neobisnuite.map((n) => `${n.categorie} +${(n.crestere * 100).toFixed(0)}%`));
  }

  console.log("\nG. Evaluare (% corect) si reincercari");
  {
    verifica("fiecare tranzactie generata are categoria corecta (eticheta)",
      tranzactii.every((t) => categoriiCorecte(t.descriere).length > 0));
    verifica("RCS RDS accepta utilitati sau abonamente; BOLT FOOD doar mancare",
      JSON.stringify(categoriiCorecte("RCS RDS INTERNET SI TV")) === '["utilitati","abonamente"]' &&
        JSON.stringify(categoriiCorecte("BOLT FOOD COMANDA")) === '["mancare"]');

    const bun = await categoriseazaBun(new ModelFals(), tranzactii, NUME_IMPLICIT);
    const ok = evalueaza(bun.clasificate);
    verifica("model fals cu cuvinte cheie corecte: 70/70 (100%)", ok.corecte === 70 && ok.total === 70 && ok.procent === 100, ok.corecte);

    const stricat = bun.clasificate.map((t) => (t.descriere === "BOLT RIDE CURSA" ? { ...t, categorie: "mancare" as const } : t));
    const e = evalueaza(stricat);
    verifica("cele 4 BOLT RIDE (2 pe luna) puse la mancare: 66/70, toate 4 apar ca gresite",
      e.corecte === 66 && e.gresite.length === 4 && e.gresite.every((g) => g.corecte[0] === "transport"), e.corecte);
    verifica("tranzactie fara eticheta nu se numara",
      evalueaza([T("2026-10-01", "ALT COMERCIANT", 10, "mancare")]).total === 0);

    // Model care pica primele N apeluri (ex. timeout), apoi raspunde normal.
    class ModelInstabil extends ModelFals {
      constructor(public erori: number) {
        super();
      }
      async _generate(mesaje: BaseMessage[]): Promise<ChatResult> {
        if (this.erori-- > 0) throw new Error("timeout simulat");
        return super._generate(mesaje);
      }
    }
    const doua = tranzactii.slice(0, 2);
    const instabil = new ModelInstabil(1);
    const r = await clasificaCuModel(instabil, doua, NUME_IMPLICIT);
    verifica(`withRetry: o eroare trecatoare se reincearca, batch-ul reuseste`, r.categorii.length === 2 && instabil.apeluri === 2);

    let mesaj = "";
    try {
      await clasificaCuModel(new ModelInstabil(99), doua.slice(0, 1), NUME_IMPLICIT);
    } catch (err) {
      mesaj = (err as Error).message;
    }
    verifica(`withRetry: dupa ${MAX_INCERCARI} incercari esuate, eroarea ajunge la noi`, mesaj.includes("timeout simulat"), mesaj);
  }

  console.log(`\n${trecute} trecute, ${picate} picate`);
  if (picate > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
