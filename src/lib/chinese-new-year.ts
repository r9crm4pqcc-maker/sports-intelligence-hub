/** Chinese sign by exact date: the animal turns on Chinese New Year, not Jan 1. */
export const CNY_START_1900 = [131,219,208,129,216,204,125,213,202,122,210,130,218,206,126,214,203,123,211,201,220,208,128,216,205,124,213,202,123,210,130,217,206,126,214,204,124,211,131,219,208,127,215,205,125,213,202,122,210,129,217,206,127,214,203,124,212,131,218,208,128,215,205,125,213,202,121,209,130,217,206,127,215,203,123,211,131,218,207,128,216,205,125,213,202,220,209,129,217,206,127,215,204,123,210,131,219,207,128,216,205,124,212,201,122,209,129,218,207,126,214,203,123,210,131,219,208,128,216,205,125,212,201,122,210,129,217,206,126,213,203,123,211,131,219,208] as const; // MMDD of Chinese New Year, years 1900..2035

export const CHINESE_SIGNS = ["Rat", "Ox", "Tiger", "Cat", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"] as const;
export type ChineseSignName = typeof CHINESE_SIGNS[number];
/** Sign for a year, or for an exact date (month/day) so Jan and early-Feb dates before Chinese New Year belong to the prior animal. */
export function chineseSignFor(y: number, m?: number, d?: number): ChineseSignName {
  const start = CNY_START_1900[y - 1900];
  const adj = m != null && d != null && start != null && m * 100 + d < start ? y - 1 : y;
  return CHINESE_SIGNS[(((adj - 4) % 12) + 12) % 12];
}
