// src/extras/clasificare.ts
//
// ===========================================================================
// CLASIFICARE: lant LCEL prompt -> model cu structured output, rulat in batch
// ===========================================================================
//
// CE FACE
//   categoriseazaMinim  TOATE tranzactiile merg la model.
//   categoriseazaBun    regulile din cod pun categoria comerciantilor cunoscuti;
//                       doar tranzactiile ambigue merg la model.
//   Modelul doar propune categoria; codul o valideaza cu schema zod
//   («modelul extrage, codul decide»).
//
// ELEMENT NOU
//   .batch(intrari, { maxConcurrency }) trimite toate tranzactiile odata, cu cel
//   mult MAX_CONCURENTA apeluri in paralel, si intoarce rezultatele in ordine.
//   includeRaw: true intoarce si mesajul brut (r.raw), din care citim tokenii
//   reali (usage_metadata), nu doar obiectul parsat (r.parsed).
//   .withRetry({ stopAfterAttempt }) (extensia din Lab 5): un apel care esueaza
//   (timeout, eroare de retea, JSON stricat) se reincearca, doar el, nu tot batch-ul.

import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnableLambda } from "@langchain/core/runnables";
import { CONSUM_ZERO, consumDinRaspunsuri, type Consum } from "../lib/consum.js";
import { regulaComerciant } from "./reguli.js";
import { schemaClasificare, type Categorie, type Tranzactie, type TranzactieClasificata } from "./schema.js";

export const MAX_CONCURENTA = 5;
/** De cate ori incercam un apel la model inainte sa renuntam (prima incercare inclusa). */
export const MAX_INCERCARI = 3;

const SISTEM = [
  "Clasifici o tranzactie dintr-un extras de cont personal in EXACT una din categoriile:",
  "mancare: supermarket, piata, brutarie, restaurant, livrare de mancare",
  "transport: combustibil, taxi si curse, metrou, tren, parcare, rovinieta",
  "utilitati: curent, gaz, apa, intretinere bloc, internet si TV",
  "abonamente: servicii platite lunar: streaming, muzica, stocare online, sala de sport",
  "Daca se potriveste cu mai multe, alege categoria cea mai probabila. Nu exista alte categorii.",
].join("\n");

export const promptClasificare = ChatPromptTemplate.fromMessages([
  ["system", SISTEM],
  ["human", "Descriere: {descriere}\nSuma: {suma} RON"],
]);

export function creeazaLant(model: BaseChatModel) {
  const clasifica = promptClasificare
    .pipe(model.withStructuredOutput(schemaClasificare, { name: "clasificare", includeRaw: true }))
    .withRetry({ stopAfterAttempt: MAX_INCERCARI });
  // CAPCANA: .batch() direct pe un lant cu withRetry + includeRaw da "Not implemented"
  // (retry-ul cere batch cu returnExceptions, pe care pasul includeRaw nu il suporta).
  // Asa ca batch-ul cheama invoke pe fiecare tranzactie, iar fiecare invoke se reincearca singur.
  return RunnableLambda.from((intrare: { descriere: string; suma: string }, config) => clasifica.invoke(intrare, config));
}

/** Primeste cate un rand pentru fiecare pas (comenzile il afiseaza; testele il pot colecta). */
export type Jurnal = (text: string) => void;
const faraJurnal: Jurnal = () => {};

export async function clasificaCuModel(
  model: BaseChatModel,
  tranzactii: Tranzactie[],
  numeModelImplicit: string,
  jurnal: Jurnal = faraJurnal,
): Promise<{ categorii: Categorie[]; consum: Consum }> {
  if (tranzactii.length === 0) {
    jurnal("model: 0 tranzactii de trimis, niciun apel");
    return { categorii: [], consum: { ...CONSUM_ZERO } };
  }

  jurnal(
    `model: .batch cu ${tranzactii.length} tranzactii (maxConcurrency ${MAX_CONCURENTA}, ` +
      `pana la ${MAX_INCERCARI} incercari pe apel), structured output...`,
  );
  const start = Date.now();
  const intrari = tranzactii.map((t) => ({ descriere: t.descriere, suma: t.suma.toFixed(2) }));
  const rezultate = await creeazaLant(model).batch(intrari, { maxConcurrency: MAX_CONCURENTA });

  const categorii = rezultate.map((r, i) => {
    // Codul decide: validam din nou, chiar daca parsed e null sau are o valoare in afara enum-ului.
    const verificat = schemaClasificare.safeParse(r.parsed);
    if (!verificat.success) {
      throw new Error(`Modelul nu a intors o categorie valida pentru "${tranzactii[i].descriere}"`);
    }
    return verificat.data.categorie;
  });
  const consum = consumDinRaspunsuri(rezultate.map((r) => r.raw), numeModelImplicit);
  jurnal(
    `cod: ${categorii.length} raspunsuri validate cu schema zod in ${((Date.now() - start) / 1000).toFixed(1)}s ` +
      `(tokeni in ${consum.tokeniIntrare} / out ${consum.tokeniIesire})`,
  );
  return { categorii, consum };
}

export type RezultatCategorisire = { clasificate: TranzactieClasificata[]; consum: Consum };

export async function categoriseazaMinim(
  model: BaseChatModel,
  tranzactii: Tranzactie[],
  numeModelImplicit: string,
  jurnal: Jurnal = faraJurnal,
): Promise<RezultatCategorisire> {
  jurnal(`reguli: nu se folosesc in Minim, toate cele ${tranzactii.length} tranzactii merg la model`);
  const { categorii, consum } = await clasificaCuModel(model, tranzactii, numeModelImplicit, jurnal);
  const clasificate = tranzactii.map((t, i) => ({ ...t, categorie: categorii[i], sursa: "model" as const }));
  return { clasificate, consum };
}

export async function categoriseazaBun(
  model: BaseChatModel,
  tranzactii: Tranzactie[],
  numeModelImplicit: string,
  jurnal: Jurnal = faraJurnal,
): Promise<RezultatCategorisire> {
  const dinRegula = tranzactii.map((t) => regulaComerciant(t.descriere));
  const ambigue = tranzactii.filter((_, i) => dinRegula[i] === null);
  jurnal(
    `reguli in cod: ${tranzactii.length - ambigue.length} tranzactii prinse de comercianti cunoscuti, ` +
      `${ambigue.length} ambigue merg la model`,
  );
  const { categorii, consum } = await clasificaCuModel(model, ambigue, numeModelImplicit, jurnal);

  // Punem rezultatele inapoi in ordinea initiala.
  let urmatoarea = 0;
  const clasificate = tranzactii.map((t, i): TranzactieClasificata => {
    const regula = dinRegula[i];
    if (regula !== null) return { ...t, categorie: regula, sursa: "regula" };
    return { ...t, categorie: categorii[urmatoarea++], sursa: "model" };
  });
  return { clasificate, consum };
}
