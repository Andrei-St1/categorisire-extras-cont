// src/comenzi/exporta.ts
//
// ===========================================================================
// EXPORTA: ruleaza Minim + Bun + Avansat si scrie date/rezultate.json
// ===========================================================================
//
// Rulare:  pnpm exporta      (sau butonul «Ruleaza din nou» din interfata)
//
// CE FACE
//   Ruleaza pe acelasi CSV variantele Minim si Bun, apoi detectia din Avansat, si
//   scrie totul intr-un fisier JSON, pe care il citeste interfata din ui/.
//   Fisierul se scrie doar la final: daca un apel esueaza, raman rezultatele vechi.
//   Cere cheia modelului de chat.
//   Cu --evenimente (asa o porneste interfata) scrie in plus cate un rand
//   `@@{json}` pentru fiecare etapa si fiecare apel la model, ca rularea sa poata
//   fi urmarita live. Fara el, consola ramane la fel de scurta.
//
// CE TREBUIE SA VEZI IN CONSOLA
//   PASII variantelor MINIM (70 de apeluri) si BUN (34 de apeluri).
//   Ultimul rand: SCRIS date/rezultate.json.

import "../lib/env.js";
import { writeFileSync } from "node:fs";
import { createModel, getActiveModelName, readProviderFromEnv } from "../lib/llm.js";
import { creeazaJurnal, titlu } from "../lib/afisare.js";
import { CALE_CSV, citesteCsv } from "../extras/csv.js";
import { categoriseazaBun, categoriseazaMinim, MAX_CONCURENTA, MAX_INCERCARI, type Progres } from "../extras/clasificare.js";
import { CALE_REZULTATE, construiesteRezultate } from "../extras/export.js";
import { regulaComerciant } from "../extras/reguli.js";

const CU_EVENIMENTE = process.argv.includes("--evenimente");
function eveniment(e: Record<string, unknown>): void {
  if (CU_EVENIMENTE) console.log(`@@${JSON.stringify(e)}`);
}
const etapa = (nume: "citire" | "minim" | "bun" | "raport" | "salvare") => eveniment({ tip: "etapa", nume });
const progres = (varianta: "minim" | "bun"): Progres => (e) => eveniment({ ...e, varianta });

async function main() {
  const provider = readProviderFromEnv();
  const model = createModel(provider);
  const numeModel = getActiveModelName(provider);

  // Fiecare pas merge si in consola, si in fisier.
  const pasi: string[] = [];
  const jurnal = (eticheta: string) => {
    const afiseaza = creeazaJurnal(eticheta);
    let pas = 0;
    return (text: string) => {
      pasi.push(`PAS ${++pas} ${eticheta}: ${text}`);
      afiseaza(text);
    };
  };

  titlu(`PASI (model: ${numeModel})`);
  etapa("citire");
  const tranzactii = citesteCsv();
  console.log(`  citire ${CALE_CSV}: ${tranzactii.length} tranzactii, folosite de ambele variante`);
  eveniment({
    tip: "plan",
    model: numeModel,
    minim: tranzactii.length,
    bun: tranzactii.filter((t) => regulaComerciant(t.descriere) === null).length,
    concurenta: MAX_CONCURENTA,
    incercari: MAX_INCERCARI,
  });

  etapa("minim");
  const minim = await categoriseazaMinim(model, tranzactii, numeModel, jurnal("MINIM"), progres("minim"));
  etapa("bun");
  const pasBun = jurnal("BUN");
  const bun = await categoriseazaBun(model, tranzactii, numeModel, pasBun, progres("bun"));
  etapa("raport");
  pasBun("raport, detectie, comparatie si evaluare (in cod, fara model)");

  const rezultate = construiesteRezultate({ generat: new Date(), model: numeModel, pasi, minim, bun });
  etapa("salvare");
  writeFileSync(CALE_REZULTATE, JSON.stringify(rezultate, null, 2) + "\n", "utf8");
  console.log(`\nSCRIS ${CALE_REZULTATE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
