import { addPlayerToTrip, attachPlayerRegistration, getTrip, getTripByInviteCode } from "./store";
import { supabase, isSupabaseConfigured } from "./supabase";
import { listRecurringGames, listRegisteredPlayers, rememberPlayerHandicap } from "./directory";
import { loadSavedProfile, normalizePlayerName, SAVED_PROFILE_KEY, type DeviceProfile } from "./registration";
import { formatHandicap, parseHandicap } from "./handicaps";
import { localDateString } from "./game-status";
import { FOREST_CREEK_NORTH, getCourseById } from "./course-data";
import type { Player, Trip } from "@/types";

export const DEVICE_IDENTITY_KEY = "friday-boyz-golf-me";

export function parseInviteCode(input: string): string {
  const value = input.trim();
  if (!value) return "";
  try {
    if (/^https?:\/\//i.test(value) || value.startsWith("/?") || value.startsWith("?")) {
      const url = new URL(value, "https://friday-boyz.local");
      const entry = [...url.searchParams.entries()].find(([key]) => key.toLowerCase() === "code");
      return (entry?.[1] || "").trim().toUpperCase();
    }
  } catch {
    return "";
  }
  return value.toUpperCase();
}

export function inviteCodeFromSearch(search: string): string {
  return parseInviteCode(new URLSearchParams(search).get("code") || "");
}

export interface SignupDraft {
  name: string;
  handicap: string;
  ghin: string;
  transport: "walking" | "riding";
}

export interface SignupContext {
  trip: Trip;
  courseName: string;
  teeTime: string;
}

export type InviteResolution =
  | { kind: "invalid"; message: string }
  | { kind: "expired"; message: string }
  | { kind: "legacy"; trip: Trip }
  | { kind: "form"; context: SignupContext; draft: SignupDraft }
  | { kind: "already"; context: SignupContext; player: Player };

function deviceIdentities(): Record<string, string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(DEVICE_IDENTITY_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveInviteIdentity(tripId: string, playerId: string) {
  try {
    localStorage.setItem(DEVICE_IDENTITY_KEY, JSON.stringify({ ...deviceIdentities(), [tripId]: playerId }));
  } catch {
    // The in-memory identity is still set by the page.
  }
}

function profile(): DeviceProfile & { registeredPlayerId?: string } | null {
  return loadSavedProfile() as (DeviceProfile & { registeredPlayerId?: string }) | null;
}

export function findExistingSignup(trip: Trip): Player | undefined {
  const identity = deviceIdentities()[trip.id];
  if (identity) {
    const p = trip.players.find((x) => x.id === identity);
    if (p) return p;
  }
  const saved = profile();
  if (!saved) return undefined;
  const linked = saved.linkedPlayers?.[trip.id];
  if (linked) {
    const p = trip.players.find((x) => x.id === linked);
    if (p) return p;
  }
  const byGhin = trip.players.filter((p) => p.ghin && p.ghin === saved.ghin);
  if (byGhin.length === 1) return byGhin[0];
  const byName = trip.players.filter((p) =>
    normalizePlayerName(p.name) === normalizePlayerName(saved.fullName) && (!p.ghin || p.ghin === saved.ghin));
  return byName.length === 1 ? byName[0] : undefined;
}

export function isWeeklyInviteExpired(trip: Trip, today: string = localDateString()): boolean {
  if (!trip.recurringOccurrence) return false;
  const last = [trip.startDate, trip.endDate, trip.recurringOccurrence.occurrenceDate]
    .filter(Boolean).sort().pop() || "";
  return !!last && last.slice(0, 10) < today;
}

export const INVALID_INVITE = "This invite code is invalid or has expired. Check the code or ask the organizer for this week's code.";
export const EXPIRED_INVITE = "This invite code has expired because that week's game has already passed. Ask the organizer for this week's code.";

async function lookup(code: string): Promise<Trip | undefined> {
  if (!isSupabaseConfigured) return getTripByInviteCode(code);
  const { data, error } = await supabase.from("trips").select("id").eq("invite_code", code).maybeSingle();
  if (error) throw new Error("Could not check this invite code. Please try again.");
  if (!data) return undefined;
  return getTrip(data.id);
}

export async function resolveInvite(input: string, today: string = localDateString()): Promise<InviteResolution> {
  const code = parseInviteCode(input);
  if (!code) return { kind: "invalid", message: input.trim() ? INVALID_INVITE : "Enter an invite code." };
  const trip = await lookup(code);
  if (!trip) return { kind: "invalid", message: INVALID_INVITE };
  if (!trip.recurringOccurrence) return { kind: "legacy", trip };

  const existing = findExistingSignup(trip);
  if (!existing && isWeeklyInviteExpired(trip, today)) return { kind: "expired", message: EXPIRED_INVITE };

  const weekly = await listRecurringGames();
  const template = weekly.find((g) => g.id === trip.recurringOccurrence?.recurringGameId);
  const context: SignupContext = {
    trip,
    courseName: (getCourseById(trip.courseId) || FOREST_CREEK_NORTH).name,
    teeTime: template?.teeTime || "",
  };
  if (existing) {
    saveInviteIdentity(trip.id, existing.id);
    return { kind: "already", context, player: existing };
  }

  const saved = profile();
  const draft: SignupDraft = { name: "", handicap: "", ghin: "", transport: "riding" };
  if (saved) {
    const directory = await listRegisteredPlayers();
    const registered = directory.find((p) => p.id === saved.registeredPlayerId)
      || directory.find((p) => p.ghin === saved.ghin);
    draft.name = saved.fullName;
    draft.ghin = saved.ghin;
    const h = registered?.handicapIndex ?? saved.handicapIndex;
    if (typeof h === "number" && Number.isFinite(h)) draft.handicap = formatHandicap(h);
    draft.transport = registered?.transport || saved.transport || "riding";
  }
  return { kind: "form", context, draft };
}

export type SignupErrors = Partial<Record<"name" | "handicap" | "ghin" | "form", string>>;

export function validateSignup(draft: SignupDraft): SignupErrors {
  const errors: SignupErrors = {};
  if (!draft.name.trim()) errors.name = "Enter your name.";
  if (!Number.isFinite(parseHandicap(draft.handicap))) {
    errors.handicap = "Enter a valid Handicap Index, for example 12.4 or +2.";
  }
  if (draft.ghin.trim() && !/^[0-9]{1,12}$/.test(draft.ghin.trim())) {
    errors.ghin = "Enter your GHIN number using digits only, or leave it blank.";
  }
  return errors;
}

export type SignupSubmission =
  | { ok: true; context: SignupContext; player: Player; already: boolean }
  | { ok: false; errors: SignupErrors };

let submitQueue: Promise<unknown> = Promise.resolve();

export function submitInviteSignup(
  context: SignupContext,
  draft: SignupDraft,
  today: string = localDateString()
): Promise<SignupSubmission> {
  const run = async (): Promise<SignupSubmission> => {
    const errors = validateSignup(draft);
    if (Object.keys(errors).length) return { ok: false, errors };
    try {
      const trip = await getTrip(context.trip.id);
      if (!trip) return { ok: false, errors: { form: INVALID_INVITE } };
      if (isWeeklyInviteExpired(trip, today)) return { ok: false, errors: { form: EXPIRED_INVITE } };
      const name = draft.name.trim().replace(/\s+/g, " ");
      const ghin = draft.ghin.trim();
      const handicapIndex = parseHandicap(draft.handicap);

      const existingDevice = findExistingSignup(trip);
      if (existingDevice) {
        saveInviteIdentity(trip.id, existingDevice.id);
        return { ok: true, context: { ...context, trip }, player: existingDevice, already: true };
      }
      if (trip.players.some((p) =>
        normalizePlayerName(p.name) === normalizePlayerName(name) || (!!ghin && p.ghin === ghin))) {
        return {
          ok: false,
          errors: { name: "A player with this name or GHIN is already signed up for this game. Check your details or ask the organizer." },
        };
      }

      const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;
      const teeId = course.tees.some((t) => t.id === trip.selectedTeeId) ? trip.selectedTeeId : course.tees[0].id;
      const player = await addPlayerToTrip(trip.id, name, handicapIndex, teeId, draft.transport);
      if (!player) return { ok: false, errors: { form: "Could not add you to this game. Please try again." } };

      const saved = profile();
      let warning = false;
      if (ghin) {
        const email = saved && saved.ghin === ghin ? saved.email : "";
        warning = !(await attachPlayerRegistration(trip.id, player.id, ghin, email));
      }
      saveInviteIdentity(trip.id, player.id);
      if (saved) {
        try {
          const latest = profile();
          if (latest) {
            localStorage.setItem(SAVED_PROFILE_KEY, JSON.stringify({
              ...latest,
              linkedPlayers: { ...(latest.linkedPlayers || {}), [trip.id]: player.id },
              ...(ghin !== latest.ghin
                ? { customInvitePlayers: { ...(latest.customInvitePlayers || {}), [trip.id]: player.id } }
                : {}),
            }));
          }
        } catch {
          // Device identity above still identifies this player.
        }
        if (ghin && saved.ghin === ghin) {
          try {
            await rememberPlayerHandicap(name, ghin, handicapIndex, draft.transport);
          } catch {
            // Remembering a handicap is optional; the player is already signed up.
          }
        }
      }
      if (warning) console.error("Could not save GHIN for weekly signup.");
      const updated = (await getTrip(trip.id).catch(() => undefined)) || { ...trip, players: [...trip.players, player] };
      const confirmed = updated.players.find((p) => p.id === player.id) || { ...player, ...(ghin ? { ghin } : {}) };
      return { ok: true, context: { ...context, trip: updated }, player: confirmed, already: false };
    } catch {
      return { ok: false, errors: { form: "Could not add you to this game. Please try again." } };
    }
  };
  const result = submitQueue.then(run, run);
  submitQueue = result.catch(() => undefined);
  return result;
}

export function formatInviteDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(date)) return date;
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

export function formatInviteTime(time: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return time;
  const h = Number(match[1]);
  return ((h % 12) || 12) + ":" + match[2] + (h >= 12 ? " PM" : " AM");
}

export function confirmationMessage(context: SignupContext): string {
  return "You're signed up for " + context.trip.name + " on " + formatInviteDate(context.trip.startDate)
    + " at " + context.courseName;
}
