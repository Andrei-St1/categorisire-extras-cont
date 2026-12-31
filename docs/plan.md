# Implementation plan: Categorisirea unui extras de cont (Minim + Bun + Avansat)

> **Status: historical plan.** The code has moved on; `README.md` and the file headers describe the current state. Differences from sections 1-9:
> - `cheieComerciant` was never kept: recurring payments are grouped by exact `descriere`.
> - `consumDinRaspunsuri` and `includeRaw` are gone. `ColectorConsum` (Lab 16/17) counts tokens through callbacks, rejected answers included.
> - `numeModelCurat` is back, in `src/lib/consum.ts`: the Lab 17 `cost.ts` matches model names exactly.
> - Retries use `cuRetry` (Lab 16, `src/lib/retry.ts`), and the zod validation is a step inside the retried chain. LangChain's own retries default to 0.
> - The fake model moved to `src/verificare/model-fals.ts`; `server-fals.ts` tests retries with the real Anthropic and OpenAI clients.

## 1. Overview
This is a console TypeScript app built on the Lab 12 template.

- **Data:** a deterministic generator writes 70 synthetic transactions covering 2 months to `date/tranzactii.csv`.
- **Minim:** every transaction goes to the model through LCEL `.batch` with structured output.
- **Bun:** merchants we already know are categorised by rules in code. Only the ambiguous transactions go to the model, and the saving is measured with real token counts.
- **Avansat:** pure code (no model) detects recurring payments and categories that spiked compared with the previous month.
- **Checks:** everything except the real model calls is verified offline by `pnpm verifica`.

| Assignment bullet | Where |
|---|---|
| Minim: 50+ synthetic transactions, simple CSV, read with `split` | `src/extras/generator.ts` `genereazaTranzactii()`, `src/comenzi/genereaza.ts`, `src/extras/csv.ts` `parseazaCsv()` |
| Minim: classification in `batch` with structured output | `src/extras/clasificare.ts` `creeazaLant()`, `clasificaCuModel()`, `categoriseazaMinim()` |
| Minim: console report by category | `src/extras/raport.ts` `raportLunar()`, `afiseazaRaport()`; `pnpm minim` |
| Bun: rules in code, model only for ambiguous rows | `src/extras/reguli.ts` `regulaComerciant()`; `clasificare.ts` `categoriseazaBun()` |
| Bun: measure the cost saved | `src/lib/consum.ts` `consumDinRaspunsuri()`, `calculeazaEconomie()`; `pnpm bun` |
| Avansat: recurring subscriptions | `src/extras/detectie.ts` `detecteazaRecurente()` |
| Avansat: unusual spending vs previous month | `src/extras/detectie.ts` `detecteazaNeobisnuite()`; `pnpm avansat` |
| Synthetic data only | generator + header comment + README |

## 2. File tree
```
Proiect Curs/
  docs/                         (exists)
  date/tranzactii.csv           generated, committed (deterministic)
  src/
    lib/
      llm.ts                    copied as is from the template
      env.ts                    copied as is
      afisare.ts                copied, trimmed to titlu()
      cost.ts                   copied as is from agenticai-lab9middleware/src/lib/cost.ts
      consum.ts                 Consum, numeModelCurat, sums usage_metadata, economie
    extras/
      schema.ts                 CATEGORII, Categorie, schemaClasificare (zod), Tranzactie types
      csv.ts                    parseazaCsv / citesteCsv / laCsv (split(","))
      generator.ts              pure deterministic generator (mulberry32, SAMANTA = 42)
      reguli.ts                 COMERCIANTI_CUNOSCUTI + regulaComerciant()
      clasificare.ts            LCEL chain, batch, categoriseazaMinim / categoriseazaBun
      raport.ts                 raportLunar() (pure) + afiseazaRaport()
      detectie.ts               cheieComerciant, detecteazaRecurente, detecteazaNeobisnuite
    comenzi/
      genereaza.ts              writes date/tranzactii.csv
      minim.ts                  Minim: all rows to the model, report, token usage
      bun.ts                    Minim and Bun on the same CSV, report, cost comparison
      avansat.ts                Bun classification, report, recurring, unusual
    verificare/
      test-extras.ts            offline checks, hand-written verifica(), ModelFals
  package.json, tsconfig.json, pnpm-workspace.yaml, .env.example, .gitignore, README.md
```

## 3. package.json
```json
{
  "name": "categorisire-extras-cont",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "genereaza": "tsx src/comenzi/genereaza.ts",
    "minim": "tsx src/comenzi/minim.ts",
    "bun": "tsx src/comenzi/bun.ts",
    "avansat": "tsx src/comenzi/avansat.ts",
    "verifica": "tsx src/verificare/test-extras.ts",
    "tipuri": "tsc --noEmit"
  },
  "dependencies": {
    "@langchain/anthropic": "1.5.12",
    "@langchain/core": "1.2.17",
    "@langchain/google-genai": "2.3.2",
    "@langchain/ollama": "1.3.0",
    "@langchain/openai": "1.6.2",
    "dotenv": "17.4.2",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@types/node": "^22.20.3",
    "esbuild": "0.28.2",
    "tsx": "4.23.15",
    "typescript": "^5.6.0"
  }
}
```
**Why these dependencies**
- `llm.ts` imports openai, anthropic, google-genai, ollama and core directly, so all of them stay.
- Dropped:
  - `langchain`: no createAgent and no FakeToolCallingModel.
  - `@langchain/langgraph`: not used.
  - `@google/generative-ai`: only the template's embeddings needed it.
- `esbuild` and `pnpm-workspace.yaml` (`allowBuilds: esbuild: true`) stay as in the template.
- Versions match `agenticai-lab-multiagent`.

**Other config files**
- `tsconfig.json`: copied unchanged.
- `.gitignore`: the template's, minus the "Trainer-only materials" block.
- `.env.example`:
  ```
  # Modelul de chat care clasifica tranzactiile ambigue
  # Valori: anthropic | gemini | openai | ollama | azureopenai | xai
  LLM_PROVIDER=anthropic
  ANTHROPIC_API_KEY=sk-ant-...
  ANTHROPIC_MODEL=claude-haiku-4-5
  # Alternative (decomenteaza una):
  # LLM_PROVIDER=gemini / GOOGLE_API_KEY=... / GEMINI_MODEL=gemini-2.5-flash
  # LLM_PROVIDER=openai / OPENAI_API_KEY=... / OPENAI_MODEL=gpt-4o-mini
  # LLM_PROVIDER=ollama / OLLAMA_MODEL=qwen3:8b   (cost afisat "n/a")
  ```

## 4. Per file
**Conventions for every file**
- Course header: `// src/...`, a line of `=`, TITLE, `Rulare: pnpm x`, CE FACE.
- Imports use the `.js` extension.
- Every command imports `"../lib/env.js"` first.
- Every command ends with `main().catch((e) => { console.error(e); process.exit(1); })`.

### `src/extras/schema.ts`
```ts
export const CATEGORII = ["mancare", "transport", "utilitati", "abonamente"] as const;
export type Categorie = (typeof CATEGORII)[number];
export const schemaClasificare = z.object({
  categorie: z.enum(CATEGORII).describe("Categoria tranzactiei: mancare, transport, utilitati sau abonamente"),
});
export type Clasificare = z.infer<typeof schemaClasificare>;
export type Tranzactie = { data: string; descriere: string; suma: number };   // data "YYYY-MM-DD", suma RON > 0
export type Sursa = "regula" | "model";
export type TranzactieClasificata = Tranzactie & { categorie: Categorie; sursa: Sursa };
```
**No `altele` category, because:**
- The assignment fixes exactly 4 categories.
- We generate the data ourselves, so every row is an expense that fits one of the 4.
- The zod enum forces one of the 4 values, and the prompt tells the model to pick the closest one.
- An `altele` category would become a dumping ground for the ambiguous rows.
- The parser rejects `suma <= 0`.

### `src/extras/csv.ts`
```ts
export const CALE_CSV = "date/tranzactii.csv";
export const ANTET = "data,descriere,suma";
export function parseazaCsv(text: string): Tranzactie[];
export function citesteCsv(cale = CALE_CSV): Tranzactie[];
export function laCsv(tranzactii: Tranzactie[]): string;     // ANTET + lines, suma.toFixed(2), trailing "\n"
```
`parseazaCsv` steps:
1. Split on `/\r?\n/`, trim each line and skip empty lines.
2. The first line must equal `ANTET`.
3. `split(",")` each line. If there are not exactly 3 parts, throw `linia N: ...`.
4. `data` must match `/^\d{4}-\d{2}-\d{2}$/`.
5. `suma` must be finite and > 0.
6. Error messages are in Romanian and include the line number.

### `src/extras/generator.ts` (pure)
```ts
export const SAMANTA = 42;
export const LUNI = ["2026-10", "2026-11"] as const;
export function genereazaTranzactii(samanta = SAMANTA): Tranzactie[];
```
- Uses an inline `mulberry32` random generator.
- Data comes from 3 lists:
  - `VARIABILE`: `{ descriere, aparitii, min, max }`. Each month gets that many rows, with a random day 1–28 and an amount rounded to 2 decimals.
  - `FIXE`: `{ descriere, sume: [luna1, luna2] }`, one row per month.
  - `DOAR_LUNA_2`: the spike rows, in month 2 only.
- Output is sorted by data, then by descriere.
- The file header says "ATENTIE: doar date sintetice".

### `src/comenzi/genereaza.ts`
- Writes `laCsv(genereazaTranzactii())` to `CALE_CSV`, creating the folder with `mkdirSync("date", { recursive: true })`.
- Prints the counts: total, per month, and how many rows match a rule.

### `src/extras/reguli.ts` (pure)
```ts
export const COMERCIANTI_CUNOSCUTI: [cheie: string, categorie: Categorie][] = [
  ["MEGA IMAGE","mancare"], ["LIDL","mancare"], ["KAUFLAND","mancare"],
  ["OMV PETROM","transport"], ["METROREX","transport"],
  ["ENEL ENERGIE","utilitati"], ["ENGIE","utilitati"], ["APA NOVA","utilitati"],
  ["NETFLIX","abonamente"], ["SPOTIFY","abonamente"],
];
export function regulaComerciant(descriere: string): Categorie | null;  // descriere.toUpperCase().includes(cheie)
```
- A code comment explains that BOLT is left out on purpose: it can be transport or mancare, so the model decides.
- Another comment quotes L12: "Invariantul merge in cod, judecata merge la model."

### `src/lib/consum.ts`
```ts
export type Consum = { apeluri: number; tokeniIntrare: number; tokeniIesire: number; cost: number };
export const CONSUM_ZERO: Consum;
export function numeModelCurat(brut: string): string;   // from lab9 audit.ts: strips -YYYY-MM-DD / -YYYYMMDD, lowercase
export function consumDinRaspunsuri(raw: BaseMessage[], numeModelImplicit: string): Consum;
export function calculeazaEconomie(minim: Consum, bun: Consum): Consum & { procent: number };  // procent 0 if minim.cost === 0
export function afiseazaConsum(eticheta: string, c: Consum): void;
```
For each message, `consumDinRaspunsuri`:
- reads tokens from `usage_metadata?.input_tokens ?? 0` and `usage_metadata?.output_tokens ?? 0`;
- takes the model name from `response_metadata?.model_name ?? response_metadata?.model ?? numeModelImplicit`;
- computes cost with `calculateCost(numeModelCurat(nume), in, out)`.

### `src/extras/clasificare.ts`
```ts
export const MAX_CONCURENTA = 5;
export const promptClasificare = ChatPromptTemplate.fromMessages([
  ["system", SISTEM],
  ["human", "Descriere: {descriere}\nSuma: {suma} RON"],
]);
export function creeazaLant(model: BaseChatModel) {
  return promptClasificare.pipe(
    model.withStructuredOutput(schemaClasificare, { name: "clasificare", includeRaw: true }));
}
export async function clasificaCuModel(model, tranzactii, numeModelImplicit): Promise<{ categorii: Categorie[]; consum: Consum }>;
export type RezultatCategorisire = { clasificate: TranzactieClasificata[]; consum: Consum };
export async function categoriseazaMinim(model, tranzactii, numeModelImplicit): Promise<RezultatCategorisire>;
export async function categoriseazaBun(model, tranzactii, numeModelImplicit): Promise<RezultatCategorisire>;
```
- **`clasificaCuModel`**
  - An empty list returns `CONSUM_ZERO` and makes no call.
  - Otherwise it runs `creeazaLant(model).batch(inputs, { maxConcurrency: MAX_CONCURENTA })`.
  - If any `parsed` is null, it throws `Modelul nu a intors o categorie valida pentru "<descriere>"`.
  - Token usage comes from `consumDinRaspunsuri(rezultate.map(r => r.raw), ...)`.
- **`categoriseazaMinim`**: every row goes to the model, with `sursa: "model"`.
- **`categoriseazaBun`**: rules first; only the rows a rule cannot place go to `clasificaCuModel`. Results are merged back in the original order.
- **`SISTEM` prompt** (Romanian, no diacritics, no `{` or `}`):
  - "Clasifici o tranzactie dintr-un extras de cont personal in EXACT una din categoriile:"
  - "mancare: supermarket, piata, brutarie, restaurant, livrare de mancare"
  - "transport: combustibil, taxi si curse, metrou, tren, parcare, rovinieta"
  - "utilitati: curent, gaz, apa, intretinere bloc, internet si TV"
  - "abonamente: servicii platite lunar: streaming, muzica, stocare online, sala de sport"
  - "Daca se potriveste cu mai multe, alege categoria cea mai probabila. Nu exista alte categorii."

### `src/extras/raport.ts`
```ts
export type TotalCategorie = { numar: number; total: number };
export type RaportLuna = { luna: string; categorii: Record<Categorie, TotalCategorie>; total: number };
export function raportLunar(tranzactii: TranzactieClasificata[]): RaportLuna[];  // all 4 categories present (0 if none), sorted, 2 decimals
export function afiseazaRaport(raport: RaportLuna[]): void;   // CATEGORIE | NR | TOTAL RON, TOTAL LUNA
```

### `src/extras/detectie.ts` (pure)
```ts
export const TOLERANTA_RECURENTA = 0.10;
export const PRAG_CRESTERE = 0.50;
export function cheieComerciant(descriere: string): string;  // uppercase, non-letters -> space, collapse, trim
export type PlataRecurenta = { comerciant: string; categorie: Categorie; luni: string[]; sume: number[] };
export function detecteazaRecurente(tranzactii: TranzactieClasificata[]): PlataRecurenta[];
export type CheltuialaNeobisnuita = { categorie: Categorie; lunaAnterioara: string; luna: string;
  totalAnterior: number; total: number; crestere: number };
export function detecteazaNeobisnuite(raport: RaportLuna[]): CheltuialaNeobisnuita[];
```
- **Recurring payment:**
  - Group rows by `cheieComerciant`.
  - A group counts if it appears in at least 2 distinct months, at most once per month, and `(max-min)/min <= TOLERANTA_RECURENTA`.
  - This does not depend on the category.
- **Unusual spending:**
  - Compare consecutive months, category by category.
  - Flag a category if `totalAnterior > 0 && total > totalAnterior * (1 + PRAG_CRESTERE)`.
  - A previous total of 0 is never flagged, and neither is a decrease.

### Commands
- **`minim.ts`**
  1. Build the model with `createModel(readProviderFromEnv())` and get its name with `getActiveModelName(provider)`.
  2. Read the CSV with `citesteCsv()`.
  3. Run `categoriseazaMinim`.
  4. Print the title, then `afiseazaRaport`, then `afiseazaConsum("MINIM")`.
- **`bun.ts`**
  1. Run `categoriseazaMinim`, then `categoriseazaBun`, on the same rows.
  2. Print the Bun report and the counts DIN REGULI x / DIN MODEL y.
  3. Print a comparison table with columns APELURI | TOKENI IN | TOKENI OUT | COST and rows MINIM, BUN, ECONOMISIT (%).
  4. Print the label "tokeni reali din usage_metadata".
- **`avansat.ts`**
  1. Run `categoriseazaBun`.
  2. Print the report.
  3. Print the ABONAMENTE RECURENTE table.
  4. Print the CHELTUIELI NEOBISNUITE (prag +50%) table.
  5. Print the token usage.
  6. If a table has no rows, print "niciuna".

## 5. Data
- The CSV header is `data,descriere,suma`, for example `2026-10-03,MEGA IMAGE BUCURESTI,123.45`.
- Months are 2026-10 and 2026-11. Rows are expenses only, in RON, with a dot as the decimal separator.

**Per month (both months):**

| Type | Description (amount) | Count | Source |
|---|---|---|---|
| VARIABILE | MEGA IMAGE BUCURESTI (60–180) | 4 | rule |
| VARIABILE | LIDL DISCOUNT (80–250) | 3 | rule |
| VARIABILE | KAUFLAND ROMANIA (100–300) | 2 | rule |
| VARIABILE | OMV PETROM STATIA (200–280) | 2 | rule |
| VARIABILE | METROREX CALATORIE (5–10) | 2 | rule |
| FIXE | ENEL ENERGIE MUNTENIA [150, 190] | 1 | rule |
| FIXE | ENGIE ROMANIA GAZ [90, 110] | 1 | rule |
| FIXE | APA NOVA BUCURESTI [65, 75] | 1 | rule |
| FIXE | NETFLIX.COM [49.99, 49.99] | 1 | rule |
| FIXE | SPOTIFY AB [29.99, 29.99] | 1 | rule |
| VARIABILE | BRUTARIA DE CARTIER (10–30) | 2 | model |
| VARIABILE | BOLT FOOD COMANDA (40–90) | 2 | model |
| VARIABILE | BOLT RIDE CURSA (20–45) | 2 | model |
| VARIABILE | PIATA OBOR (40–120) | 2 | model |
| VARIABILE | PARCARE PUBLICA SECTOR 1 (5–15) | 2 | model |
| FIXE | BISTRO LA COLT [85, 140] | 1 | model |
| FIXE | ASOCIATIA DE PROPRIETARI BL M4 [250, 290] | 1 | model |
| FIXE | RCS RDS INTERNET SI TV [55, 55] | 1 | model |
| FIXE | SALA FITNESS 18GYM [150, 150] | 1 | model |
| FIXE | ICLOUD STORAGE [4.99, 4.99] | 1 | model |

**Month 2 only (spike):** CFR CALATORI BILET 240 ×2, ROVINIETA CNAIR 12 LUNI 140, TAXI AEROPORT OTOPENI 180. All of these are transport and all go to the model.

**Totals:** 2×33 + 4 = **70 transactions**, of which **36 are categorised by rule** and **34 by the model**.

**Expected results**
- Recurring payments: NETFLIX COM, SPOTIFY AB, RCS RDS INTERNET SI TV, SALA FITNESS GYM, ICLOUD STORAGE.
- Unusual spending: only `transport` (about +130%).
- None of the ambiguous descriptions contains a rule key as a substring.

## 6. Measuring the saving
- `pnpm bun` runs Minim (70 model calls) and Bun (34 calls) on the same CSV.
- Tokens are the real counts from `usage_metadata`, read via `includeRaw`. Cost is `calculateCost(numeModelCurat(model_name), in, out)`.
- `ECONOMISIT = MINIM − BUN`; `procent = economie.cost / minim.cost`.
- The assignment says "Masurati", so the saving is measured rather than estimated.
- The README gets a "Rezultate" section with the console output.

## 7. Offline verification (`pnpm verifica`, no API key)
**Test model:** `ModelFals extends BaseChatModel`, copied from the pattern in Lab 14 (`agenticai-lab-multiagent/verificare/test-lab14.ts`).
- `bindTools()` returns `this`.
- `_generate` picks the category from a keyword map in the test.
- It returns an `AIMessageChunk` with `tool_calls: [{ name: "clasificare", args: { categorie }, ... }]`, `usage_metadata: {10, 5, 15}` and `response_metadata.model_name = "claude-haiku-4-5-20251001"`.
- It counts its calls in `apeluri`.

| Group | What it checks |
|---|---|
| A. CSV | CRLF line endings; a comma inside a field throws; a non-numeric amount or one <= 0 throws; a wrong header throws; write then read returns the same rows |
| B. Generator | Same seed gives the same CSV; exactly 70 rows; exactly 2 months; no commas inside fields; the committed CSV matches the generator output |
| C. Rules | MEGA IMAGE → mancare (case-insensitive); BOLT FOOD → null; 36 rows matched by rule, 34 left as null |
| D. Classification | Minim makes 70 calls with every row `sursa: "model"`; Bun makes 34 calls, splits 36/34 and keeps the original order; tokens = 15 × apeluri; `numeModelCurat` handles the haiku and gpt-4o-mini names; cost = apeluri × 0.000035; an empty list makes 0 calls; an invalid category throws; `calculeazaEconomie` is correct |
| E. Report | Correct totals; all 4 categories present; months sorted; amounts rounded |
| F. Detection | `cheieComerciant`; recurring payment within 10% is detected, at 15% it is not, twice in one month is not, one month only is not; unusual spending 100→160 is flagged, 100→150 is not, 0→50 is not, a decrease is not; end to end, the 5 expected recurring payments and exactly `transport` as unusual |

- **Need an API key:** `pnpm minim`, `pnpm bun`, `pnpm avansat`.
- **Do not need a key:** `genereaza`, `verifica`, `tipuri`.

## 8. Implementation order
1. Scaffold the project, copy the `lib` files, then run `pnpm install` and `pnpm tipuri`.
2. Write `schema.ts` and `csv.ts`, plus test group A.
3. Write the generator and `genereaza`, then the CSV, plus test group B.
4. Write `reguli.ts`, plus test group C.
5. Write `consum.ts`, `clasificare.ts` and `ModelFals`, plus test group D. **Risk:** the fake model's structured output may not parse as expected. If so, copy the Lab 14 fake model exactly.
6. Write `raport.ts` and test group E, then `minim.ts`.
7. Write `bun.ts`. In the real run, check that the cost is not shown as "n/a".
8. Write `detectie.ts` and test group F, then `avansat.ts`.
9. Write the README in Romanian: Instalare, Comenzi (with a "Cere chei?" column; on a clash, use `pnpm run bun`), Cum masuram economia, Rezultate, Structura.

**Risks**
- `batch` fails as a whole if a single call errors. This is acceptable: the model's built-in retries plus `MAX_CONCURENTA = 5` are enough.
- Gemini and Ollama do not return a model name. The code falls back to `getActiveModelName`, and Ollama's cost is shown as "n/a".
- RCS RDS may be classified as utilitati or as abonamente. The detectors do not depend on which.

**Out of scope**
LangGraph, createAgent/ReAct, tools/bindTools in app code, middleware, Store/memory, RAG, checkpointers/HITL/streaming, multi-agent, LangSmith/evaluate, LLM judge, evaluation of accuracy against ground truth, caching, provider fallback/routing, `responseFormat`, UI, persisted result files, an `altele` category, income rows, more than 2 months, per-transaction explanations of anomalies, `returnExceptions`.

**Reference files**
- `Curs/agenticai-labstore-langgraphfundamentals/src/lib/{llm,env,afisare}.ts`, `tsconfig.json`, `.gitignore`, `pnpm-workspace.yaml`
- `Curs/agenticai-lab9middleware/src/lib/cost.ts`, `src/middlew/middleware/audit.ts` (numeModelCurat, lines 66–71)
- `Curs/agenticai-lab-multiagent/lib/blog/workflow.ts` (line 77, includeRaw)
- `Curs/agenticai-lab-multiagent/verificare/test-lab14.ts` (lines 41–67, fake model)
- `Curs/agenticai-lab-multiagent/package.json` (pinned versions)

## 9. Changes after the review (THEY OVERRIDE sections 1–8)
Reviewer verdict: **APPROVE WITH CHANGES**. The data math holds: 36 by rule + 34 by model, no substring collisions, and transport always above +50%. Applied changes:

1. **`clasificaCuModel`: validate in code.** Run `schemaClasificare.safeParse(r.parsed)` on every result and throw `Modelul nu a intors o categorie valida pentru "<descriere>"` if it fails, whether `parsed` is null or an invalid value. The generic `withStructuredOutput` may not validate the tool args, and this check also fits «codul decide».
2. **Remove `numeModelCurat`.** `cost.ts` from lab9 already lowercases and matches the longest prefix, so `claude-haiku-4-5-20251001` resolves correctly. Pass the raw name (`response_metadata.model_name ?? response_metadata.model ?? numeModelImplicit`) straight to `calculateCost`. Remove the matching D tests.
3. **Compare costs with a tolerance in the tests.** Use `Math.abs(a - b) < 1e-9`.
4. **Test B, committed CSV vs generator:** compare the PARSED rows (`parseazaCsv(readFileSync(...))` deep-equal to `genereazaTranzactii()`), not the raw text, because of CRLF/autocrlf on Windows.
5. **`.env.example`: one variable per commented line**, for example:
   ```
   # --- Alternativa Gemini ---
   # LLM_PROVIDER=gemini
   # GOOGLE_API_KEY=...
   # GEMINI_MODEL=gemini-2.5-flash
   ```
6. **`calculeazaEconomie` / the comparison in `bun.ts`:** also show the saving in TOKENS (in + out) and its %. Those numbers do not depend on the provider. If `minim.cost === 0` (unknown price or Ollama), show the cost as "n/a" rather than 0%.

Optional suggestions accepted:
- **Drop `cheieComerciant`.** `detecteazaRecurente` groups by `descriere` exactly; the synthetic data has fixed descriptions. The expected recurring payments become `NETFLIX.COM`, `SPOTIFY AB`, `RCS RDS INTERNET SI TV`, `SALA FITNESS 18GYM`, `ICLOUD STORAGE`.
- **Tests:** drop "no field contains a comma" from B, since parsing the committed CSV already proves it. Aim for about 25–30 checks.
- **README:** write `pnpm run bun`, not `pnpm bun`, to avoid confusion with the Bun runtime. Add "(cmd: `copy .env.example .env.local`)" after the `cp` line.
- **`dotenv` 17.4.2** comes from the template, not from multiagent. The version stays the same.
- **`clasificare.ts` header:** add an `ELEMENT NOU:` line covering `.batch(..., { maxConcurrency })` and `includeRaw` for tokens.
- **§5 transport:** the expected growth is between +80% and +225% depending on the random draw, and always above the 50% threshold.
- **FIXE rows:** give each one a fixed day every month (a `zi` field in the list, e.g. Netflix on the 5th), not a random day.
- **`avansat.ts`:** the recurring-payments table gets a CATEGORIE column, because RCS RDS can land in utilitati. Title it `PLATI RECURENTE (abonamente)`.
