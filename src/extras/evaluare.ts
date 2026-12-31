// src/extras/evaluare.ts
//
// ===========================================================================
// EVALUARE: cate categorii sunt corecte, fata de eticheta cunoscuta
// ===========================================================================
//
// CE FACE
//   Compara categoria data (de regula sau de model) cu categoria corecta din
//   generator si numara cate sunt bune. Ca in Lab 3: la clasificare cu raspuns
//   cunoscut masuram "% corect" in cod, fara judecator LLM.
//   Asa se vede ca Bun economiseste tokeni FARA sa piarda din calitate.

import { categoriiCorecte } from "./generator.js";
import type { Categorie, TranzactieClasificata } from "./schema.js";

export type Greseala = { tranzactie: TranzactieClasificata; corecte: Categorie[] };
export type Evaluare = { corecte: number; total: number; procent: number; gresite: Greseala[] };

/** Functie pura. Tranzactiile fara eticheta (care nu vin din generator) nu se numara. */
export function evalueaza(tranzactii: TranzactieClasificata[]): Evaluare {
  let corecte = 0;
  let total = 0;
  const gresite: Greseala[] = [];
  for (const t of tranzactii) {
    const asteptate = categoriiCorecte(t.descriere);
    if (asteptate.length === 0) continue;
    total++;
    if (asteptate.includes(t.categorie)) corecte++;
    else gresite.push({ tranzactie: t, corecte: asteptate });
  }
  return { corecte, total, procent: total === 0 ? 0 : (corecte / total) * 100, gresite };
}

export function afiseazaEvaluare(eticheta: string, e: Evaluare): void {
  console.log(`CORECT ${eticheta}: ${e.corecte}/${e.total} (${e.procent.toFixed(1)}%)`);
  for (const g of e.gresite) {
    const t = g.tranzactie;
    console.log(`  gresit: ${t.data} ${t.descriere} -> ${t.categorie} (${t.sursa}), corect: ${g.corecte.join(" sau ")}`);
  }
}
