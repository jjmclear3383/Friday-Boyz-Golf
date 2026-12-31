"use client";

import { useEffect, useRef, useState } from "react";
import RegistrationForm from "./registration-form";
import { InstallHint } from "./pwa";
import branding from "@/lib/branding.json";
import InviteSignup, { type InviteView } from "./invite-signup";
import { inviteCodeFromSearch, parseInviteCode, resolveInvite } from "@/lib/invite-signup";
import { joinGameWithCode } from "@/lib/join-code";
import BuddyPicker from "./buddy-picker";
import WeeklyGames from "./weekly-games";
import { PotInputs, GamePotSettings, moneyFieldsForGames } from "./pot-inputs";
import { calculateGamePots, formatMoney, type PotDraft } from "@/lib/pots";
import { Trip, Screen, ScoreGroup } from "@/types";
import { FOREST_CREEK_NORTH, COURSES, getCourseById, getDefaultTeeId } from "@/lib/course-data";
import {
  loadTrips,
  createTrip,
  getTrip,
  getTripByInviteCode,
  addPlayerToTrip,
  updatePlayerDetails,
  removePlayerFromTrip,
  updatePlayerScore,
  updatePlayerJunk,
  updatePlayerTee,
  changeDefaultTee,
  saveTeams,
  saveNassauMatches,
  saveScoreGroups,
  clearAllTrips,
  attachSavedProfile,
} from "@/lib/store";
import { findProfilePlayer, loadSavedProfile, normalizePlayerName, type DeviceProfile } from "@/lib/registration";
import {
  listRegisteredPlayers,
  listRecurringGames,
  rememberPlayerHandicap,
  syncDeviceProfileToDirectory,
  type RegisteredPlayer,
  type RecurringGame,
} from "@/lib/directory";
import { ensureRecurringGames } from "@/lib/recurring";
import { attachPlayerRegistration } from "@/lib/store";
import { isGameCompleted } from "@/lib/game-status";
import { isSupabaseConfigured } from "@/lib/supabase";
import { netScore } from "@/lib/handicaps";
import {
  calculatePlayerStableford,
  calculateSkins,
  calculateStablefordPayouts,
  pointsRelativeToPar,
  calculateNassauMatch,
  strokesOnHole,
  formatHandicap,
  parseHandicap,
  nassauSideName,
  nassauMatchStrokes,
  randomizeScoreGroups,
  emptyScoreGroups,
  normalizeScoreGroups,
} from "@/lib/calculations";
import { Team, NassauMatch } from "@/types";
import type { NassauMatchResult, NassauSegmentResult } from "@/lib/calculations";

// localStorage key for the "Who are you?" choice on this device, per trip.
const ME_STORAGE_KEY = "friday-boyz-golf-me";

// Today as YYYY-MM-DD in the browser's local timezone (not UTC).
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function StrokeMarker({ strokes, compact = false }: { strokes: number; compact?: boolean }) {
  if (strokes === 0) return null;
  const given = strokes < 0;
  const count = Math.abs(strokes);
  const label = given
    ? "Gives " + count + (count === 1 ? " stroke" : " strokes") + ": adds " + count + " to net score"
    : "Receives " + count + (count === 1 ? " stroke" : " strokes");
  return (
    <span
      title={label}
      aria-label={label}
      className={
        (given ? "text-red-600 font-semibold" : "text-green-700") +
        (compact ? " block text-[9px] leading-tight whitespace-nowrap" : " ml-1" + (given ? " text-xs" : ""))
      }
    >
      {given ? (compact ? "+" + count : "(gives " + count + ")") : "*".repeat(count)}
    </span>
  );
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [inviteView, setInviteView] = useState<InviteView | null>(null);
  const [inviteError, setInviteError] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [currentTripId, setCurrentTripId] = useState<string | null>(null);
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [scoreMode, setScoreMode] = useState<"own" | "group">("group");
  const [currentHole, setCurrentHole] = useState(1);

  // Form states
  const [tripName, setTripName] = useState("");
  // Start empty so server and client render the same; filled with today after mount.
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("forest-creek-north");
  const [selectedTee, setSelectedTee] = useState("long");

  const [placePcts, setPlacePcts] = useState<number[]>([50, 30, 20]);
  // No games are pre-selected; the user picks the ones they want.
  const [selectedGames, setSelectedGames] = useState<("stableford" | "skins" | "nassau")[]>([]);
  const [potOverrides, setPotOverrides] = useState<Partial<PotDraft>>({});
  const bothMoneyGames = selectedGames.includes("stableford") && selectedGames.includes("skins");
  const potDraft: PotDraft = {
    stableford: potOverrides.stableford ?? (bothMoneyGames ? "80" : "100"),
    skins: potOverrides.skins ?? (bothMoneyGames || !selectedGames.includes("skins") ? "20" : "100"),
  };
  const changePotDraft = (next: PotDraft) => {
    const changed: Partial<PotDraft> = {};
    if (next.stableford !== potDraft.stableford) changed.stableford = next.stableford;
    if (next.skins !== potDraft.skins) changed.skins = next.skins;
    setPotOverrides((prev) => ({ ...prev, ...changed }));
  };

  const [joinName, setJoinName] = useState("");
  const [joinIndex, setJoinIndex] = useState("");
  const [joinTee, setJoinTee] = useState("long");
  const [joinTransport, setJoinTransport] = useState<"walking" | "riding">("riding");
  const [joinInviteCode, setJoinInviteCode] = useState("");
  const [joinMessage, setJoinMessage] = useState("");

  // Edit player state
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPlayerName, setEditPlayerName] = useState("");
  const [editPlayerIndex, setEditPlayerIndex] = useState("");
  const [editPlayerTee, setEditPlayerTee] = useState("");
  const [editPlayerTransport, setEditPlayerTransport] = useState<"walking" | "riding">("riding");

  // Nassau state
  const [newTeamName, setNewTeamName] = useState("");
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [matchTeamA, setMatchTeamA] = useState("");
  const [matchTeamB, setMatchTeamB] = useState("");
  const [frontAmt, setFrontAmt] = useState(5);
  const [backAmt, setBackAmt] = useState(5);
  const [overallAmt, setOverallAmt] = useState(5);
  const [nassauPress, setNassauPress] = useState<"none" | "two_down" | "pissed">("none");
  const [junkAllowed, setJunkAllowed] = useState(false);
  const [junkAmount, setJunkAmount] = useState(1);
  const [manualPressHole, setManualPressHole] = useState<number | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editTeamName, setEditTeamName] = useState("");
  const [editTeamPlayers, setEditTeamPlayers] = useState<string[]>([]);
  const [openScorecards, setOpenScorecards] = useState<Record<string, boolean>>({});
  // Score entry screen: Nassau scorecards start collapsed so score inputs stay near the top.
  const [entryScorecardsOpen, setEntryScorecardsOpen] = useState<Record<string, boolean>>({});

  // Score-entry group selected on the score entry screen ("all" shows everyone)
  // "Who are you?" per trip, remembered on this device (tripId -> playerId)
  const [meByTrip, setMeByTrip] = useState<Record<string, string>>({});
  const [switchingMe, setSwitchingMe] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [deviceProfile, setDeviceProfile] = useState<DeviceProfile | null>(null);
  const [showPastGames, setShowPastGames] = useState(false);
  const [homeToday, setHomeToday] = useState("");

  // Nassau match builder state (shared by game setup and the Nassau screen)
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [mType, setMType] = useState<"1v1" | "2v2">("2v2");
  const [mFormat, setMFormat] = useState<"best_ball" | "aggregate">("best_ball");
  // Default: off the low man. Checked "Use full handicaps" switches to full.
  const [mHcp, setMHcp] = useState<"full" | "off_low">("off_low");
  const [mSideA, setMSideA] = useState<string[]>([]);
  const [mSideB, setMSideB] = useState<string[]>([]);

  const [directory, setDirectory] = useState<RegisteredPlayer[]>([]);
  const [weeklyGames, setWeeklyGames] = useState<RecurringGame[]>([]);
  const [pendingBuddy, setPendingBuddy] = useState<RegisteredPlayer | null>(null);

  const refreshDirectory = async () => {
    setDirectory(await listRegisteredPlayers());
    setWeeklyGames(await listRecurringGames());
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await syncDeviceProfileToDirectory();
      await ensureRecurringGames();
      if (cancelled) return;
      setDeviceProfile(loadSavedProfile());
      await refreshDirectory();
      const list = await loadTrips();
      if (!cancelled) setTrips(list);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setDeviceProfile(loadSavedProfile());
    setHomeToday(localToday());
    try {
      const raw = localStorage.getItem(ME_STORAGE_KEY);
      if (raw) setMeByTrip(JSON.parse(raw) || {});
    } catch {
      // ignore unreadable storage
    }
  }, []);

  // Default the date fields to today (local time) on the client.
  useEffect(() => {
    const today = localToday();
    setStartDate((prev) => prev || today);
    setEndDate((prev) => prev || today);
  }, []);

  const refreshTrips = async () => {
    const list = await loadTrips();
    setTrips(list);
  };

  useEffect(() => {
    if (screen !== "home") return;
    const update = () => setHomeToday(localToday());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [screen]);

  useEffect(() => {
    let previousDay = localToday();
    let busy = false;
    const check = async (refreshVisible: boolean) => {
      if (busy) return;
      const day = localToday();
      if (day === previousDay && !refreshVisible) return;
      busy = true;
      try {
        await ensureRecurringGames();
        previousDay = day;
        setHomeToday(day);
        await refreshDirectory();
        setTrips(await loadTrips());
      } catch (e) {
        console.error("weekly rollover", e);
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(() => void check(false), 30_000);
    const visible = () => {
      if (document.visibilityState === "visible") void check(true);
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  const [currentTrip, setCurrentTrip] = useState<Trip | null>(null);

  useEffect(() => {
    if (!currentTripId) {
      setCurrentTrip(null);
      return;
    }
    getTrip(currentTripId).then((t) => setCurrentTrip(t || null));
  }, [currentTripId, trips]);

  const readIdentity = (tripId: string): string | undefined => {
    try {
      const raw = JSON.parse(localStorage.getItem(ME_STORAGE_KEY) || "{}");
      return raw && typeof raw[tripId] === "string" ? raw[tripId] : undefined;
    } catch {
      return undefined;
    }
  };

  const selectIdentity = (tripId: string, playerId: string | null) => {
    let current: Record<string, string> = meByTrip;
    try {
      current = JSON.parse(localStorage.getItem(ME_STORAGE_KEY) || "{}") || {};
    } catch {
      // Use in-memory identity if storage is unavailable.
    }
    const next = { ...current };
    if (playerId) next[tripId] = playerId;
    else delete next[tripId];
    try {
      localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
    setMeByTrip(next);
  };

  const syncDeviceProfile = async (
    tripId: string,
    options: { playerId?: string; setIdentity?: boolean } = {}
  ) => {
    if (!loadSavedProfile()) return;
    const previousIdentity = readIdentity(tripId) || meByTrip[tripId];
    const result = await attachSavedProfile(tripId, { playerId: options.playerId, previousIdentity });
    if (result.error) console.error(result.error);
    if (result.playerId && options.setIdentity !== false) {
      const latestIdentity = readIdentity(tripId) || previousIdentity;
      if (options.setIdentity || !latestIdentity) selectIdentity(tripId, result.playerId);
    }
    if (result.changed) {
      const updated = await getTrip(tripId);
      if (updated) {
        setCurrentTrip((prev) => (prev && prev.id === tripId ? updated : prev));
        setTrips((prev) => prev.map((t) => (t.id === tripId ? updated : t)));
      }
    }
  };

  const handleCreateTrip = async () => {
    if (!tripName.trim()) return alert("Please enter a game name");
    if (selectedGames.length === 0) return alert("Select at least one game");

    const hasStableford = selectedGames.includes("stableford");
    const hasSkins = selectedGames.includes("skins");

    const money = moneyFieldsForGames(potDraft, selectedGames);
    if (!money.fields) return alert(money.error || "Enter valid buy-in amounts.");

    if (hasStableford) {
      const totalPlace = placePcts.reduce((a, b) => a + (Number(b) || 0), 0);
      if (totalPlace !== 100) {
        return alert("Place percentages must add up to 100");
      }
    }

    const trip = await createTrip({
      name: tripName.trim(),
      startDate: startDate || localToday(),
      endDate: endDate || startDate || localToday(),
      courseId: selectedCourseId,
      selectedTeeId: selectedTee,
      ...money.fields,
      placePcts: placePcts.map((p) => Number(p) || 0),
      selectedGames,
      nassauFront: selectedGames.includes("nassau") ? Number(frontAmt) || 0 : 0,
      nassauBack: selectedGames.includes("nassau") ? Number(backAmt) || 0 : 0,
      nassauOverall: selectedGames.includes("nassau") ? Number(overallAmt) || 0 : 0,
      nassauPress: selectedGames.includes("nassau") ? nassauPress : "none",
      junkAllowed: selectedGames.includes("nassau") ? junkAllowed : false,
      junkAmount: selectedGames.includes("nassau") && junkAllowed ? Number(junkAmount) || 0 : 0,
    });
    await refreshTrips();
    setCurrentTripId(trip.id);
    setScreen("join-trip");
    setTripName("");
    setStartDate(localToday());
    setEndDate(localToday());
    setSelectedGames([]);
    setPotOverrides({});
  };

  const handleJoinAsPlayer = async () => {
    if (!currentTripId || !joinName.trim()) return;
    const idx = parseHandicap(joinIndex);
    if (!Number.isFinite(idx)) return alert("Enter a valid Handicap Index, for example 12.4 or +2");

    // Fall back to the trip's default tee when the selected tee isn't on this course
    // (e.g. the "long" default on a Pinehurst trip).
    const joinCourse = getCourseById(currentTrip?.courseId || "") || FOREST_CREEK_NORTH;
    const joinTeeId = joinCourse.tees.some((t) => t.id === joinTee)
      ? joinTee
      : currentTrip?.selectedTeeId || joinCourse.tees[0].id;
    const saved = loadSavedProfile();
    const existingSelf = saved && normalizePlayerName(saved.fullName) === normalizePlayerName(joinName)
      ? currentTrip?.players.filter((pl) => normalizePlayerName(pl.name) === normalizePlayerName(saved.fullName))
      : undefined;
    // Joining with the registered name reuses the existing player and keeps their scores.
    const player = existingSelf?.length === 1 && currentTrip?.id === currentTripId
      ? existingSelf[0]
      : await addPlayerToTrip(currentTripId, joinName.trim(), idx, joinTeeId, joinTransport);
    if (player) {
      setCurrentPlayerId(player.id);
      if (saved && normalizePlayerName(saved.fullName) === normalizePlayerName(player.name)) {
        await syncDeviceProfile(currentTripId, { playerId: player.id, setIdentity: true });
      }
      const buddy = pendingBuddy && normalizePlayerName(pendingBuddy.fullName) === normalizePlayerName(player.name)
        ? pendingBuddy
        : null;
      if (buddy) {
        await attachPlayerRegistration(currentTripId, player.id, buddy.ghin, buddy.email);
        setPendingBuddy(null);
      }
      await rememberPlayerHandicap(player.name, buddy?.ghin || (saved && normalizePlayerName(saved.fullName) === normalizePlayerName(player.name) ? saved.ghin : undefined), idx, joinTransport);
      void refreshDirectory();
      setJoinName("");
      setJoinIndex("");
      setJoinTee("long");
      setJoinTransport("riding");
      await refreshTrips();
      // stay on the screen so more players can be added
    }
  };

  const startEditPlayer = (p: { id: string; name: string; handicapIndex: number; teeId: string; transport: "walking" | "riding" }) => {
    const course = getCourseById(currentTrip?.courseId || "") || FOREST_CREEK_NORTH;
    const teeId = course.tees.some((t) => t.id === p.teeId)
      ? p.teeId
      : currentTrip?.selectedTeeId && course.tees.some((t) => t.id === currentTrip.selectedTeeId)
        ? currentTrip.selectedTeeId
        : course.tees[0].id;
    setEditingPlayerId(p.id);
    setEditPlayerName(p.name);
    setEditPlayerIndex(formatHandicap(p.handicapIndex));
    setEditPlayerTee(teeId);
    setEditPlayerTransport(p.transport === "walking" ? "walking" : "riding");
  };

  const cancelEditPlayer = () => setEditingPlayerId(null);

  const handleSavePlayerEdit = async () => {
    if (!currentTripId || !editingPlayerId) return;
    if (!editPlayerName.trim()) return alert("Please enter a name");
    const idx = parseHandicap(editPlayerIndex);
    if (!Number.isFinite(idx)) return alert("Enter a valid Handicap Index, for example 12.4 or +2");
    const ok = await updatePlayerDetails(currentTripId, editingPlayerId, {
      name: editPlayerName.trim(),
      handicapIndex: idx,
      teeId: editPlayerTee,
      transport: editPlayerTransport,
    });
    if (!ok) return alert("Could not save the player. Please try again.");
    const edited = currentTrip?.players.find((pl) => pl.id === editingPlayerId);
    if (edited) await rememberPlayerHandicap(editPlayerName.trim() || edited.name, edited.ghin, idx, editPlayerTransport);
    setEditingPlayerId(null);
    await refreshTrips();
    void syncDeviceProfile(currentTripId);
  };

  const handleRemovePlayer = async (p: { id: string; name: string }) => {
    if (!currentTripId) return;
    const ok = confirm(
      "Remove " + p.name + " from this game?\n\nTheir scores will be deleted too, and any Nassau matches they are in will be removed."
    );
    if (!ok) return;
    const removed = await removePlayerFromTrip(currentTripId, p.id);
    if (!removed) return alert("Could not remove the player. Please try again.");
    if (editingPlayerId === p.id) setEditingPlayerId(null);
    if (currentPlayerId === p.id) setCurrentPlayerId(null);
    setSelectedPlayers((prev) => prev.filter((id) => id !== p.id));
    await refreshTrips();
  };

  // Inline edit form shown in place of a player row.
  const renderPlayerEditForm = () => {
    const course = getCourseById(currentTrip?.courseId || "") || FOREST_CREEK_NORTH;
    return (
      <div className="px-4 py-3 space-y-3 bg-green-50/50">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Name</label>
          <input
            type="text"
            value={editPlayerName}
            onChange={(e) => setEditPlayerName(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Handicap Index</label>
          <input
            type="text"
            inputMode="text"
            autoComplete="off"
            aria-label="Handicap Index"
            placeholder="12.4 or +2"
            value={editPlayerIndex}
            onChange={(e) => setEditPlayerIndex(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white"
          />
          <p className="mt-1 text-xs text-slate-500">For a plus handicap, enter +2 or +2.4.</p>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Tee</label>
          <select
            value={editPlayerTee}
            onChange={(e) => setEditPlayerTee(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white"
          >
            {course.tees.map((t) => (
              <option key={t.id} value={t.id}>{t.name} ({t.yards} yds)</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Walking or Riding?</label>
          <div className="grid grid-cols-2 gap-3">
            <label className={`flex items-center justify-center gap-2 border rounded-lg px-3 py-2 cursor-pointer bg-white ${editPlayerTransport === "walking" ? "border-green-600 bg-green-50" : "border-slate-200"}`}>
              <input type="radio" checked={editPlayerTransport === "walking"} onChange={() => setEditPlayerTransport("walking")} className="accent-green-700" />
              Walking
            </label>
            <label className={`flex items-center justify-center gap-2 border rounded-lg px-3 py-2 cursor-pointer bg-white ${editPlayerTransport === "riding" ? "border-green-600 bg-green-50" : "border-slate-200"}`}>
              <input type="radio" checked={editPlayerTransport === "riding"} onChange={() => setEditPlayerTransport("riding")} className="accent-green-700" />
              Riding
            </label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={cancelEditPlayer}
            className="w-full border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg bg-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSavePlayerEdit}
            className="w-full bg-green-700 text-white font-medium py-2.5 rounded-lg"
          >
            Save
          </button>
        </div>
      </div>
    );
  };

  // ---------- Nassau matches: builder + cards ----------
  const resetMatchForm = () => {
    setEditingMatchId(null);
    setMType("2v2");
    setMFormat("best_ball");
    setMHcp("off_low");
    setMSideA([]);
    setMSideB([]);
  };

  const startNewMatch = () => {
    resetMatchForm();
    setEditingMatchId("new");
    if (currentTrip) {
      setFrontAmt(currentTrip.nassauFront || frontAmt);
      setBackAmt(currentTrip.nassauBack || backAmt);
      setOverallAmt(currentTrip.nassauOverall || overallAmt);
    }
  };

  const startEditMatch = (m: NassauMatch) => {
    setEditingMatchId(m.id);
    setMType(m.type === "1v1" ? "1v1" : "2v2");
    setMFormat(m.format === "aggregate" ? "aggregate" : "best_ball");
    setMHcp(m.handicapMode === "full" ? "full" : "off_low");
    setMSideA([...(m.sideA?.playerIds || [])]);
    setMSideB([...(m.sideB?.playerIds || [])]);
    setFrontAmt(m.frontAmount);
    setBackAmt(m.backAmount);
    setOverallAmt(m.overallAmount);
  };

  const matchSideSize = mType === "1v1" ? 1 : 2;

  const toggleMatchSide = (pid: string, side: "A" | "B") => {
    const cur = side === "A" ? mSideA : mSideB;
    const setCur = side === "A" ? setMSideA : setMSideB;
    const setOther = side === "A" ? setMSideB : setMSideA;
    if (cur.includes(pid)) {
      setCur(cur.filter((x) => x !== pid));
      return;
    }
    let next = [...cur, pid];
    // Side is full: the newest pick replaces the oldest.
    if (next.length > matchSideSize) next = next.slice(next.length - matchSideSize);
    setCur(next);
    setOther((prev) => prev.filter((x) => x !== pid));
  };

  const playerNamesOf = (ids: string[]) =>
    ids
      .map((id) => currentTrip?.players.find((p) => p.id === id)?.name)
      .filter(Boolean)
      .join(" & ");

  const saveMatch = async () => {
    if (!currentTrip || !editingMatchId) return;
    if (mSideA.length !== matchSideSize || mSideB.length !== matchSideSize) {
      return alert(mType === "1v1" ? "Pick 1 player for each side" : "Pick 2 players for each side");
    }
    const existing = currentTrip.nassauMatches || [];
    const prev = existing.find((m) => m.id === editingMatchId);
    const sameIds = (a: string[] = [], b: string[] = []) =>
      a.length === b.length && a.every((x) => b.includes(x));
    const keepName = (side: NassauMatch["sideA"], ids: string[]) =>
      side?.name && sameIds(side.playerIds, ids) ? { name: side.name, playerIds: ids } : { playerIds: ids };
    const match: NassauMatch = {
      id: prev?.id || crypto.randomUUID(),
      type: mType,
      format: mType === "2v2" ? mFormat : "best_ball",
      handicapMode: mHcp,
      sideA: keepName(prev?.sideA, mSideA),
      sideB: keepName(prev?.sideB, mSideB),
      frontAmount: Number(frontAmt) || 0,
      backAmount: Number(backAmt) || 0,
      overallAmount: Number(overallAmt) || 0,
      presses: prev?.presses || [],
    };
    if (prev?.teamAId) match.teamAId = prev.teamAId;
    if (prev?.teamBId) match.teamBId = prev.teamBId;
    const updated = prev ? existing.map((m) => (m.id === prev.id ? match : m)) : [...existing, match];
    await saveNassauMatches(currentTrip.id, updated);
    await refreshTrips();
    resetMatchForm();
  };

  const removeMatch = async (m: NassauMatch) => {
    if (!currentTrip) return;
    const label =
      nassauSideName(m.sideA, currentTrip.players) + " vs " + nassauSideName(m.sideB, currentTrip.players);
    if (!confirm("Remove the match " + label + "?")) return;
    const updated = (currentTrip.nassauMatches || []).filter((x) => x.id !== m.id);
    await saveNassauMatches(currentTrip.id, updated);
    await refreshTrips();
    if (editingMatchId === m.id) resetMatchForm();
  };

  const choiceClass = (on: boolean) =>
    "py-2.5 rounded-lg border font-medium text-sm " +
    (on ? "border-green-600 bg-green-50 text-green-800" : "border-slate-200 text-slate-700 bg-white");

  const renderMatchBuilder = () => {
    if (!currentTrip) return null;
    const players = currentTrip.players;
    if (editingMatchId === null) {
      return (
        <button
          type="button"
          onClick={startNewMatch}
          disabled={players.length < 2}
          className="w-full bg-slate-800 text-white font-medium py-3 rounded-lg disabled:opacity-40"
        >
          + Add Nassau Match
        </button>
      );
    }
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <h2 className="font-semibold text-slate-700">
          {editingMatchId === "new" ? "New Nassau Match" : "Edit Nassau Match"}
        </h2>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Match type</label>
          <div className="grid grid-cols-2 gap-2">
            {(["1v1", "2v2"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setMType(t);
                  if (t === "1v1") {
                    setMSideA((a) => a.slice(0, 1));
                    setMSideB((b) => b.slice(0, 1));
                  }
                }}
                className={choiceClass(mType === t)}
              >
                {t === "1v1" ? "1 vs 1" : "2 vs 2"}
              </button>
            ))}
          </div>
        </div>

        {mType === "2v2" && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Team scoring</label>
            <div className="grid grid-cols-2 gap-2">
              {(["best_ball", "aggregate"] as const).map((fm) => (
                <button key={fm} type="button" onClick={() => setMFormat(fm)} className={choiceClass(mFormat === fm)}>
                  {fm === "best_ball" ? "Best Ball" : "Aggregate"}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {mFormat === "best_ball"
                ? "The lower net score of the two partners counts on each hole."
                : "Both partners' net scores are added together on each hole."}
            </p>
          </div>
        )}

        <div className="border border-slate-200 rounded-lg px-3 py-2">
          <label className="flex items-center gap-3 py-1 cursor-pointer">
            <input
              type="checkbox"
              checked={mHcp === "full"}
              onChange={() => setMHcp(mHcp === "full" ? "off_low" : "full")}
              className="accent-green-700 w-5 h-5"
            />
            <span className="text-sm font-medium text-slate-700">Use full handicaps</span>
          </label>
          <p className="text-xs text-slate-500 mt-1">
            {mHcp === "full"
              ? "Each player gets strokes from their full course handicap, by hole handicap."
              : "Default: off the low man. The player with the lowest course handicap in this match (both sides) plays scratch, and everyone else gets the difference."}
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Pick sides ({matchSideSize} per side)
          </label>
          <div className="border border-slate-200 rounded-lg divide-y">
            {players.map((p) => {
              const inA = mSideA.includes(p.id);
              const inB = mSideB.includes(p.id);
              return (
                <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{p.name}</div>
                    <div className="text-xs text-slate-400">CH {p.courseHandicap == null ? "-" : formatHandicap(p.courseHandicap)}</div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleMatchSide(p.id, "A")}
                      className={
                        "w-12 h-10 rounded-lg border font-semibold " +
                        (inA ? "bg-green-700 border-green-700 text-white" : "border-slate-300 text-slate-600 bg-white")
                      }
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMatchSide(p.id, "B")}
                      className={
                        "w-12 h-10 rounded-lg border font-semibold " +
                        (inB ? "bg-slate-800 border-slate-800 text-white" : "border-slate-300 text-slate-600 bg-white")
                      }
                    >
                      B
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="text-xs text-slate-600 mt-2 space-y-0.5">
            <div>Side A: {playerNamesOf(mSideA) || "-"}</div>
            <div>Side B: {playerNamesOf(mSideB) || "-"}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-xs text-slate-500">Front $</label>
            <input
              type="number"
              value={frontAmt}
              onChange={(e) => setFrontAmt(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-lg px-2 py-2 text-base"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500">Back $</label>
            <input
              type="number"
              value={backAmt}
              onChange={(e) => setBackAmt(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-lg px-2 py-2 text-base"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500">Overall $</label>
            <input
              type="number"
              value={overallAmt}
              onChange={(e) => setOverallAmt(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-lg px-2 py-2 text-base"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={resetMatchForm}
            className="w-full border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg bg-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={saveMatch}
            className="w-full bg-green-700 text-white font-medium py-2.5 rounded-lg"
          >
            Save Match
          </button>
        </div>
      </div>
    );
  };

  const renderMatchCard = (
    m: NassauMatch,
    opts: { showStatus: boolean; editable: boolean; showJunk?: boolean; scorecard?: boolean }
  ) => {
    if (!currentTrip) return null;
    const players = currentTrip.players;
    const sideAIds = m.sideA?.playerIds || [];
    const sideBIds = m.sideB?.playerIds || [];
    const nameA = nassauSideName(m.sideA, players);
    const nameB = nassauSideName(m.sideB, players);
    const course = getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH;
    const result = calculateNassauMatch(
      { id: "A", name: nameA, playerIds: sideAIds },
      { id: "B", name: nameB, playerIds: sideBIds },
      players,
      currentTrip.rounds,
      course,
      m.frontAmount,
      m.backAmount,
      m.overallAmount,
      currentTrip.nassauPress || "none",
      m.presses || [],
      { format: m.format, handicapMode: m.handicapMode }
    );
    const typeLabel = m.type === "1v1" ? "1 vs 1" : "2 vs 2";
    const formatLabel = m.type === "1v1" ? "Individual" : m.format === "aggregate" ? "Aggregate" : "Best Ball";
    const hcpLabel = m.handicapMode === "full" ? "Full handicaps" : "Off the low man";
    const net = result.moneyA - result.moneyB;
    const money = (v: number) => (v > 0 ? "+$" + v : v < 0 ? "-$" + Math.abs(v) : "$0");
    const junkFor = (ids: string[]) =>
      ids.reduce((sum, pid) => {
        const round = currentTrip.rounds.find((r) => r.playerId === pid);
        return sum + (round?.scores.reduce((s, hs) => s + (hs.junk || 0), 0) || 0);
      }, 0);
    const junkAmt = currentTrip.junkAmount || 0;

    return (
      <div key={m.id} className="bg-white rounded-xl border border-slate-200 p-4 text-sm">
        <div className="flex justify-between items-start gap-2">
          <div className="min-w-0">
            <div className="font-semibold">
              {nameA} vs {nameB}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {typeLabel} · {formatLabel} · Net · {hcpLabel}
            </div>
            <div className="text-xs text-slate-500">
              Front {"$" + m.frontAmount} · Back {"$" + m.backAmount} · Overall {"$" + m.overallAmount}
            </div>
          </div>
          {opts.editable && (
            <div className="flex flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={() => startEditMatch(m)}
                className="text-sm text-green-700 font-medium border border-green-200 rounded-md px-3 py-1.5"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => removeMatch(m)}
                className="text-sm text-red-600 font-medium border border-red-200 rounded-md px-3 py-1.5"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        {opts.scorecard && (
          <button
            type="button"
            onClick={() => setOpenScorecards((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
            className="mt-3 w-full border border-green-200 text-green-700 font-medium py-2 rounded-lg text-sm bg-white"
          >
            {openScorecards[m.id] ? "Hide Scorecard" : "Show Scorecard"}
          </button>
        )}
        {opts.scorecard && openScorecards[m.id] && renderScorecard(m, result, nameA, nameB)}

        {opts.showStatus && (
          <>
            <div className="space-y-1 mt-3">
              <div className="flex justify-between gap-2">
                <span>Front 9</span>
                <span className="font-medium text-right">{result.front.status}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Back 9</span>
                <span className="font-medium text-right">{result.back.status}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Overall</span>
                <span className="font-medium text-right">{result.overall.status}</span>
              </div>
            </div>
            {result.presses.length > 0 && (
              <div className="mt-2 pt-2 border-t">
                <div className="text-xs font-semibold text-slate-500 mb-1">Presses</div>
                {result.presses.map((pr, i) => (
                  <div key={i} className="flex justify-between gap-2 text-xs">
                    <span>
                      {pr.side === "front" ? "Front" : "Back"} press (hole {pr.startHole})
                    </span>
                    <span>
                      {pr.status} · {"$" + pr.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {opts.showJunk && currentTrip.junkAllowed && (
              <div className="mt-2 pt-2 border-t">
                <div className="text-xs font-semibold text-slate-500 mb-1">Junk (cumulative)</div>
                <div className="flex justify-between text-xs">
                  <span>{nameA}</span>
                  <span>
                    {junkFor(sideAIds)} junk · {"$" + (junkFor(sideAIds) * junkAmt).toFixed(0)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span>{nameB}</span>
                  <span>
                    {junkFor(sideBIds)} junk · {"$" + (junkFor(sideBIds) * junkAmt).toFixed(0)}
                  </span>
                </div>
              </div>
            )}
            <div className="mt-3 pt-3 border-t">
              <div className="flex justify-between">
                <span>{nameA}</span>
                <span className={net > 0 ? "text-green-700 font-medium" : ""}>{money(net)}</span>
              </div>
              <div className="flex justify-between">
                <span>{nameB}</span>
                <span className={net < 0 ? "text-green-700 font-medium" : ""}>{money(-net)}</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Net for this match (front, back, overall and presses)
              </div>
            </div>
          </>
        )}
      </div>
    );
  };


  // Hole-by-hole scorecard for one Nassau match. Side scores and hole winners
  // come straight from calculateNassauMatch (result.holes), so the highlight
  // always matches the front / back / overall results.
  const renderScorecard = (
    m: NassauMatch,
    result: NassauMatchResult,
    nameA: string,
    nameB: string,
    highlightHole?: number
  ) => {
    if (!currentTrip) return null;
    const trip = currentTrip;
    const players = trip.players;
    const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;
    const sideAIds = m.sideA?.playerIds || [];
    const sideBIds = m.sideB?.playerIds || [];
    const showPlayerRows = m.type !== "1v1" || sideAIds.length > 1 || sideBIds.length > 1;

    // Individual net score, using the same strokes the match uses on that hole.
    const playerNet = (pid: string, holeNum: number): number | null => {
      const round = trip.rounds.find((r) => r.playerId === pid);
      const hs = round?.scores.find((s) => s.hole === holeNum);
      if (!hs || hs.score === null) return null;
      const hole = course.holes.find((h) => h.number === holeNum);
      if (!hole) return null;
      return netScore(hs.score, nassauMatchStrokes(m, pid, players, hole.strokeIndex));
    };
    const sumSide = (key: "teamANet" | "teamBNet", from: number, to: number) => {
      let total = 0;
      let any = false;
      for (let h = from; h <= to; h++) {
        const v = result.holes[h - 1]?.[key];
        if (v !== null && v !== undefined) {
          total += v;
          any = true;
        }
      }
      return any ? String(total) : "";
    };
    const cell = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
    const scorecardMarker = (pid: string | undefined, holeNum: number) => {
      const h = course.holes.find((x) => x.number === holeNum);
      if (!pid || !h) return null;
      return <StrokeMarker strokes={nassauMatchStrokes(m, pid, players, h.strokeIndex)} compact />;
    };
    const winClass = "bg-green-100 text-green-800 font-bold rounded";
    const junkOn = !!trip.junkAllowed;
    const junkAmt = trip.junkAmount || 0;
    // Junk recorded by a player on a hole. Stored as a count; 0 or missing means none.
    const junkHole = (pid: string, h: number): number => {
      const round = trip.rounds.find((r) => r.playerId === pid);
      return round?.scores.find((x) => x.hole === h)?.junk || 0;
    };
    // Same sum the Results screen uses for "Junk (cumulative)".
    const junkSum = (pid: string, from: number, to: number) => {
      let t = 0;
      for (let h = from; h <= to; h++) t += junkHole(pid, h);
      return t;
    };
    const junkIds = [...sideAIds, ...sideBIds.filter((id) => !sideAIds.includes(id))];
    const nameCol = "sticky left-0 bg-white text-left pr-2 pl-1 py-1 font-medium whitespace-nowrap max-w-[7.5rem] truncate";
    const junkNameCol = nameCol.replace("bg-white", "bg-amber-50");

    const nine = (from: number, to: number, totalLabel: string, seg: NassauSegmentResult) => {
      const holes = Array.from({ length: to - from + 1 }, (_, i) => from + i);
      return (
        <div key={from} className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className={nameCol + " bg-slate-50"}>Hole</th>
                {holes.map((h) => (
                  <th key={h} className={"px-1 py-1 font-medium text-center min-w-[1.75rem]" + (h === highlightHole ? " bg-amber-100 text-amber-900 rounded" : "")}>{h}</th>
                ))}
                <th className="px-1 py-1 font-semibold text-center min-w-[2rem]">{totalLabel}</th>
                {junkOn && from === 10 && (
                  <th className="px-1 py-1 font-semibold text-center min-w-[2rem]">TOT</th>
                )}
              </tr>
              <tr className="text-slate-400">
                <td className={nameCol}>Par</td>
                {holes.map((h) => (
                  <td key={h} className={"px-1 py-0.5 text-center" + (h === highlightHole ? " bg-amber-50" : "")}>
                    {course.holes.find((x) => x.number === h)?.par ?? ""}
                  </td>
                ))}
                <td className="px-1 py-0.5 text-center">
                  {holes.reduce((s, h) => s + (course.holes.find((x) => x.number === h)?.par ?? 0), 0)}
                </td>
                {junkOn && from === 10 && <td></td>}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-100">
                <td className={nameCol + " text-slate-800"}>{nameA}</td>
                {holes.map((h) => {
                  const r = result.holes[h - 1];
                  return (
                    <td key={h} className={"px-0.5 py-1 text-center" + (h === highlightHole ? " bg-amber-50" : "")}>
                      <span className={"inline-block min-w-[1.5rem] px-0.5 py-0.5 " + (r?.winner === "A" ? winClass : "")}>
                        {cell(r?.teamANet)}
                      </span>
                      {!showPlayerRows && scorecardMarker(sideAIds[0], h)}
                    </td>
                  );
                })}
                <td className="px-1 py-1 text-center font-semibold">{sumSide("teamANet", from, to)}</td>
                {junkOn && from === 10 && <td></td>}
              </tr>
              {showPlayerRows &&
                sideAIds.map((pid) => (
                  <tr key={"a-" + pid} className="text-[10px] text-slate-400">
                    <td className={nameCol + " pl-3 font-normal"}>
                      {players.find((p) => p.id === pid)?.name ?? ""}
                    </td>
                    {holes.map((h) => (
                      <td key={h} className={"px-0.5 py-0.5 text-center" + (h === highlightHole ? " bg-amber-50" : "")}>
                        {cell(playerNet(pid, h))}
                        {scorecardMarker(pid, h)}
                      </td>
                    ))}
                    <td></td>
                    {junkOn && from === 10 && <td></td>}
                  </tr>
                ))}
              <tr className="border-t border-slate-100">
                <td className={nameCol + " text-slate-800"}>{nameB}</td>
                {holes.map((h) => {
                  const r = result.holes[h - 1];
                  return (
                    <td key={h} className={"px-0.5 py-1 text-center" + (h === highlightHole ? " bg-amber-50" : "")}>
                      <span className={"inline-block min-w-[1.5rem] px-0.5 py-0.5 " + (r?.winner === "B" ? winClass : "")}>
                        {cell(r?.teamBNet)}
                      </span>
                      {!showPlayerRows && scorecardMarker(sideBIds[0], h)}
                    </td>
                  );
                })}
                <td className="px-1 py-1 text-center font-semibold">{sumSide("teamBNet", from, to)}</td>
                {junkOn && from === 10 && <td></td>}
              </tr>
              {showPlayerRows &&
                sideBIds.map((pid) => (
                  <tr key={"b-" + pid} className="text-[10px] text-slate-400">
                    <td className={nameCol + " pl-3 font-normal"}>
                      {players.find((p) => p.id === pid)?.name ?? ""}
                    </td>
                    {holes.map((h) => (
                      <td key={h} className={"px-0.5 py-0.5 text-center" + (h === highlightHole ? " bg-amber-50" : "")}>
                        {cell(playerNet(pid, h))}
                        {scorecardMarker(pid, h)}
                      </td>
                    ))}
                    <td></td>
                    {junkOn && from === 10 && <td></td>}
                  </tr>
                ))}
              {junkOn && junkIds.length > 0 && (
                <>
                  <tr className="border-t-2 border-slate-200 bg-amber-50 text-[10px]">
                    <td className={junkNameCol + " font-semibold text-amber-800 uppercase tracking-wide"}>Junk</td>
                    {holes.map((h) => (
                      <td key={h} className={"px-0.5 py-0.5" + (h === highlightHole ? " bg-amber-50" : "")}></td>
                    ))}
                    <td></td>
                    {from === 10 && <td></td>}
                  </tr>
                  {junkIds.map((pid) => {
                    const out = junkSum(pid, 1, 9);
                    const inn = junkSum(pid, 10, 18);
                    const sub = from === 1 ? out : inn;
                    return (
                      <tr key={"j-" + pid} className="bg-amber-50 text-[11px] text-slate-600">
                        <td className={junkNameCol + " pl-3 font-normal"}>
                          {players.find((p) => p.id === pid)?.name ?? ""}
                        </td>
                        {holes.map((h) => {
                          const j = junkHole(pid, h);
                          return (
                            <td key={h} className={"px-0.5 py-0.5 text-center" + (h === highlightHole ? " bg-amber-50" : "")}>
                              {j > 0 ? j : ""}
                            </td>
                          );
                        })}
                        <td className="px-1 py-0.5 text-center font-medium">{sub > 0 ? sub : ""}</td>
                        {from === 10 && (
                          <td className="px-1 py-0.5 text-center font-semibold">{out + inn > 0 ? out + inn : ""}</td>
                        )}
                      </tr>
                    );
                  })}
                </>
              )}
              <tr className="border-t border-slate-100 bg-slate-50">
                <td className={nameCol + " bg-slate-50 text-slate-500"}>Status</td>
                <td colSpan={holes.length} className="px-1 py-1 text-center text-slate-600">
                  {seg.status}
                </td>
                <td></td>
                {junkOn && from === 10 && <td></td>}
              </tr>
            </tbody>
          </table>
        </div>
      );
    };

    return (
      <div className="mt-3 pt-3 border-t space-y-2">
        <div className="text-xs text-slate-500">Net scores. The winning score on each hole is highlighted; halved holes are not.{" "}
        <span className="text-green-700">*</span> = receives a stroke.{" "}
        <span className="text-red-600 font-semibold">+1</span> = plus handicap gives a stroke (adds 1 to the net score).</div>
        {nine(1, 9, "OUT", result.front)}
        {nine(10, 18, "IN", result.back)}
        {junkOn && (
          <div className="text-xs text-slate-500">
            Junk is the count entered on each hole.{" "}
            {junkIds
              .map((pid) => {
                const t = junkSum(pid, 1, 18);
                return (players.find((p) => p.id === pid)?.name ?? "") + " " + t + " ($" + (t * junkAmt).toFixed(0) + ")";
              })
              .join(" · ")}
          </div>
        )}
      </div>
    );
  };

  // Compact Nassau scorecards for the score entry screen, shown above the
  // Press section. Each match shows its current status even when collapsed,
  // and expands to the same scorecard used on the Nassau tab.
  const renderEntryScorecards = (groupPlayerIds: string[] | null) => {
    if (!currentTrip) return null;
    const trip = currentTrip;
    if (!(trip.selectedGames || []).includes("nassau")) return null;
    const all = trip.nassauMatches || [];
    if (all.length === 0) return null;
    const players = trip.players;
    const matches =
      groupPlayerIds && groupPlayerIds.length > 0
        ? all.filter((m) =>
            [...(m.sideA?.playerIds || []), ...(m.sideB?.playerIds || [])].some((id) =>
              groupPlayerIds.includes(id)
            )
          )
        : all;
    if (matches.length === 0) return null;
    const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;

    return (
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
          Nassau
        </div>
        {matches.map((m) => {
          const sideAIds = m.sideA?.playerIds || [];
          const sideBIds = m.sideB?.playerIds || [];
          const nameA = nassauSideName(m.sideA, players);
          const nameB = nassauSideName(m.sideB, players);
          const result = calculateNassauMatch(
            { id: "A", name: nameA, playerIds: sideAIds },
            { id: "B", name: nameB, playerIds: sideBIds },
            players,
            trip.rounds,
            course,
            m.frontAmount,
            m.backAmount,
            m.overallAmount,
            trip.nassauPress || "none",
            m.presses || [],
            { format: m.format, handicapMode: m.handicapMode }
          );
          const open = !!entryScorecardsOpen[m.id];
          return (
            <div key={m.id} className="px-3 py-2">
              <button
                type="button"
                onClick={() => setEntryScorecardsOpen((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                aria-expanded={open}
                className="w-full text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800 truncate">
                    {nameA} vs {nameB}
                  </span>
                  <span className="text-xs text-green-700 font-medium shrink-0">
                    {open ? "Hide Scorecard" : "Show Scorecard"}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Front: {result.front.status} · Back: {result.back.status} · Overall: {result.overall.status}
                </div>
                {trip.junkAllowed && (
                  <div className="text-[11px] text-amber-800 mt-0.5 truncate">
                    Junk:{" "}
                    {[...sideAIds, ...sideBIds.filter((id) => !sideAIds.includes(id))]
                      .map((pid) => {
                        const round = trip.rounds.find((r) => r.playerId === pid);
                        const t = round?.scores.reduce((sum, hs) => sum + (hs.junk || 0), 0) || 0;
                        return (players.find((p) => p.id === pid)?.name ?? "") + " " + t;
                      })
                      .join(" · ")}
                  </div>
                )}
              </button>
              {open && renderScorecard(m, result, nameA, nameB, currentHole)}
            </div>
          );
        })}
      </div>
    );
  };

  // Press tracker for the score entry screen. Press results come from
  // calculateNassauMatch (result.presses), the same list the Nassau tab and
  // Results show, so the numbers always agree. The stored press does not record
  // which side pressed, so the tracker names the match, the nine and the hole.
  const renderPressTracker = (groupPlayerIds: string[] | null) => {
    if (!currentTrip) return null;
    const trip = currentTrip;
    if (!(trip.selectedGames || []).includes("nassau")) return null;
    const mode = trip.nassauPress || "none";
    if (mode === "none") return null;
    const all = trip.nassauMatches || [];
    if (all.length === 0) return null;
    const players = trip.players;
    const matches =
      groupPlayerIds && groupPlayerIds.length > 0
        ? all.filter((m) =>
            [...(m.sideA?.playerIds || []), ...(m.sideB?.playerIds || [])].some((id) =>
              groupPlayerIds.includes(id)
            )
          )
        : all;
    if (matches.length === 0) return null;
    const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;

    const rows = matches.map((m) => {
      const sideAIds = m.sideA?.playerIds || [];
      const sideBIds = m.sideB?.playerIds || [];
      const nameA = nassauSideName(m.sideA, players);
      const nameB = nassauSideName(m.sideB, players);
      const result = calculateNassauMatch(
        { id: "A", name: nameA, playerIds: sideAIds },
        { id: "B", name: nameB, playerIds: sideBIds },
        players,
        trip.rounds,
        course,
        m.frontAmount,
        m.backAmount,
        m.overallAmount,
        mode,
        m.presses || [],
        { format: m.format, handicapMode: m.handicapMode }
      );
      const presses = [...result.presses].sort(
        (x, y) => x.startHole - y.startHole || (x.side === y.side ? 0 : x.side === "front" ? -1 : 1)
      );
      return { m, nameA, nameB, result, presses };
    });
    const total = rows.reduce((n, r) => n + r.presses.length, 0);

    return (
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        <div className="px-3 py-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Presses</span>
          <span className="text-[11px] text-slate-400">
            {mode === "two_down" ? "2 down auto press" : "Press when Pissed"}
          </span>
        </div>
        {total === 0 && <div className="px-3 py-2 text-xs text-slate-500">No presses yet.</div>}
        {total > 0 &&
          rows
            .filter((r) => r.presses.length > 0)
            .map(({ m, result, presses }) => (
              <div key={m.id} className="px-3 py-2 space-y-1">
                <div className="text-sm font-semibold text-slate-800 truncate">
                  {result.teamAName} vs {result.teamBName}
                </div>
                {presses.map((pr, i) => {
                  const end = pr.side === "front" ? 9 : 18;
                  let played = 0;
                  let thru = pr.startHole - 1;
                  for (let h = pr.startHole; h <= end; h++) {
                    if (result.holes[h - 1]?.winner) {
                      played++;
                      thru = h;
                    }
                  }
                  const holesInPress = end - pr.startHole + 1;
                  const finished = played === holesInPress;
                  const progress = played === 0 ? "not started" : "thru " + thru;
                  return (
                    <div key={i} className="flex items-start justify-between gap-2 text-xs">
                      <span className="text-slate-600 min-w-0">
                        Press {i + 1} (from {pr.startHole}) · {pr.side === "front" ? "Front" : "Back"} · {"$" + pr.amount}
                      </span>
                      <span className="text-right shrink-0">
                        <span className="font-medium text-slate-800">{pr.status}</span>
                        <span className="text-slate-500">
                          {" "}· {progress} · {finished ? "Finished" : "In play"}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
      </div>
    );
  };

  // ---------- Groups (foursomes) for score entry ----------
  const tripScoreGroups = (trip: Trip | null): ScoreGroup[] =>
    trip ? normalizeScoreGroups(trip.scoreGroups, trip.players.map((p) => p.id)) : [];

  const persistScoreGroups = async (groups: ScoreGroup[]) => {
    if (!currentTripId) return;
    const ok = await saveScoreGroups(currentTripId, groups);
    if (!ok) alert("Could not save the groups. Please try again.");
    await refreshTrips();
  };

  const handleRandomizeGroups = async () => {
    if (!currentTrip) return;
    const existing = tripScoreGroups(currentTrip);
    if (existing.some((g) => g.playerIds.length > 0) && !confirm("Replace the current groups with new random groups?")) {
      return;
    }
    await persistScoreGroups(randomizeScoreGroups(currentTrip.players));
  };

  const handleStartManualGroups = async () => {
    if (!currentTrip) return;
    await persistScoreGroups(emptyScoreGroups(currentTrip.players.length));
  };

  const handleClearGroups = async () => {
    if (!confirm("Clear all groups? Score entry will show every player again.")) return;
    await persistScoreGroups([]);
  };

  const handleAddGroup = async () => {
    if (!currentTrip) return;
    const groups = tripScoreGroups(currentTrip);
    const n = groups.length + 1;
    await persistScoreGroups([...groups, { id: "group-" + Date.now(), name: "Group " + n, playerIds: [] }]);
  };

  const handleRemoveGroup = async (groupId: string) => {
    if (!currentTrip) return;
    const groups = tripScoreGroups(currentTrip);
    const g = groups.find((x) => x.id === groupId);
    if (g && g.playerIds.length > 0 && !confirm("Remove " + g.name + "? Its players will be unassigned.")) return;
    await persistScoreGroups(groups.filter((x) => x.id !== groupId));
  };

  // Move a player into a group (or out of all groups when groupId is "").
  const handleAssignGroup = async (playerId: string, groupId: string) => {
    if (!currentTrip) return;
    const groups = tripScoreGroups(currentTrip).map((g) => ({
      ...g,
      playerIds: g.playerIds.filter((id) => id !== playerId),
    }));
    const target = groups.find((g) => g.id === groupId);
    if (target) {
      if (target.playerIds.length >= 4) {
        alert(target.name + " already has 4 players.");
        return;
      }
      target.playerIds = [...target.playerIds, playerId];
    }
    await persistScoreGroups(groups);
  };

  const renderGroupsSection = () => {
    if (!currentTrip || currentTrip.players.length <= 4) return null;
    const groups = tripScoreGroups(currentTrip);
    const assigned = new Set(groups.flatMap((g) => g.playerIds));
    const unassigned = currentTrip.players.filter((p) => !assigned.has(p.id));
    const nameOf = (id: string) => currentTrip.players.find((p) => p.id === id);
    const hasGroups = groups.length > 0;
    return (
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-slate-500 uppercase">Groups</h2>
          {hasGroups && (
            <button type="button" onClick={handleClearGroups} className="text-sm text-red-600 font-medium">
              Clear groups
            </button>
          )}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <p className="text-xs text-slate-500">
            Split {currentTrip.players.length} players into groups for score entry. Random groups put walkers with other walkers when possible. Groups only change how score entry is shown; they don&apos;t affect scoring.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleRandomizeGroups}
              className="bg-green-700 text-white font-medium py-2.5 rounded-lg text-sm"
            >
              {hasGroups ? "Re-randomize" : "Randomize groups"}
            </button>
            {!hasGroups ? (
              <button
                type="button"
                onClick={handleStartManualGroups}
                className="border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg text-sm bg-white"
              >
                Set up manually
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAddGroup}
                className="border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg text-sm bg-white"
              >
                + Add group
              </button>
            )}
          </div>

          {hasGroups && (
            <div className="space-y-3">
              {groups.map((g) => (
                <div key={g.id} className="border border-slate-200 rounded-lg">
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-t-lg">
                    <span className="text-sm font-semibold text-slate-700">
                      {g.name} <span className="font-normal text-slate-400">({g.playerIds.length})</span>
                    </span>
                    <button type="button" onClick={() => handleRemoveGroup(g.id)} className="text-xs text-red-500 px-2 py-1">
                      Remove
                    </button>
                  </div>
                  <div className="divide-y">
                    {g.playerIds.length === 0 && (
                      <div className="px-3 py-2 text-xs text-slate-400">No players yet</div>
                    )}
                    {g.playerIds.map((id) => {
                      const p = nameOf(id);
                      if (!p) return null;
                      return (
                        <div key={id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0 text-sm">
                            <span className="font-medium">{p.name}</span>{" "}
                            <span className="text-xs text-slate-400">{p.transport === "walking" ? "Walking" : "Riding"}</span>
                          </div>
                          <select
                            value={g.id}
                            onChange={(e) => handleAssignGroup(id, e.target.value)}
                            className="text-sm border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                            aria-label={"Move " + p.name}
                          >
                            {groups.map((x) => (
                              <option key={x.id} value={x.id}>{x.name}</option>
                            ))}
                            <option value="">No group</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {unassigned.length > 0 && (
                <div className="border border-amber-200 rounded-lg">
                  <div className="px-3 py-2 bg-amber-50 rounded-t-lg text-sm font-semibold text-amber-800">
                    Not in a group ({unassigned.length})
                  </div>
                  <div className="divide-y">
                    {unassigned.map((p) => (
                      <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0 text-sm">
                          <span className="font-medium">{p.name}</span>{" "}
                          <span className="text-xs text-slate-400">{p.transport === "walking" ? "Walking" : "Riding"}</span>
                        </div>
                        <select
                          value=""
                          onChange={(e) => handleAssignGroup(p.id, e.target.value)}
                          className="text-sm border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                          aria-label={"Assign " + p.name}
                        >
                          <option value="">No group</option>
                          {groups.map((x) => (
                            <option key={x.id} value={x.id}>{x.name}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const setMeForTrip = (tripId: string, playerId: string | null) => {
    selectIdentity(tripId, playerId);
    setSwitchingMe(false);
    if (playerId) void syncDeviceProfile(tripId, { playerId });
  };

  // Save a typed hole score. Empty clears it; otherwise only whole numbers 1-15.
  const handleScoreInput = async (playerId: string, hole: number, raw: string) => {
    if (!currentTripId) return;
    const val = raw.trim();
    if (val === "") {
      await updatePlayerScore(currentTripId, playerId, hole, null);
      await refreshTrips();
      return;
    }
    if (!/^[0-9]+$/.test(val)) return;
    const num = parseInt(val, 10);
    if (num < 1 || num > 15) return;
    await updatePlayerScore(currentTripId, playerId, hole, num);
    await refreshTrips();
  };

  const handleJoinByCode = async () => {
    setInviteError("");
    const code = parseInviteCode(joinInviteCode);
    if (!code) {
      setInviteError(joinInviteCode.trim() ? "This invite code is invalid or has expired. Check the code or ask the organizer for this week's code." : "Enter an invite code.");
      return;
    }
    await openInvite(code, false);
  };

  const inviteRequest = useRef(0);
  const openInvite = async (input: string, fromLink: boolean) => {
    const request = ++inviteRequest.current;
    if (fromLink) setInviteView({ kind: "loading" });
    try {
      const result = await resolveInvite(input);
      if (request !== inviteRequest.current) return;
      if (result.kind === "invalid" || result.kind === "expired") {
        if (fromLink) setInviteView({ kind: "error", message: result.message });
        else setInviteError(result.message);
        return;
      }
      if (result.kind === "legacy") {
        setInviteView(null);
        if (fromLink) {
          clearInviteUrl();
          document.documentElement.removeAttribute("data-invite-pending");
        }
        await joinWithCode(result.trip.inviteCode || parseInviteCode(input));
        return;
      }
      setCurrentTripId(result.context.trip.id);
      setCurrentPlayerId(result.kind === "already" ? result.player.id : "");
      setJoinInviteCode("");
      if (result.kind === "already") {
        selectIdentity(result.context.trip.id, result.player.id);
        setInviteView({ kind: "confirmed", context: result.context, player: result.player, already: true });
      } else {
        setInviteView(result);
      }
      window.scrollTo(0, 0);
    } catch {
      if (request !== inviteRequest.current) return;
      const message = "Could not open this invitation. Please try again.";
      if (fromLink) setInviteView({ kind: "error", message, retryCode: input });
      else setInviteError(message);
    }
  };

  useEffect(() => {
    if (inviteView) document.documentElement.removeAttribute("data-invite-pending");
  }, [inviteView]);

  const joinWithCode = async (code: string) => {
    try {
      const result = await joinGameWithCode(code);
      if (!result) {
        alert("No game found with that code. Check with the organizer.");
        return;
      }
      const trip = result.trip;
      setPendingBuddy(null);
      setJoinName("");
      setJoinIndex("");
      setJoinTee(trip.selectedTeeId);
      setCurrentTripId(trip.id);
      setJoinInviteCode("");
      const saved = loadSavedProfile();
      if (result.needsProfileJoin && saved) {
        setJoinName(saved.fullName);
        if (result.transport) setJoinTransport(result.transport);
      }
      if (result.playerId) {
        setCurrentPlayerId(result.playerId);
        selectIdentity(trip.id, result.playerId);
      }
      setJoinMessage(result.playerId
        ? "You are signed up for this game."
        : result.needsProfileJoin
          ? "Enter your Handicap Index and tap Add Player to sign up for this game."
          : "");
      setScreen("join-trip");
      await refreshTrips();
      const updated = await getTrip(trip.id);
      if (updated) setCurrentTrip(updated);
    } catch {
      alert("Could not join this game. Please try again.");
    }
  };

  useEffect(() => {
    const code = inviteCodeFromSearch(window.location.search);
    if (!code) {
      document.documentElement.removeAttribute("data-invite-pending");
      return;
    }
    void openInvite(code, true);
    // Open the shared invitation immediately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openTrip = (id: string) => {
    setEditingPlayerId(null);
    setEditingMatchId(null);
    setCurrentTripId(id);
    setScreen("dashboard");
    void syncDeviceProfile(id);
  };

  const Header = ({ title, onBack }: { title: string; onBack?: () => void }) => (
    <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3">
      {onBack && (
        <button onClick={onBack} className="text-green-700 font-medium text-lg">
          ←
        </button>
      )}
      <h1 className="text-lg font-bold text-slate-800 flex-1">{title}</h1>
    </div>
  );

  const clearInviteUrl = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("code")) {
      url.searchParams.delete("code");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  };

  if (inviteView) {
    return (
      <InviteSignup
        view={inviteView}
        onConfirmed={(view) => {
          setCurrentTripId(view.context.trip.id);
          setCurrentPlayerId(view.player.id);
          selectIdentity(view.context.trip.id, view.player.id);
          setCurrentTrip(view.context.trip);
          setInviteView(view);
          window.scrollTo(0, 0);
          void refreshTrips();
        }}
        onGoToGame={(tripId, playerId) => {
          clearInviteUrl();
          selectIdentity(tripId, playerId);
          setCurrentPlayerId(playerId);
          setInviteView(null);
          openTrip(tripId);
        }}
        onHome={() => {
          clearInviteUrl();
          inviteRequest.current++;
          setInviteView(null);
          setScreen("home");
          void refreshTrips();
        }}
        onRetry={(code) => void openInvite(code, true)}
      />
    );
  }

  if (registrationOpen && screen === "home") {
    return (
      <RegistrationForm
        onCancel={() => setRegistrationOpen(false)}
        onSaved={(profile) => {
          setDeviceProfile(profile);
          setRegistrationOpen(false);
          void refreshDirectory();
          setScreen("home");
          // Update current and upcoming games where this player already exists.
          void (async () => {
            let changed = false;
            for (const trip of trips) {
              if (isGameCompleted(trip)) continue;
              const previousIdentity = readIdentity(trip.id) || meByTrip[trip.id];
              if (!findProfilePlayer(trip.players, profile, trip.id) && !previousIdentity) continue;
              const result = await attachSavedProfile(trip.id, { previousIdentity });
              if (result.error) console.error(result.error);
              if (result.changed) changed = true;
            }
            if (changed) await refreshTrips();
          })();
        }}
      />
    );
  }

  // HOME
  if (screen === "home") {
    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <div className="bg-green-800 text-white px-6 py-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight">{branding.name}</h1>
          <p className="text-green-100 text-sm mt-1">Start a game</p>
        </div>

        <div className="flex-1 p-4 space-y-5">
          <InstallHint />

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 break-words">
                {deviceProfile ? deviceProfile.fullName : "New here?"}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {deviceProfile ? "GHIN " + deviceProfile.ghin : "Save your name, GHIN number, and email on this device."}
              </p>
            </div>
            {deviceProfile ? (
              <button
                type="button"
                onClick={() => setRegistrationOpen(true)}
                className="shrink-0 border border-green-700 text-green-700 font-semibold px-4 py-2 rounded-lg text-sm"
              >
                My Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRegistrationOpen(true)}
                className="shrink-0 bg-green-700 text-white font-semibold px-4 py-2 rounded-lg text-sm"
              >
                Register
              </button>
            )}
          </div>

          {/* Quick Create */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Game Name</label>
              <input
                type="text"
                value={tripName}
                onChange={(e) => setTripName(e.target.value)}
                placeholder="Pinehurst 2026"
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Start</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">End</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Course</label>
              <select
                value={selectedCourseId}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value);
                  setSelectedTee(getDefaultTeeId(e.target.value));
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              >
                {COURSES.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Games</label>
              <div className="space-y-2">
                {(["stableford", "skins", "nassau"] as const).map((g) => (
                  <label key={g} className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedGames.includes(g)}
                      onChange={() => {
                        setSelectedGames((prev) =>
                          prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
                        );
                      }}
                      className="accent-green-700"
                    />
                    <span className="text-sm font-medium capitalize">
                      {g === "nassau" ? "Nassau" : g}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <PotInputs selectedGames={selectedGames} value={potDraft} onChange={changePotDraft} />

            {selectedGames.includes("stableford") && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Stableford places paid (% of pot)
                </label>
                <div className="space-y-2">
                  {placePcts.map((pct, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-sm text-slate-500 w-12">
                        {idx === 0 ? "1st" : idx === 1 ? "2nd" : idx === 2 ? "3rd" : `${idx + 1}th`}
                      </span>
                      <input
                        type="number"
                        value={pct}
                        onChange={(e) => {
                          const next = [...placePcts];
                          next[idx] = Number(e.target.value);
                          setPlacePcts(next);
                        }}
                        className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-base"
                      />
                      {placePcts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setPlacePcts(placePcts.filter((_, i) => i !== idx))}
                          className="text-red-600 text-sm px-2"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPlacePcts([...placePcts, 0])}
                  className="mt-2 text-sm text-green-700"
                >
                  + Add place
                </button>
                <p className="text-xs text-slate-500 mt-1">
                  Must add to 100. Currently: {placePcts.reduce((a, b) => a + (Number(b) || 0), 0)}%
                </p>
              </div>
            )}

            {selectedGames.includes("nassau") && (
              <div className="space-y-3">
                <label className="block text-sm font-medium text-slate-700">Nassau amounts</label>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs text-slate-500">Front $</label>
                    <input
                      type="number"
                      value={frontAmt}
                      onChange={(e) => setFrontAmt(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Back $</label>
                    <input
                      type="number"
                      value={backAmt}
                      onChange={(e) => setBackAmt(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Overall $</label>
                    <input
                      type="number"
                      value={overallAmt}
                      onChange={(e) => setOverallAmt(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={nassauPress === "two_down"}
                      onChange={() => setNassauPress(nassauPress === "two_down" ? "none" : "two_down")}
                      className="accent-green-700"
                    />
                    2 down auto press
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={nassauPress === "pissed"}
                      onChange={() => setNassauPress(nassauPress === "pissed" ? "none" : "pissed")}
                      className="accent-green-700"
                    />
                    Press when Pissed
                  </label>
                  <p className="text-xs text-slate-500">Only one press option can be selected.</p>
                </div>
                <div className="pt-2 border-t">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={junkAllowed}
                      onChange={() => setJunkAllowed(!junkAllowed)}
                      className="accent-green-700"
                    />
                    Junk is allowed
                  </label>
                  {junkAllowed && (
                    <div className="mt-2">
                      <label className="text-xs text-slate-500">Junk bet amount ($)</label>
                      <input
                        type="number"
                        value={junkAmount}
                        onChange={(e) => setJunkAmount(Number(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm mt-1"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              onClick={handleCreateTrip}
              className="w-full bg-green-700 hover:bg-green-800 text-white font-semibold py-4 rounded-xl text-lg"
            >
              Create Game
            </button>
          </div>

          <WeeklyGames
            games={weeklyGames}
            directory={directory}
            trips={trips}
            today={homeToday}
            onManageWeek={(id) => {
              setEditingPlayerId(null);
              setCurrentTripId(id);
              setJoinMessage("");
              setScreen("join-trip");
            }}
            onChanged={async () => {
              await ensureRecurringGames();
              await refreshDirectory();
              await refreshTrips();
            }}
          />

          {/* Existing Games */}
          {trips.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Your Games
              </h2>
              <div className="space-y-2">
                {trips
                  .filter((t) => !homeToday || !isGameCompleted(t, homeToday))
                  .map((t) => (
                    <button
                      key={t.id}
                      onClick={() => openTrip(t.id)}
                      className="w-full text-left bg-white rounded-xl p-4 shadow-sm border border-slate-100"
                    >
                      <div className="font-semibold text-slate-800">{t.name}</div>
                      <div className="text-sm text-slate-500 mt-1">
                        {t.startDate} – {t.endDate} · {t.players.length} players
                      </div>
                    </button>
                  ))}
                {homeToday && trips.every((t) => isGameCompleted(t, homeToday)) && (
                  <p className="text-sm text-slate-500">No current or upcoming games.</p>
                )}
              </div>
            </div>
          )}

          {/* Join by code */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Have an invite code?
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Invite code"
                aria-invalid={!!inviteError}
                value={joinInviteCode}
                onChange={(e) => {
                  setJoinInviteCode(/[/?&=]/.test(e.target.value) ? e.target.value : e.target.value.toUpperCase());
                  setInviteError("");
                }}
                placeholder="e.g. ABC123"
                className="flex-1 border border-slate-300 rounded-lg px-3 py-3 text-base uppercase tracking-widest"
              />
              <button
                onClick={handleJoinByCode}
                className="bg-slate-800 text-white font-semibold px-4 rounded-lg"
              >
                Join
              </button>
            </div>
            {inviteError && <p role="alert" className="text-sm text-red-600 mt-2">{inviteError}</p>}
          </div>

          {!isSupabaseConfigured && (
            <div className="space-y-2">
              <p className="text-xs text-center text-amber-700 bg-amber-50 rounded-lg p-2">
                Running in local mode. Set up Supabase (see README) so everyone can join from their own phones.
              </p>
              {trips.length > 0 && (
                <button
                  onClick={async () => {
                    if (confirm("Clear all games from this browser?")) {
                      await clearAllTrips();
                      await refreshTrips();
                    }
                  }}
                  className="w-full text-xs text-red-600 underline"
                >
                  Clear all local games
                </button>
              )}
            </div>
          )}
          {homeToday && trips.some((t) => isGameCompleted(t, homeToday)) && (
            <div className="text-center">
              <button
                type="button"
                aria-expanded={showPastGames}
                onClick={() => setShowPastGames((v) => !v)}
                className="text-xs text-slate-500 underline py-2 px-3"
              >
                {showPastGames ? "Hide past games" : "Show past games"}
              </button>
              {showPastGames && (
                <div className="mt-2 space-y-2">
                  {trips
                    .filter((t) => isGameCompleted(t, homeToday))
                    .map((t) => (
                      <button
                        key={t.id}
                        onClick={() => openTrip(t.id)}
                        className="w-full text-left bg-white rounded-xl p-4 shadow-sm border border-slate-100"
                      >
                        <div className="font-semibold text-slate-800">{t.name}</div>
                        <div className="text-sm text-slate-500 mt-1">
                          {t.startDate} – {t.endDate} · {t.players.length} players
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // CREATE TRIP
  if (screen === "create-trip") {
    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Create New Game" onBack={() => setScreen("home")} />

        <div className="flex-1 p-4 space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Game Name
            </label>
            <input
              type="text"
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              placeholder="Pinehurst 2026"
              className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base focus:outline-none focus:ring-2 focus:ring-green-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Course
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setSelectedTee(getDefaultTeeId(e.target.value));
              }}
              className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
            >
              {COURSES.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Default Tee Box
            </label>
            <div className="space-y-2">
              {(getCourseById(selectedCourseId) || FOREST_CREEK_NORTH).tees.map((tee) => (
                <label
                  key={tee.id}
                  className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg px-3 py-3 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="tee"
                    value={tee.id}
                    checked={selectedTee === tee.id}
                    onChange={() => setSelectedTee(tee.id)}
                    className="accent-green-700"
                  />
                  <div>
                    <div className="font-medium">{tee.name}</div>
                    <div className="text-xs text-slate-500">
                      {tee.yards} yds · Rating {tee.rating} · Slope {tee.slope}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Games to play
            </label>
            <div className="space-y-2">
              {(["stableford", "skins", "nassau"] as const).map((g) => (
                <label key={g} className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg px-3 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedGames.includes(g)}
                    onChange={() => {
                      setSelectedGames((prev) =>
                        prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
                      );
                    }}
                    className="accent-green-700"
                  />
                  <span className="font-medium capitalize">{g === "nassau" ? "Nassau" : g}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-1">Select one or more.</p>
          </div>

          <PotInputs selectedGames={selectedGames} value={potDraft} onChange={changePotDraft} />

          {selectedGames.includes("stableford") && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Stableford places paid (% of pot)
            </label>
            <div className="space-y-2">
              {placePcts.map((pct, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-sm text-slate-500 w-12">
                    {idx === 0 ? "1st" : idx === 1 ? "2nd" : idx === 2 ? "3rd" : `${idx + 1}th`}
                  </span>
                  <input
                    type="number"
                    value={pct}
                    onChange={(e) => {
                      const next = [...placePcts];
                      next[idx] = Number(e.target.value);
                      setPlacePcts(next);
                    }}
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-base"
                  />
                  {placePcts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPlacePcts(placePcts.filter((_, i) => i !== idx))}
                      className="text-red-600 text-sm px-2"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPlacePcts([...placePcts, 0])}
              className="mt-2 text-sm text-green-700"
            >
              + Add place
            </button>
            <p className="text-xs text-slate-500 mt-1">
              Must add to 100. Currently: {placePcts.reduce((a, b) => a + (Number(b) || 0), 0)}%
            </p>
          </div>
          )}

          {selectedGames.includes("nassau") && (
            <div className="space-y-3">
              <label className="block text-sm font-medium text-slate-700">Nassau amounts</label>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs text-slate-500">Front $</label>
                  <input
                    type="number"
                    value={frontAmt}
                    onChange={(e) => setFrontAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Back $</label>
                  <input
                    type="number"
                    value={backAmt}
                    onChange={(e) => setBackAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Overall $</label>
                  <input
                    type="number"
                    value={overallAmt}
                    onChange={(e) => setOverallAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={nassauPress === "two_down"}
                    onChange={() => setNassauPress(nassauPress === "two_down" ? "none" : "two_down")}
                    className="accent-green-700"
                  />
                  2 down auto press
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={nassauPress === "pissed"}
                    onChange={() => setNassauPress(nassauPress === "pissed" ? "none" : "pissed")}
                    className="accent-green-700"
                  />
                  Press when Pissed
                </label>
                <p className="text-xs text-slate-500">Only one press option can be selected.</p>
              </div>
              <div className="pt-2 border-t">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={junkAllowed}
                    onChange={() => setJunkAllowed(!junkAllowed)}
                    className="accent-green-700"
                  />
                  Junk is allowed
                </label>
                {junkAllowed && (
                  <div className="mt-2">
                    <label className="text-xs text-slate-500">Junk bet amount ($)</label>
                    <input
                      type="number"
                      value={junkAmount}
                      onChange={(e) => setJunkAmount(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm mt-1"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800">
            {(selectedGames.includes("stableford") || selectedGames.includes("skins")) && (
              <div>Each game&apos;s total pot = players × that game&apos;s buy-in.</div>
            )}
            {selectedGames.includes("nassau") && (
              <div>Nassau: Front ${frontAmt} · Back ${backAmt} · Overall ${overallAmt}</div>
            )}
          </div>
        </div>

        <div className="p-4">
          <button
            onClick={handleCreateTrip}
            className="w-full bg-green-700 hover:bg-green-800 text-white font-semibold py-4 rounded-xl text-lg"
          >
            Create Game
          </button>
        </div>
      </div>
    );
  }

  // SIGN UP / ADD PLAYER
  if (screen === "join-trip" && currentTrip) {
    const hasNassau = (currentTrip.selectedGames || []).includes("nassau");
    const teams = currentTrip.teams || [];

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Add Players" onBack={() => setScreen("dashboard")} />

        <div className="flex-1 p-4 space-y-5 overflow-y-auto">
          <div className="bg-white rounded-xl p-4 border border-slate-200">
            <div className="text-sm text-slate-500">Game</div>
            <div className="font-semibold text-lg">{currentTrip.name}</div>
            <div className="text-sm text-slate-500 mt-1">
              {currentTrip.startDate}
              {currentTrip.endDate && currentTrip.endDate !== currentTrip.startDate
                ? ` – ${currentTrip.endDate}`
                : ""}
            </div>
          </div>

          {currentTrip.recurringOccurrence && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800 space-y-1">
              <div className="font-semibold">Players for {currentTrip.startDate} only</div>
              <div>Sign-up code: <span className="font-mono font-bold">{currentTrip.inviteCode}</span></div>
              <div className="text-xs">Adding or removing players here does not change other weeks or the weekly regulars.</div>
              {joinMessage && <div className="font-medium" role="status">{joinMessage}</div>}
            </div>
          )}

          {/* Player list */}
          {currentTrip.players.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">
                Players ({currentTrip.players.length})
              </h2>
              <div className="bg-white rounded-xl border border-slate-200 divide-y">
                {currentTrip.players.map((p) =>
                  editingPlayerId === p.id ? (
                    <div key={p.id}>{renderPlayerEditForm()}</div>
                  ) : (
                    <div key={p.id} className="px-4 py-2 text-sm flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium">{p.name}</span>{" "}
                        <span className="text-slate-400">· CH {formatHandicap(p.courseHandicap)}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditPlayer(p)}
                          className="text-sm text-green-700 font-medium px-2 py-1"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePlayer(p)}
                          className="text-sm text-red-600 font-medium px-2 py-1"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          <BuddyPicker
            directory={directory}
            alreadyNames={currentTrip.players.map((p) => p.name)}
            onAdd={async (buddy) => {
              if (currentTrip.players.some((p) => normalizePlayerName(p.name) === normalizePlayerName(buddy.fullName))) return;
              if (typeof buddy.handicapIndex !== "number") {
                setPendingBuddy(buddy);
                setJoinName(buddy.fullName);
                setJoinIndex("");
                if (buddy.transport) setJoinTransport(buddy.transport);
                return;
              }
              const joinCourse = getCourseById(currentTrip.courseId || "") || FOREST_CREEK_NORTH;
              const teeId = joinCourse.tees.some((t) => t.id === currentTrip.selectedTeeId)
                ? currentTrip.selectedTeeId
                : joinCourse.tees[0].id;
              const player = await addPlayerToTrip(
                currentTrip.id,
                buddy.fullName,
                buddy.handicapIndex,
                teeId,
                buddy.transport || "riding"
              );
              if (player) {
                await attachPlayerRegistration(currentTrip.id, player.id, buddy.ghin, buddy.email);
                const saved = loadSavedProfile();
                if (saved && normalizePlayerName(saved.fullName) === normalizePlayerName(player.name)) {
                  await syncDeviceProfile(currentTrip.id, { playerId: player.id, setIdentity: true });
                }
                await refreshTrips();
                const updated = await getTrip(currentTrip.id);
                if (updated) setCurrentTrip(updated);
              }
            }}
          />

          {/* Add player form */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <h2 className="font-semibold text-slate-700">Add a Player</h2>
            {pendingBuddy && (
              <p className="text-sm text-slate-600">
                {pendingBuddy.fullName} is registered, but no handicap is saved yet. Enter their Handicap Index, then tap Add Player. GHIN {pendingBuddy.ghin} will be saved with them.
              </p>
            )}
            {deviceProfile && !findProfilePlayer(currentTrip.players, deviceProfile, currentTrip.id) && (
              <button
                type="button"
                onClick={() => {
                  setJoinName(deviceProfile.fullName);
                  if (typeof deviceProfile.handicapIndex === "number") setJoinIndex(formatHandicap(deviceProfile.handicapIndex));
                  if (deviceProfile.transport) setJoinTransport(deviceProfile.transport);
                }}
                className="w-full border border-green-200 text-green-700 font-medium py-2 rounded-lg text-sm"
              >
                Use my name ({deviceProfile.fullName})
              </button>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
              <input
                type="text"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="Mike"
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Handicap Index</label>
              <input
                type="text"
                inputMode="text"
                autoComplete="off"
                aria-label="Handicap Index"
                value={joinIndex}
                onChange={(e) => setJoinIndex(e.target.value)}
                placeholder="12.4 or +2"
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
              <p className="mt-1 text-xs text-slate-500">For a plus handicap, enter +2 or +2.4.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Tee</label>
              <div className="space-y-2">
                {(getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH).tees.map((tee) => (
                  <label key={tee.id} className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="joinTee"
                      value={tee.id}
                      checked={joinTee === tee.id}
                      onChange={() => setJoinTee(tee.id)}
                      className="accent-green-700"
                    />
                    <span className="text-sm">{tee.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Walking or Riding?</label>
              <div className="grid grid-cols-2 gap-3">
                <label className={`flex items-center justify-center gap-2 border rounded-lg px-3 py-2 cursor-pointer ${joinTransport === "walking" ? "border-green-600 bg-green-50" : "border-slate-200"}`}>
                  <input type="radio" checked={joinTransport === "walking"} onChange={() => setJoinTransport("walking")} className="accent-green-700" />
                  Walking
                </label>
                <label className={`flex items-center justify-center gap-2 border rounded-lg px-3 py-2 cursor-pointer ${joinTransport === "riding" ? "border-green-600 bg-green-50" : "border-slate-200"}`}>
                  <input type="radio" checked={joinTransport === "riding"} onChange={() => setJoinTransport("riding")} className="accent-green-700" />
                  Riding
                </label>
              </div>
            </div>
            <button
              onClick={handleJoinAsPlayer}
              className="w-full bg-green-700 text-white font-medium py-3 rounded-lg"
            >
              Add Player
            </button>
          </div>

          {/* Nassau matches: any number of players, 1 vs 1 or 2 vs 2 */}
          {hasNassau && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-500 uppercase">
                Nassau Matches ({(currentTrip.nassauMatches || []).length})
              </h2>
              {currentTrip.players.length < 2 && editingMatchId === null && (
                <p className="text-xs text-slate-500">Add at least 2 players to set up matches.</p>
              )}
              {(currentTrip.nassauMatches || []).map((m) =>
                renderMatchCard(m, { showStatus: false, editable: true })
              )}
              {renderMatchBuilder()}
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-white">
          <button
            onClick={() => setScreen("dashboard")}
            className="w-full bg-green-700 text-white font-semibold py-4 rounded-xl text-lg"
          >
            Done — Go to Game
          </button>
        </div>
      </div>
    );
  }

  // DASHBOARD
  if (screen === "dashboard" && currentTrip) {
    const course = getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH;
    const tee = course.tees.find(
      (t) => t.id === currentTrip.selectedTeeId
    );

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title={currentTrip.name} onBack={() => setScreen("home")} />

        <div className="px-4 py-3 bg-white border-b border-slate-100">
          <div className="text-sm text-slate-500">
            Forest Creek North · {tee?.name} Tees
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {currentTrip.startDate} – {currentTrip.endDate}
          </div>
          {currentTrip.inviteCode && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-slate-500">Invite code:</span>
              <span className="font-mono font-bold text-green-800 tracking-widest bg-green-50 px-2 py-0.5 rounded">
                {currentTrip.inviteCode}
              </span>
              <button
                type="button"
                className="text-xs text-green-700 underline"
                onClick={() => {
                  navigator.clipboard?.writeText(currentTrip.inviteCode || "");
                  alert("Invite code copied!");
                }}
              >
                Copy
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-slate-500 uppercase">
                Players ({currentTrip.players.length})
              </h2>
              <button
                onClick={() => setScreen("join-trip")}
                className="text-sm text-green-700 font-medium"
              >
                + Sign Up
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {currentTrip.players.length === 0 && (
                <div className="p-4 text-slate-500 text-center text-sm">
                  No players yet. Add some!
                </div>
              )}
              {currentTrip.players.map((p) => {
                const course = getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH;
                const playerTee = course.tees.find(t => t.id === (p.teeId || currentTrip.selectedTeeId));
                return editingPlayerId === p.id ? (
                  <div key={p.id}>{renderPlayerEditForm()}</div>
                ) : (
                <div
                  key={p.id}
                  className="px-4 py-3"
                >
                  <div className="flex justify-between items-center mb-1 gap-2">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-sm text-slate-500">
                      CH {formatHandicap(p.courseHandicap)} · {p.transport === "walking" ? "Walking" : "Riding"}
                    </span>
                  </div>
                  <select
                    value={p.teeId || currentTrip.selectedTeeId}
                    onChange={(e) => {
                      updatePlayerTee(currentTrip.id, p.id, e.target.value).then(refreshTrips);
                    }}
                    className="w-full text-sm border border-slate-200 rounded-md px-2 py-1 bg-slate-50"
                  >
                    {course.tees.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.yards} yds)</option>
                    ))}
                  </select>
                  <div className="flex justify-end gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => startEditPlayer(p)}
                      className="text-sm text-green-700 font-medium border border-green-200 rounded-md px-3 py-1.5"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(p)}
                      className="text-sm text-red-600 font-medium border border-red-200 rounded-md px-3 py-1.5"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )})}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            {(() => {
              const me = currentTrip.players.find((p) => p.id === meByTrip[currentTrip.id]);
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="dashboard-me" className="text-sm font-semibold text-slate-700">Who are you?</label>
                    {me?.ghin && <span className="text-xs text-slate-500">GHIN {me.ghin}</span>}
                  </div>
                  <select
                    id="dashboard-me"
                    value={me?.id || ""}
                    onChange={(e) => setMeForTrip(currentTrip.id, e.target.value || null)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white"
                  >
                    <option value="">Pick yourself</option>
                    {currentTrip.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </>
              );
            })()}
          </div>

          {renderGroupsSection()}

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => {
                setScoreMode("group");
                setCurrentHole(1);
                setScreen("score-entry");
              }}
              className="bg-green-700 text-white font-semibold py-4 rounded-xl"
            >
              Enter Scores
            </button>
            {(currentTrip.selectedGames || ["stableford", "skins"]).includes("stableford") && (
            <button
              onClick={() => setScreen("stableford")}
              className="bg-white border border-slate-200 font-semibold py-4 rounded-xl"
            >
              Leaderboard
            </button>
            )}
            {(currentTrip.selectedGames || ["stableford", "skins"]).includes("skins") && (
            <button
              onClick={() => setScreen("skins")}
              className="bg-white border border-slate-200 font-semibold py-4 rounded-xl"
            >
              Skins
            </button>
            )}
            {(currentTrip.selectedGames || []).includes("nassau") && (
            <button
              onClick={() => setScreen("nassau")}
              className="bg-white border border-slate-200 font-semibold py-4 rounded-xl"
            >
              Nassau
            </button>
            )}
            <button
              onClick={() => setScreen("results")}
              className="bg-white border border-slate-200 font-semibold py-4 rounded-xl"
            >
              Results
            </button>
          </div>

          <GamePotSettings
            key={currentTrip.id}
            trip={currentTrip}
            onSaved={async () => {
              const id = currentTrip.id;
              const updated = await getTrip(id);
              if (updated) setCurrentTrip(updated);
              await refreshTrips();
            }}
          />

          <div className="bg-white rounded-xl border border-slate-200 p-3">
            <div className="text-xs font-medium text-slate-500 mb-2">
              Change Tee Box
            </div>
            <div className="flex flex-wrap gap-2">
              {(getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH).tees.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    changeDefaultTee(currentTrip.id, t.id).then(refreshTrips);
                  }}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium ${
                    currentTrip.selectedTeeId === t.id
                      ? "bg-green-700 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SCORE ENTRY
  if (screen === "score-entry" && currentTrip) {
    const course = getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH;
    const hole = course.holes.find((h) => h.number === currentHole)!;
    const isNassau = (currentTrip.selectedGames || []).includes("nassau");
    const teams = currentTrip.teams || [];

    // Group players by team if Nassau and teams exist
    const teamGroups: { name: string; players: typeof currentTrip.players }[] = [];
    if (isNassau && teams.length > 0) {
      teams.forEach((t) => {
        const members = t.playerIds
          .map((id) => currentTrip.players.find((p) => p.id === id))
          .filter(Boolean) as typeof currentTrip.players;
        if (members.length > 0) teamGroups.push({ name: t.name, players: members });
      });
      // Any players not on a team
      const assigned = new Set(teams.flatMap((t) => t.playerIds));
      const unassigned = currentTrip.players.filter((p) => !assigned.has(p.id));
      if (unassigned.length > 0) teamGroups.push({ name: "Unassigned", players: unassigned });
    } else {
      teamGroups.push({ name: "", players: currentTrip.players });
    }

    // Score-entry groups (foursomes). Only used when there are more than 4 players
    // and groups have been set up. They never change any game math.
    const storedScoreGroups = normalizeScoreGroups(
      currentTrip.scoreGroups,
      currentTrip.players.map((pl) => pl.id)
    );
    const scoreGroupsActive =
      currentTrip.players.length > 4 && storedScoreGroups.some((g) => g.playerIds.length > 0);
    const activeScoreGroups = storedScoreGroups.filter((g) => g.playerIds.length > 0);
    const groupedIds = new Set(activeScoreGroups.flatMap((g) => g.playerIds));
    const ungroupedPlayers = currentTrip.players.filter((pl) => !groupedIds.has(pl.id));
    // The person using this device, if they picked themselves for this trip.
    const meId = meByTrip[currentTrip.id];
    const me = meId ? currentTrip.players.find((pl) => pl.id === meId) : undefined;
    const myGroup = me ? activeScoreGroups.find((g) => g.playerIds.includes(me.id)) : undefined;

    let displayGroups = teamGroups;
    let lockedMessage: string | null = null;
    let needsWho = false;
    if (scoreGroupsActive) {
      if (!me) {
        needsWho = true;
        displayGroups = [];
      } else if (!myGroup) {
        lockedMessage = "You're not assigned to a group yet";
        displayGroups = [];
      } else {
        displayGroups = [
          {
            name: myGroup.name,
            players: myGroup.playerIds
              .map((id) => currentTrip.players.find((pl) => pl.id === id))
              .filter(Boolean) as typeof currentTrip.players,
          },
        ];
      }
    }
    const showWhoPicker = scoreGroupsActive && (needsWho || switchingMe);

    // Manual presses ("Press when Pissed") are per match, using that match's amounts.
    const togglePress = async (matchId: string) => {
      const side: "front" | "back" = currentHole <= 9 ? "front" : "back";
      const updated = (currentTrip.nassauMatches || []).map((m) => {
        if (m.id !== matchId) return m;
        const existing = m.presses || [];
        const already = existing.some((p) => p.startHole === currentHole);
        const amount = side === "front" ? m.frontAmount : m.backAmount;
        return {
          ...m,
          presses: already
            ? existing.filter((p) => p.startHole !== currentHole)
            : [...existing, { id: crypto.randomUUID(), startHole: currentHole, side, amount }],
        };
      });
      await saveNassauMatches(currentTripId!, updated);
      await refreshTrips();
    };

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Score Entry" onBack={() => setScreen("dashboard")} />

        <div className="px-4 py-3 bg-white border-b flex items-center justify-between">
          <div>
            <div className="font-bold text-lg">
              Hole {currentHole} · Par {hole.par}
            </div>
            <div className="text-xs text-slate-500">
              Stroke Index {hole.strokeIndex}
            </div>
          </div>
          <div className="text-sm text-slate-500">{currentHole} / 18</div>
        </div>

        <div className="flex-1 p-4 space-y-4 overflow-y-auto">
          {scoreGroupsActive && !showWhoPicker && me && (
            <div className="bg-white rounded-xl border border-slate-200 px-4 py-2 flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-600">
                You: <span className="font-semibold text-slate-800">{me.name}</span>
                {myGroup ? " · " + myGroup.name : ""}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSwitchingMe(true)}
                  className="text-green-700 font-medium text-sm py-1"
                >
                  Not you? Switch
                </button>
              </div>
            </div>
          )}

          {showWhoPicker && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div>
                <h2 className="font-semibold text-slate-700">Who are you?</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick yourself to see your group&apos;s scores. This is remembered on this phone.
                </p>
              </div>
              <div className="divide-y border border-slate-200 rounded-lg">
                {currentTrip.players.map((pl) => {
                  const g = activeScoreGroups.find((x) => x.playerIds.includes(pl.id));
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setMeForTrip(currentTrip.id, pl.id)}
                      className={
                        "w-full text-left px-3 py-3 flex items-center justify-between gap-2 " +
                        (me?.id === pl.id ? "bg-green-50" : "bg-white")
                      }
                    >
                      <span className="font-medium text-slate-800">{pl.name}</span>
                      <span className="text-xs text-slate-400">{g ? g.name : "No group"}</span>
                    </button>
                  );
                })}
              </div>
              {me && switchingMe && (
                <button
                  type="button"
                  onClick={() => setSwitchingMe(false)}
                  className="w-full border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg bg-white"
                >
                  Cancel
                </button>
              )}
            </div>
          )}

          {lockedMessage && !showWhoPicker && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-4 text-center text-sm text-amber-800">
              {lockedMessage}. Ask whoever set up the groups to add you.
            </div>
          )}

          <button
            type="button"
            onClick={() => setScreen("results")}
            className="w-full bg-white border border-green-200 text-green-700 font-semibold py-2.5 rounded-xl text-sm"
          >
            View Results →
          </button>

          {renderEntryScorecards(scoreGroupsActive && myGroup ? myGroup.playerIds : null)}

          {isNassau && currentTrip.nassauPress === "pissed" && (currentTrip.nassauMatches || []).length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1">
              <div className="text-xs font-semibold text-amber-800">
                Press when Pissed: start a new bet on hole {currentHole}
              </div>
              {(currentTrip.nassauMatches || []).map((m) => {
                const pressed = (m.presses || []).some((p) => p.startHole === currentHole);
                return (
                  <label key={m.id} className="flex items-center gap-3 text-sm py-1.5">
                    <input
                      type="checkbox"
                      checked={pressed}
                      onChange={() => togglePress(m.id)}
                      className="accent-amber-600 w-5 h-5"
                    />
                    <span>
                      {nassauSideName(m.sideA, currentTrip.players)} vs {nassauSideName(m.sideB, currentTrip.players)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          {renderPressTracker(scoreGroupsActive && myGroup ? myGroup.playerIds : null)}

          {currentTrip.players.length === 0 && (
            <p className="text-center text-slate-500 py-8">
              Add players first from the dashboard.
            </p>
          )}

          {displayGroups.map((group) => (
            <div key={group.name || "all"} className="space-y-2">
              {group.name && (
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide px-1">
                  {group.name}
                </div>
              )}
              {group.players.map((player) => {
                const round = currentTrip.rounds.find((r) => r.playerId === player.id);
                const hs = round?.scores.find((s) => s.hole === currentHole);
                const score = hs?.score ?? null;
                // Strokes for this player on this hole, per Nassau match they are in
                // (off the low man of that match, or full handicaps if that match uses them).
                const matchStrokes =
                  isNassau && player.courseHandicap !== undefined
                    ? (currentTrip.nassauMatches || [])
                        .filter(
                          (m) =>
                            (m.sideA?.playerIds || []).includes(player.id) ||
                            (m.sideB?.playerIds || []).includes(player.id)
                        )
                        .map((m) => ({
                          match: m,
                          strokes: nassauMatchStrokes(m, player.id, currentTrip.players, hole.strokeIndex),
                        }))
                    : [];
                const distinctStrokes = Array.from(new Set(matchStrokes.map((x) => x.strokes)));
                const selected = currentTrip.selectedGames || ["stableford", "skins"];
                const individualGames = [
                  ...(selected.includes("stableford") ? ["Stableford"] : []),
                  ...(selected.includes("skins") ? ["Skins"] : []),
                ];
                const individualStrokes =
                  individualGames.length > 0 && player.courseHandicap !== undefined
                    ? strokesOnHole(player.courseHandicap, hole.strokeIndex)
                    : 0;
                const showIndividualStrokes =
                  individualStrokes !== 0 && !(distinctStrokes.length === 1 && distinctStrokes[0] === individualStrokes);

                return (
                  <div
                    key={player.id}
                    className="bg-white rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex justify-between items-center mb-3">
                      <span className="font-semibold">
                        {player.name}
                        {distinctStrokes.length === 1 && <StrokeMarker strokes={distinctStrokes[0]} />}
                      </span>
                      <span className="text-xs text-slate-500">
                        CH {formatHandicap(player.courseHandicap)}
                      </span>
                    </div>
                    {showIndividualStrokes && (
                      <div className="text-xs text-slate-500 -mt-1 mb-2">
                        {individualGames.join(" / ")} (full handicap):{" "}
                        {individualStrokes < 0
                          ? <span className="text-red-600 font-semibold">gives {-individualStrokes} {individualStrokes === -1 ? "stroke" : "strokes"}, adds {-individualStrokes} to net score</span>
                          : <span className="text-green-700">receives {individualStrokes} {individualStrokes === 1 ? "stroke" : "strokes"}</span>}
                      </div>
                    )}
                    {distinctStrokes.length > 1 && (
                      <div className="text-xs text-slate-500 -mt-1 mb-2 space-y-0.5">
                        {matchStrokes.map(({ match, strokes }) => (
                          <div key={match.id}>
                            vs{" "}
                            {nassauSideName(
                              (match.sideA?.playerIds || []).includes(player.id) ? match.sideB : match.sideA,
                              currentTrip.players
                            )}
                            :{" "}
                            {strokes > 0
                              ? strokes + (strokes === 1 ? " stroke" : " strokes")
                              : strokes < 0
                                ? <span className="text-red-600 font-semibold">gives {-strokes}</span>
                                : "no stroke"}
                            {match.handicapMode === "full" ? " (full handicaps)" : ""}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        maxLength={2}
                        value={score ?? ""}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => handleScoreInput(player.id, currentHole, e.target.value)}
                        className="w-24 text-center text-3xl font-bold border-2 border-slate-300 rounded-lg py-2 focus:outline-none focus:border-green-600"
                        placeholder="–"
                        aria-label={player.name + " score on hole " + currentHole}
                      />
                    </div>

                    {isNassau && currentTrip.junkAllowed && (
                      <div className="mt-3 flex items-center justify-center gap-2">
                        <span className="text-xs text-slate-500">Junk</span>
                        <input
                          type="number"
                          min={0}
                          defaultValue={hs?.junk ?? 0}
                          key={`${player.id}-${currentHole}-${hs?.junk ?? 0}`}
                          onBlur={(e) => {
                            const val = parseInt(e.target.value, 10) || 0;
                            updatePlayerJunk(currentTripId!, player.id, currentHole, val).then(refreshTrips);
                          }}
                          className="w-16 text-center border border-slate-300 rounded px-2 py-1 text-sm"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="p-4 flex gap-3 border-t bg-white">
          <button
            onClick={() => setCurrentHole(Math.max(1, currentHole - 1))}
            disabled={currentHole === 1}
            className="flex-1 py-3 rounded-xl border border-slate-300 font-medium disabled:opacity-40"
          >
            ← Prev
          </button>
          <button
            onClick={() => setCurrentHole(Math.min(18, currentHole + 1))}
            disabled={currentHole === 18}
            className="flex-1 py-3 rounded-xl bg-green-700 text-white font-medium disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      </div>
    );
  }

  // STABLEFORD
  if (screen === "stableford" && currentTrip) {
    const standings = currentTrip.players
      .map((p) => {
        const round = currentTrip.rounds.find((r) => r.playerId === p.id) ?? { playerId: p.id, scores: [] };
        const pts = calculatePlayerStableford(round, p, getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH);
        const rel = pointsRelativeToPar(pts, p.courseHandicap ?? 0);
        const thru = round.scores.filter((s) => s.score !== null).length;
        return { player: p, pts, rel, thru };
      })
      .sort((a, b) => b.rel - a.rel || b.pts - a.pts);

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Stableford" onBack={() => setScreen("dashboard")} />

        <div className="px-4 py-2 bg-white border-b text-sm text-slate-500">
          {(() => {
            const pots = calculateGamePots(currentTrip, currentTrip.players.length);
            return "Stableford pot: " + formatMoney(pots.stablefordPot) + " (" + formatMoney(pots.stablefordBuyIn) + " per player × " + currentTrip.players.length + ")";
          })()}
        </div>

        <div className="flex-1 p-4">
          <p className="text-xs text-slate-500 mb-2">
            Ranked by score vs handicap (points − (36 − CH)). Eagle 4 · Birdie 3 · Par 2 · Bogey 1
          </p>
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-4 py-2 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <div className="col-span-1">#</div>
              <div className="col-span-5">Name</div>
              <div className="col-span-3 text-right">Score</div>
              <div className="col-span-3 text-right">Thru</div>
            </div>
            {standings.map((s, i) => {
              const relStr = s.rel > 0 ? `+${s.rel}` : `${s.rel}`;
              return (
              <div
                key={s.player.id}
                className="grid grid-cols-12 gap-2 px-4 py-3 border-t border-slate-100 items-center"
              >
                <div className="col-span-1 font-bold text-slate-400">
                  {i + 1}
                </div>
                <div className="col-span-5 font-medium">{s.player.name}</div>
                <div className={`col-span-3 text-right font-bold ${s.rel >= 0 ? "text-green-700" : "text-red-600"}`}>
                  {relStr}
                  <span className="block text-xs font-normal text-slate-400">{s.pts} pts</span>
                </div>
                <div className="col-span-3 text-right text-sm text-slate-500">
                  {s.thru}
                </div>
              </div>
            )})}
            {standings.length === 0 && (
              <div className="p-6 text-center text-slate-500">
                No players yet
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // SKINS
  if (screen === "skins" && currentTrip) {
    const { holeWinners, skinsCount } = calculateSkins(currentTrip.rounds, currentTrip.players, getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH);

    const numPlayers = currentTrip.players.length;
    const { skinsPot, skinsBuyIn } = calculateGamePots(currentTrip, numPlayers);
    const totalSkinsWon = Object.values(skinsCount).reduce((a, b) => a + b, 0);
    const valuePerSkin = totalSkinsWon > 0 ? skinsPot / totalSkinsWon : 0;

    const standings = currentTrip.players
      .map((p) => ({
        player: p,
        skins: skinsCount[p.id] || 0,
        money: (skinsCount[p.id] || 0) * valuePerSkin,
      }))
      .sort((a, b) => b.skins - a.skins);

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Skins" onBack={() => setScreen("dashboard")} />

        <div className="px-4 py-2 bg-white border-b text-sm text-slate-500">
          Skins pot: {formatMoney(skinsPot)} ({formatMoney(skinsBuyIn)} per player × {numPlayers}) · {formatMoney(valuePerSkin)} per skin · No carry-overs
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-4 space-y-2">
            {Array.from({ length: 18 }, (_, i) => i + 1).map((holeNum) => {
              const winnerId = holeWinners[holeNum];
              const winner = winnerId
                ? currentTrip.players.find((p) => p.id === winnerId)
                : null;
              return (
                <div
                  key={holeNum}
                  className="flex justify-between items-center bg-white rounded-lg px-3 py-2 border border-slate-100"
                >
                  <span className="font-medium text-slate-700">
                    Hole {holeNum}
                  </span>
                  <span
                    className={
                      winner
                        ? "text-green-700 font-semibold"
                        : "text-slate-400"
                    }
                  >
                    {winner ? winner.name : "— Tied —"}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="p-4 border-t bg-white">
            <h3 className="text-sm font-semibold text-slate-500 uppercase mb-3">
              Current Standings
            </h3>
            <div className="space-y-2">
              {standings.map((s, i) => (
                <div
                  key={s.player.id}
                  className="flex justify-between items-center"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 w-5">{i + 1}.</span>
                    <span className="font-medium">{s.player.name}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-green-700">
                      {s.skins} skins
                    </span>
                    <span className="text-slate-500 text-sm ml-2">
                      ${s.money.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // NASSAU
  if (screen === "nassau" && currentTrip) {
    const teams = currentTrip.teams || [];
    const matches = currentTrip.nassauMatches || [];

    const startEditTeam = (team: Team) => {
      setEditingTeamId(team.id);
      setEditTeamName(team.name);
      setEditTeamPlayers(team.playerIds);
    };

    const saveEditTeam = async () => {
      if (!editingTeamId) return;
      if (!editTeamName.trim() || editTeamPlayers.length < 1) {
        alert("Team needs a name and at least 1 player");
        return;
      }
      const updated = teams.map((t) =>
        t.id === editingTeamId
          ? { ...t, name: editTeamName.trim(), playerIds: editTeamPlayers }
          : t
      );
      await saveTeams(currentTrip.id, updated);
      await refreshTrips();
      setEditingTeamId(null);
    };

    const deleteTeam = async (teamId: string) => {
      if (!confirm("Remove this saved team? Matches keep their players.")) return;
      const updated = teams.filter((t) => t.id !== teamId);
      await saveTeams(currentTrip.id, updated);
      // Matches carry their own sides now, so save them as-is (this also
      // stores sides for matches that were set up from teams in older games).
      await saveNassauMatches(currentTrip.id, matches);
      await refreshTrips();
    };

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Nassau" onBack={() => setScreen("dashboard")} />

        <div className="flex-1 p-4 space-y-4">
          <p className="text-xs text-slate-500">
            Every match is scored on net scores. Set up as many 1 vs 1 or 2 vs 2 matches as you like; a player can be in more than one.
          </p>

          {renderMatchBuilder()}

          {matches.length === 0 && editingMatchId === null && (
            <div className="text-center text-slate-500 text-sm py-6">
              {currentTrip.players.length < 2
                ? "Add at least 2 players first, then set up matches."
                : "No matches yet. Tap + Add Nassau Match to set one up."}
            </div>
          )}

          {matches.map((m) => renderMatchCard(m, { showStatus: true, editable: true, scorecard: true }))}

          {/* Saved teams (older games / score-entry groups) */}
          {teams.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase mb-1">Saved Teams</h2>
              <p className="text-xs text-slate-500 mb-2">Used to group players on score entry. Matches keep their own players.</p>
              <div className="bg-white rounded-xl border border-slate-200 divide-y">
                {teams.map((t) => (
                  <div key={t.id} className="px-4 py-3">
                    {editingTeamId === t.id ? (
                      <div className="space-y-2">
                        <input
                          value={editTeamName}
                          onChange={(e) => setEditTeamName(e.target.value)}
                          className="w-full border border-slate-300 rounded px-2 py-1 text-sm"
                        />
                        <div className="space-y-1 max-h-32 overflow-y-auto">
                          {currentTrip.players.map((p) => (
                            <label key={p.id} className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={editTeamPlayers.includes(p.id)}
                                onChange={() => {
                                  setEditTeamPlayers((prev) =>
                                    prev.includes(p.id)
                                      ? prev.filter((x) => x !== p.id)
                                      : [...prev, p.id]
                                  );
                                }}
                              />
                              {p.name}
                            </label>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={saveEditTeam}
                            className="text-sm bg-green-700 text-white px-3 py-1 rounded"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingTeamId(null)}
                            className="text-sm text-slate-500"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-between items-center">
                        <div>
                          <div className="font-medium">{t.name}</div>
                          <div className="text-xs text-slate-500">
                            {t.playerIds
                              .map((id) => currentTrip.players.find((p) => p.id === id)?.name)
                              .filter(Boolean)
                              .join(", ")}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => startEditTeam(t)}
                            className="text-xs text-green-700"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteTeam(t.id)}
                            className="text-xs text-red-500"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // RESULTS
  if (screen === "results" && currentTrip) {
    const games = currentTrip.selectedGames || ["stableford", "skins"];
    const showStableford = games.includes("stableford");
    const showSkins = games.includes("skins");
    const showNassau = games.includes("nassau");

    const numPlayers = currentTrip.players.length;
    const placePcts = currentTrip.placePcts ?? [50, 30, 20];
    const { stablefordBuyIn, skinsBuyIn, stablefordPot, skinsPot, totalPot } = calculateGamePots(currentTrip, numPlayers);

    const stablefordStandings = currentTrip.players
      .map((p) => {
        const round = currentTrip.rounds.find((r) => r.playerId === p.id) ?? { playerId: p.id, scores: [] };
        const pts = calculatePlayerStableford(round, p, getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH);
        const rel = pointsRelativeToPar(pts, p.courseHandicap ?? 0);
        return { player: p, pts, rel };
      })
      .sort((a, b) => b.rel - a.rel || b.pts - a.pts);

    // Payout ties are based on relative score (points vs handicap), not raw points
    const payoutMap = calculateStablefordPayouts(
      stablefordStandings.map((s) => ({ playerId: s.player.id, pts: s.rel })),
      stablefordPot,
      placePcts
    );

    const { skinsCount, holeWinners } = calculateSkins(currentTrip.rounds, currentTrip.players, getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH);
    const totalSkinsWon = Object.values(skinsCount).reduce((a: number, b: number) => a + b, 0);
    const valuePerSkin = totalSkinsWon > 0 ? skinsPot / totalSkinsWon : 0;

    const skinsStandings = currentTrip.players
      .map((p) => ({
        player: p,
        skins: skinsCount[p.id] || 0,
        money: (skinsCount[p.id] || 0) * valuePerSkin,
        holesWon: Object.entries(holeWinners)
          .filter(([, id]) => id === p.id)
          .map(([hole]) => Number(hole))
          .sort((a, b) => a - b),
      }))
      .sort((a, b) => b.skins - a.skins);

    // Total gross score per player
    const totalScores = currentTrip.players.map((p) => {
      const round = currentTrip.rounds.find((r) => r.playerId === p.id);
      const total = (round?.scores || []).reduce((sum, s) => sum + (s.score ?? 0), 0);
      const holesPlayed = (round?.scores || []).filter((s) => s.score !== null).length;
      return { player: p, total, holesPlayed };
    }).sort((a, b) => a.total - b.total);

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Final Results" onBack={() => setScreen("dashboard")} />

        <div className="flex-1 p-4 space-y-6">
          {/* Pot summary */}
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm">
            <div className="font-semibold text-green-900 mb-2">Money Summary</div>
            <div className="space-y-1 text-green-800">

              {showStableford && <div className="flex justify-between gap-2"><span>Stableford pot ({formatMoney(stablefordBuyIn)} per player × {numPlayers})</span><span>{formatMoney(stablefordPot)}</span></div>}
              {showSkins && <div className="flex justify-between gap-2"><span>Skins pot ({formatMoney(skinsBuyIn)} per player × {numPlayers})</span><span>{formatMoney(skinsPot)}</span></div>}
              {(showStableford || showSkins) && <div className="flex justify-between font-medium"><span>Total Pot</span><span>{formatMoney(totalPot)}</span></div>}
              {showNassau && <div className="flex justify-between"><span>Nassau</span><span>Fixed amounts</span></div>}
              {showStableford && (
                <div className="text-xs text-green-700 mt-1">
                  Places: {placePcts.map((p, i) => `${p}%`).join(" / ")} (ties share)
                </div>
              )}
            </div>
          </div>

          {/* Total Scores */}
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">Total Scores</h2>
            <div className="bg-white rounded-xl border border-slate-200 divide-y">
              {totalScores.map((s) => (
                <div key={s.player.id} className="px-4 py-3 flex justify-between items-center">
                  <span>{s.player.name}</span>
                  <span className="font-bold">
                    {s.holesPlayed > 0 ? s.total : "–"}
                    <span className="text-xs text-slate-400 font-normal ml-1">({s.holesPlayed} holes)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {showStableford && (
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">
              Stableford (pot {formatMoney(stablefordPot)})
            </h2>
            <div className="bg-white rounded-xl border border-slate-200 divide-y">
              {stablefordStandings.map((s, i) => {
                const money = payoutMap[s.player.id] || 0;
                const rel = pointsRelativeToPar(s.pts, s.player.courseHandicap ?? 0);
                const relStr = rel > 0 ? `+${rel}` : `${rel}`;
                return (
                  <div
                    key={s.player.id}
                    className="px-4 py-3 flex justify-between items-center"
                  >
                    <span>
                      <span className="text-slate-400 mr-2">{i + 1}.</span>
                      {s.player.name}
                    </span>
                    <div className="text-right">
                      <span className={`font-bold ${rel >= 0 ? "text-green-700" : "text-red-600"}`}>
                        {relStr}
                      </span>
                      <span className="text-xs text-slate-400 ml-1">({s.pts} pts)</span>
                      {money > 0 && (
                        <div className="text-xs text-green-600">${money.toFixed(2)}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          )}

          {showSkins && (
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">
              Skins (${valuePerSkin.toFixed(2)} each · pot {formatMoney(skinsPot)})
            </h2>
            <div className="bg-white rounded-xl border border-slate-200 divide-y">
              {skinsStandings.map((s, i) => (
                <div
                  key={s.player.id}
                  className="px-4 py-3"
                >
                  <div className="flex justify-between">
                    <span>
                      <span className="text-slate-400 mr-2">{i + 1}.</span>
                      {s.player.name}
                    </span>
                    <span className="font-bold">
                      {s.skins} skins · ${s.money.toFixed(2)}
                    </span>
                  </div>
                  {s.holesWon.length > 0 && (
                    <div className="text-xs text-green-700 mt-1">
                      Holes: {s.holesWon.join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          )}

          {showNassau && (currentTrip.nassauMatches || []).length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">Nassau</h2>
              <div className="space-y-3">
                {(currentTrip.nassauMatches || []).map((m) =>
                  renderMatchCard(m, { showStatus: true, editable: false, showJunk: true })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <p>Loading...</p>
    </div>
  );
}
