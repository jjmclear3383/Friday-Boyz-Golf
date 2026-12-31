// Signed handicaps: a plus handicap such as +2 is stored as -2.
export function parseHandicap(input: string): number {
  const value = input.trim().replace(/^−/, "-");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return NaN;
  const magnitude = Number(value.replace(/^[+-]/, ""));
  if (!Number.isFinite(magnitude)) return NaN;
  if (magnitude === 0) return 0;
  return /^[+-]/.test(value) ? -magnitude : magnitude;
}

export function formatHandicap(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return value < 0 ? "+" + Math.abs(value) : String(value);
}

/**
 * Positive = strokes received, starting at stroke index 1.
 * Negative = strokes given, starting at stroke index 18.
 * Additional cycles repeat after every 18 strokes.
 */
export function allocateStrokes(handicap: number, strokeIndex: number): number {
  if (!Number.isFinite(handicap) || handicap === 0) return 0;
  const n = Math.round(Math.abs(handicap));
  const full = Math.floor(n / 18);
  const remainder = n % 18;
  if (handicap > 0) return full + (strokeIndex <= remainder ? 1 : 0);
  const given = full + (strokeIndex > 18 - remainder ? 1 : 0);
  return given === 0 ? 0 : -given;
}

export function netScore(gross: number, strokes: number): number {
  return gross - strokes;
}

export function lowestHandicap(handicaps: (number | null | undefined)[]): number {
  const valid = handicaps.filter((h): h is number => h !== null && h !== undefined);
  return valid.length > 0 ? Math.min(...valid) : 0;
}

export function playingHandicap(
  courseHandicap: number,
  lowest: number,
  mode: "full" | "off_low" = "off_low"
): number {
  return mode === "full" ? courseHandicap : courseHandicap - lowest;
}
