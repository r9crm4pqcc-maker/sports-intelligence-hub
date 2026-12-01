/** Sports names use two individual A–Z positions, never a word/name total. */
export function sportsNameReading(name: string) {
  const letters = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const read = (letter: string | undefined) => {
    if (!letter) return null;
    const compound = letter.charCodeAt(0) - 64;
    let reduced = compound;
    while (reduced > 9) reduced = [...String(reduced)].reduce((sum, digit) => sum + Number(digit), 0);
    return { letter, compound, reduced };
  };
  return { firstLetter: read(letters.match(/[A-Z]/)?.[0]), firstVowel: read(letters.match(/[AEIOU]/)?.[0]) };
}