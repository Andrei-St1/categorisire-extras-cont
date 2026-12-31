// src/comenzi/avansat.ts
//
// ===========================================================================
// AVANSAT: plati recurente si cheltuieli neobisnuite fata de luna anterioara
// ===========================================================================
//
// Rulare:  pnpm avansat
//
// CE FACE
//   Clasifica tranzactiile ca in Bun (reguli + model pentru ambigue), apoi
//   DETECTEAZA in cod, fara model:
//     - platile recurente (abonamente): acelasi comerciant, lunar, suma aproape egala
//     - categoriile care au crescut cu peste 50% fata de luna anterioara
//   Cere cheia modelului de chat (doar pentru clasificare).

import "../lib/env.js";
import { createModel, getActiveModelName, readProviderFromEnv } from "../lib/llm.js";
import { creeazaJurnal, titlu } from "../lib/afisare.js";
import { afiseazaConsum } from "../lib/consum.js";
import { CALE_CSV, citesteCsv } from "../extras/csv.js";
import { categoriseazaBun } from "../extras/clasificare.js";
import { afiseazaJurnal, afiseazaRaport, raportLunar } from "../extras/raport.js";
import { afiseazaEvaluare, evalueaza } from "../extras/evaluare.js";
import {
  detecteazaNeobisnuite,
  detecteazaRecurente,
  PRAG_CRESTERE,
  TOLERANTA_RECURENTA,
} from "../extras/detectie.js";

async function main() {
  const provider = readProviderFromEnv();
  const model = createModel(provider);
  const numeModel = getActiveModelName(provider);

  titlu(`PASI (model: ${numeModel})`);
  const pas = creeazaJurnal();
  const tranzactii = citesteCsv();
  pas(`citire ${CALE_CSV}: ${tranzactii.length} tranzactii`);
  const { clasificate, consum } = await categoriseazaBun(model, tranzactii, numeModel, pas);
  const raport = raportLunar(clasificate);
  pas(`raport: ${raport.length} luni x 4 categorii (in cod)`);
  const recurente = detecteazaRecurente(clasificate);
  pas(
    `detectie plati recurente (in cod, fara model): acelasi comerciant in fiecare luna, ` +
      `suma +/-${TOLERANTA_RECURENTA * 100}% -> ${recurente.length} gasite`,
  );
  const neobisnuite = detecteazaNeobisnuite(raport);
  pas(
    `detectie cheltuieli neobisnuite (in cod, fara model): categorie > +${PRAG_CRESTERE * 100}% ` +
      `fata de luna anterioara -> ${neobisnuite.length} gasite`,
  );

  titlu("JURNAL TRANZACTII");
  afiseazaJurnal(clasificate);

  titlu(`AVANSAT: ${tranzactii.length} tranzactii (reguli + ${numeModel})`);
  afiseazaRaport(raport);

  titlu("PLATI RECURENTE (abonamente)");
  if (recurente.length === 0) {
    console.log("  niciuna");
  } else {
    console.log(`  ${"COMERCIANT".padEnd(32)} ${"CATEGORIE".padEnd(12)} ${"LUNI".padEnd(18)} SUME RON`);
    for (const r of recurente) {
      console.log(
        `  ${r.comerciant.padEnd(32)} ${r.categorie.padEnd(12)} ${r.luni.join(", ").padEnd(18)} ${r.sume.map((s) => s.toFixed(2)).join(", ")}`,
      );
    }
  }

  titlu(`CHELTUIELI NEOBISNUITE (prag +${PRAG_CRESTERE * 100}%)`);
  if (neobisnuite.length === 0) {
    console.log("  niciuna");
  } else {
    console.log(`  ${"CATEGORIE".padEnd(12)} ${"LUNI".padEnd(20)} ${"ANTERIOR".padStart(10)} ${"ACUM".padStart(10)} ${"CRESTERE".padStart(9)}`);
    for (const n of neobisnuite) {
      console.log(
        `  ${n.categorie.padEnd(12)} ${`${n.lunaAnterioara} -> ${n.luna}`.padEnd(20)} ${n.totalAnterior.toFixed(2).padStart(10)} ` +
          `${n.total.toFixed(2).padStart(10)} ${`+${(n.crestere * 100).toFixed(0)}%`.padStart(9)}`,
      );
    }
  }

  console.log();
  afiseazaConsum("BUN", consum);
  afiseazaEvaluare("BUN", evalueaza(clasificate));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
