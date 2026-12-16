"use client";

import { Trip, Player, PlayerRound, Team, NassauMatch, ScoreGroup } from "@/types";
import { FOREST_CREEK_NORTH, getCourseById } from "./course-data";
import { calculateCourseHandicap, generateInviteCode, normalizeNassauMatches, normalizeScoreGroups } from "./calculations";
import { supabase, isSupabaseConfigured } from "./supabase";

const STORAGE_KEY = "friday-boyz-golf-trips";

// ---------- score-entry groups storage ----------
// Groups are kept inside the existing trips.teams jsonb column as one hidden
// marker entry, so no schema change is needed. The marker is split out on read
// and put back on every write of teams.
export const SCORE_GROUPS_MARKER = "__score_groups__";

type StoredTeamEntry = Team & { scoreGroups?: unknown };

export function splitTeamsAndGroups(raw: unknown): { teams: Team[]; scoreGroups: ScoreGroup[] } {
  const list: StoredTeamEntry[] = Array.isArray(raw) ? raw : [];
  const marker = list.find((t) => t && t.id === SCORE_GROUPS_MARKER);
  const teams = list.filter((t) => t && t.id !== SCORE_GROUPS_MARKER);
  return { teams, scoreGroups: normalizeScoreGroups(marker?.scoreGroups) };
}

export function joinTeamsAndGroups(teams: Team[] = [], scoreGroups: ScoreGroup[] = []): StoredTeamEntry[] {
  const real = (teams || []).filter((t) => t && t.id !== SCORE_GROUPS_MARKER);
  if (!scoreGroups || scoreGroups.length === 0) return real;
  return [...real, { id: SCORE_GROUPS_MARKER, name: SCORE_GROUPS_MARKER, playerIds: [], scoreGroups }];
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
    players,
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
    return parsed.map((t: Trip) => {
      const split = splitTeamsAndGroups(t.teams || []);
      return {
        ...t,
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
    teams: joinTeamsAndGroups(t.teams || [], t.scoreGroups || []),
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
  placePcts?: number[];
  selectedGames?: ("stableford" | "skins" | "nassau")[];
  nassauFront?: number;
  nassauBack?: number;
  nassauOverall?: number;
  nassauPress?: "none" | "two_down" | "pissed";
  junkAllowed?: boolean;
  junkAmount?: number;
}): Promise<Trip> {
  const inviteCode = generateInviteCode();
  const courseId = data.courseId || FOREST_CREEK_NORTH.id;
  const selectedGames = (data.selectedGames && data.selectedGames.length > 0
    ? data.selectedGames
    : ["stableford", "skins"]) as ("stableford" | "skins" | "nassau")[];

  if (!isSupabaseConfigured) {
    const trip: Trip = {
      id: crypto.randomUUID(),
      name: data.name,
      startDate: data.startDate,
      endDate: data.endDate,
      courseId,
      selectedTeeId: data.selectedTeeId,
      buyIn: data.buyIn,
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

  const { data: row, error } = await supabase
    .from("trips")
    .insert({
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
    })
    .select()
    .single();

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
  const groups = splitTeamsAndGroups(row?.teams).scoreGroups;
  await supabase.from("trips").update({ teams: joinTeamsAndGroups(teams, groups) }).eq("id", tripId);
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
    .update({ teams: joinTeamsAndGroups(teams, scoreGroups) })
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
    if (pruned.changed || groupsChanged) {
      const { error: tripError } = await supabase
        .from("trips")
        .update({
          teams: joinTeamsAndGroups(pruned.changed ? pruned.teams : splitTeamsAndGroups(row.teams).teams, nextGroups),
          nassau_matches: pruned.matches,
        })
        .eq("id", tripId);
      if (tripError) console.error("removePlayerFromTrip teams", tripError);
    }
  }
  return true;
}
