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
}

export interface HoleScore {
  hole: number;
  score: number | null; // gross strokes
}

export interface PlayerRound {
  playerId: string;
  scores: HoleScore[];
  stablefordPoints?: number;
  skinsWon?: number;
}

export interface Team {
  id: string;
  name: string;
  playerIds: string[]; // 2 or 4 players
}

export interface NassauMatch {
  id: string;
  teamAId: string;
  teamBId: string;
  frontAmount: number;
  backAmount: number;
  overallAmount: number;
}

export interface Trip {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  courseId: string;
  selectedTeeId: string;
  buyIn: number; // amount each player puts in
  stablefordPct: number; // e.g. 80
  skinsPct: number; // e.g. 20
  // % of the Stableford pot for 1st, 2nd, 3rd (should sum to 100)
  placePcts: number[]; // e.g. [50, 30, 20]
  // skinValue kept for backward compat / display; actual skin $ comes from pot
  skinValue: number;
  // Which games are active for this trip
  selectedGames: ("stableford" | "skins" | "nassau")[];
  inviteCode?: string;
  players: Player[];
  rounds: PlayerRound[];
  // Nassau best-ball matches
  teams?: Team[];
  nassauMatches?: NassauMatch[];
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