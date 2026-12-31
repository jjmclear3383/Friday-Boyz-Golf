"use client";

import { Trip, Player, PlayerRound, Team, NassauMatch, ScoreGroup } from "@/types";
import { POTS_MARKER, isPotsEntry, readPots, explicitPots, legacyPotFields, type GamePots } from "./pots";
import { FOREST_CREEK_NORTH, getCourseById } from "./course-data";
import { calculateCourseHandicap, generateInviteCode, normalizeNassauMatches, normalizeScoreGroups } from "./calculations";
import { supabase, isSupabaseConfigured } from "./supabase";
import {
  isRegistrationEntry, readRegistrations, registrationEntries,
  normalizePlayerName, validateRegistration, SAVED_PROFILE_KEY,
  type RegistrationMap, type RegistrationProfile,
} from "./registration";
import { findProfilePlayer, loadSavedProfile, type DeviceProfile } from "./registration";

const STORAGE_KEY = "friday-boyz-golf-trips";

// ---------- score-entry groups storage ----------
// Groups are kept inside the existing trips.teams jsonb column as one hidden
// marker entry, so no schema change is needed. The marker is split out on read
// and put back on every write of teams.
export const SCORE_GROUPS_MARKER = "__score_groups__";

type StoredTeamEntry = Team & {
  scoreGroups?: unknown;
  registrations?: RegistrationMap;
  recurringGameId?: string;
  occurrenceDate?: string;
  stablefordBuyIn?: number;
  skinsBuyIn?: number;
};

export const RECURRING_MARKER = "__recurring_occurrence__";

export interface RecurringOccurrence {
  recurringGameId: string;
  occurrenceDate: string;
}

export function isRecurringEntry(entry: unknown): boolean {
  return !!entry && typeof entry === "object" && (entry as { id?: unknown }).id === RECURRING_MARKER;
}

export function readOccurrence(raw: unknown): RecurringOccurrence | null {
  if (!Array.isArray(raw)) return null;
  const entry = raw.find(isRecurringEntry) as StoredTeamEntry | undefined;
  if (!entry || typeof entry.recurringGameId !== "string" || typeof entry.occurrenceDate !== "string") return null;
  return { recurringGameId: entry.recurringGameId, occurrenceDate: entry.occurrenceDate };
}

export function splitTeamsAndGroups(raw: unknown): { teams: Team[]; scoreGroups: ScoreGroup[] } {
  const list: StoredTeamEntry[] = Array.isArray(raw) ? raw : [];
  const marker = list.find((t) => t && t.id === SCORE_GROUPS_MARKER);
  const teams = list.filter((t) => t && t.id !== SCORE_GROUPS_MARKER && !isRegistrationEntry(t) && !isRecurringEntry(t) && !isPotsEntry(t));
  return { teams, scoreGroups: normalizeScoreGroups(marker?.scoreGroups) };
}

export function joinTeamsAndGroups(
  teams: Team[] = [],
  scoreGroups: ScoreGroup[] = [],
  registrations: RegistrationMap = {},
  occurrence: RecurringOccurrence | null = null,
  pots: GamePots | null = null
): StoredTeamEntry[] {
  const real = (teams || []).filter(
    (t) => t && t.id !== SCORE_GROUPS_MARKER && !isRegistrationEntry(t) && !isRecurringEntry(t) && !isPotsEntry(t)
  );
  const result: StoredTeamEntry[] = [...real];
  if (scoreGroups && scoreGroups.length > 0) {
    result.push({ id: SCORE_GROUPS_MARKER, name: SCORE_GROUPS_MARKER, playerIds: [], scoreGroups });
  }
  result.push(...registrationEntries(registrations));
  if (occurrence) {
    result.push({
      id: RECURRING_MARKER,
      name: RECURRING_MARKER,
      playerIds: [],
      recurringGameId: occurrence.recurringGameId,
      occurrenceDate: occurrence.occurrenceDate,
    });
  }
  if (pots) {
    result.push({
      id: POTS_MARKER,
      name: POTS_MARKER,
      playerIds: [],
      stablefordBuyIn: pots.stablefordBuyIn,
      skinsBuyIn: pots.skinsBuyIn,
    });
  }
  return result;
}

// ---------- helpers ----------
function emptyScores(): { hole: number; score: number | null; junk?: number }[] {
  return Array.from({ length: 18 }, (_, i) => ({ hole: i + 1, score: null, junk: 0 }));
}

function mapTripRow(row: any, players: Player[] = [], rounds: PlayerRound[] = []): Trip {
  return {
    id: row.id,
    name: row.name,
    startDate: row.start_date || "",
    endDate: row.end_date || "",
    courseId: row.course_id || FOREST_CREEK_NORTH.id,
    selectedTeeId: row.selected_tee_id || "long",
    buyIn: Number(row.buy_in) || 0,
    ...(readPots(row.teams) || {}),
    stablefordPct: Number(row.stableford_pct) || 80,
    skinsPct: Number(row.skins_pct) || 20,
    placePcts: row.place_pcts || [50, 30, 20],
    skinValue: 0,
    selectedGames: row.selected_games || ["stableford", "skins"],
    nassauFront: Number(row.nassau_front) || 0,
    nassauBack: Number(row.nassau_back) || 0,
    nassauOverall: Number(row.nassau_overall) || 0,
    nassauPress: row.nassau_press || "none",
    junkAllowed: row.junk_allowed || false,
    junkAmount: Number(row.junk_amount) || 0,
    inviteCode: row.invite_code,
    ...(readOccurrence(row.teams) ? { recurringOccurrence: readOccurrence(row.teams) } : {}),
    players: players.map((p) => {
      const reg = readRegistrations(row.teams)[p.id];
      return reg ? { ...p, ghin: reg.ghin, registered: true } : p;
    }),
    rounds,
    teams: splitTeamsAndGroups(row.teams).teams,
    nassauMatches: normalizeNassauMatches(row.nassau_matches, splitTeamsAndGroups(row.teams).teams),
    scoreGroups: splitTeamsAndGroups(row.teams).scoreGroups,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapPlayerRow(row: any): Player {
  return {
    id: row.id,
    name: row.name,
    handicapIndex: Number(row.handicap_index),
    teeId: row.tee_id,
    transport: row.transport === "walking" ? "walking" : "riding",
    courseHandicap: row.course_handicap ?? undefined,
    junk: row.junk ?? 0,
  };
}

// ---------- localStorage fallback ----------
export function loadTripsLocal(): Trip[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // Convert older Nassau matches (team-based) to the current shape on read.
    return parsed.map((t: Trip & { registrations?: RegistrationMap; recurringOccurrence?: RecurringOccurrence | null }) => {
      const split = splitTeamsAndGroups(t.teams || []);
      const occurrence = readOccurrence(t.teams) || t.recurringOccurrence || null;
      return {
        ...t,
        recurringOccurrence: occurrence,
        ...(readPots(t.teams) || {}),
        teams: split.teams,
        scoreGroups: normalizeScoreGroups(t.scoreGroups ?? split.scoreGroups),
        nassauMatches: normalizeNassauMatches(t.nassauMatches, split.teams),
      };
    });
  } catch {
    return [];
  }
}

function saveTripsLocal(trips: Trip[]) {
  if (typeof window === "undefined") return;
  // Store groups inside teams, the same way Supabase does.
  const stored = trips.map((t) => ({
    ...t,
    teams: joinTeamsAndGroups(
      t.teams || [],
      t.scoreGroups || [],
      (t as LocalTrip).registrations || {},
      (t as Trip & { recurringOccurrence?: RecurringOccurrence | null }).recurringOccurrence || readOccurrence(t.teams),
      explicitPots(t) || readPots(t.teams)
    ),
    scoreGroups: undefined,
  }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
}

// ---------- public API ----------
export async function loadTrips(): Promise<Trip[]> {
  if (!isSupabaseConfigured) {
    return loadTripsLocal();
  }

  const { data: tripRows, error } = await supabase
    .from("trips")
    .select("*")
    .order("created_at", { ascending: false });

  if (error || !tripRows) {
    console.error("loadTrips", error);
    return [];
  }

  const trips: Trip[] = [];
  for (const row of tripRows) {
    const { data: playerRows } = await supabase
      .from("players")
      .select("*")
      .eq("trip_id", row.id);

    const players = (playerRows || []).map(mapPlayerRow);

    const { data: scoreRows } = await supabase
      .from("scores")
      .select("*")
      .eq("trip_id", row.id);

    const rounds: PlayerRound[] = players.map((p) => {
      const scores = emptyScores();
      (scoreRows || [])
        .filter((s: any) => s.player_id === p.id)
        .forEach((s: any) => {
          const hs = scores.find((x) => x.hole === s.hole);
          if (hs) {
            hs.score = s.score;
            hs.junk = s.junk ?? 0;
          }
        });
      return { playerId: p.id, scores };
    });

    trips.push(mapTripRow(row, players, rounds));
  }
  return trips;
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  if (!isSupabaseConfigured) {
    return loadTripsLocal().find((t) => t.id === id);
  }

  const { data: row, error } = await supabase
    .from("trips")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !row) return undefined;

  const { data: playerRows } = await supabase
    .from("players")
    .select("*")
    .eq("trip_id", id);

  const players = (playerRows || []).map(mapPlayerRow);

  const { data: scoreRows } = await supabase
    .from("scores")
    .select("*")
    .eq("trip_id", id);

  const rounds: PlayerRound[] = players.map((p) => {
    const scores = emptyScores();
    (scoreRows || [])
      .filter((s: any) => s.player_id === p.id)
      .forEach((s: any) => {
        const hs = scores.find((x) => x.hole === s.hole);
        if (hs) {
          hs.score = s.score;
          hs.junk = s.junk ?? 0;
        }
      });
    return { playerId: p.id, scores };
  });

  return mapTripRow(row, players, rounds);
}

export async function getTripByInviteCode(code: string): Promise<Trip | undefined> {
  if (!isSupabaseConfigured) {
    return loadTripsLocal().find(
      (t) => (t as any).inviteCode?.toUpperCase() === code.toUpperCase()
    );
  }

  const { data: row, error } = await supabase
    .from("trips")
    .select("*")
    .eq("invite_code", code.toUpperCase())
    .single();

  if (error || !row) return undefined;
  return getTrip(row.id);
}

export async function createTrip(data: {
  name: string;
  startDate: string;
  endDate: string;
  courseId?: string;
  selectedTeeId: string;
  buyIn: number;
  stablefordPct: number;
  skinsPct: number;
  stablefordBuyIn?: number;
  skinsBuyIn?: number;
  placePcts?: number[];
  selectedGames?: ("stableford" | "skins" | "nassau")[];
  nassauFront?: number;
  nassauBack?: number;
  nassauOverall?: number;
  nassauPress?: "none" | "two_down" | "pissed";
  junkAllowed?: boolean;
  junkAmount?: number;
}): Promise<Trip> {
  // Check existing games before assigning a code to this game.
  let usedCodes = new Set<string>();
  if (!isSupabaseConfigured) {
    usedCodes = new Set(loadTripsLocal().map((t) => (t.inviteCode || "").toUpperCase()));
  } else {
    const { data: existingCodes, error: codesError } = await supabase.from("trips").select("invite_code");
    if (codesError) throw new Error("Could not create an invite code. Please try again.");
    usedCodes = new Set((existingCodes || []).map((t: { invite_code: string }) => (t.invite_code || "").toUpperCase()));
  }
  const freshCode = () => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const code = generateInviteCode();
      if (code.length === 6 && !usedCodes.has(code)) {
        usedCodes.add(code);
        return code;
      }
    }
    throw new Error("Could not create an invite code. Please try again.");
  };
  const inviteCode = freshCode();
  const courseId = data.courseId || FOREST_CREEK_NORTH.id;
  const selectedGames = (data.selectedGames && data.selectedGames.length > 0
    ? data.selectedGames
    : ["stableford", "skins"]) as ("stableford" | "skins" | "nassau")[];

  const pots = explicitPots(data);
  if (!isSupabaseConfigured) {
    const trip: Trip = {
      id: crypto.randomUUID(),
      name: data.name,
      startDate: data.startDate,
      endDate: data.endDate,
      courseId,
      selectedTeeId: data.selectedTeeId,
      buyIn: data.buyIn,
      ...(pots || {}),
      stablefordPct: data.stablefordPct,
      skinsPct: data.skinsPct,
      placePcts: data.placePcts || [50, 30, 20],
      skinValue: 0,
      selectedGames,
      nassauFront: data.nassauFront,
      nassauBack: data.nassauBack,
      nassauOverall: data.nassauOverall,
      nassauPress: data.nassauPress || "none",
      junkAllowed: data.junkAllowed || false,
      junkAmount: data.junkAmount || 0,
      inviteCode,
      players: [],
      rounds: [],
      createdAt: new Date().toISOString(),
    };
    const trips = loadTripsLocal();
    trips.unshift(trip);
    saveTripsLocal(trips);
    return trip;
  }

  const insertData = {
      name: data.name,
      start_date: data.startDate || null,
      end_date: data.endDate || null,
      course_id: courseId,
      selected_tee_id: data.selectedTeeId,
      buy_in: data.buyIn,
      stableford_pct: data.stablefordPct,
      skins_pct: data.skinsPct,
      place_pcts: data.placePcts || [50, 30, 20],
      selected_games: selectedGames,
      nassau_front: data.nassauFront || 0,
      nassau_back: data.nassauBack || 0,
      nassau_overall: data.nassauOverall || 0,
      nassau_press: data.nassauPress || "none",
      junk_allowed: data.junkAllowed || false,
      junk_amount: data.junkAmount || 0,
      invite_code: inviteCode,
      ...(pots ? { teams: joinTeamsAndGroups([], [], {}, null, pots) } : {}),
    };
  let { data: row, error } = await supabase.from("trips").insert(insertData).select().single();
  for (let attempt = 0; attempt < 5 && error?.code === "23505" && (error.message || "").includes("invite_code"); attempt++) {
    insertData.invite_code = freshCode();
    const retry = await supabase.from("trips").insert(insertData).select().single();
    row = retry.data;
    error = retry.error;
  }

  if (error || !row) {
    console.error("createTrip", error);
    throw new Error(error?.message || "Failed to create trip");
  }

  return mapTripRow(row, [], []);
}

export async function addPlayerToTrip(
  tripId: string,
  name: string,
  handicapIndex: number,
  teeId?: string,
  transport: "walking" | "riding" = "riding"
): Promise<Player | null> {
  const trip = await getTrip(tripId);
  if (!trip) return null;

  const playerTeeId = teeId || trip.selectedTeeId;
  const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;
  const tee = course.tees.find((t) => t.id === playerTeeId);
  if (!tee) return null;

  const courseHandicap = calculateCourseHandicap(
    handicapIndex,
    tee,
    course.par
  );

  if (!isSupabaseConfigured) {
    const player: Player = {
      id: crypto.randomUUID(),
      name,
      handicapIndex,
      teeId: playerTeeId,
      transport,
      courseHandicap,
    };
    trip.players.push(player);
    trip.rounds.push({ playerId: player.id, scores: emptyScores() });
    const trips = loadTripsLocal();
    const idx = trips.findIndex((t) => t.id === tripId);
    if (idx >= 0) {
      trips[idx] = trip;
      saveTripsLocal(trips);
    }
    return player;
  }

  const { data: row, error } = await supabase
    .from("players")
    .insert({
      trip_id: tripId,
      name,
      handicap_index: handicapIndex,
      tee_id: playerTeeId,
      transport,
      course_handicap: courseHandicap,
    })
    .select()
    .single();

  if (error || !row) {
    console.error("addPlayerToTrip", error);
    return null;
  }

  // seed empty scores
  const scoreRows = emptyScores().map((s) => ({
    trip_id: tripId,
    player_id: row.id,
    hole: s.hole,
    score: null,
  }));
  await supabase.from("scores").insert(scoreRows);

  return mapPlayerRow(row);
}

export async function updatePlayerJunk(
  tripId: string,
  playerId: string,
  hole: number,
  junk: number
) {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    const round = trip.rounds.find((r) => r.playerId === playerId);
    if (!round) return;
    const hs = round.scores.find((s) => s.hole === hole);
    if (hs) hs.junk = junk;
    saveTripsLocal(trips);
    return;
  }

  const { error } = await supabase.from("scores").upsert(
    {
      trip_id: tripId,
      player_id: playerId,
      hole,
      junk,
    },
    { onConflict: "player_id,hole" }
  );
  if (error) console.error("updatePlayerJunk", error);
}

export async function updatePlayerScore(
  tripId: string,
  playerId: string,
  hole: number,
  score: number | null
) {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    const round = trip.rounds.find((r) => r.playerId === playerId);
    if (!round) return;
    const hs = round.scores.find((s) => s.hole === hole);
    if (hs) hs.score = score;
    saveTripsLocal(trips);
    return;
  }

  await supabase.from("scores").upsert(
    {
      trip_id: tripId,
      player_id: playerId,
      hole,
      score,
    },
    { onConflict: "player_id,hole" }
  );
}

export async function updatePlayerTee(
  tripId: string,
  playerId: string,
  teeId: string
) {
  const trips = loadTripsLocal();
  const trip = trips.find((t) => t.id === tripId);
  const course = getCourseById(trip?.courseId || "") || FOREST_CREEK_NORTH;
  const tee = course.tees.find((t) => t.id === teeId);
  if (!tee) return;

  if (!isSupabaseConfigured) {
    if (!trip) return;
    const player = trip.players.find((p) => p.id === playerId);
    if (!player) return;
    player.teeId = teeId;
    player.courseHandicap = calculateCourseHandicap(
      player.handicapIndex,
      tee,
      course.par
    );
    saveTripsLocal(trips);
    return;
  }

  // need handicap index from existing player
  const { data: existing } = await supabase
    .from("players")
    .select("handicap_index")
    .eq("id", playerId)
    .single();

  const handicapIndex = existing ? Number(existing.handicap_index) : 0;
  const courseHandicap = calculateCourseHandicap(
    handicapIndex,
    tee,
    course.par
  );

  await supabase
    .from("players")
    .update({ tee_id: teeId, course_handicap: courseHandicap })
    .eq("id", playerId);
}

export async function changeDefaultTee(tripId: string, teeId: string) {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    trip.selectedTeeId = teeId;
    saveTripsLocal(trips);
    return;
  }

  await supabase
    .from("trips")
    .update({ selected_tee_id: teeId })
    .eq("id", tripId);
}

export async function saveTeams(tripId: string, teams: Team[]) {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    trip.teams = teams;
    saveTripsLocal(trips);
    return;
  }
  // Keep the stored score-entry groups, which live in the same column.
  const { data: row } = await supabase.from("trips").select("teams").eq("id", tripId).single();
  if (!row) return;
  const groups = splitTeamsAndGroups(row.teams).scoreGroups;
  await supabase.from("trips").update({ teams: joinTeamsAndGroups(teams, groups, readRegistrations(row.teams), readOccurrence(row.teams), readPots(row.teams)) }).eq("id", tripId);
}

export async function saveScoreGroups(tripId: string, scoreGroups: ScoreGroup[]): Promise<boolean> {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return false;
    trip.scoreGroups = scoreGroups;
    saveTripsLocal(trips);
    return true;
  }
  const { data: row, error: readError } = await supabase.from("trips").select("teams").eq("id", tripId).single();
  if (readError || !row) {
    console.error("saveScoreGroups read", readError);
    return false;
  }
  const teams = splitTeamsAndGroups(row.teams).teams;
  const { error } = await supabase
    .from("trips")
    .update({ teams: joinTeamsAndGroups(teams, scoreGroups, readRegistrations(row.teams), readOccurrence(row.teams), readPots(row.teams)) })
    .eq("id", tripId);
  if (error) {
    console.error("saveScoreGroups", error);
    return false;
  }
  return true;
}

export async function saveNassauMatches(tripId: string, matches: NassauMatch[]) {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    trip.nassauMatches = matches;
    saveTripsLocal(trips);
    return;
  }
  await supabase.from("trips").update({ nassau_matches: matches }).eq("id", tripId);
}

// Keep sync wrappers for components that still expect sync load on first paint
export function clearAllTripsLocal() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
}

export async function clearAllTrips(): Promise<void> {
  clearAllTripsLocal();
  // If Supabase is configured, also clear there (best effort)
  try {
    if (isSupabaseConfigured && supabase) {
      await supabase.from("trips").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    }
  } catch {
    // ignore
  }
}

// Keep sync wrappers for components that still expect sync load on first paint
export function loadTripsSync(): Trip[] {
  return loadTripsLocal();
}

// Remove a player from Nassau teams and matches. Saved teams lose the player
// (empty teams are dropped). Any match the player was in is removed, since a
// side can't be scored fairly with a missing player.
function prunePlayerFromNassau(
  rawTeams: Team[] = [],
  rawMatches: unknown = [],
  playerId: string
): { teams: Team[]; matches: NassauMatch[]; changed: boolean } {
  const teams = splitTeamsAndGroups(rawTeams).teams;
  const matches = normalizeNassauMatches(rawMatches, teams);
  const wasInTeam = teams.some((t) => (t.playerIds || []).includes(playerId));
  const nextTeams = teams
    .map((t) => ({ ...t, playerIds: (t.playerIds || []).filter((id) => id !== playerId) }))
    .filter((t) => t.playerIds.length >= 1);
  const nextMatches = matches.filter(
    (m) =>
      !(m.sideA?.playerIds || []).includes(playerId) &&
      !(m.sideB?.playerIds || []).includes(playerId)
  );
  const changed =
    wasInTeam ||
    nextTeams.length !== teams.length ||
    nextMatches.length !== matches.length ||
    (Array.isArray(rawMatches) && rawMatches.length !== matches.length);
  return { teams: nextTeams, matches: nextMatches, changed };
}

export async function updatePlayerDetails(
  tripId: string,
  playerId: string,
  updates: {
    name: string;
    handicapIndex: number;
    teeId: string;
    transport: "walking" | "riding";
  }
): Promise<boolean> {
  const trip = await getTrip(tripId);
  if (!trip) return false;
  const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;
  const tee = course.tees.find((t) => t.id === updates.teeId);
  if (!tee) return false;
  const name = updates.name.trim();
  if (!name || !Number.isFinite(updates.handicapIndex)) return false;

  const courseHandicap = calculateCourseHandicap(updates.handicapIndex, tee, course.par);

  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const localTrip = trips.find((t) => t.id === tripId);
    const player = localTrip?.players.find((p) => p.id === playerId);
    if (!localTrip || !player) return false;
    player.name = name;
    player.handicapIndex = updates.handicapIndex;
    player.teeId = tee.id;
    player.transport = updates.transport;
    player.courseHandicap = courseHandicap;
    saveTripsLocal(trips);
    return true;
  }

  const { error } = await supabase
    .from("players")
    .update({
      name,
      handicap_index: updates.handicapIndex,
      tee_id: tee.id,
      transport: updates.transport,
      course_handicap: courseHandicap,
    })
    .eq("id", playerId)
    .eq("trip_id", tripId);
  if (error) {
    console.error("updatePlayerDetails", error);
    return false;
  }
  return true;
}

export async function removePlayerFromTrip(tripId: string, playerId: string): Promise<boolean> {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return false;
    trip.players = (trip.players || []).filter((p) => p.id !== playerId);
    // Drop the player's scores (their round) as well.
    trip.rounds = (trip.rounds || []).filter((r) => r.playerId !== playerId);
    const local = trip as LocalTrip;
    if (local.registrations) {
      local.registrations = { ...local.registrations };
      delete local.registrations[playerId];
    }
    const pruned = prunePlayerFromNassau(trip.teams || [], trip.nassauMatches || [], playerId);
    if (pruned.changed) {
      trip.teams = pruned.teams;
      trip.nassauMatches = pruned.matches;
    }
    // Take the player out of their score-entry group.
    trip.scoreGroups = (trip.scoreGroups || []).map((g) => ({
      ...g,
      playerIds: g.playerIds.filter((id) => id !== playerId),
    }));
    saveTripsLocal(trips);
    return true;
  }

  // Delete scores explicitly first (the FK also cascades them on player delete).
  const { error: scoreError } = await supabase
    .from("scores")
    .delete()
    .eq("player_id", playerId)
    .eq("trip_id", tripId);
  if (scoreError) {
    console.error("removePlayerFromTrip scores", scoreError);
    return false;
  }

  const { error } = await supabase
    .from("players")
    .delete()
    .eq("id", playerId)
    .eq("trip_id", tripId);
  if (error) {
    console.error("removePlayerFromTrip", error);
    return false;
  }

  const { data: row } = await supabase
    .from("trips")
    .select("teams, nassau_matches")
    .eq("id", tripId)
    .single();
  if (row) {
    const storedGroups = splitTeamsAndGroups(row.teams).scoreGroups;
    const nextGroups = storedGroups.map((g) => ({
      ...g,
      playerIds: g.playerIds.filter((id) => id !== playerId),
    }));
    const groupsChanged = JSON.stringify(nextGroups) !== JSON.stringify(storedGroups);
    const pruned = prunePlayerFromNassau(row.teams || [], row.nassau_matches || [], playerId);
    const registrations = readRegistrations(row.teams);
    const hadRegistration = !!registrations[playerId];
    delete registrations[playerId];
    if (pruned.changed || groupsChanged || hadRegistration) {
      const { error: tripError } = await supabase
        .from("trips")
        .update({
          teams: joinTeamsAndGroups(pruned.changed ? pruned.teams : splitTeamsAndGroups(row.teams).teams, nextGroups, registrations, readOccurrence(row.teams), readPots(row.teams)),
          nassau_matches: pruned.matches,
        })
        .eq("id", tripId);
      if (tripError) console.error("removePlayerFromTrip teams", tripError);
    }
  }
  return true;
}

// ---------- player registration ----------
// The live players table has no profile columns. Keep GHIN and email in a hidden
// entry of the existing trips.teams jsonb, keyed by player id. Emails are never
// attached to the general Player objects used by the rest of the UI.
type LocalTrip = Trip & { registrations?: RegistrationMap };

export interface RegisterPlayerInput extends RegistrationProfile {
  playerId?: string;
  editing?: boolean;
  handicapIndex?: number;
  teeId?: string;
  transport?: "walking" | "riding";
}

export async function getPlayerRegistration(tripId: string, playerId: string): Promise<RegistrationProfile | null> {
  let registrations: RegistrationMap;
  let name: string;
  if (!isSupabaseConfigured) {
    const trip = loadTripsLocal().find((t) => t.id === tripId) as LocalTrip | undefined;
    const player = trip?.players.find((p) => p.id === playerId);
    if (!trip || !player) return null;
    registrations = trip.registrations || {};
    name = player.name;
  } else {
    const [tripResult, playerResult] = await Promise.all([
      supabase.from("trips").select("teams").eq("id", tripId).single(),
      supabase.from("players").select("name").eq("trip_id", tripId).eq("id", playerId).single(),
    ]);
    if (tripResult.error || playerResult.error || !tripResult.data || !playerResult.data) {
      throw new Error("Could not load your profile. Please try again.");
    }
    registrations = readRegistrations(tripResult.data.teams);
    name = playerResult.data.name;
  }
  const reg = registrations[playerId];
  return reg ? { fullName: name, ghin: reg.ghin, email: reg.email } : null;
}

export async function registerPlayer(
  tripId: string,
  input: RegisterPlayerInput
): Promise<{ ok: true; playerId: string } | { ok: false; error: string }> {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  const ghin = input.ghin.trim();
  const email = input.email.trim();
  const invalid = validateRegistration({ fullName, ghin, email });
  if (invalid) return { ok: false, error: invalid };

  const trip = await getTrip(tripId);
  if (!trip) return { ok: false, error: "Could not load this game. Please try again." };

  let playerId = input.playerId;
  if (playerId && !trip.players.some((p) => p.id === playerId)) {
    return { ok: false, error: "That player is no longer in this game." };
  }
  if (!playerId) {
    const same = trip.players.find((p) => normalizePlayerName(p.name) === normalizePlayerName(fullName));
    if (same) {
      return { ok: false, error: same.name + " is already in this game. Choose that player under \"Who are you registering as?\"." };
    }
    if (input.handicapIndex === undefined || !Number.isFinite(input.handicapIndex)) {
      return { ok: false, error: "Enter a valid Handicap Index." };
    }
  }

  if (isSupabaseConfigured || playerId) {
    const existing = playerId ? await getPlayerRegistration(tripId, playerId) : null;
    if (existing && !input.editing) {
      return { ok: false, error: "This player is already registered. Pick yourself, then open My Profile to edit your information." };
    }
  }

  if (!isSupabaseConfigured) {
    if (!playerId) {
      const created = await addPlayerToTrip(tripId, fullName, input.handicapIndex!, input.teeId, input.transport || "riding");
      if (!created) return { ok: false, error: "Could not add the player. Please try again." };
      playerId = created.id;
    }
    const trips = loadTripsLocal() as LocalTrip[];
    const local = trips.find((t) => t.id === tripId);
    const player = local?.players.find((p) => p.id === playerId);
    if (!local || !player || !playerId) return { ok: false, error: "Could not save your information." };
    player.name = fullName;
    player.ghin = ghin;
    player.registered = true;
    local.registrations = { ...(local.registrations || {}), [playerId]: { ghin, email } };
    try {
      saveTripsLocal(trips);
    } catch {
      return { ok: false, error: "Could not save your information on this device." };
    }
    return { ok: true, playerId };
  }

  let createdNew = false;
  if (!playerId) {
    const created = await addPlayerToTrip(tripId, fullName, input.handicapIndex!, input.teeId, input.transport || "riding");
    if (!created) return { ok: false, error: "Could not add the player. Please try again." };
    playerId = created.id;
    createdNew = true;
  }

  const current = trip.players.find((p) => p.id === playerId);
  const rename = !!current && current.name !== fullName;
  if (rename) {
    const { data: renamed, error: nameError } = await supabase
      .from("players")
      .update({ name: fullName })
      .eq("trip_id", tripId)
      .eq("id", playerId)
      .select("id");
    if (nameError || !renamed || renamed.length === 0) {
      return { ok: false, error: "Could not update your name. Please try again." };
    }
  }

  let saved = false;
  let failure = "Could not save your information. Please try again.";
  const { data: row, error } = await supabase.from("trips").select("teams").eq("id", tripId).single();
  if (!error && row) {
    const registrations = readRegistrations(row.teams);
    if (registrations[playerId] && !input.editing) {
      failure = "This player is already registered. Pick yourself, then open My Profile to edit your information.";
    } else {
      registrations[playerId] = { ghin, email };
      const split = splitTeamsAndGroups(row.teams);
      const { error: writeError } = await supabase
        .from("trips")
        .update({ teams: joinTeamsAndGroups(split.teams, split.scoreGroups, registrations, readOccurrence(row.teams), readPots(row.teams)) })
        .eq("id", tripId);
      if (writeError) console.error("registerPlayer", writeError.code);
      else saved = true;
    }
  }

  if (!saved) {
    if (createdNew) {
      await supabase.from("scores").delete().eq("trip_id", tripId).eq("player_id", playerId);
      await supabase.from("players").delete().eq("trip_id", tripId).eq("id", playerId);
    } else if (rename && current) {
      await supabase.from("players").update({ name: current.name }).eq("trip_id", tripId).eq("id", playerId);
    }
    return { ok: false, error: failure };
  }
  return { ok: true, playerId };
}

// ---------- home-screen device profile -> game ----------
export type ProfileAttachment = {
  playerId: string | null;
  changed: boolean;
  error?: string;
};

let attachmentQueue: Promise<unknown> = Promise.resolve();

// Serialize writes so opening a game and picking a player cannot overlap.
export function attachSavedProfile(
  tripId: string,
  options: { playerId?: string; previousIdentity?: string } = {}
): Promise<ProfileAttachment> {
  const run = async (): Promise<ProfileAttachment> => {
    try {
      const saved = loadSavedProfile() as DeviceProfile | null;
      if (!saved || validateRegistration(saved)) return { playerId: null, changed: false };

      const trip = await getTrip(tripId);
      if (!trip) return { playerId: null, changed: false, error: "Could not load this game." };

      let player = findProfilePlayer(trip.players, saved, tripId);
      if (!player && options.previousIdentity) {
        // Recognize the player this device registered with the previous in-game form.
        const previous = trip.players.find((p) => p.id === options.previousIdentity);
        if (previous?.registered && previous.ghin === saved.ghin) player = previous;
      }
      if (options.playerId) {
        const picked = trip.players.find((p) => p.id === options.playerId);
        if (!picked) return { playerId: null, changed: false };
        if (player?.id !== picked.id) {
          if (picked.registered && picked.ghin === saved.ghin) player = picked;
          else return { playerId: null, changed: false };
        }
      }
      if (!player) return { playerId: null, changed: false };

      // Keep the GHIN choice the player made on this game's invitation form.
      if (saved.customInvitePlayers?.[tripId] === player.id) {
        return { playerId: player.id, changed: false };
      }

      const id = player.id;
      let changed = false;
      if (!isSupabaseConfigured) {
        // Re-read and write without awaiting, to keep the local update together.
        const trips = loadTripsLocal() as LocalTrip[];
        const local = trips.find((t) => t.id === tripId);
        const p = local?.players.find((x) => x.id === id);
        if (!local || !p) return { playerId: null, changed: false };
        const existing = local.registrations?.[id];
        if (!existing || existing.ghin !== saved.ghin || existing.email !== saved.email) {
          local.registrations = {
            ...(local.registrations || {}),
            [id]: { ghin: saved.ghin, email: saved.email },
          };
          p.ghin = saved.ghin;
          p.registered = true;
          saveTripsLocal(trips);
          changed = true;
        }
      } else {
        const { data: row, error } = await supabase.from("trips").select("teams").eq("id", tripId).single();
        if (error || !row) throw new Error("Could not read game registration.");
        const registrations = readRegistrations(row.teams);
        const existing = registrations[id];
        if (!existing || existing.ghin !== saved.ghin || existing.email !== saved.email) {
          registrations[id] = { ghin: saved.ghin, email: saved.email };
          const split = splitTeamsAndGroups(row.teams);
          const { error: writeError } = await supabase
            .from("trips")
            .update({ teams: joinTeamsAndGroups(split.teams, split.scoreGroups, registrations, readOccurrence(row.teams), readPots(row.teams)) })
            .eq("id", tripId);
          if (writeError) throw new Error("Could not save game registration.");
          changed = true;
        }
      }

      const latest = loadSavedProfile() as DeviceProfile | null;
      if (latest && latest.linkedPlayers?.[tripId] !== id) {
        localStorage.setItem(
          SAVED_PROFILE_KEY,
          JSON.stringify({ ...latest, linkedPlayers: { ...(latest.linkedPlayers || {}), [tripId]: id } })
        );
      }
      return { playerId: id, changed };
    } catch {
      return { playerId: null, changed: false, error: "Could not save your profile to this game. It will be retried when you open the game again." };
    }
  };
  const result = attachmentQueue.then(run, run);
  attachmentQueue = result.catch(() => undefined);
  return result;
}

export async function listTripOccurrences(): Promise<{ tripId: string; recurringGameId: string; occurrenceDate: string }[]> {
  if (!isSupabaseConfigured) {
    return (loadTripsLocal() as (Trip & { recurringOccurrence?: RecurringOccurrence | null })[])
      .filter((t) => t.recurringOccurrence)
      .map((t) => ({
        tripId: t.id,
        recurringGameId: t.recurringOccurrence!.recurringGameId,
        occurrenceDate: t.recurringOccurrence!.occurrenceDate,
      }));
  }
  const { data, error } = await supabase.from("trips").select("id, teams");
  if (error || !data) return [];
  const out: { tripId: string; recurringGameId: string; occurrenceDate: string }[] = [];
  for (const row of data) {
    const occ = readOccurrence(row.teams);
    if (occ) out.push({ tripId: row.id, ...occ });
  }
  return out;
}

export async function markTripOccurrence(
  tripId: string,
  occurrence: RecurringOccurrence
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal() as (Trip & { recurringOccurrence?: RecurringOccurrence | null })[];
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return false;
    trip.recurringOccurrence = occurrence;
    saveTripsLocal(trips);
    return true;
  }
  const { data: row, error } = await supabase.from("trips").select("teams").eq("id", tripId).single();
  if (error || !row) return false;
  const split = splitTeamsAndGroups(row.teams);
  const { error: writeError } = await supabase
    .from("trips")
    .update({
      teams: joinTeamsAndGroups(split.teams, split.scoreGroups, readRegistrations(row.teams), occurrence, readPots(row.teams)),
    })
    .eq("id", tripId);
  return !writeError;
}

export async function attachPlayerRegistration(
  tripId: string,
  playerId: string,
  ghin: string,
  email: string
): Promise<boolean> {
  if (!ghin) return false;
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal() as LocalTrip[];
    const trip = trips.find((t) => t.id === tripId);
    const player = trip?.players.find((p) => p.id === playerId);
    if (!trip || !player) return false;
    trip.registrations = { ...(trip.registrations || {}), [playerId]: { ghin, email } };
    player.ghin = ghin;
    player.registered = true;
    saveTripsLocal(trips);
    return true;
  }
  const { data: row, error } = await supabase.from("trips").select("teams").eq("id", tripId).single();
  if (error || !row) return false;
  const registrations = readRegistrations(row.teams);
  registrations[playerId] = { ghin, email };
  const split = splitTeamsAndGroups(row.teams);
  const { error: writeError } = await supabase
    .from("trips")
    .update({
      teams: joinTeamsAndGroups(split.teams, split.scoreGroups, registrations, readOccurrence(row.teams), readPots(row.teams)),
    })
    .eq("id", tripId);
  return !writeError;
}

export async function deleteTripIfEmpty(tripId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal().filter((t) => t.id !== tripId);
    saveTripsLocal(trips);
    return;
  }
  await supabase.from("scores").delete().eq("trip_id", tripId);
  await supabase.from("players").delete().eq("trip_id", tripId);
  await supabase.from("trips").delete().eq("id", tripId);
}

export async function updateTripPots(tripId: string, input: GamePots): Promise<boolean> {
  const pots = explicitPots(input);
  if (!pots) return false;
  const fields = legacyPotFields(pots);
  if (!isSupabaseConfigured) {
    const trips = loadTripsLocal();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return false;
    Object.assign(trip, fields);
    saveTripsLocal(trips);
    return true;
  }
  const { data: row, error } = await supabase.from("trips").select("teams").eq("id", tripId).single();
  if (error || !row) return false;
  const split = splitTeamsAndGroups(row.teams);
  const { data, error: writeError } = await supabase
    .from("trips")
    .update({
      buy_in: fields.buyIn,
      stableford_pct: fields.stablefordPct,
      skins_pct: fields.skinsPct,
      teams: joinTeamsAndGroups(split.teams, split.scoreGroups, readRegistrations(row.teams), readOccurrence(row.teams), pots),
    })
    .eq("id", tripId)
    .select("id");
  return !writeError && !!data && data.length > 0;
}
