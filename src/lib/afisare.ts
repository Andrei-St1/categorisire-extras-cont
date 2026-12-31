// src/lib/afisare.ts
//
// Functii mici de afisare in consola, ca demo-urile sa ramana lizibile.
// Nu fac nimic didactic, doar formateaza.

/** Titlu de sectiune. */
export function titlu(text: string): void {
  console.log(`\n${"=".repeat(72)}\n${text}\n${"=".repeat(72)}`);
}

/** Jurnal de pasi: fiecare apel afiseaza "PAS n [eticheta]: text", numerotat automat. */
export function creeazaJurnal(eticheta = ""): (text: string) => void {
  let pas = 0;
  return (text) => console.log(`  PAS ${++pas}${eticheta ? ` ${eticheta}` : ""}: ${text}`);
}
