// src/verificare/server-fals.ts
//
// ===========================================================================
// SERVER FALS: imita API-ul Anthropic si OpenAI, pe calculatorul nostru
// ===========================================================================
//
// Ca in Lab 16. ModelFals nu ajunge pentru reincercari: fiecare provider citeste
// altfel raspunsul si are propriile reincercari. Aici ruleaza clientii ADEVARATI
// (ChatAnthropic, ChatOpenAI din createModel), doar serverul e fals.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createModel } from "../lib/llm.js";

/** Ce raspunde serverul la o cerere: o categorie, un text liber sau un cod de eroare HTTP. */
export type Raspuns = { categorie: string } | { text: string } | { status: number };

function corp(provider: "anthropic" | "openai", r: { categorie: string } | { text: string }, n: number) {
  if (provider === "anthropic") {
    const bloc =
      "text" in r
        ? { type: "text", text: r.text }
        : { type: "tool_use", id: `toolu_${n}`, name: "clasificare", input: { categorie: r.categorie } };
    return {
      id: `msg_${n}`, type: "message", role: "assistant", model: "claude-haiku-4-5", content: [bloc],
      stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 },
    };
  }
  const content = "text" in r ? r.text : JSON.stringify({ categorie: r.categorie });
  return {
    id: `chatcmpl-${n}`, object: "chat.completion", created: 1, model: "gpt-4o-mini",
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  };
}

/**
 * Porneste serverul, ruleaza `f` cu un model real legat la el si intoarce cate
 * cereri HTTP au ajuns la server. A n-a cerere primeste al n-lea raspuns; dupa
 * ultimul, il repeta.
 */
export async function cuServerFals<T>(
  provider: "anthropic" | "openai",
  raspunsuri: Raspuns[],
  f: (model: ReturnType<typeof createModel>) => Promise<T>,
): Promise<{ cereri: number; rezultat?: T; eroare: string }> {
  let cereri = 0;
  const server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      const r = raspunsuri[Math.min(cereri, raspunsuri.length - 1)];
      cereri++;
      res.writeHead("status" in r ? r.status : 200, { "content-type": "application/json" });
      res.end(JSON.stringify("status" in r ? { error: { type: "simulat", message: `eroare ${r.status}` } } : corp(provider, r, cereri)));
    });
  });
  await new Promise<void>((gata) => server.listen(0, "127.0.0.1", () => gata()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const salvat = { ...process.env };
  if (provider === "anthropic") {
    Object.assign(process.env, { ANTHROPIC_API_KEY: "fals", ANTHROPIC_MODEL: "claude-haiku-4-5", ANTHROPIC_BASE_URL: url });
  } else {
    Object.assign(process.env, { OPENAI_API_KEY: "fals", OPENAI_MODEL: "gpt-4o-mini", OPENAI_BASE_URL: `${url}/v1` });
  }
  delete process.env.LLM_MAX_RETRIES; // verificam valoarea implicita din llm.ts
  try {
    return { rezultat: await f(createModel(provider)), cereri, eroare: "" };
  } catch (e) {
    return { cereri, eroare: (e as Error).message };
  } finally {
    process.env = salvat;
    server.closeAllConnections();
    server.close();
  }
}
