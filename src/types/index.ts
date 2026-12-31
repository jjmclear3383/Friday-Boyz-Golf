export interface Tee {
  id: string;
  name: string;
  yards: number;
  rating: number;
  slope: number;
}

export interface Hole {
  number: number;
  par: number;
  strokeIndex: number; // 1-18, lower = harder
  yardsByTee: Record<string, number>;
}

export interface Course {
  id: string;
  name: string;
  location: string;
  par: number;
  tees: Tee[];
  holes: Hole[];
}

export interface Player {
  id: string;
  name: string;
  handicapIndex: number;
  teeId: string; // each player can play a different tee
  transport: "walking" | "riding";
  courseHandicap?: number;
  ghin?: string;
  registered?: boolean;
  junk?: number;
}

export interface HoleScore {
  hole: number;
  score: number | null; // gross strokes
  junk?: number; // junk on this hole
}

export interface PlayerRound {
  playerId: string;
  scores: HoleScore[];
  stablefordPoints?: number;
  skinsWon?: number;
  junk?: number; // running total junk for this player
}

export interface Team {
  id: string;
  name: string;
  playerIds: string[]; // saved team (used to group players on score entry)
}

// A score-entry group (foursome). Only used to organize score entry.
export interface ScoreGroup {
  id: string;
  name: string;
  playerIds: string[];
}

export interface NassauPress {
  id: string;
  startHole: number; // 1-18, press starts on this hole
  side: "front" | "back";
  amount: number; // same as the front or back amount
}

export interface NassauSide {
  name?: string; // optional custom name (older games used team names)
  playerIds: string[];
}

export interface NassauMatch {
  id: string;
  // Older games pointed matches at trip.teams. Kept so those trips still load;
  // they are converted to sideA/sideB when read.
  teamAId?: string;
  teamBId?: string;
  type?: "1v1" | "2v2";
  // 2v2 scoring: best_ball = lower net of the partners, aggregate = both nets added
  format?: "best_ball" | "aggregate";
  // full = each player's full course handicap; off_low = strokes off the lowest in the match
  handicapMode?: "full" | "off_low";
  sideA?: NassauSide;
  sideB?: NassauSide;
  frontAmount: number;
  backAmount: number;
  overallAmount: number;
  presses?: NassauPress[];
}

export interface Trip {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  courseId: string;
  selectedTeeId: string;
  buyIn: number; // amount each player puts in
  // Separate per-player buy-ins, stored as a hidden entry in trips.teams.
  stablefordBuyIn?: number;
  skinsBuyIn?: number;
  stablefordPct: number; // e.g. 80
  skinsPct: number; // e.g. 20
  // % of the Stableford pot for 1st, 2nd, 3rd (should sum to 100)
  placePcts: number[]; // e.g. [50, 30, 20]
  // skinValue kept for backward compat / display; actual skin $ comes from pot
  skinValue: number;
  // Which games are active for this trip
  selectedGames: ("stableford" | "skins" | "nassau")[];
  // Default Nassau bet amounts (set at creation)
  nassauFront?: number;
  nassauBack?: number;
  nassauOverall?: number;
  nassauPress?: "none" | "two_down" | "pissed";
  junkAllowed?: boolean;
  junkAmount?: number;
  inviteCode?: string;
  recurringOccurrence?: { recurringGameId: string; occurrenceDate: string } | null;
  players: Player[];
  rounds: PlayerRound[];
  // Nassau best-ball matches
  teams?: Team[];
  nassauMatches?: NassauMatch[];
  // Foursomes for score entry (stored inside the teams jsonb column)
  scoreGroups?: ScoreGroup[];
  createdAt: string;
}

export type Screen =
  | "home"
  | "create-trip"
  | "join-trip"
  | "dashboard"
  | "score-entry"
  | "stableford"
  | "skins"
  | "nassau"
  | "results";
