export function localDateString(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

interface GameForStatus {
  startDate?: string;
  endDate?: string;
  players: { id: string }[];
  rounds: { playerId: string; scores: { hole: number; score: number | null }[] }[];
}

// The app has no explicit completion flag. A game is past when its last day is
// before today, or when every player has a score for all 18 holes.
export function isGameCompleted(trip: GameForStatus, today: string = localDateString()): boolean {
  const dates = [trip.startDate, trip.endDate]
    .filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}/.test(d))
    .map((d) => d.slice(0, 10))
    .sort();
  const lastDay = dates[dates.length - 1];
  if (lastDay && lastDay < today) return true;
  if (!trip.players || trip.players.length === 0) return false;
  return trip.players.every((p) => {
    const round = (trip.rounds || []).find((r) => r.playerId === p.id);
    if (!round) return false;
    for (let hole = 1; hole <= 18; hole++) {
      const s = round.scores.find((x) => x.hole === hole);
      if (!s || s.score === null || s.score === undefined) return false;
    }
    return true;
  });
}
