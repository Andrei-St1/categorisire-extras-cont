# Research: lab code conventions (`Curs/`)

## Labs
| Folder | Type | Run |
|---|---|---|
| agenticai-lab1, lab1-chat, lab3, agentic-ai-lab4, agentic-ai-lab5 | Next.js | `pnpm dev` |
| agenticai-lab7recap | console (English code) | `tsx src/*.ts` |
| agenticai-lab9middleware | console, middleware/cost demos | `pnpm demoN` |
| **agenticai-labstore-langgraphfundamentals** (Lab 12) | **console — best template** | `pnpm demoN / exercitiu / verifica / tipuri` |
| agenticai-rag1, langsmithdemo, multiagent, deepagents-1/2, persistenta-hitl-streaming | Next.js + scripts | `pnpm dev`, `verifica`, ... |

No CSV files and no CSV reader exist in any lab. The `.batch()` method is shown only in teaching code (`agentic-ai-lab5/lib/tmp/runnable-demo.ts`), so it counts as an "ELEMENT NOU".

## Template: Lab 12 (`agenticai-labstore-langgraphfundamentals`)
- `package.json`: `"type": "module"`, scripts `tsx src/...`. Dependencies: `@langchain/core`, `langchain`, `@langchain/{anthropic,google-genai,openai,ollama}`, `dotenv`, `zod`. Dev dependencies: `tsx`, `typescript`, `@types/node`. Newer labs pin exact versions: core 1.2.17, langchain 1.5.16, anthropic 1.5.12, openai 1.6.2, google-genai 2.3.2, ollama 1.3.0, zod 4.6.7, dotenv 17.4.2, tsx 4.23.15.
- `tsconfig.json`: ES2022, ESNext, `moduleResolution` Bundler, strict, `noEmit`, include `src/**/*`.
- `pnpm-workspace.yaml` (`allowBuilds: esbuild: true`). Only needed if esbuild is used.
- `.gitignore`: node_modules, `.env*` with `!.env.example`, keys, build output, logs, OS files.
- `.env.example`, comments in Romanian without diacritics: `LLM_PROVIDER=anthropic`, `ANTHROPIC_API_KEY=`, `ANTHROPIC_MODEL=claude-haiku-4-5`, plus optional variables with comments.
- Layout:
  - `src/lib/`: `llm.ts` (shared factory, copied), `env.ts`, `afisare.ts`, `cost.ts`.
  - `src/<domain>/`: `schema.ts` (zod) and pure logic.
  - `src/exercitiu/`: skeleton with TODO markers.
  - `src/verificare/test-*.ts`: offline checks with fake models, no API keys.
- Root `exercitiu/*.txt`: assignment text. Sections: CONTEXT DE BUSINESS, CE FACETI, LISTA DE VERIFICARE.
- README in Romanian with sections `# Titlu`, `## Instalare` (`pnpm install`, `cp .env.example .env.local`), `## Comenzi` (table: Comanda | Ce face | Cere chei?), `## Structura` (tree).

## Model / env
- `src/lib/llm.ts`, copied from the course: `readProviderFromEnv()`, `createModel(provider)`, `getActiveModelName(provider)`. Providers: anthropic, gemini, openai, xai, ollama, azureopenai. Matching env vars: `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL`, `GOOGLE_API_KEY`/`GEMINI_MODEL`, `OPENAI_API_KEY`/`OPENAI_MODEL`, ...
- `src/lib/env.ts`, imported first in every entry file (`import "../lib/env.js"`):
  ```ts
  import { config } from "dotenv";
  config({ path: ".env.local", quiet: true });
  config({ quiet: true });
  ```

## Code patterns
- **Structured output:** `model.withStructuredOutput(schema, { name: "triaj" })`. Zod enums without diacritics, each field with `.describe()`.
- **Tokens from structured output:** pass `includeRaw: true`, then read `r.parsed` and `r.raw.usage_metadata.{input_tokens,output_tokens,total_tokens}`. Fall back to `?? 0`, because some providers leave `usage_metadata` out.
- **Tokens across `.batch`:** callback `ColectorConsum extends BaseCallbackHandler` (`handleLLMEnd`). Source: `agenticai-lab-deepagents2-multiagentic/lib/consum.ts`.
- **Estimate without a model:** characters / 4, always labelled as an estimate.
- **Cost:** `src/lib/cost.ts` (`agenticai-lab9middleware/src/lib/cost.ts`) with `PRICING_PER_M_TOKENS`, `calculateCost(model,in,out)`, `formatCost()`.
- **Reading files:** `readFileSync(path, "utf8")`, path relative to the cwd.
- **Console output:** `titlu()` prints a header line of `=` repeated 72 times, tables use `padEnd`/`padStart`, labels are uppercase, and every script ends with `main().catch(console.error)`.

## "Modelul extrage, codul decide" in the labs
- `src/triaj/graf-triaj.ts` `aplicaReguli()`: "Regula de business, in COD, nu in prompt".
- `src/triaj/triaj-cu-memorie.ts` `aplicaRecurenta(t, istoric)` with `PRAG_RECURENTA = 2`. This is the closest existing match to recurring-subscription detection, and it is a pure function that can be tested without a model.
- `exercitiu/Exercitiu-Graf.txt` point 4: run the check BEFORE the model call to save that call.

## Style
- Romanian identifiers, comments and output, no diacritics (Lab 12/13 style). Enum values have no diacritics.
- ESM, imports with a `.js` extension, kebab-case file names.
- File header: `// src/path.ts`, a block of `=` lines, the TITLE, `Rulare: pnpm x`, then CE FACE / ELEMENT NOU.
- Domain logic lives in pure exported functions. Model-dependent code takes `model: BaseChatModel` as a parameter so tests can pass in fakes.
- Script names: `demoN`, `exercitiu`, `verifica`, `tipuri` (`tsc --noEmit`).
