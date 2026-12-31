# Categorisirea unui extras de cont (Minim + Bun + Avansat)

Aplicatie de consola in TypeScript, construita pe sablonul din Lab 12.
Clasifica cheltuielile dintr-un extras de cont in 4 categorii: `mancare`,
`transport`, `utilitati`, `abonamente`.

- **Minim:** toate tranzactiile merg la model, cu LCEL `.batch` si structured output.
- **Bun:** comerciantii cunoscuti sunt clasificati de reguli in cod; la model ajung
  doar tranzactiile ambigue. Economia se masoara din tokenii reali.
- **Avansat:** codul (fara model) detecteaza platile recurente si categoriile care
  au crescut cu peste 50% fata de luna anterioara.

**ATENTIE: doar date sintetice.** `date/tranzactii.csv` este produs de
`src/extras/generator.ts` (samanta fixa 42): 70 de cheltuieli pe 2 luni, 36
prinse de reguli si 34 pentru model. Niciun rand nu vine dintr-un extras real.

## Instalare

```bash
pnpm install
cp .env.example .env.local     # si completeaza cheile
```

(cmd: `copy .env.example .env.local`)

## Comenzi

| Comanda          | Ce face                                                                     | Cere chei?    |
| ---------------- | --------------------------------------------------------------------------- | ------------- |
| `pnpm genereaza` | scrie `date/tranzactii.csv` (70 de tranzactii sintetice)                    | nu            |
| `pnpm verifica`  | 65 de verificari offline, cu model fals si server fals: CSV, generator, reguli, clasificare, raport, detectie, % corect, reincercari, export | nu |
| `pnpm tipuri`    | `tsc --noEmit`                                                              | nu            |
| `pnpm minim`     | Minim: toate tranzactiile la model, raport pe luni si categorii, tokeni     | model de chat |
| `pnpm run bun`   | Bun: reguli + model doar pentru ambigue, comparatie Minim vs Bun            | model de chat |
| `pnpm avansat`   | Avansat: raport, plati recurente, cheltuieli neobisnuite (prag +50%)        | model de chat |
| `pnpm exporta`   | Minim + Bun + Avansat, scrise in `date/rezultate.json` pentru interfata      | model de chat |
| `pnpm ui`        | interfata in Python: rezumat, tranzactii, model, rulare live                | nu            |
| `pnpm verifica:ui` | testele interfetei, fara model                                            | nu            |

Scrieti `pnpm run bun`, nu `pnpm bun`, ca sa nu se confunde cu runtime-ul Bun.

## Ce vezi la rulare

Fiecare comanda afiseaza intai **PASI** (ce face codul, ce face modelul, cu cifrele
reale), apoi **JURNAL TRANZACTII**, cu cine a decis fiecare categorie:

```
  DATA       DESCRIERE                         SUMA RON  CATEGORIE   DECIS DE
  2026-10-01 OMV PETROM STATIA                   237.66  transport   regula "OMV PETROM"
  2026-10-02 BOLT RIDE CURSA                      21.28  transport   model
  2026-10-05 BOLT FOOD COMANDA                    82.13  mancare     model
```

`CE TREBUIE SA VEZI IN CONSOLA`, din antetul fiecarei comenzi, spune ce sa urmaresti.

## Interfata (`pnpm ui`)

Python 3 cu `tkinter`, fara `pip install`. O singura fereastra, cu patru pagini:

| Pagina | Ce arata |
|---|---|
| Rezumat | totalul lunii si diferenta fata de luna anterioara, cheltuiala neobisnuita, categoriile, platile recurente |
| Tranzactii | toate tranzactiile, cu filtre (luna, categorie, cine a decis), cautare (Ctrl+F) si sortare la click pe antet |
| Model | tokenii economisiti, Minim fata de Bun, pasii rularii |
| Rulare | exportul, live: etapele, cate apeluri au raspuns, timpul ramas, tokenii, reincercarile si fiecare tranzactie cu raspunsul ei |

Click pe o categorie din Rezumat deschide tranzactiile ei din luna aleasa.

Interfata citeste `date/rezultate.json` si nu cheama modelul la pornire. «Ruleaza din
nou» porneste `src/comenzi/exporta.ts` (~104 apeluri, peste un minut); daca rularea esueaza sau
e oprita, raman rezultatele vechi. Clasificarea si detectia raman in TypeScript.

Pentru pagina Rulare, interfata porneste exportul cu `--evenimente`: `exporta.ts` scrie
atunci si cate un rand `@@{json}` pentru fiecare etapa si apel (trimis, reincercare,
primit, esuat).

## Cum masuram economia

- `pnpm run bun` ruleaza pe ACELASI CSV varianta Minim (70 de apeluri) si varianta
  Bun (34 de apeluri).
- Tokenii sunt cei reali, din `usage_metadata`, adunati la fiecare apel de un
  callback (`ColectorConsum`, Lab 16). Se numara si raspunsurile respinse de
  validare. Cererile terminate cu eroare nu raporteaza tokeni: apar separat, in PASI.
- Costul este `calculateCost` din `src/lib/cost.ts` (Lab 17).
- `ECONOMISIT = MINIM - BUN`, afisat pentru apeluri, tokeni (in + out) si cost,
  fiecare cu procentul lui. Procentul la tokeni nu depinde de provider.
- Daca pretul modelului nu e cunoscut (de exemplu Ollama), costul se afiseaza `n/a`.

## Reincercari

Un apel esuat se reincearca singur, nu tot batch-ul (`cuRetry`, Lab 16): cel mult 4
incercari, cu pauze de ~0,5, 1 si 2 secunde.

| Ce s-a intamplat | Se reincearca? |
|---|---|
| retea, timeout, 429, 5xx | da |
| categorie inventata, text in loc de JSON | da: validarea e pas in lant |
| 400, 401, 403, 422, cont fara credit | nu: ar pica la fel |

Reincercarile proprii ale LangChain sunt oprite (`LLM_MAX_RETRIES`, implicit 0), ca sa
nu se inmulteasca cu ale noastre.

## Rezultate

Rulare reala pe 2026-12-02 (inainte de trecerea la `cuRetry`), cu `qwen/qwen3.6-35b-a3b` printr-un gateway compatibil
OpenAI (`OPENAI_BASE_URL`, `OPENAI_REASONING_EFFORT=none`). Pretul modelului nu e in
`cost.ts`, deci costul apare `n/a`; economia se vede in apeluri si tokeni.

**Bun (`pnpm run bun`): comparatia Minim vs Bun**

```
DIN REGULI 36 / DIN MODEL 34

                APELURI  TOKENI IN  TOKENI OUT           COST
  MINIM              70      11813         942            n/a
  BUN                34       5739         456            n/a
  ECONOMISIT         36       6074         486            n/a

ECONOMIE TOKENI (in + out): 6560 (51.4%)
ECONOMIE COST:              n/a (pret necunoscut pentru model)

CALITATE: categorii corecte fata de generator (economia nu strica rezultatul?)
CORECT MINIM: 70/70 (100.0%)
CORECT BUN  : 70/70 (100.0%)
```

Calitatea se masoara in cod, ca in Lab 3: generatorul stie categoria corecta a
fiecarui comerciant (eticheta, care NU intra in CSV si nu ajunge la model), iar
`src/extras/evaluare.ts` numara cate categorii date se potrivesc. Fara judecator LLM.
RCS RDS accepta `utilitati` sau `abonamente`, pentru ca ambele sunt rezonabile.
Rezultatul: Bun economiseste ~51% din tokeni fara sa piarda nicio categorie corecta.

**Raportul pe luni (identic la Minim si Bun)**

```
LUNA 2026-10                          LUNA 2026-11
  CATEGORIE      NR    TOTAL RON        CATEGORIE      NR    TOTAL RON
  mancare        16      1920.21        mancare        16      1635.77
  transport       8       526.39        transport      12      1439.32
  utilitati       5       610.00        utilitati       5       720.00
  abonamente      4       234.97        abonamente      4       234.97
  TOTAL LUNA             3291.57        TOTAL LUNA             4030.06
```

**Avansat (`pnpm avansat`)**

```
PLATI RECURENTE (abonamente)
  COMERCIANT                       CATEGORIE    LUNI               SUME RON
  ICLOUD STORAGE                   abonamente   2026-10, 2026-11   4.99, 4.99
  NETFLIX.COM                      abonamente   2026-10, 2026-11   49.99, 49.99
  RCS RDS INTERNET SI TV           utilitati    2026-10, 2026-11   55.00, 55.00
  SALA FITNESS 18GYM               abonamente   2026-10, 2026-11   150.00, 150.00
  SPOTIFY AB                       abonamente   2026-10, 2026-11   29.99, 29.99

CHELTUIELI NEOBISNUITE (prag +50%)
  CATEGORIE    LUNI                   ANTERIOR       ACUM  CRESTERE
  transport    2026-10 -> 2026-11       526.39    1439.32     +173%
```

Observatii:
- Minim si Bun dau acelasi raport: regulile din cod nu schimba rezultatul, doar
  scot din drum 36 de apeluri la model (51.4% tokeni economisiti).
- RCS RDS a fost pus de model la `utilitati`; detectia de recurente il prinde
  oricum, pentru ca regula ei e in cod si nu depinde de categorie.

## Lista de verificare (dovada din consola)

Fiecare cerinta din enunt, cu comanda si linia din consola care o dovedeste.
Iesirile sunt din rularile reale de pe 2026-12-02 (vezi Rezultate).

| # | Cerinta | Comanda | Dovada din consola |
|---|---|---|---|
| 1 | Minim: cel putin 50 de tranzactii sintetice | `pnpm genereaza` | `TOTAL TRANZACTII   70` |
| 2 | Minim: CSV simplu, fara virgule in campuri, citit cu `split` | `pnpm verifica` | `ok    virgula intr-un camp: eroare cu numarul liniei` si `ok    date/tranzactii.csv este identic cu generatorul` |
| 3 | Minim: clasificare in `batch` cu structured output | `pnpm minim` | `PAS 3: model: .batch cu 70 tranzactii (maxConcurrency 5, ...), structured output...` |
| 4 | Minim: raport pe categorii in consola | `pnpm minim` | tabelul `LUNA 2026-10` / `LUNA 2026-11` cu `CATEGORIE  NR  TOTAL RON` |
| 5 | Bun: regulile sigure in cod, la model doar cele ambigue | `pnpm run bun` | `PAS 1 BUN: reguli in cod: 36 tranzactii prinse ..., 34 ambigue merg la model` si `DIN REGULI 36 / DIN MODEL 34` |
| 6 | Bun: cat cost economisim (masurat) | `pnpm run bun` | `ECONOMIE TOKENI (in + out): 6560 (51.4%)` (cost `n/a`: pret necunoscut pentru model) |
| 7 | Bun: economia nu strica rezultatul | `pnpm run bun` | `CORECT MINIM: 70/70 (100.0%)` si `CORECT BUN  : 70/70 (100.0%)` |
| 8 | Avansat: abonamente recurente | `pnpm avansat` | `PAS 6: detectie plati recurente ... -> 5 gasite` + tabelul `PLATI RECURENTE` |
| 9 | Avansat: cheltuieli neobisnuite fata de luna anterioara | `pnpm avansat` | `transport    2026-10 -> 2026-11       526.39    1439.32     +173%` |
| 10 | Doar date sintetice | `src/extras/generator.ts` | antetul `ATENTIE: doar date sintetice`; samanta fixa 42 |

## Nu e verificat aici

- **Calitatea altor modele.** Doar `qwen/qwen3.6-35b-a3b` a fost rulat real; alt model
  poate pune altfel categoriile ambigue (ex. RCS RDS). `% corect` o arata imediat.
- **Costul in bani.** Pretul modelului nu e in `cost.ts`, deci costul apare `n/a`;
  economia e dovedita in apeluri si tokeni. Cu un model din tabel (ex. `claude-haiku-4-5`)
  apare si costul.
- **Alte providere** (Anthropic, Gemini, Ollama, Azure): codul e cel din curs, dar
  nu au fost rulate in acest proiect.
- **Date reale.** Intentionat: doar date sintetice.
- **Reincercarile pe un model real.** Sunt verificate cu clientii reali Anthropic si
  OpenAI, dar pe un server fals local.

## Capcane

| Capcana | Ce se intampla | Ce faci |
|---|---|---|
| Qwen3 cu "thinking" pornit | JSON-ul ajunge in campul de reasoning, `content` e gol: `Unexpected end of JSON input` | `OPENAI_REASONING_EFFORT=none` in `.env.local` |
| `method: "functionCalling"` pe gateway | `400 Invalid tool_choice type: 'object'` | ramai pe metoda implicita (json_schema) a lui `withStructuredOutput` |
| URL-ul gateway-ului fara `/api` (Open WebUI) | `/v1/models` intoarce o pagina HTML, nu JSON | `OPENAI_BASE_URL=https://.../api` |
| Reincercari pe doua niveluri (LangChain + ale noastre) | se inmultesc: 21 de cereri si ~5 minute pentru o tranzactie, la 500 | un singur nivel: `cuRetry`, cu `LLM_MAX_RETRIES` 0 |
| Validare zod dupa reincercare | la Anthropic, o categorie inventata oprea tot batch-ul din prima | validarea e pas in lant (`creeazaLant`) |
| Variabila setata deja in terminal (ex. `ANTHROPIC_BASE_URL`) | ignora valoarea din `.env.local` | `env.ts` incarca `.env.local` cu `override: true` |
| Acces blocat la gateway | `403 Forbidden ... contact your system administrator` (Cloudflare Access), chiar si la `/api/models` | nu e din cod: verifica reteaua/VPN-ul firmei sau sesiunea de acces |
| `pnpm bun` | se poate confunda cu runtime-ul Bun | scrie `pnpm run bun` |

## Structura

```
date/tranzactii.csv         extrasul sintetic (generat, determinist)
date/rezultate.json         ultima rulare `pnpm exporta`, citita de interfata
src/
  lib/
    llm.ts                  modelul de chat, copiat din curs (+ LLM_MAX_RETRIES, URL-uri de gateway)
    env.ts, afisare.ts      .env.local / .env, titlu()
    cost.ts                 preturi si calculateCost, copiat din Lab 17
    consum.ts               ColectorConsum (tokeni si cost), economia Minim vs Bun
    retry.ts                cuRetry, pornit din Lab 16
  extras/
    schema.ts               CATEGORII, schema zod de clasificare, tipurile
    csv.ts                  citire cu split(","), scriere
    generator.ts            generatorul determinist (mulberry32, samanta 42)
    reguli.ts               comerciantii cunoscuti -> categorie (in cod)
    clasificare.ts          lantul LCEL, batch, categoriseazaMinim / categoriseazaBun
    raport.ts               totaluri pe luna si pe categorie
    detectie.ts             plati recurente, cheltuieli neobisnuite
    evaluare.ts             % corect fata de categoria cunoscuta din generator
    export.ts               toate rezultatele intr-un obiect, pentru interfata
  comenzi/
    genereaza.ts, minim.ts, bun.ts, avansat.ts, exporta.ts
  verificare/
    test-extras.ts          verificarile offline
    model-fals.ts           modele false, dupa cuvinte cheie
    server-fals.ts          imita API-ul Anthropic si OpenAI, pentru reincercari
ui/
  app.py                    fereastra, navigarea, «Ruleaza din nou»
  pagini.py                 paginile Rezumat, Tranzactii, Model
  rulare.py                 pagina Rulare
  proces.py                 starea unei rulari, din evenimentele exportului
  desen.py                  culori, numere in format romanesc, butoane, filtre, carduri
  rezultate.py              citirea JSON-ului si procesul de export
  test_ui.py                testele interfetei
docs/                       planul si cercetarea
```
