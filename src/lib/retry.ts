// src/lib/retry.ts, pornit din Lab 16 (lib/automatizare/retry.ts)
//
// ===========================================================================
// RETRY CU BACKOFF EXPONENTIAL SI JITTER
// ===========================================================================
//
// Doua feluri de erori:
//   temporara   trece singura: 503, timeout, 429. Merita reincercata, dupa o pauza.
//   permanenta  nu trece: 400, 401, 403. Reincercarea doar repeta eroarea.
//
// Pauza se dubleaza la fiecare incercare (backoff exponential): 500, 1000,
// 2000 ms. Apoi o inmultim cu un factor aleator intre 0,5 si 1,5 (jitter),
// ca apelurile care au picat impreuna sa nu reincerce in aceeasi clipa.
//
// ADAUGAT IN PROIECT: in Lab 16, cine cheama arunca EroarePermanenta. Aici
// eroarea vine direct de la provider, deci o recunoastem dupa codul HTTP.

/** Coduri 4xx care totusi trec singure: timeout, conflict, prea multe cereri. */
const STATUS_TEMPORAR = [408, 409, 429];

export function estePermanenta(e: unknown): boolean {
  const { status, code } = (e ?? {}) as { status?: number; code?: string };
  if (code === "insufficient_quota") return true; // OpenAI: 429, dar contul nu mai are credit
  return typeof status === "number" && status >= 400 && status < 500 && !STATUS_TEMPORAR.includes(status);
}

export type JurnalRetry = (incercare: number, eroare: unknown, pauzaMs: number) => void;

export async function cuRetry<T>(f: () => Promise<T>, max = 4, bazaMs = 500, jurnal?: JurnalRetry): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      if (estePermanenta(e)) throw e; // nu reincercam: ar pica la fel
      if (i + 1 >= max) throw e; // gata, eroarea merge mai departe
      const pauza = Math.round(bazaMs * 2 ** i * (0.5 + Math.random())); // backoff + jitter
      jurnal?.(i + 1, e, pauza);
      await new Promise((r) => setTimeout(r, pauza));
    }
  }
}
