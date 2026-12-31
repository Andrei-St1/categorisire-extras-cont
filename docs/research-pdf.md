# Research: lab PDFs (L5, L6, L12 in detail; the rest skimmed)

## L5: LCEL architecture
- Every Runnable has `.invoke` / `.stream` / `.batch`. The PDF says `.batch()` runs calls in parallel "nativ, cu control pe concurenta", e.g. `pipeline.batch(listaTichete)`.
- None of the PDFs show `maxConcurrency`. The standard LangChain JS form is `lant.batch(inputs, { maxConcurrency: 5 })`.
- Prompt and chain: `ChatPromptTemplate.fromMessages([["system", ...], ["human", "{tichet}"]])` piped into `createModel(readProviderFromEnv()).withStructuredOutput(Triaj, { name: "triaj" })`. This is the closest template for our project. Source: `agentic-ai-lab5/lib/triaj-chain.ts`.
- Rule from the PDF: "Incepe cu LCEL. Treci la graf/agent DOAR cand ai nevoie de bucla sau de stare." It lists batch extraction as an LCEL use case.

## L6: Structured output (Block A only)
- `model.withStructuredOutput(ZodSchema)`, with `.describe()` on every field and `z.enum` for categories.
- "structured output e function calling". Avoid `responseFormat` (native JSON mode).
- Tools, `bindTools` and the manual tool loop are NOT needed.

## L12: «Modelul extrage, codul decide»
- Source: `Lab12-Partea2`, slide 13.
  ```ts
  export function aplicaReguli(t: Triaj) {
    if (t.categorie === 'facturare' && t.prioritate === 'joasa')
      return { triaj: { ...t, prioritate: 'medie' }, motiv: '...' };
    return { triaj: t };
  }
  ```
- "Un prompt este o rugaminte... O regula in cod se aplica de fiecare data si se poate testa." "Invariantul merge in cod, judecata merge la model."
- Recap: "Clasificarea vine de la model; regula de business si drumul sunt in cod si se testeaza fara model."
- Code precedent: `aplicaRecurenta(t, istoric)` with `PRAG_RECURENTA`, written as a pure function that can be tested without a model.
- For us:
  - A pure `regulaComerciant(tx)` maps known merchants to a category.
  - Only unmatched rows go to `.batch`.
  - Each result carries `sursa: "regula" | "model"`.
  - Recurring-subscription and anomaly detection are done in code.

## Tokens and cost
- L3: `res.usage_metadata ?? {input_tokens:0, output_tokens:0}` → `calculateCost(modelName, in, out)` (`lib/cost.ts`, `PRICING_PER_M_TOKENS` in USD per 1M tokens; returns 0 for an unknown model, and `formatCost` prints "n/a" in that case).
- L9/10 trap: providers return model names with a date suffix (`claude-haiku-4-5-20251001`). The name has to be cleaned first, or the price lookup returns 0.
- `withStructuredOutput` does not return usage data. Pass `{ includeRaw: true }`, then read `r.parsed` and `r.raw.usage_metadata`.
- Formula: `in/1e6 * pret_in + out/1e6 * pret_out`. Haiku 4.5 costs $1 / $5 per 1M tokens.
- L9/10 `costGuard` used a pure, tested `esteSimpla()` to choose between a cheap and an expensive model. That is the same idea as "cost economisit".

## Model setup
- `createModel(readProviderFromEnv())`, with `LLM_PROVIDER` set to anthropic, gemini, openai or ollama.
  - Anthropic: `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL=claude-haiku-4-5` (the default).
  - Gemini: `GOOGLE_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash`.
  - OpenAI: `OPENAI_API_KEY` and `OPENAI_MODEL`.
- Keys go in `.env.local`, created with `cp .env.example .env.local`.

## Course conventions
- Offline verification lives in `src/verificare/test-*.ts`. It uses a hand-written `verifica(nume, conditie, detaliu)` that prints `ok` / `PICAT` (no vitest). Fakes come from `FakeToolCallingModel({ structuredResponse })` in `"langchain"`.
- The README has a "Comenzi" table with a "Cere chei?" column.
- Classification is evaluated against ground truth and reported as % correct, not with an LLM judge. Use 10–20 labelled examples.
- "Dovada, nu impresia": back claims with excerpts from console output.

## Scope creep: do NOT add
LangGraph StateGraph, createAgent/ReAct, tools/bindTools, middleware, Store/memory, RAG/embeddings, checkpointers/HITL/streaming, multi-agent/deep agents, LiteLLM, LangSmith/evaluate(), caching, Next.js UI, LLM-as-judge, provider fallback/routing, `responseFormat`.
