"use client";

import { useEffect, useState } from "react";
import { Trip, Screen } from "@/types";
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
  clearAllTrips,
} from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  calculatePlayerStableford,
  calculateSkins,
  calculateStablefordPayouts,
  pointsRelativeToPar,
  calculateNassauMatch,
  strokesOnHole,
} from "@/lib/calculations";
import { Team, NassauMatch } from "@/types";

// Today as YYYY-MM-DD in the browser's local timezone (not UTC).
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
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
  const [buyIn, setBuyIn] = useState(100);
  const [stablefordPct, setStablefordPct] = useState(80);
  const [skinsPct, setSkinsPct] = useState(20);
  const [placePcts, setPlacePcts] = useState<number[]>([50, 30, 20]);
  // No games are pre-selected; the user picks the ones they want.
  const [selectedGames, setSelectedGames] = useState<("stableford" | "skins" | "nassau")[]>([]);

  const [joinName, setJoinName] = useState("");
  const [joinIndex, setJoinIndex] = useState("");
  const [joinTee, setJoinTee] = useState("long");
  const [joinTransport, setJoinTransport] = useState<"walking" | "riding">("riding");
  const [joinInviteCode, setJoinInviteCode] = useState("");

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

  useEffect(() => {
    loadTrips().then(setTrips);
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

  const [currentTrip, setCurrentTrip] = useState<Trip | null>(null);

  useEffect(() => {
    if (!currentTripId) {
      setCurrentTrip(null);
      return;
    }
    getTrip(currentTripId).then((t) => setCurrentTrip(t || null));
  }, [currentTripId, trips]);

  const handleCreateTrip = async () => {
    if (!tripName.trim()) return alert("Please enter a game name");
    if (selectedGames.length === 0) return alert("Select at least one game");

    const hasStableford = selectedGames.includes("stableford");
    const hasSkins = selectedGames.includes("skins");

    const sf = hasStableford ? (Number(stablefordPct) || 0) : 0;
    const sk = hasSkins ? (Number(skinsPct) || 0) : 0;

    if (hasStableford && hasSkins && sf + sk !== 100) {
      return alert("Stableford % + Skins % must equal 100");
    }
    if (hasStableford && !hasSkins && sf !== 100) {
      // allow pure stableford
    }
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
      buyIn: (hasStableford || hasSkins) ? (Number(buyIn) || 0) : 0,
      stablefordPct: hasStableford ? (hasSkins ? sf : 100) : 0,
      skinsPct: hasSkins ? (hasStableford ? sk : 100) : 0,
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
  };

  const handleJoinAsPlayer = async () => {
    if (!currentTripId || !joinName.trim()) return;
    const idx = parseFloat(joinIndex);
    if (isNaN(idx)) return alert("Enter a valid Handicap Index");

    // Fall back to the trip's default tee when the selected tee isn't on this course
    // (e.g. the "long" default on a Pinehurst trip).
    const joinCourse = getCourseById(currentTrip?.courseId || "") || FOREST_CREEK_NORTH;
    const joinTeeId = joinCourse.tees.some((t) => t.id === joinTee)
      ? joinTee
      : currentTrip?.selectedTeeId || joinCourse.tees[0].id;
    const player = await addPlayerToTrip(currentTripId, joinName.trim(), idx, joinTeeId, joinTransport);
    if (player) {
      setCurrentPlayerId(player.id);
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
    setEditPlayerIndex(String(p.handicapIndex));
    setEditPlayerTee(teeId);
    setEditPlayerTransport(p.transport === "walking" ? "walking" : "riding");
  };

  const cancelEditPlayer = () => setEditingPlayerId(null);

  const handleSavePlayerEdit = async () => {
    if (!currentTripId || !editingPlayerId) return;
    if (!editPlayerName.trim()) return alert("Please enter a name");
    const idx = parseFloat(editPlayerIndex);
    if (isNaN(idx)) return alert("Enter a valid Handicap Index");
    const ok = await updatePlayerDetails(currentTripId, editingPlayerId, {
      name: editPlayerName.trim(),
      handicapIndex: idx,
      teeId: editPlayerTee,
      transport: editPlayerTransport,
    });
    if (!ok) return alert("Could not save the player. Please try again.");
    setEditingPlayerId(null);
    await refreshTrips();
  };

  const handleRemovePlayer = async (p: { id: string; name: string }) => {
    if (!currentTripId) return;
    const ok = confirm(
      "Remove " + p.name + " from this game?\n\nTheir scores will be deleted too, and they will be taken off any Nassau teams."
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
            type="number"
            step="0.1"
            value={editPlayerIndex}
            onChange={(e) => setEditPlayerIndex(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white"
          />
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

  const handleJoinByCode = async () => {
    const code = joinInviteCode.trim().toUpperCase();
    if (!code) return alert("Enter an invite code");
    const trip = await getTripByInviteCode(code);
    if (!trip) {
      alert("No game found with that code. Check with the organizer.");
      return;
    }
    setCurrentTripId(trip.id);
    setJoinInviteCode("");
    setScreen("join-trip");
  };

  const openTrip = (id: string) => {
    setEditingPlayerId(null);
    setCurrentTripId(id);
    setScreen("dashboard");
  };

  const handleScoreChange = async (playerId: string, hole: number, delta: number) => {
    if (!currentTripId) return;
    const trip = await getTrip(currentTripId);
    if (!trip) return;
    const round = trip.rounds.find((r: { playerId: string; scores: { hole: number; score: number | null }[] }) => r.playerId === playerId);
    if (!round) return;
    const hs = round.scores.find((s: { hole: number; score: number | null }) => s.hole === hole);
    if (!hs) return;

    let newScore = hs.score === null ? 4 : hs.score + delta;
    if (newScore < 1) newScore = 1;
    if (newScore > 15) newScore = 15;

    await updatePlayerScore(currentTripId, playerId, hole, newScore);
    await refreshTrips();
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

  // HOME
  if (screen === "home") {
    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <div className="bg-green-800 text-white px-6 py-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Friday Boyz Golf</h1>
          <p className="text-green-100 text-sm mt-1">Start a game</p>
        </div>

        <div className="flex-1 p-4 space-y-5">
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
                      {g === "nassau" ? "Nassau (Best Ball)" : g}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {(selectedGames.includes("stableford") || selectedGames.includes("skins")) && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Buy-in per player ($)</label>
                <input
                  type="number"
                  value={buyIn}
                  onChange={(e) => setBuyIn(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
                />
              </div>
            )}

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

          {/* Existing Games */}
          {trips.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Your Games
              </h2>
              <div className="space-y-2">
                {trips.map((t) => (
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
                value={joinInviteCode}
                onChange={(e) => setJoinInviteCode(e.target.value.toUpperCase())}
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
                  <span className="font-medium capitalize">{g === "nassau" ? "Nassau (Best Ball)" : g}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-1">Select one or more.</p>
          </div>

          {(selectedGames.includes("stableford") || selectedGames.includes("skins")) && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Buy-in per player ($)
            </label>
            <input
              type="number"
              value={buyIn}
              onChange={(e) => setBuyIn(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
            />
          </div>
          )}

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
              <div>Total pot = players × buy-in.</div>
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
                        <span className="text-slate-400">· CH {p.courseHandicap}</span>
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

          {/* Add player form */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <h2 className="font-semibold text-slate-700">Add a Player</h2>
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
                type="number"
                step="0.1"
                value={joinIndex}
                onChange={(e) => setJoinIndex(e.target.value)}
                placeholder="12.4"
                className="w-full border border-slate-300 rounded-lg px-3 py-3 text-base"
              />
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

          {/* Team creation if Nassau selected */}
          {hasNassau && currentTrip.players.length >= 2 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <h2 className="font-semibold text-slate-700">Create Teams (Nassau)</h2>
              <p className="text-xs text-slate-500">
                {currentTrip.players.length === 4
                  ? "Select 2 players for Team A. The other 2 will automatically become Team B."
                  : "Select 2 players for a team."}
              </p>
              <input
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Team A name (optional)"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {currentTrip.players.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedPlayers.includes(p.id)}
                      onChange={() => {
                        setSelectedPlayers((prev) => {
                          if (prev.includes(p.id)) return prev.filter((x) => x !== p.id);
                          if (prev.length >= 2) return prev; // max 2
                          return [...prev, p.id];
                        });
                      }}
                    />
                    {p.name}
                  </label>
                ))}
              </div>
              <button
                onClick={async () => {
                  if (selectedPlayers.length !== 2) {
                    alert("Select exactly 2 players for Team A");
                    return;
                  }
                  const teamAName = newTeamName.trim() || "Team A";
                  const teamA: Team = {
                    id: crypto.randomUUID(),
                    name: teamAName,
                    playerIds: selectedPlayers,
                  };

                  let newTeams = [...teams, teamA];

                  // If exactly 4 players, auto-create Team B with the remaining two
                  if (currentTrip.players.length === 4) {
                    const remaining = currentTrip.players
                      .map((p) => p.id)
                      .filter((id) => !selectedPlayers.includes(id));
                    if (remaining.length === 2) {
                      const teamB: Team = {
                        id: crypto.randomUUID(),
                        name: "Team B",
                        playerIds: remaining,
                      };
                      newTeams = [...newTeams, teamB];
                    }
                  }

                  await saveTeams(currentTrip.id, newTeams);
                  await refreshTrips();
                  setNewTeamName("");
                  setSelectedPlayers([]);
                }}
                className="w-full bg-slate-800 text-white font-medium py-2 rounded-lg text-sm"
              >
                {currentTrip.players.length === 4 ? "Create Both Teams" : "Create Team"}
              </button>
              {teams.length > 0 && (
                <div className="text-sm text-slate-600 space-y-1">
                  {teams.map((t) => (
                    <div key={t.id}>
                      <span className="font-medium">{t.name}:</span>{" "}
                      {t.playerIds
                        .map((id) => currentTrip.players.find((p) => p.id === id)?.name)
                        .filter(Boolean)
                        .join(", ")}
                    </div>
                  ))}
                </div>
              )}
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
                      CH {p.courseHandicap} · {p.transport === "walking" ? "Walking" : "Riding"}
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
          {isNassau && currentTrip.nassauPress === "pissed" && (
            <label className="flex items-center gap-2 text-sm bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <input
                type="checkbox"
                checked={manualPressHole === currentHole}
                onChange={async () => {
                  const match = (currentTrip.nassauMatches || [])[0];
                  if (!match) return;
                  const side: "front" | "back" = currentHole <= 9 ? "front" : "back";
                  const amount = side === "front" ? (currentTrip.nassauFront || 0) : (currentTrip.nassauBack || 0);
                  const existing = match.presses || [];
                  const already = existing.some((p) => p.startHole === currentHole);
                  const next = already
                    ? existing.filter((p) => p.startHole !== currentHole)
                    : [...existing, { id: crypto.randomUUID(), startHole: currentHole, side, amount }];
                  const updated = (currentTrip.nassauMatches || []).map((m) =>
                    m.id === match.id ? { ...m, presses: next } : m
                  );
                  await saveNassauMatches(currentTripId!, updated);
                  await refreshTrips();
                  setManualPressHole(already ? null : currentHole);
                }}
                className="accent-amber-600"
              />
              Press when Pissed — start new bet on hole {currentHole}
            </label>
          )}
          {currentTrip.players.length === 0 && (
            <p className="text-center text-slate-500 py-8">
              Add players first from the dashboard.
            </p>
          )}

          {teamGroups.map((group) => (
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
                const getsStroke = (() => {
                  if (!isNassau || player.courseHandicap === undefined) return false;
                  const matchPlayers = teams.flatMap((t) =>
                    t.playerIds.map((id) => currentTrip.players.find((p) => p.id === id)).filter(Boolean)
                  ) as typeof currentTrip.players;
                  const lowest = matchPlayers.length > 0
                    ? Math.min(...matchPlayers.map((p) => p.courseHandicap ?? 999))
                    : 0;
                  const rel = Math.max(0, player.courseHandicap - lowest);
                  return strokesOnHole(rel, hole.strokeIndex) > 0;
                })();

                return (
                  <div
                    key={player.id}
                    className="bg-white rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex justify-between items-center mb-3">
                      <span className="font-semibold">
                        {player.name}
                        {getsStroke && <span className="text-green-700 ml-1">*</span>}
                      </span>
                      <span className="text-xs text-slate-500">
                        CH {player.courseHandicap}
                      </span>
                    </div>

                    <div className="flex items-center justify-center gap-4">
                      <button
                        onClick={() => handleScoreChange(player.id, currentHole, -1)}
                        className="w-12 h-12 rounded-full bg-slate-100 text-xl font-bold active:bg-slate-200"
                      >
                        −
                      </button>

                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={score ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "") {
                            updatePlayerScore(currentTripId!, player.id, currentHole, null).then(refreshTrips);
                          } else {
                            const num = parseInt(val, 10);
                            if (!isNaN(num) && num >= 1 && num <= 15) {
                              updatePlayerScore(currentTripId!, player.id, currentHole, num).then(refreshTrips);
                            }
                          }
                        }}
                        className="w-20 text-center text-3xl font-bold border-2 border-slate-300 rounded-lg py-2 focus:outline-none focus:border-green-600"
                        placeholder="–"
                      />

                      <button
                        onClick={() => handleScoreChange(player.id, currentHole, 1)}
                        className="w-12 h-12 rounded-full bg-slate-100 text-xl font-bold active:bg-slate-200"
                      >
                        +
                      </button>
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
    const buyIn = currentTrip.buyIn ?? 0;
    const skinsPct = currentTrip.skinsPct ?? 20;
    const totalPot = numPlayers * buyIn;
    const skinsPot = totalPot * (skinsPct / 100);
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
          Skins pot: ${skinsPot.toFixed(0)} ({skinsPct}% of ${totalPot}) · ${valuePerSkin.toFixed(2)} per skin · No carry-overs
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
    const course = getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH;
    const teams = currentTrip.teams || [];
    const matches = currentTrip.nassauMatches || [];

    const startEditTeam = (team: Team) => {
      setEditingTeamId(team.id);
      setEditTeamName(team.name);
      setEditTeamPlayers(team.playerIds);
    };

    const saveEditTeam = async () => {
      if (!editingTeamId) return;
      if (!editTeamName.trim() || editTeamPlayers.length < 2 || editTeamPlayers.length > 4) {
        alert("Team needs a name and 2 or 4 players");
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

    const createMatch = async () => {
      if (!matchTeamA || !matchTeamB || matchTeamA === matchTeamB) {
        alert("Select two different teams");
        return;
      }
      const match: NassauMatch = {
        id: crypto.randomUUID(),
        teamAId: matchTeamA,
        teamBId: matchTeamB,
        frontAmount: Number(frontAmt) || 0,
        backAmount: Number(backAmt) || 0,
        overallAmount: Number(overallAmt) || 0,
      };
      const updated = [...matches, match];
      await saveNassauMatches(currentTrip.id, updated);
      await refreshTrips();
      setMatchTeamA("");
      setMatchTeamB("");
    };

    const deleteTeam = async (teamId: string) => {
      const updated = teams.filter((t) => t.id !== teamId);
      await saveTeams(currentTrip.id, updated);
      const updatedMatches = matches.filter(
        (m) => m.teamAId !== teamId && m.teamBId !== teamId
      );
      await saveNassauMatches(currentTrip.id, updatedMatches);
      await refreshTrips();
    };

    const deleteMatch = async (matchId: string) => {
      const updated = matches.filter((m) => m.id !== matchId);
      await saveNassauMatches(currentTrip.id, updated);
      await refreshTrips();
    };

    return (
      <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
        <Header title="Nassau (Best Ball)" onBack={() => setScreen("dashboard")} />

        <div className="flex-1 p-4 space-y-6">
          {/* Existing Teams */}
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase mb-2">Teams</h2>
            {teams.length === 0 && (
              <p className="text-sm text-slate-500 mb-2">No teams yet. Add players first, then create teams on the previous screen or below.</p>
            )}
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

          {/* Set Nassau Match */}
          {teams.length >= 2 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h2 className="font-semibold text-slate-700 mb-3">Set Nassau Match</h2>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <select
                  value={matchTeamA}
                  onChange={(e) => setMatchTeamA(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2 py-2 text-sm"
                >
                  <option value="">Team A</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <select
                  value={matchTeamB}
                  onChange={(e) => setMatchTeamB(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2 py-2 text-sm"
                >
                  <option value="">Team B</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2 mb-3">
                <div>
                  <label className="text-xs text-slate-500">Front $</label>
                  <input
                    type="number"
                    value={frontAmt}
                    onChange={(e) => setFrontAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Back $</label>
                  <input
                    type="number"
                    value={backAmt}
                    onChange={(e) => setBackAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Overall $</label>
                  <input
                    type="number"
                    value={overallAmt}
                    onChange={(e) => setOverallAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-sm"
                  />
                </div>
              </div>
              <button
                onClick={createMatch}
                className="w-full bg-slate-800 text-white font-medium py-2 rounded-lg text-sm"
              >
                Create Match
              </button>
            </div>
          )}

          {/* Matches / Results */}
          {matches.map((m) => {
            const teamA = teams.find((t) => t.id === m.teamAId);
            const teamB = teams.find((t) => t.id === m.teamBId);
            if (!teamA || !teamB) return null;
            const result = calculateNassauMatch(
              teamA,
              teamB,
              currentTrip.players,
              currentTrip.rounds,
              course,
              m.frontAmount,
              m.backAmount,
              m.overallAmount,
              currentTrip.nassauPress || "none",
              m.presses || []
            );
            return (
              <div key={m.id} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="flex justify-between items-start mb-2">
                  <div className="font-semibold">
                    {teamA.name} vs {teamB.name}
                  </div>
                  <button
                    onClick={() => deleteMatch(m.id)}
                    className="text-xs text-red-500"
                  >
                    Remove
                  </button>
                </div>
                <div className="text-xs text-slate-500 mb-3">
                  Front ${m.frontAmount} · Back ${m.backAmount} · Overall ${m.overallAmount}
                </div>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Front 9</span>
                    <span className="font-medium">{result.front.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Back 9</span>
                    <span className="font-medium">{result.back.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Overall</span>
                    <span className="font-medium">{result.overall.status}</span>
                  </div>
                  {result.presses.length > 0 && (
                    <div className="mt-2 pt-2 border-t">
                      <div className="text-xs font-semibold text-slate-500 mb-1">Presses</div>
                      {result.presses.map((pr, i) => (
                        <div key={i} className="flex justify-between text-xs">
                          <span>{pr.side === "front" ? "Front" : "Back"} press (hole {pr.startHole})</span>
                          <span>{pr.status} · ${pr.amount}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-3 pt-3 border-t text-sm">
                  <div className="flex justify-between">
                    <span>{teamA.name}</span>
                    <span className={result.moneyA > 0 ? "text-green-700 font-medium" : ""}>
                      {result.moneyA > 0 ? `+$${result.moneyA}` : result.moneyA < 0 ? `-$${Math.abs(result.moneyA)}` : "$0"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>{teamB.name}</span>
                    <span className={result.moneyB > 0 ? "text-green-700 font-medium" : ""}>
                      {result.moneyB > 0 ? `+$${result.moneyB}` : result.moneyB < 0 ? `-$${Math.abs(result.moneyB)}` : "$0"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}

          {matches.length === 0 && teams.length === 0 && (
            <div className="text-center text-slate-500 text-sm py-8">
              Create teams (2 or 4 players), then set up Nassau matches with fixed amounts for front, back, and overall.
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
    const buyIn = currentTrip.buyIn ?? 0;
    const stablefordPct = currentTrip.stablefordPct ?? 80;
    const skinsPct = currentTrip.skinsPct ?? 20;
    const placePcts = currentTrip.placePcts ?? [50, 30, 20];
    const totalPot = numPlayers * buyIn;
    const stablefordPot = totalPot * (stablefordPct / 100);
    const skinsPot = totalPot * (skinsPct / 100);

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
              <div className="flex justify-between"><span>Buy-in</span><span>${buyIn} × {numPlayers} players</span></div>
              <div className="flex justify-between font-medium"><span>Total Pot</span><span>${totalPot.toFixed(0)}</span></div>
              {showStableford && <div className="flex justify-between"><span>Stableford ({stablefordPct}%)</span><span>${stablefordPot.toFixed(0)}</span></div>}
              {showSkins && <div className="flex justify-between"><span>Skins ({skinsPct}%)</span><span>${skinsPot.toFixed(0)}</span></div>}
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
              Stableford (pot ${stablefordPot.toFixed(0)})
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
              Skins (${valuePerSkin.toFixed(2)} each · pot ${skinsPot.toFixed(0)})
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
                {(currentTrip.nassauMatches || []).map((m) => {
                  const teamA = (currentTrip.teams || []).find((t) => t.id === m.teamAId);
                  const teamB = (currentTrip.teams || []).find((t) => t.id === m.teamBId);
                  if (!teamA || !teamB) return null;
                  const result = calculateNassauMatch(
                    teamA,
                    teamB,
                    currentTrip.players,
                    currentTrip.rounds,
                    getCourseById(currentTrip.courseId) || FOREST_CREEK_NORTH,
                    m.frontAmount,
                    m.backAmount,
                    m.overallAmount,
                    currentTrip.nassauPress || "none",
                    m.presses || []
                  );
                  return (
                    <div key={m.id} className="bg-white rounded-xl border border-slate-200 p-4 text-sm">
                      <div className="font-semibold mb-2">{teamA.name} vs {teamB.name}</div>
                      <div className="space-y-1 text-slate-700">
                        <div className="flex justify-between"><span>Front</span><span>{result.front.status}</span></div>
                        <div className="flex justify-between"><span>Back</span><span>{result.back.status}</span></div>
                        <div className="flex justify-between"><span>Overall</span><span>{result.overall.status}</span></div>
                        {result.presses.length > 0 && (
                          <div className="mt-2 pt-2 border-t">
                            <div className="text-xs font-semibold text-slate-500 mb-1">Presses</div>
                            {result.presses.map((pr, i) => (
                              <div key={i} className="flex justify-between text-xs">
                                <span>{pr.side === "front" ? "Front" : "Back"} press (hole {pr.startHole})</span>
                                <span>{pr.status}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {currentTrip.junkAllowed && (
                          <div className="mt-2 pt-2 border-t">
                            <div className="text-xs font-semibold text-slate-500 mb-1">Junk (cumulative)</div>
                            {(() => {
                              const teamJunk = (team: typeof teamA) =>
                                team.playerIds.reduce((sum, pid) => {
                                  const round = currentTrip.rounds.find((r) => r.playerId === pid);
                                  return sum + (round?.scores.reduce((s, hs) => s + (hs.junk || 0), 0) || 0);
                                }, 0);
                              const junkA = teamJunk(teamA);
                              const junkB = teamJunk(teamB);
                              const amt = currentTrip.junkAmount || 0;
                              return (
                                <>
                                  <div className="flex justify-between text-xs">
                                    <span>{teamA.name}</span>
                                    <span>{junkA} junk · ${(junkA * amt).toFixed(0)}</span>
                                  </div>
                                  <div className="flex justify-between text-xs">
                                    <span>{teamB.name}</span>
                                    <span>{junkB} junk · ${(junkB * amt).toFixed(0)}</span>
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                      <div className="mt-2 pt-2 border-t text-sm">
                        <div className="flex justify-between">
                          <span>{teamA.name}</span>
                          <span className={result.moneyA - result.moneyB > 0 ? "text-green-700 font-medium" : ""}>
                            {result.moneyA - result.moneyB > 0 ? `+$${result.moneyA - result.moneyB}` : result.moneyA - result.moneyB < 0 ? `-$${Math.abs(result.moneyA - result.moneyB)}` : "$0"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{teamB.name}</span>
                          <span className={result.moneyB - result.moneyA > 0 ? "text-green-700 font-medium" : ""}>
                            {result.moneyB - result.moneyA > 0 ? `+$${result.moneyB - result.moneyA}` : result.moneyB - result.moneyA < 0 ? `-$${Math.abs(result.moneyB - result.moneyA)}` : "$0"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Total amount won (net of the three bets)
                        </div>
                      </div>
                    </div>
                  );
                })}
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
