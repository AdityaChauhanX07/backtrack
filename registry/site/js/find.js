import { plain } from "./olpk/vocab.js";

// The desk whose longest alias appears in the place wins, so "library café kiosk" is the
// library's and not a café's.
export function deskFor(place, desks) {
  const said = ` ${plain(place)} `;
  let best = null;
  let length = 0;
  for (const desk of desks) {
    for (const alias of [desk.name, ...desk.covers, ...desk.matches].map(plain)) {
      if (alias.length > length && said.includes(` ${alias} `)) {
        best = desk;
        length = alias.length;
      }
    }
  }
  return best;
}

export async function loadDesks() {
  const response = await fetch(new URL("../desks.json", import.meta.url));
  if (!response.ok) throw new Error("The list of desks can't be read right now.");
  return (await response.json()).desks;
}
