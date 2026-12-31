"use client";

import { useId, useState } from "react";
import type { Trip } from "@/types";
import { updateTripPots } from "@/lib/store";
import {
  calculateGamePots,
  cents,
  draftFromSource,
  formatMoney,
  legacyPotFields,
  parsePotDraft,
  type PotDraft,
} from "@/lib/pots";

export function PotInputs({
  selectedGames,
  value,
  onChange,
  playerCount,
}: {
  selectedGames: string[];
  value: PotDraft;
  onChange: (next: PotDraft) => void;
  playerCount?: number;
}) {
  const id = useId();
  const games = (["stableford", "skins"] as const).filter((g) => selectedGames.includes(g));
  if (games.length === 0) return null;
  const total = cents(games.reduce((sum, g) => {
    const n = Number(value[g]);
    return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 grid-cols-1">
        {games.map((g) => {
          const label = g === "stableford" ? "Stableford" : "Skins";
          const n = Number(value[g]);
          return (
            <div key={g} className="min-w-0">
              <label htmlFor={id + g} className="block text-sm font-medium text-slate-700 mb-1">
                {label} buy-in per player ($)
              </label>
              <input
                id={id + g}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={value[g]}
                onChange={(e) => onChange({ ...value, [g]: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
              {typeof playerCount === "number" && value[g].trim() !== "" && Number.isFinite(n) && n >= 0 && (
                <p className="text-xs text-slate-500 mt-1">
                  {label} total pot: {formatMoney(n * playerCount)} ({playerCount} {playerCount === 1 ? "player" : "players"})
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">
        Each player pays the amount entered for every selected game. Each total pot is that buy-in multiplied by the number of players.
        {games.length > 1 ? " Combined buy-in: " + formatMoney(total) + " per player." : ""}
      </p>
    </div>
  );
}

export function GamePotSettings({
  trip,
  onSaved,
}: {
  trip: Trip;
  onSaved: () => Promise<void>;
}) {
  const games = trip.selectedGames || ["stableford", "skins"];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PotDraft>(() => draftFromSource(trip));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  if (!games.includes("stableford") && !games.includes("skins")) return null;
  const pots = calculateGamePots(trip, trip.players.length);
  const n = trip.players.length;

  const save = async () => {
    const parsed = parsePotDraft(draft, games);
    if (!parsed.pots) {
      setError(parsed.error || "Enter valid buy-in amounts.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const ok = await updateTripPots(trip.id, parsed.pots);
      if (!ok) {
        setError("Could not save the buy-in amounts. Please try again.");
        return;
      }
      await onSaved();
      setEditing(false);
    } catch {
      setError("Could not save the buy-in amounts. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 bg-white rounded-xl border border-slate-200 p-4">


          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">Game settings: buy-ins</h2>
            {!editing && (
              <button
                type="button"
                className="text-sm text-brand-700 font-medium"
                onClick={() => {
                  setDraft(draftFromSource(trip));
                  setError("");
                  setEditing(true);
                }}
              >
                Edit settings
              </button>
            )}
          </div>
          {!editing && (
            <div className="text-sm text-slate-600 space-y-1">
              {games.includes("stableford") && (
                <div>Stableford: {formatMoney(pots.stablefordBuyIn)} per player · total pot {formatMoney(pots.stablefordPot)}</div>
              )}
              {games.includes("skins") && (
                <div>Skins: {formatMoney(pots.skinsBuyIn)} per player · total pot {formatMoney(pots.skinsPot)}</div>
              )}
              <div className="text-xs text-slate-500">{n} {n === 1 ? "player" : "players"}</div>
            </div>
          )}

      {editing && (
        <div className="space-y-3">
          <PotInputs selectedGames={games} value={draft} onChange={setDraft} playerCount={n} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={saving} onClick={() => setEditing(false)} className="border border-slate-300 bg-white rounded-lg py-2 text-sm text-slate-700">
              Cancel
            </button>
            <button type="button" disabled={saving} onClick={save} className="bg-brand-700 text-white rounded-lg py-2 text-sm font-semibold">
              {saving ? "Saving..." : "Save buy-ins"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function moneyFieldsForGames(draft: PotDraft, selectedGames: string[]) {
  if (!selectedGames.includes("stableford") && !selectedGames.includes("skins")) {
    return { fields: { buyIn: 0, stablefordPct: 0, skinsPct: 0 } };
  }
  const parsed = parsePotDraft(draft, selectedGames);
  if (!parsed.pots) return { error: parsed.error || "Enter valid buy-in amounts." };
  return { fields: legacyPotFields(parsed.pots) };
}
