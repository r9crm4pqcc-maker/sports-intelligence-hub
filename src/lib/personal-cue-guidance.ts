// Source-specific preferences, not statistical performance or medical predictions.
export const PERSONAL_JERSEY_TIERS = [[28], [33], [11, 20, 29], [35], [2]] as const;
export const OX_CAR_GUIDANCE = { preferred: ["Lexus", "Subaru", "Nissan", "Jeep"], avoid: ["Porsche", "Hyundai"] } as const;
export function isPersonalCueProfile(birth: { year: number; month: number; day: number }) {
  return birth.year === 2009 && birth.month === 9 && birth.day === 8;
}
export function preferredPersonalJersey(available: readonly number[]) {
  return PERSONAL_JERSEY_TIERS.flat().find(number => available.includes(number)) ?? null;
}
export function personalJerseyTier(number: number) {
  if (number === 27) return "Do not pick · uploaded CUE reading";
  const tier = PERSONAL_JERSEY_TIERS.findIndex(numbers => (numbers as readonly number[]).includes(number));
  return tier < 0 ? null : `Preference tier ${tier + 1} · uploaded CUE reading`;
}
export function sourceAgeCaution(birthIso: string, dateIso: string) {
  const birth = new Date(`${birthIso}T12:00:00Z`), target = new Date(`${dateIso}T12:00:00Z`);
  if (!Number.isFinite(birth.getTime()) || !Number.isFinite(target.getTime())) return null;
  const age = target.getUTCFullYear() - birth.getUTCFullYear() - (target.getUTCMonth() < birth.getUTCMonth() || (target.getUTCMonth() === birth.getUTCMonth() && target.getUTCDate() < birth.getUTCDate()) ? 1 : 0);
  return [17, 18, 29, 30, 41, 42].includes(age) ? `Age ${age} · source flags this age window; no injury inference` : null;
}
