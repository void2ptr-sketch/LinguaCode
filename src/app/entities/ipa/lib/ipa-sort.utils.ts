/** Компаратор по строке с устойчивым порядком. */
export const compareIpaText = (a: string, b: string): number => a.localeCompare(b);

/** Компаратор по числу; `null` уходит в конец. */
export const compareIpaNumber = (a: number | null, b: number | null): number => {
  if (a === null && b === null) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return a - b;
};
