"use client";

import { useState } from "react";
import type { Trip } from "@/types";
import branding from "@/lib/branding.json";
import { formatHandicap, parseHandicap } from "@/lib/handicaps";
import { normalizePlayerName } from "@/lib/registration";
import { PotInputs, moneyFieldsForGames } from "./pot-inputs";
import { draftFromSource, type PotDraft } from "@/lib/pots";
import { COURSES, getCourseById, getDefaultTeeId, FOREST_CREEK_NORTH } from "@/lib/course-data";
import {
  saveRecurringGame,
  setRecurringActive,
  nextOccurrenceDate,
  type RecurringGame,
  type RecurringSettings,
  type RegisteredPlayer,
  type WeeklyGuest,
} from "@/lib/directory";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const defaultSettings = (): RecurringSettings => ({
  buyIn: 100,
  stablefordPct: 80,
  skinsPct: 20,
  placePcts: [50, 30, 20],
  selectedGames: [],
  nassauFront: 5,
  nassauBack: 5,
  nassauOverall: 5,
  nassauPress: "none",
  junkAllowed: false,
  junkAmount: 1,
});

export default function WeeklyGames({
  games,
  directory,
  trips,
  today,
  onChanged,
  onManageWeek,
}: {
  games: RecurringGame[];
  directory: RegisteredPlayer[];
  trips: Trip[];
  today: string;
  onChanged: () => Promise<void>;
  onManageWeek: (tripId: string) => void;
}) {
  const [guestName, setGuestName] = useState("");
  const [guestHandicap, setGuestHandicap] = useState("");
  const [guestTransport, setGuestTransport] = useState<"walking" | "riding">("riding");
  const [playerSearch, setPlayerSearch] = useState("");
  const [shareNotice, setShareNotice] = useState<{ id: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<RecurringGame | "new" | null>(null);
  const [name, setName] = useState("");
  const [courseId, setCourseId] = useState("forest-creek-north");
  const [teeId, setTeeId] = useState("long");
  const [day, setDay] = useState(5);
  const [time, setTime] = useState("");
  const [playerIds, setPlayerIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<RecurringSettings>(defaultSettings());
  const guests = settings.guests || [];
  const [error, setError] = useState("");
  const [potOverrides, setPotOverrides] = useState<Partial<PotDraft>>({});
  const bothMoneyGames = settings.selectedGames.includes("stableford") && settings.selectedGames.includes("skins");
  const potDraft: PotDraft = {
    stableford: potOverrides.stableford ?? (bothMoneyGames ? "80" : "100"),
    skins: potOverrides.skins ?? (bothMoneyGames || !settings.selectedGames.includes("skins") ? "20" : "100"),
  };
  const changePotDraft = (next: PotDraft) => {
    const changed: Partial<PotDraft> = {};
    if (next.stableford !== potDraft.stableford) changed.stableford = next.stableford;
    if (next.skins !== potDraft.skins) changed.skins = next.skins;
    setPotOverrides((prev) => ({ ...prev, ...changed }));
  };

  const startNew = () => {
    setEditing("new");
    setName("");
    setCourseId("forest-creek-north");
    setTeeId(getDefaultTeeId("forest-creek-north"));
    setDay(5);
    setTime("");
    setPlayerIds([]);
    clearGuestDraft();
    setSettings(defaultSettings());
    setPotOverrides({});
    setError("");
  };

  const startEdit = (g: RecurringGame) => {
    setEditing(g);
    setName(g.name);
    setCourseId(g.courseId);
    setTeeId(g.teeId);
    setDay(g.dayOfWeek);
    setTime(g.teeTime);
    setPlayerIds(g.playerIds);
    clearGuestDraft();
    setSettings(g.settings);
    setPotOverrides(draftFromSource(g.settings));
    setError("");
  };

  function clearGuestDraft() {
    setGuestName("");
    setGuestHandicap("");
    setGuestTransport("riding");
    setPlayerSearch("");
  }

  const readGuestDraft = (): WeeklyGuest | null => {
    const clean = guestName.trim().replace(/\s+/g, " ");
    if (!clean) {
      setError("Enter the guest's name.");
      return null;
    }
    const handicap = parseHandicap(guestHandicap);
    if (!Number.isFinite(handicap)) {
      setError("Enter the guest's Handicap Index, for example 12.4 or +2.");
      return null;
    }
    const selectedRegistered = directory.filter((p) => playerIds.includes(p.id)).map((p) => p.fullName);
    if ([...selectedRegistered, ...guests.map((g) => g.name)].some((n) => normalizePlayerName(n) === normalizePlayerName(clean))) {
      setError(clean + " is already on the regular players list.");
      return null;
    }
    return { name: clean, handicapIndex: handicap, transport: guestTransport };
  };

  const addGuest = () => {
    const guest = readGuestDraft();
    if (!guest) return;
    setSettings((prev) => ({ ...prev, guests: [...(prev.guests || []), guest] }));
    setGuestName("");
    setGuestHandicap("");
    setGuestTransport("riding");
    setError("");
  };

  const shareCode = async (g: RecurringGame, trip: Trip) => {
    const code = trip.inviteCode;
    if (!code) return;
    const link = window.location.origin + "/?code=" + encodeURIComponent(code);
    const text = "Join " + g.name + " on " + trip.startDate + (g.teeTime ? " at " + g.teeTime : "")
      + ". Sign-up code: " + code + ". This code is only for this week's game. Sign up in " + branding.name + ".";
    try {
      if (navigator.share) {
        await navigator.share({ title: branding.name + ": " + g.name, text, url: link });
        return;
      }
      await navigator.clipboard.writeText(text + " " + link);
      setShareNotice({ id: g.id, text: "Invitation copied." });
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setShareNotice({ id: g.id, text: "Could not share. Copy the code " + code + " manually." });
    }
  };

  const copyCode = async (g: RecurringGame, trip: Trip) => {
    if (!trip.inviteCode) return;
    try {
      await navigator.clipboard.writeText(trip.inviteCode);
      setShareNotice({ id: g.id, text: "Code copied." });
    } catch {
      setShareNotice({ id: g.id, text: "Could not copy. Copy the code " + trip.inviteCode + " manually." });
    }
  };

  const save = async () => {
    if (saving) return;
    if (!name.trim()) return setError("Enter a name for the weekly game.");
    if (settings.selectedGames.length === 0) return setError("Select at least one game.");
    const money = moneyFieldsForGames(potDraft, settings.selectedGames);
    if (!money.fields) return setError(money.error || "Enter valid buy-in amounts.");
    let savedGuests = [...guests];
    // Include a guest that was typed in but not yet added to the list.
    if (guestName.trim() || guestHandicap.trim()) {
      const guest = readGuestDraft();
      if (!guest) return;
      savedGuests.push(guest);
    }
    savedGuests = savedGuests.filter((g) => !directory.some((p) =>
      playerIds.includes(p.id) && normalizePlayerName(p.fullName) === normalizePlayerName(g.name)));
    setSaving(true);
    const saved = await saveRecurringGame({
      id: editing && editing !== "new" ? editing.id : undefined,
      name: name.trim(),
      courseId,
      teeId,
      dayOfWeek: day,
      teeTime: time,
      playerIds,
      settings: { ...settings, guests: savedGuests, stablefordBuyIn: undefined, skinsBuyIn: undefined, ...money.fields },
      active: editing && editing !== "new" ? editing.active : true,
    });
    if (!saved) {
      setSaving(false);
      return setError("Could not save the weekly game.");
    }
    try {
      await onChanged();
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const course = getCourseById(courseId) || FOREST_CREEK_NORTH;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Weekly games</h2>
        {editing === null && (
          <button type="button" onClick={startNew} className="text-sm text-brand-700 font-medium">
            + Weekly game
          </button>
        )}
      </div>

      {editing === null && games.length === 0 && (
        <p className="text-sm text-slate-500">Set up a weekly game and the next one will be created automatically.</p>
      )}

      {editing === null && games.map((g) => {
        const c = getCourseById(g.courseId);
        const nextDate = nextOccurrenceDate(g.dayOfWeek, today ? new Date(today + "T12:00:00") : new Date());
        const week = trips.find((t) => t.recurringOccurrence?.recurringGameId === g.id
          && t.recurringOccurrence.occurrenceDate === nextDate);
        return (
          <div key={g.id} className="border border-slate-200 rounded-lg px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium text-slate-800">{g.name}</div>
                <div className="text-xs text-slate-500">
                  {DAYS[g.dayOfWeek]}{g.teeTime ? " · " + g.teeTime : ""} · {c?.name || g.courseId}
                  {g.active ? " · Next " + nextOccurrenceDate(g.dayOfWeek) : " · Paused"}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => startEdit(g)} className="text-sm text-brand-700 font-medium">Edit</button>
                <button
                  type="button"
                  onClick={async () => {
                    await setRecurringActive(g.id, !g.active);
                    await onChanged();
                  }}
                  className="text-sm text-slate-600 font-medium"
                >
                  {g.active ? "Pause" : "Resume"}
                </button>
              </div>
            </div>
            {week?.inviteCode ? (
              <div className="mt-2 bg-brand-50 border border-brand-200 rounded-lg p-3 space-y-2">
                <div className="text-xs text-brand-800">Sign-up code for {week.startDate}</div>
                <div className="font-mono text-2xl font-bold tracking-widest text-brand-900" data-testid="weekly-signup-code">{week.inviteCode}</div>
                <p className="text-xs text-brand-800">This code is only for this week. A new code is created for next week.</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => shareCode(g, week)} className="bg-brand-700 text-white rounded-lg py-2 text-sm font-semibold">Share invite</button>
                  <button type="button" onClick={() => copyCode(g, week)} className="bg-white border border-brand-700 text-brand-700 rounded-lg py-2 text-sm font-semibold">Copy code</button>
                </div>
                {shareNotice?.id === g.id && <p role="status" className="text-xs text-brand-800">{shareNotice.text}</p>}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-slate-600">{week.players.length} {week.players.length === 1 ? "player" : "players"} this week</span>
                  <button type="button" onClick={() => onManageWeek(week.id)} className="text-sm text-brand-700 font-medium underline">Edit this week&apos;s players</button>
                </div>
              </div>
            ) : g.active ? (
              <p className="text-xs text-slate-500 mt-2">No game is available for {nextDate}.</p>
            ) : null}
          </div>
        );
      })}

      {editing !== null && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base" placeholder="Friday game" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Course</label>
            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setTeeId(getDefaultTeeId(e.target.value));
              }}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white"
            >
              {COURSES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tee</label>
            <select value={teeId} onChange={(e) => setTeeId(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white">
              {course.tees.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Day</label>
              <select value={day} onChange={(e) => setDay(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base bg-white">
                {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tee time</label>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-700">Regular players (optional)</div>
            <p className="text-xs text-slate-500">
              Regulars are added to each new week. You can leave this empty and let players sign up with each week&apos;s code.
              {" "}Changes here apply only to future weeks.
            </p>
            {directory.length > 5 && (
              <input
                type="search"
                aria-label="Search weekly game players"
                placeholder="Search name or GHIN"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base"
              />
            )}
            <div className="border border-slate-200 rounded-lg divide-y max-h-48 overflow-y-auto">
              {directory.length === 0 && <p className="text-sm text-slate-500 px-3 py-2">No registered players yet. You can add a guest below.</p>}
              {directory.filter((p) => {
                const q = playerSearch.trim().toLowerCase();
                return !q || p.fullName.toLowerCase().includes(q) || p.ghin.includes(q);
              }).map((p) => (
                <label key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={playerIds.includes(p.id)}
                    onChange={() => setPlayerIds((prev) => prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id])}
                    className="accent-brand-700"
                  />
                  <span>{p.fullName}</span>
                  <span className="text-xs text-slate-400">GHIN {p.ghin}</span>
                </label>
              ))}
            </div>
            {guests.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y">
                {guests.map((g, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="break-words min-w-0">{g.name} · Guest · Index {formatHandicap(g.handicapIndex)}</span>
                    <button
                      type="button"
                      aria-label={"Remove guest " + g.name}
                      onClick={() => setSettings((prev) => ({ ...prev, guests: (prev.guests || []).filter((_, idx) => idx !== i) }))}
                      className="text-red-600 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
              <div className="text-sm font-medium text-slate-700">Add a guest by hand</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="weekly-guest-name" className="block text-xs text-slate-500 mb-1">Guest name</label>
                  <input id="weekly-guest-name" value={guestName} onChange={(e) => setGuestName(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg px-2 py-2 text-base bg-white" />
                </div>
                <div>
                  <label htmlFor="weekly-guest-handicap" className="block text-xs text-slate-500 mb-1">Guest Handicap Index</label>
                  <input id="weekly-guest-handicap" value={guestHandicap} onChange={(e) => setGuestHandicap(e.target.value)} placeholder="12.4 or +2" className="w-full min-w-0 border border-slate-300 rounded-lg px-2 py-2 text-base bg-white" />
                </div>
              </div>
              <select aria-label="Guest walking or riding" value={guestTransport} onChange={(e) => setGuestTransport(e.target.value === "walking" ? "walking" : "riding")} className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm bg-white">
                <option value="riding">Riding</option>
                <option value="walking">Walking</option>
              </select>
              <button type="button" onClick={addGuest} className="w-full border border-brand-700 text-brand-700 bg-white rounded-lg py-2 text-sm font-medium">+ Add guest</button>
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-slate-700 mb-1">Games</div>
            {(["stableford", "skins", "nassau"] as const).map((g) => (
              <label key={g} className="flex items-center gap-2 text-sm py-1">
                <input
                  type="checkbox"
                  checked={settings.selectedGames.includes(g)}
                  onChange={() => setSettings((prev) => ({
                    ...prev,
                    selectedGames: prev.selectedGames.includes(g) ? prev.selectedGames.filter((x) => x !== g) : [...prev.selectedGames, g],
                  }))}
                  className="accent-brand-700"
                />
                <span className="capitalize">{g === "nassau" ? "Nassau" : g}</span>
              </label>
            ))}
          </div>
          <PotInputs
            selectedGames={settings.selectedGames}
            value={potDraft}
            onChange={changePotDraft}
            playerCount={playerIds.length + guests.length}
          />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(null)} className="border border-slate-300 rounded-lg py-2 text-sm">Cancel</button>
            <button type="button" onClick={save} disabled={saving} className="bg-brand-700 disabled:opacity-50 text-white rounded-lg py-2 text-sm font-semibold">Save weekly game</button>
          </div>
        </div>
      )}
    </div>
  );
}
