// src/lib/consum.ts
//
// ===========================================================================
// CONSUM: tokeni REALI si cost, adunati de un callback la fiecare apel
// ===========================================================================
//
// CE FACE
//   ColectorConsum este callback handler-ul din Lab 16 si 17, redus la un singur
//   model. LangChain ii cheama metodele la FIECARE apel de model, deci numaram si
//   raspunsurile pe care validarea le-a respins si le-am reincercat: si ele costa.
//     handleChatModelStart  numele modelului din configurare (ls_model_name)
//     handleLLMEnd          raspunsul, cu usage_metadata (tokeni)
//     handleLLMError        cererea a esuat: nu stim tokenii, o numaram separat
//                           (la OpenAI, aici ajunge si un raspuns cu JSON stricat)
//   Costul se calculeaza apel cu apel, cu calculateCost din cost.ts.

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import type { Serialized } from "@langchain/core/load/serializable";
import type { BaseMessage } from "@langchain/core/messages";
import type { ChatGeneration, LLMResult } from "@langchain/core/outputs";
import { calculateCost, formatCost } from "./cost.js";

/** apeluri = raspunsuri primite; esuate = cereri terminate cu eroare, fara tokeni raportati. */
export type Consum = { apeluri: number; esuate: number; tokeniIntrare: number; tokeniIesire: number; cost: number };

export const CONSUM_ZERO: Consum = { apeluri: 0, esuate: 0, tokeniIntrare: 0, tokeniIesire: 0, cost: 0 };

type MesajCuConsum = {
  usage_metadata?: {
    input_tokens?: number;
    output_tokens?: number;
    input_token_details?: { cache_read?: number; cache_creation?: number };
  };
  response_metadata?: { model_name?: string; model?: string };
};

/**
 * Din Lab 9 (audit.ts). Providerii lipesc data la numele modelului
 * ("claude-haiku-4-5-20251001"), iar cost.ts cauta numele exact: fara pasul
 * asta, costul ar iesi 0.
 */
export function numeModelCurat(brut: string): string {
  return brut
    .replace(/-\d{4}-\d{2}-\d{2}$/, "") // Azure/OpenAI: gpt-4o-mini-2024-07-18
    .replace(/-\d{8}$/, "") // Anthropic: claude-haiku-4-5-20251001
    .toLowerCase();
}

export class ColectorConsum extends BaseCallbackHandler {
  name = "colector-consum";
  // CAPCANA: implicit, LangChain ruleaza callback-urile in fundal, deci total()
  // ar putea fi citit inainte de ultimul apel numarat. Asa, sunt asteptate.
  awaitHandlers = true;
  private modelPeApel = new Map<string, string>();
  private consum: Consum = { ...CONSUM_ZERO };

  constructor(private numeModelImplicit: string) {
    super();
  }

  // Semnatura vine din BaseCallbackHandler; ne trebuie doar runId si metadata.
  override async handleChatModelStart(
    _llm: Serialized,
    _mesaje: BaseMessage[][],
    runId: string,
    _parentRunId?: string,
    _extraParams?: Record<string, unknown>,
    _tags?: string[],
    metadata?: Record<string, unknown>,
  ) {
    this.modelPeApel.set(runId, String(metadata?.ls_model_name ?? this.numeModelImplicit));
  }

  override async handleLLMEnd(rezultat: LLMResult, runId: string) {
    const generare = rezultat.generations[0]?.[0] as ChatGeneration | undefined;
    const mesaj = generare?.message as MesajCuConsum | undefined;
    const usage = mesaj?.usage_metadata;
    const intrare = usage?.input_tokens ?? 0;
    const iesire = usage?.output_tokens ?? 0;
    const cache = {
      cititi: usage?.input_token_details?.cache_read ?? 0,
      scrisi: usage?.input_token_details?.cache_creation ?? 0,
    };
    // Numele din raspuns e cel taxat; Gemini si Ollama nu il trimit mereu.
    const nume =
      mesaj?.response_metadata?.model_name ??
      mesaj?.response_metadata?.model ??
      this.modelPeApel.get(runId) ??
      this.numeModelImplicit;

    this.consum.apeluri++;
    this.consum.tokeniIntrare += intrare;
    this.consum.tokeniIesire += iesire;
    this.consum.cost += calculateCost(numeModelCurat(nume), intrare, iesire, cache);
  }

  override async handleLLMError() {
    this.consum.esuate++;
  }

  /** Consumul adunat pana acum. */
  total(): Consum {
    return { ...this.consum };
  }
}

/** Cat economiseste Bun fata de Minim: apeluri, tokeni si cost, plus procentele. */
export type Economie = Omit<Consum, "esuate"> & { tokeni: number; procentTokeni: number; procent: number };

export function calculeazaEconomie(minim: Consum, bun: Consum): Economie {
  const tokeniMinim = minim.tokeniIntrare + minim.tokeniIesire;
  const tokeni = tokeniMinim - (bun.tokeniIntrare + bun.tokeniIesire);
  const cost = minim.cost - bun.cost;
  return {
    apeluri: minim.apeluri - bun.apeluri,
    tokeniIntrare: minim.tokeniIntrare - bun.tokeniIntrare,
    tokeniIesire: minim.tokeniIesire - bun.tokeniIesire,
    cost,
    tokeni,
    procentTokeni: tokeniMinim === 0 ? 0 : (tokeni / tokeniMinim) * 100,
    // pret necunoscut sau Ollama: costul e 0, procentul nu are sens (se afiseaza n/a)
    procent: minim.cost === 0 ? 0 : (cost / minim.cost) * 100,
  };
}

export function afiseazaConsum(eticheta: string, c: Consum): void {
  console.log(
    `${eticheta}: ${c.apeluri} apeluri | tokeni in ${c.tokeniIntrare} | tokeni out ${c.tokeniIesire} | cost ${formatCost(c.cost)}` +
      `   (tokeni reali din usage_metadata)`,
  );
}
