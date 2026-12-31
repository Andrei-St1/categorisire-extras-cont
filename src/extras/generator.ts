// src/extras/generator.ts
//
// ===========================================================================
// GENERATOR: extras de cont SINTETIC, determinist (aceeasi samanta, acelasi CSV)
// ===========================================================================
//
// ATENTIE: doar date sintetice. Niciun rand nu vine dintr-un extras real.
//
// CE FACE
//   Produce 70 de cheltuieli pe 2 luni (2026-10 si 2026-11), din 3 liste:
//     VARIABILE    apar de mai multe ori pe luna, zi si suma aleatoare
//     FIXE         o data pe luna, in aceeasi zi, cu suma data pentru fiecare luna
//     DOAR_LUNA_2  cresterea la transport din luna a doua (bilete, rovinieta, taxi)
//   Aleatorul este mulberry32 cu samanta fixa, deci CSV-ul iese mereu la fel.
//
//   Fiecare comerciant are si CATEGORIA CORECTA (eticheta), folosita doar la
//   evaluare (src/extras/evaluare.ts). Eticheta NU intra in CSV si nu ajunge la
//   model. `sau` = a doua categorie acceptata cand ambele sunt rezonabile.

import type { Categorie, Tranzactie } from "./schema.js";

export const SAMANTA = 42;
export const LUNI = ["2026-10", "2026-11"] as const;

type Eticheta = { descriere: string; categorie: Categorie; sau?: Categorie };
type Variabila = Eticheta & { aparitii: number; min: number; max: number };
type Fixa = Eticheta & { zi: number; sume: [number, number] };
type Unica = Eticheta & { zi: number; suma: number };

const VARIABILE: Variabila[] = [
  // le recunoaste o regula din cod
  { descriere: "MEGA IMAGE BUCURESTI", categorie: "mancare", aparitii: 4, min: 60, max: 180 },
  { descriere: "LIDL DISCOUNT", categorie: "mancare", aparitii: 3, min: 80, max: 250 },
  { descriere: "KAUFLAND ROMANIA", categorie: "mancare", aparitii: 2, min: 100, max: 300 },
  { descriere: "OMV PETROM STATIA", categorie: "transport", aparitii: 2, min: 200, max: 280 },
  { descriere: "METROREX CALATORIE", categorie: "transport", aparitii: 2, min: 5, max: 10 },
  // ambigue: le clasifica modelul
  { descriere: "BRUTARIA DE CARTIER", categorie: "mancare", aparitii: 2, min: 10, max: 30 },
  { descriere: "BOLT FOOD COMANDA", categorie: "mancare", aparitii: 2, min: 40, max: 90 },
  { descriere: "BOLT RIDE CURSA", categorie: "transport", aparitii: 2, min: 20, max: 45 },
  { descriere: "PIATA OBOR", categorie: "mancare", aparitii: 2, min: 40, max: 120 },
  { descriere: "PARCARE PUBLICA SECTOR 1", categorie: "transport", aparitii: 2, min: 5, max: 15 },
];

const FIXE: Fixa[] = [
  // le recunoaste o regula din cod
  { descriere: "ENEL ENERGIE MUNTENIA", categorie: "utilitati", zi: 12, sume: [150, 190] },
  { descriere: "ENGIE ROMANIA GAZ", categorie: "utilitati", zi: 14, sume: [90, 110] },
  { descriere: "APA NOVA BUCURESTI", categorie: "utilitati", zi: 16, sume: [65, 75] },
  { descriere: "NETFLIX.COM", categorie: "abonamente", zi: 5, sume: [49.99, 49.99] },
  { descriere: "SPOTIFY AB", categorie: "abonamente", zi: 8, sume: [29.99, 29.99] },
  // ambigue: le clasifica modelul
  { descriere: "BISTRO LA COLT", categorie: "mancare", zi: 20, sume: [85, 140] },
  { descriere: "ASOCIATIA DE PROPRIETARI BL M4", categorie: "utilitati", zi: 25, sume: [250, 290] },
  { descriere: "RCS RDS INTERNET SI TV", categorie: "utilitati", sau: "abonamente", zi: 10, sume: [55, 55] },
  { descriere: "SALA FITNESS 18GYM", categorie: "abonamente", zi: 3, sume: [150, 150] },
  { descriere: "ICLOUD STORAGE", categorie: "abonamente", zi: 7, sume: [4.99, 4.99] },
];

const DOAR_LUNA_2: Unica[] = [
  { descriere: "CFR CALATORI BILET", categorie: "transport", zi: 6, suma: 240 },
  { descriere: "CFR CALATORI BILET", categorie: "transport", zi: 22, suma: 240 },
  { descriere: "ROVINIETA CNAIR 12 LUNI", categorie: "transport", zi: 2, suma: 140 },
  { descriere: "TAXI AEROPORT OTOPENI", categorie: "transport", zi: 23, suma: 180 },
];

/** Categoriile corecte pentru o descriere generata ([] daca descrierea nu vine din generator). */
export function categoriiCorecte(descriere: string): Categorie[] {
  const e = [...VARIABILE, ...FIXE, ...DOAR_LUNA_2].find((x) => x.descriere === descriere);
  if (!e) return [];
  return e.sau ? [e.categorie, e.sau] : [e.categorie];
}

/** Aleator determinist: aceeasi samanta da mereu acelasi sir de numere din [0, 1). */
function mulberry32(samanta: number): () => number {
  let a = samanta;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const data = (luna: string, zi: number) => `${luna}-${String(zi).padStart(2, "0")}`;

export function genereazaTranzactii(samanta = SAMANTA): Tranzactie[] {
  const aleator = mulberry32(samanta);
  const tranzactii: Tranzactie[] = [];

  LUNI.forEach((luna, indexLuna) => {
    for (const v of VARIABILE) {
      for (let i = 0; i < v.aparitii; i++) {
        const zi = 1 + Math.floor(aleator() * 28);
        const suma = Math.round((v.min + aleator() * (v.max - v.min)) * 100) / 100;
        tranzactii.push({ data: data(luna, zi), descriere: v.descriere, suma });
      }
    }
    for (const f of FIXE) {
      tranzactii.push({ data: data(luna, f.zi), descriere: f.descriere, suma: f.sume[indexLuna] });
    }
  });
  for (const u of DOAR_LUNA_2) {
    tranzactii.push({ data: data(LUNI[1], u.zi), descriere: u.descriere, suma: u.suma });
  }

  return tranzactii.sort((a, b) => a.data.localeCompare(b.data) || a.descriere.localeCompare(b.descriere));
}
