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
// ELEMENTE NOI
//   .batch(intrari, { maxConcurrency }) trimite toate tranzactiile odata, cu cel
//   mult MAX_CONCURENTA apeluri in paralel, si intoarce rezultatele in ordine.
//   cuRetry (Lab 16) reincearca doar tranzactia care a esuat, nu tot batch-ul.
//   Validarea e PAS IN LANT, deci si un raspuns gresit al modelului (categorie
//   inventata, text in loc de JSON) se reincearca, nu doar o eroare de retea.
//   ColectorConsum (Lab 16) primeste tokenii fiecarui apel, prin callbacks.

import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnableLambda } from "@langchain/core/runnables";
import { ColectorConsum, CONSUM_ZERO, type Consum } from "../lib/consum.js";
import { cuRetry, type JurnalRetry } from "../lib/retry.js";
import { regulaComerciant } from "./reguli.js";
import { schemaClasificare, type Categorie, type Tranzactie, type TranzactieClasificata } from "./schema.js";

export const MAX_CONCURENTA = 5;
/** De cate ori incercam un apel la model inainte sa renuntam (prima incercare inclusa). */
export const MAX_INCERCARI = 4;
/** Pauza dinaintea primei reincercari; se dubleaza la fiecare incercare (vezi cuRetry). */
export const PAUZA_BAZA_MS = 500;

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

/** Codul decide: verificam categoria chiar daca providerul nu a respectat schema. */
function valideaza(raspuns: unknown): Categorie {
  const verificat = schemaClasificare.safeParse(raspuns);
  if (!verificat.success) throw new Error("Modelul nu a intors o categorie valida");
  return verificat.data.categorie;
}

/** prompt -> model cu structured output -> validare in cod (ca `clasifica` din Lab 5). */
export function creeazaLant(model: BaseChatModel) {
  return promptClasificare
    .pipe(model.withStructuredOutput(schemaClasificare, { name: "clasificare" }))
    .pipe(RunnableLambda.from(valideaza));
}

/** Primeste cate un rand pentru fiecare pas (comenzile il afiseaza; testele il pot colecta). */
export type Jurnal = (text: string) => void;
const faraJurnal: Jurnal = () => {};

/**
 * Ce se intampla cu fiecare apel, pe masura ce se intampla (interfata le arata live).
 * nr = pozitia tranzactiei in batch; consum = tot ce s-a consumat pana acum in batch.
 */
export type EvenimentApel =
  | { tip: "trimis"; nr: number; descriere: string; suma: number }
  | { tip: "reincercare"; nr: number; incercare: number; eroare: string; pauzaMs: number }
  | { tip: "primit"; nr: number; categorie: Categorie; ms: number; consum: Consum }
  | { tip: "esuat"; nr: number; eroare: string };
export type Progres = (eveniment: EvenimentApel) => void;
const faraProgres: Progres = () => {};

/** Prima linie a erorii: providerii adauga dupa ea linkuri si detalii. */
const mesajScurt = (e: unknown) => String((e as Error)?.message ?? e).split("\n")[0];

export async function clasificaCuModel(
  model: BaseChatModel,
  tranzactii: Tranzactie[],
  numeModelImplicit: string,
  jurnal: Jurnal = faraJurnal,
  pauzaMs = PAUZA_BAZA_MS,
  progres: Progres = faraProgres,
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
  const colector = new ColectorConsum(numeModelImplicit);
  const lant = creeazaLant(model);
  const clasificaCuRetry = RunnableLambda.from(async ({ t, nr }: { t: Tranzactie; nr: number }, config): Promise<Categorie> => {
    const anunta: JurnalRetry = (incercare, eroare, pauza) => {
      jurnal(`reincercare: "${t.descriere}", incercarea ${incercare} a esuat (${mesajScurt(eroare)}), pauza ${pauza} ms`);
      progres({ tip: "reincercare", nr, incercare, eroare: mesajScurt(eroare), pauzaMs: pauza });
    };
    const trimisLa = Date.now();
    progres({ tip: "trimis", nr, descriere: t.descriere, suma: t.suma });
    try {
      const intrare = { descriere: t.descriere, suma: t.suma.toFixed(2) };
      const categorie = await cuRetry(() => lant.invoke(intrare, config), MAX_INCERCARI, pauzaMs, anunta);
      progres({ tip: "primit", nr, categorie, ms: Date.now() - trimisLa, consum: colector.total() });
      return categorie;
    } catch (e) {
      progres({ tip: "esuat", nr, eroare: mesajScurt(e) });
      throw new Error(`Clasificarea a esuat pentru "${t.descriere}": ${mesajScurt(e)}`, { cause: e });
    }
  });
  const categorii = await clasificaCuRetry.batch(
    tranzactii.map((t, nr) => ({ t, nr })),
    { maxConcurrency: MAX_CONCURENTA, callbacks: [colector] },
  );

  const consum = colector.total();
  jurnal(
    `cod: ${categorii.length} raspunsuri validate cu schema zod in ${((Date.now() - start) / 1000).toFixed(1)}s ` +
      `(tokeni in ${consum.tokeniIntrare} / out ${consum.tokeniIesire}` +
      `${consum.esuate > 0 ? `; ${consum.esuate} cereri esuate, fara tokeni raportati` : ""})`,
  );
  return { categorii, consum };
}

export type RezultatCategorisire = { clasificate: TranzactieClasificata[]; consum: Consum };

export async function categoriseazaMinim(
  model: BaseChatModel,
  tranzactii: Tranzactie[],
  numeModelImplicit: string,
  jurnal: Jurnal = faraJurnal,
  progres: Progres = faraProgres,
): Promise<RezultatCategorisire> {
  jurnal(`reguli: nu se folosesc in Minim, toate cele ${tranzactii.length} tranzactii merg la model`);
  const { categorii, consum } = await clasificaCuModel(model, tranzactii, numeModelImplicit, jurnal, PAUZA_BAZA_MS, progres);
  const clasificate = tranzactii.map((t, i) => ({ ...t, categorie: categorii[i], sursa: "model" as const }));
  return { clasificate, consum };
}

export async function categoriseazaBun(
  model: BaseChatModel,
  tranzactii: Tranzactie[],
  numeModelImplicit: string,
  jurnal: Jurnal = faraJurnal,
  progres: Progres = faraProgres,
): Promise<RezultatCategorisire> {
  const dinRegula = tranzactii.map((t) => regulaComerciant(t.descriere));
  const ambigue = tranzactii.filter((_, i) => dinRegula[i] === null);
  jurnal(
    `reguli in cod: ${tranzactii.length - ambigue.length} tranzactii prinse de comercianti cunoscuti, ` +
      `${ambigue.length} ambigue merg la model`,
  );
  const { categorii, consum } = await clasificaCuModel(model, ambigue, numeModelImplicit, jurnal, PAUZA_BAZA_MS, progres);

  // Punem rezultatele inapoi in ordinea initiala.
  let urmatoarea = 0;
  const clasificate = tranzactii.map((t, i): TranzactieClasificata => {
    const regula = dinRegula[i];
    if (regula !== null) return { ...t, categorie: regula, sursa: "regula" };
    return { ...t, categorie: categorii[urmatoarea++], sursa: "model" };
  });
  return { clasificate, consum };
}
