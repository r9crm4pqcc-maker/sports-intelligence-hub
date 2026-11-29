// Colorology — numbers come from the user's COLORS & NUMEROLOGY & COLOR CODE table
// (ground truth, written "compound/reduced", e.g. 25/7, or a single number such as 11).
// Colors that are not in that table fall back to Pythagorean numerology of the name.
// 11, 22, 28 and 33 are kept whole; 20 is a hidden 11 (never reduces to 2).

import { pythagoreanValue } from "./numerology";

export interface ColorEntry {
  name: string;
  number: number;      // energy used for matching (the value after the slash, or the single number)
  compound: number;    // the compound written in the table (25 in 25/7)
  hex: string;
  category: "black" | "grey" | "white" | "rainbow" | "metal" | "gem" | "neon" | "rare";
  friendly: boolean; // in the 11/1/3/7/28/8 stack
  enemy: boolean;    // 9 energy
  fromTable: boolean; // true = number is from the user's table, false = computed fallback
}

const F = new Set([11, 1, 3, 7, 28, 8]);
const KEEP_COMPOUND = new Set([11, 22, 33, 28]);

/** Pythagorean fallback for colors that are not in the user's table. */
export function colorNumber(name: string): { number: number; compound: number } {
  const { compound, reduced } = pythagoreanValue(name);
  return { number: KEEP_COMPOUND.has(compound) ? compound : reduced, compound };
}

/** value is the table's own text: "25/7" → compound 25, number 7; "11" → 11 and 11. */
function mk(name: string, value: string, hex: string, category: ColorEntry["category"]): [string, ColorEntry] {
  const [c, r] = value.split("/").map(Number);
  const number = r ?? c;
  return [
    name.toLowerCase(),
    { name, number, compound: c, hex, category, friendly: F.has(number), enemy: number === 9, fromTable: true },
  ];
}
/** Not in the user's table → computed from the name. */
function mkp(name: string, hex: string, category: ColorEntry["category"]): [string, ColorEntry] {
  const { number, compound } = colorNumber(name);
  return [
    name.toLowerCase(),
    { name, number, compound, hex, category, friendly: F.has(number), enemy: number === 9, fromTable: false },
  ];
}

export const COLOR_MAP: Record<string, ColorEntry> = Object.fromEntries([
  // Blacks
  mk("Black","11","#000000","black"), mk("Light Black","4","#454545","black"),
  mk("Matte Black","25/7","#28282B","black"), mk("Licorice","47/11","#1B1212","black"),
  mk("Jet Black","19/1","#343434","black"), mk("Asphalt","5","#0C0404","black"),
  mk("Eerie Black","44/8","#1B1B1B","black"),
  // Greys
  mk("Grey","28","#808080","grey"), mk("Gray","28","#808080","grey"),
  mk("Light Grey","57/3","#D3D3D3","grey"), mk("Abbey","8","#494F55","grey"),
  mk("Abbey Grey","8","#494F55","grey"),
  mk("Ash Grey","11","#666362","grey"), mk("Granite","38/11","#676767","grey"),
  mk("Steel","7","#777B7E","grey"), mk("Moon Grey","49/4","#909090","grey"),
  mk("Fossil","8","#7D7981","grey"), mkp("Charcoal","#36454F","grey"),
  // Whites / lights
  mk("Light","11","#FFFFFF","white"),
  mk("White","11","#FFFFFF","white"), mk("Ice Blue","3","#BDDEEC","white"),
  mk("Sky Blue","5","#87CEEB","white"), mk("Ivory","8","#FFFFF0","white"),
  mk("Eggshell","3","#F0EAD6","white"), mk("Baby Powder","3","#FEFEFA","white"),
  mk("Off White","11","#FAF9F6","white"), mk("Mint Cream","6","#F5FFFA","white"),
  mk("Azure","8","#F0FFFF","white"), mkp("Cream","#FFFDD0","white"),
  // Rainbow spectrum
  mk("Rainbow","37/1","#FFFFFF","rainbow"),
  mk("Red","9","#FF0000","rainbow"), mk("Orange","33","#FFA500","rainbow"),
  mk("Yellow","29/11","#FFFF00","rainbow"), mk("Green","31/4","#008000","rainbow"),
  mk("Blue","13/4","#0000FF","rainbow"), mkp("Navy","#000080","rainbow"),
  mkp("Royal Blue","#4169E1","rainbow"), mkp("Light Blue","#ADD8E6","rainbow"),
  mkp("Turquoise","#40E0D0","rainbow"), mkp("Teal","#008080","rainbow"),
  mkp("Indigo","#4B0082","rainbow"), mkp("Crimson","#DC143C","rainbow"),
  mk("Purple","34/7","#A020F0","rainbow"), mk("Violet","29/11","#8F00FF","rainbow"),
  mk("Pink","15/6","#FFC0CB","rainbow"),
  // Metals (the table gives numbers only; swatch colors are display-only)
  mk("Gold","20/11","#FFD700","metal"), mk("Silver","4","#C0C0C0","metal"),
  mk("Copper","1","#B87333","metal"), mk("Bronze","8","#CD7F32","metal"),
  mk("Iron","11","#A19D94","metal"), mk("Brass","5","#B5A642","metal"),
  mk("Aluminum","5","#A9A9A9","metal"), mk("Titanium","8","#878681","metal"),
  mk("Platinum","7","#E5E4E2","metal"), mkp("Iridescent","#C9E4F6","metal"),
  mk("Zinc","7","#BAC4C8","metal"), mk("Tin","7","#D3D4D5","metal"),
  mk("Nickel","9","#727472","metal"), mk("Mercury","4","#B8B8B8","metal"),
  mk("Lithium","11","#CC80FF","metal"), mk("Cobalt","8","#0047AB","metal"),
  mk("Sodium","9","#AB5CF2","metal"),
  // Gems
  mk("Emerald","4","#50C878","gem"), mk("Amethyst","3","#9966CC","gem"),
  mk("Diamond","33/6","#B9F2FF","gem"), mk("Ruby","3","#9B111E","gem"),
  mk("Sapphire","11","#0F52BA","gem"), mk("Garnet","11","#733635","gem"),
  mk("Opal","8","#A8C3BC","gem"), mk("Lapis Lazuli","3","#26619C","gem"),
  // Rare colors
  mk("Bleu Nattier","1","#9CC2BF","rare"), mk("Lusty Gallant","1","#FFCCCC","rare"),
  mk("Incarnadine","3","#AA0022","rare"), mk("Gingerline","1","#FFDD11","rare"),
  mk("Gamboge","33/6","#E49B0F","rare"), mk("Falu Red","4","#801818","rare"),
  mk("Drunk-Tank Pink","11","#FF91AF","rare"), mk("Drake's Neck","1","#31668A","rare"),
  mk("Amaranth","4","#E52B50","rare"),
  // Neons
  mk("Neon","3","#39FF14","neon"),
  mk("Neon Red","3","#FF3131","neon"), mk("Neon Orange","9","#FF5F1F","neon"),
  mk("Neon Yellow","5","#FFFF33","neon"), mk("Neon Green","7","#39FF14","neon"),
  mk("Neon Blue","7","#1B03A3","neon"), mk("Neon Purple","1","#B026FF","neon"),
  mk("Neon Pink","9","#FF10F0","neon"),
  // UV = 11. Human eyes can't see it, so it has no real color code; the swatch below is display-only.
  mk("UV","11","#5F00FF","neon"), mk("Ultraviolet","11","#5F00FF","neon"),
]);

export function colorLookup(name: string): ColorEntry | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  if (COLOR_MAP[key]) return COLOR_MAP[key];
  // Unknown color name → still decode it with Pythagorean numerology.
  const letters = key.replace(/[^a-z]/g, "");
  if (!letters) return null;
  const { number, compound } = colorNumber(name);
  return {
    name: name.trim(),
    number,
    compound,
    hex: "#888888",
    category: "rainbow",
    friendly: F.has(number),
    enemy: number === 9,
    fromTable: false,
  };
}

export function dominantColor(colors?: string[]): ColorEntry | null {
  if (!colors?.length) return null;
  for (const c of colors) { const hit = colorLookup(c); if (hit) return hit; }
  return null;
}

/** Best colors for any target number — ranked by Pythagorean resonance. */
export function bestColorsFor(target: number, limit = 6): ColorEntry[] {
  const all = Object.values(COLOR_MAP);
  const score = (c: ColorEntry) => {
    let s = 0;
    if (c.number === target) s += 100;
    if (c.compound === target) s += 60;
    if (c.friendly) s += 25;
    if (c.enemy && target !== 9) s -= 40;
    if (KEEP_COMPOUND.has(c.number)) s += 10;
    return s;
  };
  return [...all]
    .filter((c, i, a) => a.findIndex(x => x.name === c.name) === i)
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

/** Context-aware letterology guidance. Red (18/9) conflicts with a universal 9; Black (11) is favored on 11. */
export function colorsForDay(target: number, limit = 6): { best: ColorEntry[]; avoid: ColorEntry[] } {
  const all = Object.values(COLOR_MAP).filter((c, i, a) => a.findIndex(x => x.name === c.name) === i);
  const avoid = all.filter(c => (target === 9 && c.name === "Red") || (c.enemy && c.number !== target));
  const best = bestColorsFor(target, limit).filter(c => !avoid.some(a => a.name === c.name));
  if (target === 11) {
    const black = colorLookup("Black");
    if (black) return { best: [black, ...best.filter(c => c.name !== "Black")].slice(0, limit), avoid };
  }
  return { best, avoid };
}

// Which side gets the colorology edge.
export function colorTier(a: ColorEntry | null, b: ColorEntry | null): "A" | "B" | "even" | "unknown" {
  if (!a || !b) return "unknown";
  if (a.enemy && !b.enemy) return "B";
  if (b.enemy && !a.enemy) return "A";
  if (a.friendly && !b.friendly) return "A";
  if (b.friendly && !a.friendly) return "B";
  return "even";
}
