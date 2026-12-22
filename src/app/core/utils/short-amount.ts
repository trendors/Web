/** ₦950, ₦15K, ₦1.2M: short enough for a narrow space. Rounded down, so it never shows more than there is. */
export function shortAmount(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  const [unit, suffix] = n >= 1e9 ? [1e9, 'B'] : n >= 1e6 ? [1e6, 'M'] : n >= 1000 ? [1000, 'K'] : [1, ''];
  const short = n / unit;
  return `₦${suffix && short < 100 ? Math.floor((n * 10) / unit) / 10 : Math.floor(short)}${suffix}`;
}
