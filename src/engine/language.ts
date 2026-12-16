/**
 * Detects whether an input likely contains mostly non-English script (D10, Q3).
 * Returns true if >50% of letter characters are non-Latin, OR if zero quoted
 * details were found and any non-Latin letter is present.
 */
export function hasNonEnglishNotice(
  text: string,
  presentFindingsCount: number
): boolean {
  const allLetters = text.match(/\p{L}/gu);
  if (!allLetters || allLetters.length === 0) return false;

  const latinLetters = text.match(/\p{Script=Latin}/gu) ?? [];
  const nonLatinCount = allLetters.length - latinLetters.length;

  if (nonLatinCount === 0) return false;
  if (nonLatinCount / allLetters.length > 0.5) return true;
  return presentFindingsCount === 0;
}
