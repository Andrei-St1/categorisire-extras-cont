// src/extras/raport.ts
//
// ===========================================================================
// RAPORT: totaluri pe luna si pe categorie
// ===========================================================================
//
// CE FACE
//   raportLunar     functie pura: pentru fiecare luna, numarul si totalul pe
//                   fiecare din cele 4 categorii (0 daca lipseste), rotunjite la 2 zecimale.
//   afiseazaRaport  tabelul din consola: CATEGORIE | NR | TOTAL RON, apoi TOTAL LUNA.
//   afiseazaJurnal  fiecare tranzactie cu categoria ei si CINE a decis
//                   (regula din cod, cu cheia comerciantului, sau modelul).

import { gasesteRegula } from "./reguli.js";
import { CATEGORII, type Categorie, type TranzactieClasificata } from "./schema.js";

export type TotalCategorie = { numar: number; total: number };
export type RaportLuna = { luna: string; categorii: Record<Categorie, TotalCategorie>; total: number };

const rotunjeste = (x: number) => Math.round(x * 100) / 100;

export function raportLunar(tranzactii: TranzactieClasificata[]): RaportLuna[] {
  const luni = [...new Set(tranzactii.map((t) => t.data.slice(0, 7)))].sort();
  return luni.map((luna) => {
    const dinLuna = tranzactii.filter((t) => t.data.startsWith(luna));
    const categorii = {} as Record<Categorie, TotalCategorie>;
    for (const c of CATEGORII) {
      const dinCategorie = dinLuna.filter((t) => t.categorie === c);
      categorii[c] = { numar: dinCategorie.length, total: rotunjeste(dinCategorie.reduce((s, t) => s + t.suma, 0)) };
    }
    return { luna, categorii, total: rotunjeste(dinLuna.reduce((s, t) => s + t.suma, 0)) };
  });
}

export function afiseazaRaport(raport: RaportLuna[]): void {
  for (const r of raport) {
    console.log(`\nLUNA ${r.luna}`);
    console.log(`  ${"CATEGORIE".padEnd(12)} ${"NR".padStart(4)} ${"TOTAL RON".padStart(12)}`);
    for (const c of CATEGORII) {
      const { numar, total } = r.categorii[c];
      console.log(`  ${c.padEnd(12)} ${String(numar).padStart(4)} ${total.toFixed(2).padStart(12)}`);
    }
    console.log(`  ${"TOTAL LUNA".padEnd(17)} ${r.total.toFixed(2).padStart(12)}`);
  }
}

/** Textul coloanei DECIS DE: `regula "CHEIE"` sau `model`. */
export function decisDe(t: TranzactieClasificata): string {
  if (t.sursa === "model") return "model";
  return `regula "${gasesteRegula(t.descriere)?.cheie ?? "?"}"`;
}

export function afiseazaJurnal(tranzactii: TranzactieClasificata[]): void {
  console.log(`  ${"DATA".padEnd(10)} ${"DESCRIERE".padEnd(32)} ${"SUMA RON".padStart(9)}  ${"CATEGORIE".padEnd(11)} DECIS DE`);
  for (const t of tranzactii) {
    console.log(
      `  ${t.data.padEnd(10)} ${t.descriere.padEnd(32)} ${t.suma.toFixed(2).padStart(9)}  ${t.categorie.padEnd(11)} ${decisDe(t)}`,
    );
  }
}
