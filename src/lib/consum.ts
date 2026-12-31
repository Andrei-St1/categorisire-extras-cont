// src/lib/consum.ts
//
// ===========================================================================
// CONSUM: tokeni REALI si cost, din raspunsurile brute ale modelului
// ===========================================================================
//
// CE FACE
//   Aduna usage_metadata (input_tokens, output_tokens) din fiecare raspuns brut
//   (r.raw, primit prin includeRaw) si calculeaza costul cu calculateCost din
//   cost.ts. Numele modelului vine din response_metadata; daca providerul nu il
//   trimite (Gemini, Ollama), folosim numele din configurare.
//   cost.ts face singur lowercase si potrivire pe cel mai lung prefix, deci
//   "claude-haiku-4-5-20251001" gaseste pretul lui "claude-haiku-4-5".

import type { BaseMessage } from "@langchain/core/messages";
import { calculateCost, formatCost } from "./cost.js";

export type Consum = { apeluri: number; tokeniIntrare: number; tokeniIesire: number; cost: number };

export const CONSUM_ZERO: Consum = { apeluri: 0, tokeniIntrare: 0, tokeniIesire: 0, cost: 0 };

type MesajCuConsum = {
  usage_metadata?: { input_tokens?: number; output_tokens?: number };
  response_metadata?: { model_name?: string; model?: string };
};

export function consumDinRaspunsuri(raw: BaseMessage[], numeModelImplicit: string): Consum {
  const consum = { ...CONSUM_ZERO };
  for (const m of raw as unknown as MesajCuConsum[]) {
    const intrare = m.usage_metadata?.input_tokens ?? 0;
    const iesire = m.usage_metadata?.output_tokens ?? 0;
    const nume = m.response_metadata?.model_name ?? m.response_metadata?.model ?? numeModelImplicit;
    consum.apeluri++;
    consum.tokeniIntrare += intrare;
    consum.tokeniIesire += iesire;
    consum.cost += calculateCost(nume, intrare, iesire);
  }
  return consum;
}

/** Cat economiseste Bun fata de Minim: apeluri, tokeni si cost, plus procentele. */
export type Economie = Consum & { tokeni: number; procentTokeni: number; procent: number };

export function calculeazaEconomie(minim: Consum, bun: Consum): Economie {
  const tokeniMinim = minim.tokeniIntrare + minim.tokeniIesire;
  const tokeni = tokeniMinim - (bun.tokeniIntrare + bun.tokeniIesire);
  const cost = minim.cost - bun.cost;
  return {
    apeluri: minim.apeluri - bun.apeluri,
    tokeniIntrare: minim.tokeniIntrare - bun.tokeniIntrare,
    tokeniIesire: minim.tokeniIesire - bun.tokeniIesire,
    cost,
    tokeni,
    procentTokeni: tokeniMinim === 0 ? 0 : (tokeni / tokeniMinim) * 100,
    // pret necunoscut sau Ollama: costul e 0, procentul nu are sens (se afiseaza n/a)
    procent: minim.cost === 0 ? 0 : (cost / minim.cost) * 100,
  };
}

export function afiseazaConsum(eticheta: string, c: Consum): void {
  console.log(
    `${eticheta}: ${c.apeluri} apeluri | tokeni in ${c.tokeniIntrare} | tokeni out ${c.tokeniIesire} | cost ${formatCost(c.cost)}` +
      `   (tokeni reali din usage_metadata)`,
  );
}
