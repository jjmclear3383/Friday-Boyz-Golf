export const POTS_MARKER = "__game_pots__";

export interface GamePots {
  stablefordBuyIn: number;
  skinsBuyIn: number;
}

export interface PotSource {
  buyIn?: number;
  stablefordPct?: number;
  skinsPct?: number;
  selectedGames?: string[];
  stablefordBuyIn?: number;
  skinsBuyIn?: number;
}

export function isValidAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function cents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number): string {
  const n = cents(value);
  return "$" + (Number.isInteger(n) ? String(n) : n.toFixed(2));
}

export function isPotsEntry(entry: unknown): boolean {
  return !!entry && typeof entry === "object" && (entry as { id?: unknown }).id === POTS_MARKER;
}

export function explicitPots(source: { stablefordBuyIn?: unknown; skinsBuyIn?: unknown } | null | undefined): GamePots | null {
  if (!source) return null;
  if (isValidAmount(source.stablefordBuyIn) && isValidAmount(source.skinsBuyIn)) {
    return { stablefordBuyIn: source.stablefordBuyIn, skinsBuyIn: source.skinsBuyIn };
  }
  return null;
}

export function readPots(raw: unknown): GamePots | null {
  if (!Array.isArray(raw)) return null;
  return explicitPots(raw.find(isPotsEntry) as GamePots | undefined);
}

/** Resolve per-player buy-ins. Older games split one buy-in by percentages. */
export function resolveBuyIns(source: PotSource): GamePots {
  const explicit = explicitPots(source);
  if (explicit) return explicit;
  const buyIn = source.buyIn ?? 0;
  return {
    stablefordBuyIn: buyIn * ((source.stablefordPct ?? 80) / 100),
    skinsBuyIn: buyIn * ((source.skinsPct ?? 20) / 100),
  };
}

export function calculateGamePots(source: PotSource, playerCount: number) {
  const amounts = resolveBuyIns(source);
  const explicit = explicitPots(source);
  if (!explicit) {
    // Keep the exact previous calculation for games saved with one buy-in.
    const totalPot = playerCount * (source.buyIn ?? 0);
    return {
      ...amounts,
      stablefordPot: totalPot * ((source.stablefordPct ?? 80) / 100),
      skinsPot: totalPot * ((source.skinsPct ?? 20) / 100),
      totalPot,
      separate: false,
    };
  }
  const games = source.selectedGames || ["stableford", "skins"];
  const stablefordBuyIn = games.includes("stableford") ? amounts.stablefordBuyIn : 0;
  const skinsBuyIn = games.includes("skins") ? amounts.skinsBuyIn : 0;
  const buyIn = cents(stablefordBuyIn + skinsBuyIn);
  const stablefordPot = cents(stablefordBuyIn * playerCount);
  const skinsPot = cents(skinsBuyIn * playerCount);
  return {
    stablefordBuyIn,
    skinsBuyIn,
    stablefordPot,
    skinsPot,
    totalPot: cents(stablefordPot + skinsPot),
    perPlayer: buyIn,
    separate: true,
  };
}

export interface PotDraft {
  stableford: string;
  skins: string;
}

export function parsePotDraft(
  draft: PotDraft,
  selectedGames: string[]
): { pots?: GamePots; error?: string } {
  const parse = (value: string, label: string): number | string => {
    const trimmed = value.trim();
    if (!trimmed) return "Enter the " + label + " buy-in per player (0 for no money).";
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0 || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) {
      return label + " buy-in must be a dollar amount of 0 or more, with at most two decimals.";
    }
    return cents(n);
  };
  const sf = selectedGames.includes("stableford") ? parse(draft.stableford, "Stableford") : 0;
  if (typeof sf === "string") return { error: sf };
  const sk = selectedGames.includes("skins") ? parse(draft.skins, "Skins") : 0;
  if (typeof sk === "string") return { error: sk };
  return { pots: { stablefordBuyIn: sf, skinsBuyIn: sk } };
}

/** Keep the legacy columns consistent for anything that still reads them. */
export function legacyPotFields(pots: GamePots): GamePots & { buyIn: number; stablefordPct: number; skinsPct: number } {
  const buyIn = cents(pots.stablefordBuyIn + pots.skinsBuyIn);
  return {
    ...pots,
    buyIn,
    stablefordPct: buyIn > 0 ? (pots.stablefordBuyIn / buyIn) * 100 : 0,
    skinsPct: buyIn > 0 ? (pots.skinsBuyIn / buyIn) * 100 : 0,
  };
}

export function draftFromSource(source: PotSource): PotDraft {
  const p = resolveBuyIns(source);
  return {
    stableford: String(cents(p.stablefordBuyIn)),
    skins: String(cents(p.skinsBuyIn)),
  };
}
