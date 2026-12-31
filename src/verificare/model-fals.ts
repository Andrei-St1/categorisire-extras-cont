// src/verificare/model-fals.ts
//
// ===========================================================================
// MODELE FALSE: clasifica dupa cuvinte cheie, fara chei si fara cost
// ===========================================================================
//
// Ca in Lab 14 si 16. Verificam MECANISMUL (batch, tokeni, reincercari), nu
// calitatea unui model real.
//   ModelFals       raspunde cu un tool call "clasificare" si tokeni ficsi (10 / 5)
//   ModelInstabil   pica primele N apeluri (ex. timeout), apoi raspunde normal

import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessageChunk, type BaseMessage } from "@langchain/core/messages";
import type { ChatResult } from "@langchain/core/outputs";
import type { Categorie } from "../extras/schema.js";

// Categoria aleasa de modelul fals, dupa cuvinte cheie din descriere.
const CUVINTE: [string, Categorie][] = [
  ["MEGA", "mancare"], ["LIDL", "mancare"], ["KAUFLAND", "mancare"], ["BRUTARIA", "mancare"],
  ["FOOD", "mancare"], ["PIATA", "mancare"], ["BISTRO", "mancare"],
  ["OMV", "transport"], ["METROREX", "transport"], ["RIDE", "transport"], ["PARCARE", "transport"],
  ["CFR", "transport"], ["ROVINIETA", "transport"], ["TAXI", "transport"],
  ["ENEL", "utilitati"], ["ENGIE", "utilitati"], ["APA NOVA", "utilitati"], ["ASOCIATIA", "utilitati"], ["RCS", "utilitati"],
  ["NETFLIX", "abonamente"], ["SPOTIFY", "abonamente"], ["FITNESS", "abonamente"], ["ICLOUD", "abonamente"],
];
export const dupaCuvinte = (text: string): string => CUVINTE.find(([c]) => text.includes(c))?.[1] ?? "mancare";

export class ModelFals extends BaseChatModel {
  apeluri = 0;
  constructor(private alege: (text: string) => string = dupaCuvinte) {
    super({});
  }
  _llmType() {
    return "fals-clasificare";
  }
  bindTools() {
    return this;
  }
  async _generate(mesaje: BaseMessage[]): Promise<ChatResult> {
    this.apeluri++;
    const text = mesaje.find((m) => m.getType() === "human")?.text ?? "";
    // AIMessageChunk, nu AIMessage: implementarea de baza a lui withStructuredOutput accepta doar chunk-uri.
    const mesaj = new AIMessageChunk({
      content: "",
      tool_calls: [{ name: "clasificare", args: { categorie: this.alege(text) }, id: crypto.randomUUID(), type: "tool_call" }],
      id: crypto.randomUUID(),
      usage_metadata: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
      response_metadata: { model_name: "claude-haiku-4-5-20251001" },
    });
    return { generations: [{ text: "", message: mesaj }] };
  }
}

export class ModelInstabil extends ModelFals {
  constructor(private erori: number) {
    super();
  }
  async _generate(mesaje: BaseMessage[]): Promise<ChatResult> {
    if (this.erori-- > 0) throw new Error("timeout simulat");
    return super._generate(mesaje);
  }
}
