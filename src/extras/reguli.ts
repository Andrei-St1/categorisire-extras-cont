// src/extras/reguli.ts
//
// ===========================================================================
// REGULI IN COD: comerciantii cunoscuti nu mai ajung la model
// ===========================================================================
//
// CE FACE
//   Daca descrierea contine numele unui comerciant cunoscut, categoria se
//   stie sigur si o pune codul, fara apel la model (gratis, instant, mereu la
//   fel). Doar tranzactiile pe care nu le prinde nicio regula merg la model.
//   Ca in Lab 12: "Invariantul merge in cod, judecata merge la model."
//
//   BOLT lipseste intentionat: poate fi transport (BOLT RIDE) sau mancare
//   (BOLT FOOD), deci decide modelul.

import type { Categorie } from "./schema.js";

export const COMERCIANTI_CUNOSCUTI: [cheie: string, categorie: Categorie][] = [
  ["MEGA IMAGE", "mancare"],
  ["LIDL", "mancare"],
  ["KAUFLAND", "mancare"],
  ["OMV PETROM", "transport"],
  ["METROREX", "transport"],
  ["ENEL ENERGIE", "utilitati"],
  ["ENGIE", "utilitati"],
  ["APA NOVA", "utilitati"],
  ["NETFLIX", "abonamente"],
  ["SPOTIFY", "abonamente"],
];

/** Regula care se potriveste (cheia si categoria), sau null. Cheia apare in jurnal. */
export function gasesteRegula(descriere: string): { cheie: string; categorie: Categorie } | null {
  const text = descriere.toUpperCase();
  for (const [cheie, categorie] of COMERCIANTI_CUNOSCUTI) {
    if (text.includes(cheie)) return { cheie, categorie };
  }
  return null;
}

/** Categoria data de regula, sau null daca niciun comerciant cunoscut nu apare in descriere. */
export function regulaComerciant(descriere: string): Categorie | null {
  return gasesteRegula(descriere)?.categorie ?? null;
}
