"use client";

import { useState } from "react";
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
  onChanged,
}: {
  games: RecurringGame[];
  directory: RegisteredPlayer[];
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<RecurringGame | "new" | null>(null);
  const [name, setName] = useState("");
  const [courseId, setCourseId] = useState("forest-creek-north");
  const [teeId, setTeeId] = useState("long");
  const [day, setDay] = useState(5);
  const [time, setTime] = useState("");
  const [playerIds, setPlayerIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<RecurringSettings>(defaultSettings());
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
    setSettings(g.settings);
    setPotOverrides(draftFromSource(g.settings));
    setError("");
  };

  const save = async () => {
    if (!name.trim()) return setError("Enter a name for the weekly game.");
    if (settings.selectedGames.length === 0) return setError("Select at least one game.");
    const money = moneyFieldsForGames(potDraft, settings.selectedGames);
    if (!money.fields) return setError(money.error || "Enter valid buy-in amounts.");
    const saved = await saveRecurringGame({
      id: editing && editing !== "new" ? editing.id : undefined,
      name: name.trim(),
      courseId,
      teeId,
      dayOfWeek: day,
      teeTime: time,
      playerIds,
      settings: { ...settings, stablefordBuyIn: undefined, skinsBuyIn: undefined, ...money.fields },
      active: editing && editing !== "new" ? editing.active : true,
    });
    if (!saved) return setError("Could not save the weekly game.");
    setEditing(null);
    await onChanged();
  };

  const course = getCourseById(courseId) || FOREST_CREEK_NORTH;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Weekly games</h2>
        {editing === null && (
          <button type="button" onClick={startNew} className="text-sm text-green-700 font-medium">
            + Weekly game
          </button>
        )}
      </div>

      {editing === null && games.length === 0 && (
        <p className="text-sm text-slate-500">Set up a weekly game and the next one will be created automatically.</p>
      )}

      {editing === null && games.map((g) => {
        const c = getCourseById(g.courseId);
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
                <button type="button" onClick={() => startEdit(g)} className="text-sm text-green-700 font-medium">Edit</button>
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
          <div>
            <div className="text-sm font-medium text-slate-700 mb-1">Players</div>
            <div className="border border-slate-200 rounded-lg divide-y max-h-48 overflow-y-auto">
              {directory.length === 0 && <p className="text-sm text-slate-500 px-3 py-2">No registered players yet.</p>}
              {directory.map((p) => (
                <label key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={playerIds.includes(p.id)}
                    onChange={() => setPlayerIds((prev) => prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id])}
                    className="accent-green-700"
                  />
                  <span>{p.fullName}</span>
                  <span className="text-xs text-slate-400">GHIN {p.ghin}</span>
                </label>
              ))}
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
                  className="accent-green-700"
                />
                <span className="capitalize">{g === "nassau" ? "Nassau" : g}</span>
              </label>
            ))}
          </div>
          <PotInputs
            selectedGames={settings.selectedGames}
            value={potDraft}
            onChange={changePotDraft}
            playerCount={playerIds.length}
          />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(null)} className="border border-slate-300 rounded-lg py-2 text-sm">Cancel</button>
            <button type="button" onClick={save} className="bg-green-700 text-white rounded-lg py-2 text-sm font-semibold">Save weekly game</button>
          </div>
        </div>
      )}
    </div>
  );
}
