import { addPlayerToTrip, attachPlayerRegistration, attachSavedProfile, getTripByInviteCode } from "./store";
import { listRegisteredPlayers } from "./directory";
import { loadSavedProfile, normalizePlayerName } from "./registration";
import { getCourseById } from "./course-data";
import type { Trip } from "@/types";

export interface JoinCodeResult {
  trip: Trip;
  playerId?: string;
  needsProfileJoin?: boolean;
  handicapIndex?: number;
  transport?: "walking" | "riding";
}

let queue: Promise<unknown> = Promise.resolve();

/** Join only the game identified by this code. Weekly games auto-add a registered device profile. */
export function joinGameWithCode(code: string, signup: boolean = true): Promise<JoinCodeResult | null> {
  const run = async (): Promise<JoinCodeResult | null> => {
    const trip = await getTripByInviteCode(code.trim().toUpperCase());
    if (!trip) return null;
    const saved = loadSavedProfile();
    if (!saved) return { trip };

    const byGhin = trip.players.filter((p) => p.ghin && p.ghin === saved.ghin);
    const linked = saved && (saved as typeof saved & { linkedPlayers?: Record<string, string> }).linkedPlayers?.[trip.id];
    const existing = (linked && trip.players.find((p) => p.id === linked))
      || (byGhin.length === 1 ? byGhin[0] : undefined)
      || trip.players.find((p) => normalizePlayerName(p.name) === normalizePlayerName(saved.fullName));

    if (existing) {
      const attached = await attachSavedProfile(trip.id, { playerId: existing.id });
      return { trip, playerId: attached.playerId || undefined };
    }
    if (!signup || !trip.recurringOccurrence) return { trip };

    const directory = await listRegisteredPlayers();
    const registeredId = (saved as typeof saved & { registeredPlayerId?: string }).registeredPlayerId;
    const registered = directory.find((p) => p.id === registeredId)
      || directory.find((p) => p.ghin === saved.ghin);
    const handicapIndex = registered?.handicapIndex ?? saved.handicapIndex;
    const transport = registered?.transport || saved.transport || "riding";
    if (typeof handicapIndex !== "number" || !Number.isFinite(handicapIndex)) {
      return { trip, needsProfileJoin: true, transport };
    }

    const course = getCourseById(trip.courseId);
    const teeId = course && !course.tees.some((t) => t.id === trip.selectedTeeId)
      ? course.tees[0].id
      : trip.selectedTeeId;
    const player = await addPlayerToTrip(trip.id, saved.fullName, handicapIndex, teeId, transport);
    if (!player) throw new Error("Could not add you to this week's game. Please try again.");
    await attachPlayerRegistration(trip.id, player.id, saved.ghin, saved.email);
    await attachSavedProfile(trip.id, { playerId: player.id });
    return { trip, playerId: player.id };
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}
