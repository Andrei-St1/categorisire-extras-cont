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
//
// CE TREBUIE SA VEZI IN CONSOLA
//   Cei doi pasi de detectie spun «in cod, fara model»: nu consuma tokeni.
//   PLATI RECURENTE: 5 randuri (iCloud, Netflix, RCS RDS, sala, Spotify).
//   CHELTUIELI NEOBISNUITE: un singur rand, transport, +173%.

import "../lib/env.js";
import { createModel, getActiveModelName, readProviderFromEnv } from "../lib/llm.js";
import { creeazaJurnal, titlu } from "../lib/afisare.js";
import { afiseazaConsum } from "../lib/consum.js";
import { CALE_CSV, citesteCsv } from "../extras/csv.js";
import { categoriseazaBun } from "../extras/clasificare.js";
import { afiseazaJurnal, afiseazaRaport, raportLunar } from "../extras/raport.js";
import { afiseazaEvaluare, evalueaza } from "../extras/evaluare.js";
import {
  afiseazaNeobisnuite,
  afiseazaRecurente,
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
  afiseazaRecurente(recurente);

  titlu(`CHELTUIELI NEOBISNUITE (prag +${PRAG_CRESTERE * 100}%)`);
  afiseazaNeobisnuite(neobisnuite);

  console.log();
  afiseazaConsum("BUN", consum);
  afiseazaEvaluare("BUN", evalueaza(clasificate));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
