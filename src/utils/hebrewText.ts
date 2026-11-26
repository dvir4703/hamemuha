export function hasHebrewMarks(text: string | null | undefined): boolean {
  return /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/u.test(
    text ?? '',
  );
}
