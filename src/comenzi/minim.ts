// src/comenzi/minim.ts
//
// ===========================================================================
// MINIM: toate tranzactiile la model, in batch, cu structured output
// ===========================================================================
//
// Rulare:  pnpm minim
//
// CE FACE
//   Citeste date/tranzactii.csv, trimite FIECARE tranzactie la model (un apel
//   pe tranzactie, rulate in batch), apoi afiseaza raportul pe luni si
//   categorii si consumul real de tokeni. Cere cheia modelului de chat.
//
// CE TREBUIE SA VEZI IN CONSOLA
//   PAS 3: .batch cu 70 de tranzactii, adica toate.
//   JURNAL TRANZACTII: coloana DECIS DE spune «model» pe fiecare rand.
//   Ultimele randuri: 70 de apeluri, tokenii reali si CORECT MINIM.

import "../lib/env.js";
import { createModel, getActiveModelName, readProviderFromEnv } from "../lib/llm.js";
import { creeazaJurnal, titlu } from "../lib/afisare.js";
import { afiseazaConsum } from "../lib/consum.js";
import { CALE_CSV, citesteCsv } from "../extras/csv.js";
import { categoriseazaMinim } from "../extras/clasificare.js";
import { afiseazaJurnal, afiseazaRaport, raportLunar } from "../extras/raport.js";
import { afiseazaEvaluare, evalueaza } from "../extras/evaluare.js";

async function main() {
  const provider = readProviderFromEnv();
  const model = createModel(provider);
  const numeModel = getActiveModelName(provider);

  titlu(`PASI (model: ${numeModel})`);
  const pas = creeazaJurnal();
  const tranzactii = citesteCsv();
  pas(`citire ${CALE_CSV}: ${tranzactii.length} tranzactii`);
  const { clasificate, consum } = await categoriseazaMinim(model, tranzactii, numeModel, pas);
  pas("raport: totaluri pe luna si categorie (in cod)");
  const evaluare = evalueaza(clasificate);
  pas(`evaluare: categoria data vs categoria corecta din generator (in cod) -> ${evaluare.corecte}/${evaluare.total} corecte`);

  titlu("JURNAL TRANZACTII");
  afiseazaJurnal(clasificate);

  titlu(`MINIM: ${tranzactii.length} tranzactii, toate clasificate de model (${numeModel})`);
  afiseazaRaport(raportLunar(clasificate));
  console.log();
  afiseazaConsum("MINIM", consum);
  afiseazaEvaluare("MINIM", evaluare);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
