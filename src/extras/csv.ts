// src/extras/csv.ts
//
// ===========================================================================
// CSV SIMPLU: citire cu split(","), scriere cu join(",")
// ===========================================================================
//
// CE FACE
//   Formatul este cel mai simplu posibil: antet "data,descriere,suma", o
//   tranzactie pe linie, fara ghilimele si fara virgule in campuri. Orice linie
//   care nu respecta formatul opreste citirea cu o eroare care spune linia.

import { readFileSync } from "node:fs";
import type { Tranzactie } from "./schema.js";

export const CALE_CSV = "date/tranzactii.csv";
export const ANTET = "data,descriere,suma";

export function parseazaCsv(text: string): Tranzactie[] {
  const linii = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
  if (linii[0] !== ANTET) {
    throw new Error(`Antet invalid: astept "${ANTET}", am primit "${linii[0] ?? ""}"`);
  }
  return linii.slice(1).map((linie, i) => {
    const nr = i + 2; // linia 1 este antetul
    const parti = linie.split(",");
    if (parti.length !== 3) {
      throw new Error(`linia ${nr}: astept 3 campuri, am gasit ${parti.length} ("${linie}")`);
    }
    const [data, descriere, textSuma] = parti.map((p) => p.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      throw new Error(`linia ${nr}: data invalida "${data}" (format YYYY-MM-DD)`);
    }
    const suma = Number(textSuma);
    if (textSuma === "" || !Number.isFinite(suma) || suma <= 0) {
      throw new Error(`linia ${nr}: suma invalida "${textSuma}" (trebuie numar > 0)`);
    }
    return { data, descriere, suma };
  });
}

export function citesteCsv(cale = CALE_CSV): Tranzactie[] {
  return parseazaCsv(readFileSync(cale, "utf8"));
}

export function laCsv(tranzactii: Tranzactie[]): string {
  const linii = tranzactii.map((t) => `${t.data},${t.descriere},${t.suma.toFixed(2)}`);
  return [ANTET, ...linii].join("\n") + "\n";
}
