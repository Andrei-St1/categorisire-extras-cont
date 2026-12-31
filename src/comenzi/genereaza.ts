// src/comenzi/genereaza.ts
//
// ===========================================================================
// GENEREAZA: scrie extrasul sintetic in date/tranzactii.csv
// ===========================================================================
//
// Rulare:  pnpm genereaza
//
// CE FACE
//   Scrie CSV-ul produs de generator (doar date sintetice) si afiseaza cate
//   tranzactii are in total, pe fiecare luna si cate le prinde o regula din cod.
//   Nu cere chei: nu cheama niciun model.
//
// CE TREBUIE SA VEZI IN CONSOLA
//   TOTAL TRANZACTII 70, din care 36 DIN REGULI si 34 PENTRU MODEL.
//   A doua rulare scrie exact acelasi fisier (samanta fixa).

import "../lib/env.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { titlu } from "../lib/afisare.js";
import { CALE_CSV, laCsv } from "../extras/csv.js";
import { genereazaTranzactii, LUNI } from "../extras/generator.js";
import { regulaComerciant } from "../extras/reguli.js";

async function main() {
  const tranzactii = genereazaTranzactii();
  mkdirSync("date", { recursive: true });
  writeFileSync(CALE_CSV, laCsv(tranzactii), "utf8");

  titlu(`GENEREAZA: ${CALE_CSV} (doar date sintetice)`);
  console.log(`TOTAL TRANZACTII   ${tranzactii.length}`);
  for (const luna of LUNI) {
    console.log(`  luna ${luna}      ${tranzactii.filter((t) => t.data.startsWith(luna)).length}`);
  }
  const dinReguli = tranzactii.filter((t) => regulaComerciant(t.descriere) !== null).length;
  console.log(`DIN REGULI         ${dinReguli}`);
  console.log(`PENTRU MODEL       ${tranzactii.length - dinReguli}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
