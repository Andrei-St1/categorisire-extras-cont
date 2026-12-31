// src/extras/detectie.ts
//
// ===========================================================================
// DETECTIE: plati recurente si cheltuieli neobisnuite, doar in COD
// ===========================================================================
//
// CE FACE
//   Fara model: sunt reguli fixe, deci le face codul (gratis, testabil, la fel
//   de fiecare data).
//   detecteazaRecurente    acelasi comerciant (aceeasi descriere), in cel putin
//                          2 luni, cel mult o data pe luna, cu suma care variaza
//                          cel mult TOLERANTA_RECURENTA. Nu depinde de categorie.
//   detecteazaNeobisnuite  o categorie care creste cu peste PRAG_CRESTERE fata
//                          de luna anterioara. Din 0 sau la scadere: nu se semnaleaza.

import { CATEGORII, type Categorie, type TranzactieClasificata } from "./schema.js";
import type { RaportLuna } from "./raport.js";

export const TOLERANTA_RECURENTA = 0.1;
export const PRAG_CRESTERE = 0.5;

export type PlataRecurenta = { comerciant: string; categorie: Categorie; luni: string[]; sume: number[] };

export function detecteazaRecurente(tranzactii: TranzactieClasificata[]): PlataRecurenta[] {
  const grupuri = new Map<string, TranzactieClasificata[]>();
  for (const t of tranzactii) {
    grupuri.set(t.descriere, [...(grupuri.get(t.descriere) ?? []), t]);
  }

  const recurente: PlataRecurenta[] = [];
  for (const [comerciant, randuri] of grupuri) {
    const ordonate = [...randuri].sort((a, b) => a.data.localeCompare(b.data));
    const luni = ordonate.map((t) => t.data.slice(0, 7));
    const sume = ordonate.map((t) => t.suma);
    const luniDistincte = new Set(luni).size;
    if (luniDistincte < 2 || luniDistincte !== randuri.length) continue; // o singura luna, sau de 2 ori in aceeasi luna
    const min = Math.min(...sume);
    const max = Math.max(...sume);
    if ((max - min) / min > TOLERANTA_RECURENTA) continue;
    recurente.push({ comerciant, categorie: ordonate[0].categorie, luni, sume });
  }
  return recurente.sort((a, b) => a.comerciant.localeCompare(b.comerciant));
}

export type CheltuialaNeobisnuita = {
  categorie: Categorie;
  lunaAnterioara: string;
  luna: string;
  totalAnterior: number;
  total: number;
  crestere: number; // fractie: 0.8 inseamna +80%
};

export function detecteazaNeobisnuite(raport: RaportLuna[]): CheltuialaNeobisnuita[] {
  const rezultat: CheltuialaNeobisnuita[] = [];
  for (let i = 1; i < raport.length; i++) {
    const anterior = raport[i - 1];
    const curent = raport[i];
    for (const categorie of CATEGORII) {
      const totalAnterior = anterior.categorii[categorie].total;
      const total = curent.categorii[categorie].total;
      if (totalAnterior > 0 && total > totalAnterior * (1 + PRAG_CRESTERE)) {
        rezultat.push({
          categorie,
          lunaAnterioara: anterior.luna,
          luna: curent.luna,
          totalAnterior,
          total,
          crestere: (total - totalAnterior) / totalAnterior,
        });
      }
    }
  }
  return rezultat;
}
