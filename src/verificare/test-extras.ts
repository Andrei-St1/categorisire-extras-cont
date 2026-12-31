// src/verificare/test-extras.ts
//
// ===========================================================================
// VERIFICARE: categorisirea extrasului de cont. Fara chei, cu un model fals.
// ===========================================================================
//
// Rulare:  pnpm verifica
//
// Comenzile minim / bun / avansat cer un model real. Aici verificam tot restul:
// CSV-ul, generatorul, regulile, MECANISMUL clasificarii (batch,
// tokeni, cost, reincercari), raportul si detectia. Modelul fals (model-fals.ts)
// alege dupa cuvinte cheie, deci calitatea unui model real NU se verifica aici.

import { readFileSync } from "node:fs";
import { calculeazaEconomie, CONSUM_ZERO, numeModelCurat, type Consum } from "../lib/consum.js";
import { estePermanenta } from "../lib/retry.js";
import { CALE_CSV, laCsv, parseazaCsv } from "../extras/csv.js";
import { categoriiCorecte, genereazaTranzactii } from "../extras/generator.js";
import { gasesteRegula, regulaComerciant } from "../extras/reguli.js";
import { categoriseazaBun, categoriseazaMinim, clasificaCuModel, MAX_INCERCARI, type EvenimentApel } from "../extras/clasificare.js";
import { evalueaza } from "../extras/evaluare.js";
import { construiesteRezultate } from "../extras/export.js";
import { decisDe, raportLunar, type RaportLuna } from "../extras/raport.js";
import { detecteazaNeobisnuite, detecteazaRecurente } from "../extras/detectie.js";
import { CATEGORII, type Categorie, type TranzactieClasificata } from "../extras/schema.js";
import { dupaCuvinte, ModelFals, ModelInstabil } from "./model-fals.js";
import { cuServerFals } from "./server-fals.js";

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

const NUME_IMPLICIT = "claude-haiku-4-5";
const PAUZA_TEST_MS = 1; // reincercarile din teste nu asteapta secunde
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
      await clasificaCuModel(new ModelFals(() => "altele"), tranzactii.slice(0, 2), NUME_IMPLICIT, undefined, PAUZA_TEST_MS);
    } catch (e) {
      eroare = String((e as Error).message);
    }
    verifica("categorie invalida la fiecare incercare: eroare cu numele tranzactiei",
      eroare.includes("Modelul nu a intors o categorie valida") && tranzactii.slice(0, 2).some((t) => eroare.includes(t.descriere)), eroare);
    verifica("numeModelCurat scoate data de la coada (Anthropic si OpenAI)",
      numeModelCurat("claude-haiku-4-5-20251001") === "claude-haiku-4-5" && numeModelCurat("gpt-4o-mini-2024-07-18") === "gpt-4o-mini");

    const e = calculeazaEconomie(minim.consum, bun.consum);
    verifica("economie: 36 apeluri, 540 tokeni (51.4%), cost 36 x 0.000035 (51.4%)",
      e.apeluri === 36 && e.tokeni === 540 && aproape(e.cost, 36 * COST_APEL) &&
      aproape(e.procentTokeni, (36 / 70) * 100) && aproape(e.procent, (36 / 70) * 100), e);
    const faraPret: Consum = { apeluri: 2, esuate: 0, tokeniIntrare: 20, tokeniIesire: 10, cost: 0 };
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

  console.log("\nG. Evaluare (% corect)");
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
  }

  console.log("\nH. Reincercari (cuRetry)");
  {
    const doua = tranzactii.slice(0, 2);
    const pasi: string[] = [];
    const instabil = new ModelInstabil(1);
    const r = await clasificaCuModel(instabil, doua, NUME_IMPLICIT, (p) => pasi.push(p), PAUZA_TEST_MS);
    verifica("o eroare trecatoare se reincearca, batch-ul reuseste", r.categorii.length === 2 && instabil.apeluri === 2, instabil.apeluri);
    verifica("cererea esuata se numara separat si apare in jurnal",
      r.consum.apeluri === 2 && r.consum.esuate === 1 && pasi.some((p) => p.startsWith("reincercare:") && p.includes("timeout simulat")), { consum: r.consum, pasi });

    let mesaj = "";
    try {
      await clasificaCuModel(new ModelInstabil(99), doua.slice(0, 1), NUME_IMPLICIT, undefined, PAUZA_TEST_MS);
    } catch (err) {
      mesaj = (err as Error).message;
    }
    verifica(`dupa ${MAX_INCERCARI} incercari esuate, eroarea ajunge la noi`, mesaj.includes("timeout simulat"), mesaj);

    let n = 0;
    const gresitApoiBun = new ModelFals((text) => (n++ === 0 ? "altele" : dupaCuvinte(text)));
    const g = await clasificaCuModel(gresitApoiBun, doua.slice(0, 1), NUME_IMPLICIT, undefined, PAUZA_TEST_MS);
    verifica("raspunsul respins de validare se plateste: 2 apeluri, 20 tokeni in", g.consum.apeluri === 2 && g.consum.tokeniIntrare === 20, g.consum);

    verifica("401, 422 si insufficient_quota sunt permanente; 429, 503 si timeout nu",
      [{ status: 401 }, { status: 422 }, { status: 429, code: "insufficient_quota" }].every(estePermanenta) &&
        ![{ status: 429 }, { status: 503 }, new Error("timeout")].some(estePermanenta));
  }

  console.log("\nI. Reincercari cu clientii reali (server fals local)");
  {
    const una = tranzactii.filter((t) => t.descriere === "BOLT RIDE CURSA").slice(0, 1);
    const clasifica = (model: Parameters<typeof clasificaCuModel>[0]) => clasificaCuModel(model, una, NUME_IMPLICIT, undefined, PAUZA_TEST_MS);
    const bun = { categorie: "transport" };
    for (const provider of ["anthropic", "openai"] as const) {
      const inventata = await cuServerFals(provider, [{ categorie: "altele" }, bun], clasifica);
      verifica(`${provider}: categorie inventata, apoi buna: reincearca si reuseste`,
        inventata.cereri === 2 && inventata.rezultat?.categorii[0] === "transport", inventata);
      const text = await cuServerFals(provider, [{ text: "Este transport." }, bun], clasifica);
      verifica(`${provider}: text in loc de JSON, apoi bun: reincearca si reuseste`,
        text.cereri === 2 && text.rezultat?.categorii[0] === "transport", text);
      const cheie = await cuServerFals(provider, [{ status: 401 }], clasifica);
      verifica(`${provider}: 401 (cheie gresita): o singura cerere`, cheie.cereri === 1 && cheie.eroare.includes("BOLT RIDE CURSA"), cheie);
      const cazut = await cuServerFals(provider, [{ status: 500 }], clasifica);
      verifica(`${provider}: 500 mereu: exact ${MAX_INCERCARI} cereri, nu ${MAX_INCERCARI} x 7`, cazut.cereri === MAX_INCERCARI, cazut);
    }
  }

  console.log("\nJ. Export pentru interfata (date/rezultate.json)");
  {
    const minim = await categoriseazaMinim(new ModelFals(), tranzactii, NUME_IMPLICIT);
    const bun = await categoriseazaBun(new ModelFals(), tranzactii, NUME_IMPLICIT);
    const r = construiesteRezultate({ generat: new Date(0), model: NUME_IMPLICIT, pasi: ["PAS 1"], minim, bun });
    verifica("toate tranzactiile, cu cine a decis",
      r.tranzactii.length === 70 && r.tranzactii.filter((t) => t.decisDe.startsWith("regula")).length === 36, r.tranzactii.length);
    verifica("raport, recurente si neobisnuite ca in Avansat",
      r.raport.length === 2 && r.recurente.length === 5 && r.neobisnuite.length === 1 && r.neobisnuite[0].categorie === "transport");
    verifica("comparatia: 70 - 34 = 36 apeluri", r.comparatie.map((c) => c.apeluri).join() === "70,34,36", r.comparatie);
    verifica("calitatea ambelor variante", r.calitate.every((c) => c.corecte === 70 && c.total === 70), r.calitate);
    const gratis = { ...minim, consum: { ...minim.consum, cost: 0 } };
    verifica("pret necunoscut: cost n/a pe toate randurile",
      construiesteRezultate({ generat: new Date(0), model: "x", pasi: [], minim: gratis, bun: { ...bun, consum: { ...bun.consum, cost: 0 } } })
        .comparatie.every((c) => c.cost === "n/a"));
  }

  console.log("\nK. Progresul fiecarui apel (pentru interfata)");
  {
    const ev: EvenimentApel[] = [];
    const r = await categoriseazaBun(new ModelFals(), tranzactii, NUME_IMPLICIT, undefined, (e) => ev.push(e));
    const primite = ev.filter((e) => e.tip === "primit");
    const trimise = ev.filter((e) => e.tip === "trimis");
    verifica("fiecare apel e anuntat o data la trimitere si o data la primire",
      new Set(trimise.map((e) => e.nr)).size === 34 && trimise.length === 34 && new Set(primite.map((e) => e.nr)).size === 34 && primite.length === 34);
    verifica("consumul din ultimul eveniment este totalul", primite.at(-1)?.consum.tokeniIntrare === r.consum.tokeniIntrare, primite.at(-1));

    const una = tranzactii.slice(0, 1);
    const cuRetryEv: string[] = [];
    await clasificaCuModel(new ModelInstabil(1), una, NUME_IMPLICIT, undefined, PAUZA_TEST_MS, (e) => cuRetryEv.push(e.tip));
    verifica("reincercarea apare intre trimitere si primire", cuRetryEv.join() === "trimis,reincercare,primit", cuRetryEv);
    const esuatEv: string[] = [];
    await clasificaCuModel(new ModelInstabil(99), una, NUME_IMPLICIT, undefined, PAUZA_TEST_MS, (e) => esuatEv.push(e.tip)).catch(() => {});
    verifica("dupa ultima incercare: esuat", esuatEv.at(-1) === "esuat" && !esuatEv.includes("primit"), esuatEv);
  }

  console.log(`\n${trecute} trecute, ${picate} picate`);
  if (picate > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
