// src/lib/env.ts
//
// Incarca variabilele de mediu din .env.local (ca in Lab 11), apoi din .env.
// .env.local CASTIGA si fata de variabilele deja setate in terminal
// (override), ca setarile proiectului sa nu fie ignorate. .env nu suprascrie.
// Se importa PRIMUL in fiecare comanda: import "../lib/env.js";

import { config } from "dotenv";

config({ path: ".env.local", quiet: true, override: true });
config({ quiet: true });
