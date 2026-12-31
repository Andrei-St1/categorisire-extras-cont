// src/extras/schema.ts
//
// ===========================================================================
// SCHEMA: categoriile, tipurile tranzactiilor si schema de clasificare
// ===========================================================================
//
// CE FACE
//   Fixeaza EXACT cele 4 categorii din enunt. Nu exista "altele": generam noi
//   datele, deci fiecare cheltuiala se potriveste in una din cele 4, iar enum-ul
//   zod obliga modelul sa aleaga una din ele.

import { z } from "zod";

export const CATEGORII = ["mancare", "transport", "utilitati", "abonamente"] as const;
export type Categorie = (typeof CATEGORII)[number];

export const schemaClasificare = z.object({
  categorie: z.enum(CATEGORII).describe("Categoria tranzactiei: mancare, transport, utilitati sau abonamente"),
});
export type Clasificare = z.infer<typeof schemaClasificare>;

/** O linie din extras. data "YYYY-MM-DD", suma in RON, mereu > 0 (doar cheltuieli). */
export type Tranzactie = { data: string; descriere: string; suma: number };

/** De unde vine categoria: din regula in cod sau de la model. */
export type Sursa = "regula" | "model";

export type TranzactieClasificata = Tranzactie & { categorie: Categorie; sursa: Sursa };
