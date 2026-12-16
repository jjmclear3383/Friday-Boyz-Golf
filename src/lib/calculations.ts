import { Course, Hole, NassauMatch, NassauSide, Player, PlayerRound, Team, Tee, ScoreGroup } from "@/types";

/**
 * USGA Course Handicap formula (WHS)
 * Course Handicap = Handicap Index × (Slope Rating / 113) + (Course Rating – Par)
 * Rounded to nearest whole number
 */
export function calculateCourseHandicap(
  handicapIndex: number,
  tee: Tee,
  coursePar: number
): number {
  const raw =
    handicapIndex * (tee.slope / 113) + (tee.rating - coursePar);
  return Math.round(raw);
}

/**
 * Stableford points (net) — custom scale
 * Double Eagle or better: 5
 * Eagle: 4
 * Birdie: 3
 * Par: 2
 * Bogey: 1
 * Double bogey or worse: 0
 *
 * Even-par net round = 36 points (2 × 18).
 * Display score is often shown as points − 36 (positive = under, negative = over).
 */
export function stablefordPoints(
  grossScore: number,
  par: number,
  strokesReceived: number // how many strokes the player gets on this hole
): number {
  const netScore = grossScore - strokesReceived;
  const diff = par - netScore; // positive = under net par

  if (diff >= 3) return 5; // double eagle or better
  if (diff === 2) return 4; // eagle
  if (diff === 1) return 3; // birdie
  if (diff === 0) return 2; // par
  if (diff === -1) return 1; // bogey
  return 0; // double bogey or worse
}

/**
 * Convert total Stableford points to score relative to the player's target.
 * Target ("even") = 36 − Course Handicap.
 * Example: CH 10 → even = 26.  Score = points − 26.
 * Playing exactly to handicap still yields 36 points → relative +CH.
 */
export function pointsRelativeToPar(
  totalPoints: number,
  courseHandicap: number = 0
): number {
  const target = 36 - courseHandicap;
  return totalPoints - target;
}

/**
 * Determine strokes a player receives on a specific hole
 * based on Course Handicap and Stroke Index
 */
export function strokesOnHole(
  courseHandicap: number,
  strokeIndex: number
): number {
  if (courseHandicap <= 0) return 0;

  // Full strokes: player gets 1 stroke on holes with SI <= CH
  let strokes = courseHandicap >= strokeIndex ? 1 : 0;

  // Extra strokes for high handicaps (CH > 18)
  if (courseHandicap > 18) {
    const extra = courseHandicap - 18;
    if (strokeIndex <= extra) strokes += 1;
  }

  // For very high (rare)
  if (courseHandicap > 36) {
    const extra2 = courseHandicap - 36;
    if (strokeIndex <= extra2) strokes += 1;
  }

  return strokes;
}

/**
 * Calculate total Stableford for a player
 * Uses the player's own tee and course handicap
 */
export function calculatePlayerStableford(
  round: PlayerRound,
  player: Player,
  course: Course
): number {
  if (player.courseHandicap === undefined) return 0;

  let total = 0;
  for (const hs of round.scores) {
    if (hs.score === null) continue;
    const hole = course.holes.find((h) => h.number === hs.hole);
    if (!hole) continue;

    const strokes = strokesOnHole(player.courseHandicap, hole.strokeIndex);
    total += stablefordPoints(hs.score, hole.par, strokes);
  }
  return total;
}

/**
 * Calculate Skins (no carry-overs)
 * For each hole, the player with the lowest net score wins the skin.
 * If tie → no one wins.
 * Uses each player's own course handicap (based on their tee).
 */
export function calculateSkins(
  rounds: PlayerRound[],
  players: Player[],
  course: Course
): { holeWinners: Record<number, string | null>; skinsCount: Record<string, number> } {
  const holeWinners: Record<number, string | null> = {};
  const skinsCount: Record<string, number> = {};

  players.forEach((p) => {
    skinsCount[p.id] = 0;
  });

  for (let holeNum = 1; holeNum <= 18; holeNum++) {
    const hole = course.holes.find((h) => h.number === holeNum);
    if (!hole) continue;

    // Collect net scores for players who have a score on this hole
    const netScores: { playerId: string; net: number }[] = [];

    for (const round of rounds) {
      const hs = round.scores.find((s) => s.hole === holeNum);
      if (!hs || hs.score === null) continue;

      const player = players.find((p) => p.id === round.playerId);
      if (!player || player.courseHandicap === undefined) continue;

      const strokes = strokesOnHole(player.courseHandicap, hole.strokeIndex);
      const net = hs.score - strokes;
      netScores.push({ playerId: player.id, net });
    }

    if (netScores.length === 0) {
      holeWinners[holeNum] = null;
      continue;
    }

    // Find lowest net
    const minNet = Math.min(...netScores.map((s) => s.net));
    const winners = netScores.filter((s) => s.net === minNet);

    if (winners.length === 1) {
      const winnerId = winners[0].playerId;
      holeWinners[holeNum] = winnerId;
      skinsCount[winnerId] = (skinsCount[winnerId] || 0) + 1;
    } else {
      // Tied → no winner
      holeWinners[holeNum] = null;
    }
  }

  return { holeWinners, skinsCount };
}

/**
 * Generate a simple invite code
 */
export function generateInviteCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

/**
 * Calculate Stableford money payouts with proper tie handling.
 * Tied players share the combined place money for the ranks they occupy.
 * Example: 3 players tied for 1st share (1st+2nd+3rd) money equally.
 *          2 players tied for 2nd share (2nd+3rd) money equally.
 */
export function calculateStablefordPayouts(
  standings: { playerId: string; pts: number }[],
  stablefordPot: number,
  placePcts: number[] // e.g. [50, 30, 20]
): Record<string, number> {
  const payouts: Record<string, number> = {};
  standings.forEach((s) => {
    payouts[s.playerId] = 0;
  });

  if (stablefordPot <= 0 || placePcts.length === 0 || standings.length === 0) {
    return payouts;
  }

  // Pre-compute place pots
  const placePots = placePcts.map((pct) => (stablefordPot * pct) / 100);

  let i = 0;
  while (i < standings.length) {
    const currentPts = standings[i].pts;
    // Find the end of this tied group
    let j = i;
    while (j < standings.length && standings[j].pts === currentPts) {
      j++;
    }
    const groupSize = j - i;
    // This group occupies places (i+1) through j  (1-based)
    // which correspond to indices i .. j-1 in placePots
    let combined = 0;
    for (let k = i; k < j && k < placePots.length; k++) {
      combined += placePots[k];
    }
    const share = groupSize > 0 ? combined / groupSize : 0;
    for (let k = i; k < j; k++) {
      payouts[standings[k].playerId] = share;
    }
    i = j;
  }

  return payouts;
}

/**
 * Nassau Match Play (net)
 * Sides of 1 (1 vs 1) or 2 (2 vs 2). On each hole a side's score is its best ball
 * (lowest partner net) or aggregate (partners' nets added), per options.format.
 * Three matches: Front 9, Back 9, Overall 18.
 * Winner is the team that wins more holes in each segment.
 */
export interface NassauHoleResult {
  hole: number;
  teamANet: number | null;
  teamBNet: number | null;
  winner: "A" | "B" | "tie" | null;
}

export interface NassauSegmentResult {
  holesWonA: number;
  holesWonB: number;
  status: string; // e.g. "Team A 2 up", "All square"
  winner: "A" | "B" | "tie" | null;
}

export interface NassauPressResult {
  startHole: number;
  side: "front" | "back";
  amount: number;
  holesWonA: number;
  holesWonB: number;
  status: string;
  winner: "A" | "B" | "tie" | null;
  moneyA: number;
  moneyB: number;
}

export interface NassauMatchResult {
  matchId: string;
  teamAName: string;
  teamBName: string;
  holes: NassauHoleResult[];
  front: NassauSegmentResult;
  back: NassauSegmentResult;
  overall: NassauSegmentResult;
  presses: NassauPressResult[];
  moneyA: number;
  moneyB: number;
}

export function calculateNassauMatch(
  teamA: { id: string; name: string; playerIds: string[] },
  teamB: { id: string; name: string; playerIds: string[] },
  players: Player[],
  rounds: PlayerRound[],
  course: Course,
  frontAmount: number,
  backAmount: number,
  overallAmount: number,
  pressMode: "none" | "two_down" | "pissed" = "none",
  manualPresses: { startHole: number; side: "front" | "back"; amount: number }[] = [],
  options: NassauMatchOptions = {}
): NassauMatchResult {
  // Strokes relative to the lowest Course Handicap in the match
  const matchPlayerIds = [...teamA.playerIds, ...teamB.playerIds];
  const matchPlayers = matchPlayerIds
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is Player => !!p && p.courseHandicap !== undefined);
  const lowestCH = matchPlayers.length > 0
    ? Math.min(...matchPlayers.map((p) => p.courseHandicap!))
    : 0;

  const format: NassauFormat = options.format ?? "best_ball";
  const handicapMode: NassauHandicapMode = options.handicapMode ?? "off_low";

  // Handicap used for this match: full course handicap, or strokes off the low man.
  const matchHandicap = (courseHandicap: number): number =>
    handicapMode === "full" ? courseHandicap : courseHandicap - lowestCH;

  const playerNet = (pid: string, holeNum: number): number | null => {
    const round = rounds.find((r) => r.playerId === pid);
    const player = players.find((p) => p.id === pid);
    if (!round || !player || player.courseHandicap === undefined) return null;
    const hs = round.scores.find((s) => s.hole === holeNum);
    if (!hs || hs.score === null) return null;
    const hole = course.holes.find((h) => h.number === holeNum);
    if (!hole) return null;
    return hs.score - netStrokesOnHole(matchHandicap(player.courseHandicap), hole.strokeIndex);
  };

  const getSideNet = (sidePlayerIds: string[], holeNum: number): number | null =>
    sideNetScore(sidePlayerIds.map((pid) => playerNet(pid, holeNum)), format);

  const holes: NassauHoleResult[] = [];
  for (let holeNum = 1; holeNum <= 18; holeNum++) {
    const teamANet = getSideNet(teamA.playerIds, holeNum);
    const teamBNet = getSideNet(teamB.playerIds, holeNum);
    // A hole is decided only once both sides have a net score, so groups
    // playing at different paces don't win holes the other side hasn't played.
    let winner: "A" | "B" | "tie" | null = null;
    if (teamANet !== null && teamBNet !== null) {
      if (teamANet < teamBNet) winner = "A";
      else if (teamBNet < teamANet) winner = "B";
      else winner = "tie";
    }
    holes.push({ hole: holeNum, teamANet, teamBNet, winner });
  }

  const countSegment = (from: number, to: number): NassauSegmentResult => {
    let a = 0;
    let b = 0;
    let played = 0;
    for (let h = from; h <= to; h++) {
      const res = holes[h - 1];
      if (res.winner === "A") { a++; played++; }
      else if (res.winner === "B") { b++; played++; }
      else if (res.winner === "tie") { played++; }
    }
    const holesInSegment = to - from + 1;
    const remaining = holesInSegment - played;
    const lead = Math.abs(a - b);
    let status = "All square";
    let winner: "A" | "B" | "tie" | null = "tie";

    if (a > b) {
      winner = "A";
      if (lead > remaining && remaining > 0) {
        status = `${teamA.name} ${lead} & ${remaining}`;
      } else if (remaining === 0) {
        status = `${teamA.name} ${lead} up`;
      } else {
        status = `${teamA.name} ${lead} up with ${remaining} to play`;
      }
    } else if (b > a) {
      winner = "B";
      if (lead > remaining && remaining > 0) {
        status = `${teamB.name} ${lead} & ${remaining}`;
      } else if (remaining === 0) {
        status = `${teamB.name} ${lead} up`;
      } else {
        status = `${teamB.name} ${lead} up with ${remaining} to play`;
      }
    } else if (remaining > 0 && played > 0) {
      status = `All square with ${remaining} to play`;
    }
    return { holesWonA: a, holesWonB: b, status, winner };
  };

  const front = countSegment(1, 9);
  const back = countSegment(10, 18);
  const overall = countSegment(1, 18);

  // Build press list
  const pressStarts: { startHole: number; side: "front" | "back"; amount: number }[] = [];

  if (pressMode === "two_down") {
    // Auto-press when a team goes 2 down on front or back
    const checkSide = (from: number, to: number, side: "front" | "back", amount: number) => {
      let a = 0;
      let b = 0;
      const active: number[] = []; // start holes of open presses
      for (let h = from; h <= to; h++) {
        const res = holes[h - 1];
        if (res.winner === "A") a++;
        else if (res.winner === "B") b++;
        // Check main match
        if (a >= b + 2 || b >= a + 2) {
          const next = h + 1;
          if (next <= to && !active.includes(next)) {
            pressStarts.push({ startHole: next, side, amount });
            active.push(next);
          }
        }
        // Check existing presses on this side
        for (const start of [...active]) {
          let pa = 0;
          let pb = 0;
          for (let ph = start; ph <= h; ph++) {
            const pr = holes[ph - 1];
            if (pr.winner === "A") pa++;
            else if (pr.winner === "B") pb++;
          }
          if (pa >= pb + 2 || pb >= pa + 2) {
            const next = h + 1;
            if (next <= to && !active.includes(next)) {
              pressStarts.push({ startHole: next, side, amount });
              active.push(next);
            }
          }
        }
      }
    };
    checkSide(1, 9, "front", frontAmount);
    checkSide(10, 18, "back", backAmount);
  } else if (pressMode === "pissed") {
    pressStarts.push(...manualPresses);
  }

  const pressResults: NassauPressResult[] = pressStarts.map((p) => {
    const end = p.side === "front" ? 9 : 18;
    let a = 0;
    let b = 0;
    let played = 0;
    for (let h = p.startHole; h <= end; h++) {
      const res = holes[h - 1];
      if (res.winner === "A") { a++; played++; }
      else if (res.winner === "B") { b++; played++; }
      else if (res.winner === "tie") { played++; }
    }
    const remaining = end - p.startHole + 1 - played;
    const lead = Math.abs(a - b);
    let status = "All square";
    let winner: "A" | "B" | "tie" | null = "tie";
    if (a > b) {
      winner = "A";
      status = remaining === 0 ? `${teamA.name} ${lead} up` : `${teamA.name} ${lead} up`;
    } else if (b > a) {
      winner = "B";
      status = remaining === 0 ? `${teamB.name} ${lead} up` : `${teamB.name} ${lead} up`;
    }
    const moneyA = winner === "A" ? p.amount : 0;
    const moneyB = winner === "B" ? p.amount : 0;
    return { ...p, holesWonA: a, holesWonB: b, status, winner, moneyA, moneyB };
  });

  let moneyA = 0;
  let moneyB = 0;
  if (front.winner === "A") moneyA += frontAmount;
  else if (front.winner === "B") moneyB += frontAmount;
  if (back.winner === "A") moneyA += backAmount;
  else if (back.winner === "B") moneyB += backAmount;
  if (overall.winner === "A") moneyA += overallAmount;
  else if (overall.winner === "B") moneyB += overallAmount;
  pressResults.forEach((pr) => {
    moneyA += pr.moneyA;
    moneyB += pr.moneyB;
  });

  return {
    matchId: "",
    teamAName: teamA.name,
    teamBName: teamB.name,
    holes,
    front,
    back,
    overall,
    presses: pressResults,
    moneyA,
    moneyB,
  };
}

// ---------- Nassau helpers (multi-match, 1v1 / 2v2, best ball / aggregate) ----------

export type NassauFormat = "best_ball" | "aggregate";
export type NassauHandicapMode = "full" | "off_low";

export interface NassauMatchOptions {
  format?: NassauFormat;
  handicapMode?: NassauHandicapMode;
}

/**
 * Net strokes on a hole, allocated by stroke index (hole handicap).
 * Course handicap N > 0: one stroke on holes with index 1..N; above 18 a second
 * stroke starts again from index 1 (N = 20 -> 2 strokes on index 1-2, 1 elsewhere).
 * Plus handicaps (N < 0) give strokes back starting at index 18, then 17, ...
 * Net score = gross - netStrokesOnHole(N, index).
 */
export function netStrokesOnHole(courseHandicap: number, strokeIndex: number): number {
  if (!Number.isFinite(courseHandicap) || courseHandicap === 0) return 0;
  const n = Math.round(Math.abs(courseHandicap));
  const full = Math.floor(n / 18);
  const rem = n % 18;
  if (courseHandicap > 0) return full + (strokeIndex <= rem ? 1 : 0);
  const back = full + (strokeIndex > 18 - rem ? 1 : 0);
  return back === 0 ? 0 : -back;
}

/**
 * A side's net score on one hole.
 * best_ball: the lowest net among the partners who have posted.
 * aggregate: the sum of every partner's net (null until all have posted).
 */
export function sideNetScore(nets: (number | null)[], format: NassauFormat): number | null {
  const posted = nets.filter((n): n is number => n !== null);
  if (format === "aggregate") {
    if (posted.length === 0 || posted.length < nets.length) return null;
    return posted.reduce((a, b) => a + b, 0);
  }
  return posted.length > 0 ? Math.min(...posted) : null;
}

export function nassauSideName(side: NassauSide | undefined, players: Player[]): string {
  if (!side) return "Side";
  if (side.name && side.name.trim()) return side.name.trim();
  const names = (side.playerIds || [])
    .map((id) => players.find((p) => p.id === id)?.name)
    .filter(Boolean);
  return names.length > 0 ? names.join(" & ") : "Side";
}

/**
 * Bring a stored match up to the current shape. Older matches only had
 * teamAId/teamBId (pointing at trip.teams); those get sideA/sideB copied from
 * the teams, best ball, and "off the low man" strokes (how they were scored before).
 */
export function normalizeNassauMatch(raw: any, teams: Team[] = [], index = 0): NassauMatch | null {
  if (!raw || typeof raw !== "object") return null;
  const cleanSide = (s: any): NassauSide | null => {
    if (!s || !Array.isArray(s.playerIds)) return null;
    const playerIds = s.playerIds.filter((x: unknown): x is string => typeof x === "string");
    return typeof s.name === "string" && s.name.trim() ? { name: s.name, playerIds } : { playerIds };
  };
  const fromTeam = (id: unknown): NassauSide | null => {
    const t = teams.find((x) => x.id === id);
    return t ? { name: t.name, playerIds: [...(t.playerIds || [])] } : null;
  };
  const storedA = cleanSide(raw.sideA);
  const storedB = cleanSide(raw.sideB);
  const legacy = !storedA || !storedB;
  const sideA = storedA ?? fromTeam(raw.teamAId);
  const sideB = storedB ?? fromTeam(raw.teamBId);
  if (!sideA || !sideB || sideA.playerIds.length === 0 || sideB.playerIds.length === 0) return null;

  const type: "1v1" | "2v2" =
    raw.type === "1v1" || raw.type === "2v2"
      ? raw.type
      : sideA.playerIds.length === 1 && sideB.playerIds.length === 1
        ? "1v1"
        : "2v2";
  const format: NassauFormat = raw.format === "aggregate" ? "aggregate" : "best_ball";
  const handicapMode: NassauHandicapMode =
    raw.handicapMode === "full" || raw.handicapMode === "off_low"
      ? raw.handicapMode
      : "off_low";

  const match: NassauMatch = {
    id: typeof raw.id === "string" && raw.id ? raw.id : "match-" + index,
    type,
    format,
    handicapMode,
    sideA,
    sideB,
    frontAmount: Number(raw.frontAmount) || 0,
    backAmount: Number(raw.backAmount) || 0,
    overallAmount: Number(raw.overallAmount) || 0,
    presses: Array.isArray(raw.presses) ? raw.presses : [],
  };
  if (typeof raw.teamAId === "string") match.teamAId = raw.teamAId;
  if (typeof raw.teamBId === "string") match.teamBId = raw.teamBId;
  return match;
}

export function normalizeNassauMatches(raw: unknown, teams: Team[] = []): NassauMatch[] {
  if (!Array.isArray(raw)) return [];
  const out: NassauMatch[] = [];
  raw.forEach((m, i) => {
    const n = normalizeNassauMatch(m, teams, i);
    if (n) out.push(n);
  });
  return out;
}

/**
 * Strokes a player gets on a hole in one Nassau match, using the match's
 * handicap mode: full course handicap, or off the low man (the lowest course
 * handicap among the players in that match, both sides combined).
 */
export function nassauMatchStrokes(
  match: NassauMatch,
  playerId: string,
  players: Player[],
  strokeIndex: number
): number {
  const player = players.find((p) => p.id === playerId);
  if (!player || player.courseHandicap === undefined) return 0;
  if (match.handicapMode === "full") return netStrokesOnHole(player.courseHandicap, strokeIndex);
  const ids = [...(match.sideA?.playerIds || []), ...(match.sideB?.playerIds || [])];
  const chs = ids
    .map((id) => players.find((p) => p.id === id)?.courseHandicap)
    .filter((ch): ch is number => ch !== undefined);
  const low = chs.length > 0 ? Math.min(...chs) : 0;
  return netStrokesOnHole(player.courseHandicap - low, strokeIndex);
}

// ---------- Score-entry groups (foursomes) ----------

/**
 * Group sizes for n players: groups of at most 4, avoiding groups under 3
 * when possible. Uses as few groups as possible (ceil(n / 4)) and spreads
 * players evenly, largest first.
 * 5 = 3+2, 6 = 3+3, 7 = 4+3, 8 = 4+4, 9 = 3+3+3, 10 = 4+3+3, 11 = 4+4+3.
 */
export function groupSizesFor(n: number): number[] {
  if (n <= 0) return [];
  if (n <= 4) return [n];
  const count = Math.ceil(n / 4);
  const base = Math.floor(n / count);
  const extra = n % count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Random groups. Walkers are placed first and riders after them, so walkers
 * end up together; riders only join a walker group when the walkers don't
 * fill the group sizes exactly.
 */
export function randomizeScoreGroups(
  players: { id: string; transport?: "walking" | "riding" }[],
  random: () => number = Math.random
): ScoreGroup[] {
  const walkers = shuffled(players.filter((p) => p.transport === "walking").map((p) => p.id), random);
  const riders = shuffled(players.filter((p) => p.transport !== "walking").map((p) => p.id), random);
  const order = [...walkers, ...riders];
  const sizes = groupSizesFor(order.length);
  const groups: ScoreGroup[] = [];
  let at = 0;
  sizes.forEach((size, i) => {
    groups.push({ id: "group-" + (i + 1), name: "Group " + (i + 1), playerIds: order.slice(at, at + size) });
    at += size;
  });
  return groups;
}

/** Empty manual groups using the same sizes, for building groups by hand. */
export function emptyScoreGroups(playerCount: number): ScoreGroup[] {
  return groupSizesFor(playerCount).map((_, i) => ({
    id: "group-" + (i + 1),
    name: "Group " + (i + 1),
    playerIds: [],
  }));
}

/** Read stored groups safely, dropping bad entries, unknown players and duplicates. */
export function normalizeScoreGroups(raw: unknown, validPlayerIds?: string[]): ScoreGroup[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ScoreGroup[] = [];
  raw.forEach((g: any, i: number) => {
    if (!g || typeof g !== "object" || !Array.isArray(g.playerIds)) return;
    const playerIds = g.playerIds.filter((id: unknown): id is string => {
      if (typeof id !== "string" || seen.has(id)) return false;
      if (validPlayerIds && !validPlayerIds.includes(id)) return false;
      seen.add(id);
      return true;
    });
    out.push({
      id: typeof g.id === "string" && g.id ? g.id : "group-" + (i + 1),
      name: typeof g.name === "string" && g.name.trim() ? g.name : "Group " + (out.length + 1),
      playerIds,
    });
  });
  return out;
}
