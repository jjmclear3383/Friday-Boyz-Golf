import { explicitPots } from "./pots";
import { addPlayerToTrip, attachPlayerRegistration, createTrip, deleteTripIfEmpty, listTripOccurrences, markTripOccurrence, getTrip } from "./store";
import { normalizePlayerName } from "./registration";
import {
  listRecurringGames,
  listRegisteredPlayers,
  markRecurringCreated,
  nextOccurrenceDate,
  unmarkRecurringCreated,
  type RecurringGame,
} from "./directory";

let running: Promise<number> | null = null;

export function ensureRecurringGames(today: Date = new Date()): Promise<number> {
  if (!running) {
    running = ensureRecurringGamesInner(today).finally(() => {
      running = null;
    });
  }
  return running;
}

async function ensureRecurringGamesInner(today: Date): Promise<number> {
  const games = await listRecurringGames();
  const occurrences = await listTripOccurrences();
  const directory = await listRegisteredPlayers();
  let created = 0;

  for (const game of games) {
    if (!game.active) continue;
    const date = nextOccurrenceDate(game.dayOfWeek, today);
    const exists = occurrences.some((o) => o.recurringGameId === game.id && o.occurrenceDate === date);
    if (exists) continue;
    if (game.createdDates.includes(date)) continue;

    const claimed = await markRecurringCreated(game.id, date, game.createdDates);
    if (!claimed) continue;

    try {
      const trip = await createTrip({
        name: game.name,
        startDate: date,
        endDate: date,
        courseId: game.courseId,
        selectedTeeId: game.teeId,
        buyIn: game.settings.buyIn,
        ...(explicitPots(game.settings) || {}),
        stablefordPct: game.settings.stablefordPct,
        skinsPct: game.settings.skinsPct,
        placePcts: game.settings.placePcts,
        selectedGames: game.settings.selectedGames,
        nassauFront: game.settings.nassauFront,
        nassauBack: game.settings.nassauBack,
        nassauOverall: game.settings.nassauOverall,
        nassauPress: game.settings.nassauPress,
        junkAllowed: game.settings.junkAllowed,
        junkAmount: game.settings.junkAmount,
      });
      const marked = await markTripOccurrence(trip.id, { recurringGameId: game.id, occurrenceDate: date });
      if (!marked) {
        await deleteTripIfEmpty(trip.id);
        await unmarkRecurringCreated(game.id, date);
        continue;
      }
      for (const pid of game.playerIds) {
        const person = directory.find((p) => p.id === pid);
        if (!person) continue;
        const player = await addPlayerToTrip(
          trip.id,
          person.fullName,
          person.handicapIndex ?? 0,
          game.teeId,
          person.transport || "riding"
        );
        if (player) await attachPlayerRegistration(trip.id, player.id, person.ghin, person.email);
      }
      for (const guest of game.settings.guests || []) {
        const current = await getTrip(trip.id);
        if (current?.players.some((p) => normalizePlayerName(p.name) === normalizePlayerName(guest.name))) continue;
        await addPlayerToTrip(trip.id, guest.name, guest.handicapIndex, game.teeId, guest.transport || "riding");
      }
      created++;
    } catch (e) {
      console.error("ensureRecurringGames", e);
      await unmarkRecurringCreated(game.id, date);
    }
  }
  return created;
}

export type { RecurringGame };
