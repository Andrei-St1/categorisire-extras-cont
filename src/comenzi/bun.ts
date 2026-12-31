// src/comenzi/bun.ts
//
// ===========================================================================
// BUN: reguli in cod + model doar pentru ambigue, si cat economisim
// ===========================================================================
//
// Rulare:  pnpm run bun
//
// CE FACE
//   Ruleaza pe ACELASI CSV varianta Minim (toate la model) si varianta Bun
//   (comerciantii cunoscuti din reguli, restul la model). Afiseaza raportul Bun
//   si compara apelurile, tokenii si costul. Economia este MASURATA din
//   tokenii reali (usage_metadata), nu estimata. Cere cheia modelului de chat.
//
// CE TREBUIE SA VEZI IN CONSOLA
//   DIN REGULI 36 / DIN MODEL 34: jumatate din tranzactii nu mai ajung la model.
//   COMPARATIE: 70 de apeluri la MINIM, 34 la BUN, cu ~51% mai putini tokeni.
//   CALITATE: CORECT BUN nu e sub CORECT MINIM. Altfel, economia nu e buna.

import "../lib/env.js";
import { createModel, getActiveModelName, readProviderFromEnv } from "../lib/llm.js";
import { creeazaJurnal, titlu } from "../lib/afisare.js";
import { formatCost } from "../lib/cost.js";
import { calculeazaEconomie, type Consum } from "../lib/consum.js";
import { CALE_CSV, citesteCsv } from "../extras/csv.js";
import { categoriseazaBun, categoriseazaMinim } from "../extras/clasificare.js";
import { afiseazaJurnal, afiseazaRaport, raportLunar } from "../extras/raport.js";
import { afiseazaEvaluare, evalueaza } from "../extras/evaluare.js";

function rand(eticheta: string, c: Omit<Consum, "esuate">, cost: string): void {
  console.log(
    `  ${eticheta.padEnd(12)} ${String(c.apeluri).padStart(8)} ${String(c.tokeniIntrare).padStart(10)} ` +
      `${String(c.tokeniIesire).padStart(11)} ${cost.padStart(14)}`,
  );
}

async function main() {
  const provider = readProviderFromEnv();
  const model = createModel(provider);
  const numeModel = getActiveModelName(provider);

  titlu(`PASI (model: ${numeModel})`);
  const tranzactii = citesteCsv();
  console.log(`  citire ${CALE_CSV}: ${tranzactii.length} tranzactii, folosite de ambele variante\n`);
  const minim = await categoriseazaMinim(model, tranzactii, numeModel, creeazaJurnal("MINIM"));
  console.log();
  const pasBun = creeazaJurnal("BUN");
  const bun = await categoriseazaBun(model, tranzactii, numeModel, pasBun);
  pasBun("raport + comparatie MINIM vs BUN: tokeni si % corect fata de generator (in cod)");

  titlu("JURNAL TRANZACTII (varianta Bun)");
  afiseazaJurnal(bun.clasificate);

  titlu(`BUN: ${tranzactii.length} tranzactii, reguli in cod + model (${numeModel}) doar pentru ambigue`);
  afiseazaRaport(raportLunar(bun.clasificate));
  const dinReguli = bun.clasificate.filter((t) => t.sursa === "regula").length;
  console.log(`\nDIN REGULI ${dinReguli} / DIN MODEL ${bun.clasificate.length - dinReguli}`);

  const e = calculeazaEconomie(minim.consum, bun.consum);
  titlu("COMPARATIE MINIM vs BUN (tokeni reali din usage_metadata)");
  console.log(
    `  ${"".padEnd(12)} ${"APELURI".padStart(8)} ${"TOKENI IN".padStart(10)} ${"TOKENI OUT".padStart(11)} ${"COST".padStart(14)}`,
  );
  rand("MINIM", minim.consum, formatCost(minim.consum.cost));
  rand("BUN", bun.consum, formatCost(bun.consum.cost));
  rand("ECONOMISIT", e, minim.consum.cost === 0 ? "n/a" : formatCost(e.cost));
  console.log(`\nECONOMIE TOKENI (in + out): ${e.tokeni} (${e.procentTokeni.toFixed(1)}%)`);
  console.log(
    `ECONOMIE COST:              ${minim.consum.cost === 0 ? "n/a (pret necunoscut pentru model)" : `${formatCost(e.cost)} (${e.procent.toFixed(1)}%)`}`,
  );

  titlu("CALITATE: categorii corecte fata de generator (economia nu strica rezultatul?)");
  afiseazaEvaluare("MINIM", evalueaza(minim.clasificate));
  afiseazaEvaluare("BUN  ", evalueaza(bun.clasificate));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
