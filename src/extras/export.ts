// src/extras/export.ts
//
// ===========================================================================
// EXPORT: toate rezultatele intr-un singur obiect, pentru interfata din ui/
// ===========================================================================
//
// CE FACE
//   construiesteRezultate  functie pura: aduna raportul, detectia, comparatia si
//                          evaluarea, calculate cu ACELEASI functii ca in consola.
//   Interfata doar afiseaza: nu clasifica, nu detecteaza si nu citeste textul
//   din consola.

import { formatCost } from "../lib/cost.js";
import { calculeazaEconomie, type Consum } from "../lib/consum.js";
import type { RezultatCategorisire } from "./clasificare.js";
import {
  detecteazaNeobisnuite,
  detecteazaRecurente,
  PRAG_CRESTERE,
  type CheltuialaNeobisnuita,
  type PlataRecurenta,
} from "./detectie.js";
import { evalueaza } from "./evaluare.js";
import { decisDe, raportLunar, type RaportLuna } from "./raport.js";
import { CATEGORII, type Categorie, type TranzactieClasificata } from "./schema.js";

export const CALE_REZULTATE = "date/rezultate.json";

/** cost este text gata de afisat: "n/a" cand pretul modelului nu e cunoscut. */
export type RandComparatie = { varianta: string; apeluri: number; tokeniIntrare: number; tokeniIesire: number; cost: string };
export type RandCalitate = { varianta: string; corecte: number; total: number; procent: number };

export type Rezultate = {
  generat: string; // data ISO a rularii
  model: string;
  categorii: readonly Categorie[];
  pasi: string[];
  tranzactii: (TranzactieClasificata & { decisDe: string })[];
  raport: RaportLuna[];
  recurente: PlataRecurenta[];
  neobisnuite: CheltuialaNeobisnuita[];
  pragCrestere: number;
  comparatie: RandComparatie[];
  procentTokeni: number;
  calitate: RandCalitate[];
};

export function construiesteRezultate(intrare: {
  generat: Date;
  model: string;
  pasi: string[];
  minim: RezultatCategorisire;
  bun: RezultatCategorisire;
}): Rezultate {
  const { minim, bun } = intrare;
  const raport = raportLunar(bun.clasificate);
  const economie = calculeazaEconomie(minim.consum, bun.consum);

  const rand = (varianta: string, c: Omit<Consum, "esuate">, cost: string): RandComparatie => ({
    varianta,
    apeluri: c.apeluri,
    tokeniIntrare: c.tokeniIntrare,
    tokeniIesire: c.tokeniIesire,
    cost,
  });
  const calitate = (varianta: string, r: RezultatCategorisire): RandCalitate => {
    const { corecte, total, procent } = evalueaza(r.clasificate);
    return { varianta, corecte, total, procent };
  };

  return {
    generat: intrare.generat.toISOString(),
    model: intrare.model,
    categorii: CATEGORII,
    pasi: intrare.pasi,
    tranzactii: bun.clasificate.map((t) => ({ ...t, decisDe: decisDe(t) })),
    raport,
    recurente: detecteazaRecurente(bun.clasificate),
    neobisnuite: detecteazaNeobisnuite(raport),
    pragCrestere: PRAG_CRESTERE,
    comparatie: [
      rand("MINIM", minim.consum, formatCost(minim.consum.cost)),
      rand("BUN", bun.consum, formatCost(bun.consum.cost)),
      rand("ECONOMISIT", economie, minim.consum.cost === 0 ? "n/a" : formatCost(economie.cost)),
    ],
    procentTokeni: economie.procentTokeni,
    calitate: [calitate("MINIM", minim), calitate("BUN", bun)],
  };
}
