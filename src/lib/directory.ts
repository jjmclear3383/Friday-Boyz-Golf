import { supabase, isSupabaseConfigured } from "./supabase";
import { explicitPots } from "./pots";
import {
  loadSavedProfile,
  normalizePlayerName,
  validateRegistration,
  SAVED_PROFILE_KEY,
  type DeviceProfile,
} from "./registration";

export interface RegisteredPlayer {
  id: string;
  fullName: string;
  ghin: string;
  email: string;
  handicapIndex?: number;
  transport?: "walking" | "riding";
}

export const BUDDIES_KEY = "friday-boyz-golf-buddies";
const LOCAL_DIRECTORY_KEY = "friday-boyz-golf-directory";
const LOCAL_RECURRING_KEY = "friday-boyz-golf-recurring";

export interface WeeklyGuest {
  name: string;
  handicapIndex: number;
  transport: "walking" | "riding";
}

export function readWeeklyGuests(value: unknown): WeeklyGuest[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((g) => g && typeof g === "object" && typeof g.name === "string" && g.name.trim()
      && typeof g.handicapIndex === "number" && Number.isFinite(g.handicapIndex))
    .map((g) => ({
      name: g.name.trim(),
      handicapIndex: g.handicapIndex,
      transport: g.transport === "walking" ? "walking" as const : "riding" as const,
    }));
}

export interface RecurringSettings {
  // Guests entered by hand, stored in the existing settings JSON.
  guests?: WeeklyGuest[];
  buyIn: number;
  stablefordBuyIn?: number;
  skinsBuyIn?: number;
  stablefordPct: number;
  skinsPct: number;
  placePcts: number[];
  selectedGames: ("stableford" | "skins" | "nassau")[];
  nassauFront: number;
  nassauBack: number;
  nassauOverall: number;
  nassauPress: "none" | "two_down" | "pissed";
  junkAllowed: boolean;
  junkAmount: number;
}

export interface RecurringGame {
  id: string;
  name: string;
  courseId: string;
  teeId: string;
  dayOfWeek: number; // 0 Sunday ... 6 Saturday
  teeTime: string;
  playerIds: string[];
  settings: RecurringSettings;
  active: boolean;
  createdDates: string[];
  updatedAt?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRegistered(row: Record<string, any>): RegisteredPlayer {
  return {
    id: row.id,
    fullName: row.full_name,
    ghin: String(row.ghin ?? ""),
    email: row.email ?? "",
    handicapIndex: row.handicap_index === null || row.handicap_index === undefined ? undefined : Number(row.handicap_index),
    transport: row.transport === "walking" || row.transport === "riding" ? row.transport : undefined,
  };
}

function loadLocalDirectory(): RegisteredPlayer[] {
  try {
    const raw = localStorage.getItem(LOCAL_DIRECTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalDirectory(list: RegisteredPlayer[]) {
  localStorage.setItem(LOCAL_DIRECTORY_KEY, JSON.stringify(list));
}

export async function listRegisteredPlayers(): Promise<RegisteredPlayer[]> {
  if (!isSupabaseConfigured) return loadLocalDirectory();
  const { data, error } = await supabase.from("registered_players").select("*").order("full_name");
  if (error || !data) {
    console.error("listRegisteredPlayers", error?.code);
    return [];
  }
  return data.map(mapRegistered);
}

function rememberDirectoryId(id: string) {
  const saved = loadSavedProfile() as DeviceProfile | null;
  if (!saved) return;
  if ((saved as DeviceProfile & { registeredPlayerId?: string }).registeredPlayerId === id) return;
  localStorage.setItem(SAVED_PROFILE_KEY, JSON.stringify({ ...saved, registeredPlayerId: id }));
}

export async function syncDeviceProfileToDirectory(): Promise<RegisteredPlayer | null> {
  const saved = loadSavedProfile() as (DeviceProfile & { registeredPlayerId?: string }) | null;
  if (!saved || validateRegistration(saved)) return null;
  const fullName = saved.fullName.trim().replace(/\s+/g, " ");
  const ghin = saved.ghin.trim();
  const email = saved.email.trim();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const patch: Record<string, any> = {
    full_name: fullName,
    ghin,
    email,
    updated_at: new Date().toISOString(),
  };
  if (typeof saved.handicapIndex === "number") patch.handicap_index = saved.handicapIndex;
  if (saved.transport) patch.transport = saved.transport;

  if (!isSupabaseConfigured) {
    const list = loadLocalDirectory();
    let row = saved.registeredPlayerId ? list.find((p) => p.id === saved.registeredPlayerId) : undefined;
    if (!row) row = list.find((p) => p.ghin === ghin);
    if (!row) {
      const byName = list.filter((p) => normalizePlayerName(p.fullName) === normalizePlayerName(fullName));
      if (byName.length === 1) row = byName[0];
    }
    if (!row) {
      row = {
        id: crypto.randomUUID(),
        fullName,
        ghin,
        email,
        handicapIndex: saved.handicapIndex,
        transport: saved.transport,
      };
      list.push(row);
    } else {
      row.fullName = fullName;
      row.ghin = ghin;
      row.email = email;
      if (typeof saved.handicapIndex === "number") row.handicapIndex = saved.handicapIndex;
      if (saved.transport) row.transport = saved.transport;
    }
    saveLocalDirectory(list);
    rememberDirectoryId(row.id);
    return row;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let existing: Record<string, any> | null = null;
  if (saved.registeredPlayerId) {
    const { data } = await supabase.from("registered_players").select("*").eq("id", saved.registeredPlayerId).maybeSingle();
    existing = data;
  }
  if (!existing) {
    const { data } = await supabase.from("registered_players").select("*").eq("ghin", ghin).maybeSingle();
    existing = data;
  }
  if (!existing) {
    const { data } = await supabase.from("registered_players").select("*");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const byName = (data || []).filter((p: Record<string, any>) => normalizePlayerName(p.full_name) === normalizePlayerName(fullName));
    if (byName.length === 1) existing = byName[0];
  }

  if (existing) {
    const { data, error } = await supabase.from("registered_players").update(patch).eq("id", existing.id).select().maybeSingle();
    if (error || !data) {
      console.error("syncDeviceProfileToDirectory update", error?.code);
      return mapRegistered(existing);
    }
    rememberDirectoryId(data.id);
    return mapRegistered(data);
  }

  const { data, error } = await supabase.from("registered_players").insert(patch).select().maybeSingle();
  if (error || !data) {
    // Another device may have inserted the same GHIN first.
    const { data: again } = await supabase.from("registered_players").select("*").eq("ghin", ghin).maybeSingle();
    if (again) {
      rememberDirectoryId(again.id);
      return mapRegistered(again);
    }
    console.error("syncDeviceProfileToDirectory insert", error?.code);
    return null;
  }
  rememberDirectoryId(data.id);
  return mapRegistered(data);
}

export async function rememberPlayerHandicap(
  name: string,
  ghin: string | undefined,
  handicapIndex: number,
  transport?: "walking" | "riding"
): Promise<void> {
  if (!Number.isFinite(handicapIndex)) return;
  const list = await listRegisteredPlayers();
  let match = ghin ? list.find((p) => p.ghin === ghin) : undefined;
  if (!match) {
    const byName = list.filter((p) => normalizePlayerName(p.fullName) === normalizePlayerName(name));
    if (byName.length === 1) match = byName[0];
  }
  if (!match) return;
  if (match.handicapIndex === handicapIndex && (!transport || match.transport === transport)) return;
  if (!isSupabaseConfigured) {
    const local = loadLocalDirectory();
    const row = local.find((p) => p.id === match!.id);
    if (!row) return;
    row.handicapIndex = handicapIndex;
    if (transport) row.transport = transport;
    saveLocalDirectory(local);
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const update: Record<string, any> = { handicap_index: handicapIndex, updated_at: new Date().toISOString() };
  if (transport) update.transport = transport;
  await supabase.from("registered_players").update(update).eq("id", match.id);
}

export function loadBuddyIds(): string[] {
  try {
    const raw = localStorage.getItem(BUDDIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function saveBuddyIds(ids: string[]) {
  localStorage.setItem(BUDDIES_KEY, JSON.stringify([...new Set(ids)]));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRecurring(row: Record<string, any>): RecurringGame {
  const settings = row.settings && typeof row.settings === "object" ? row.settings : {};
  return {
    id: row.id,
    name: row.name,
    courseId: row.course_id,
    teeId: row.tee_id,
    dayOfWeek: Number(row.day_of_week),
    teeTime: row.tee_time || "",
    playerIds: Array.isArray(row.player_ids) ? row.player_ids.filter((id: unknown) => typeof id === "string") : [],
    settings: {
      buyIn: Number(settings.buyIn) || 0,
      ...(Array.isArray(settings.guests) ? { guests: readWeeklyGuests(settings.guests) } : {}),
      ...(explicitPots(settings) || {}),
      stablefordPct: Number(settings.stablefordPct) || 0,
      skinsPct: Number(settings.skinsPct) || 0,
      placePcts: Array.isArray(settings.placePcts) ? settings.placePcts.map((n: unknown) => Number(n) || 0) : [50, 30, 20],
      selectedGames: Array.isArray(settings.selectedGames) ? settings.selectedGames : ["stableford", "skins"],
      nassauFront: Number(settings.nassauFront) || 0,
      nassauBack: Number(settings.nassauBack) || 0,
      nassauOverall: Number(settings.nassauOverall) || 0,
      nassauPress: settings.nassauPress === "two_down" || settings.nassauPress === "pissed" ? settings.nassauPress : "none",
      junkAllowed: !!settings.junkAllowed,
      junkAmount: Number(settings.junkAmount) || 0,
    },
    active: row.active !== false,
    createdDates: Array.isArray(row.created_dates) ? row.created_dates.filter((d: unknown) => typeof d === "string") : [],
    updatedAt: row.updated_at,
  };
}

function loadLocalRecurring(): RecurringGame[] {
  try {
    const raw = localStorage.getItem(LOCAL_RECURRING_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalRecurring(list: RecurringGame[]) {
  localStorage.setItem(LOCAL_RECURRING_KEY, JSON.stringify(list));
}

export async function listRecurringGames(): Promise<RecurringGame[]> {
  if (!isSupabaseConfigured) return loadLocalRecurring();
  const { data, error } = await supabase.from("recurring_games").select("*").order("created_at");
  if (error || !data) {
    console.error("listRecurringGames", error?.code);
    return [];
  }
  return data.map(mapRecurring);
}

export async function saveRecurringGame(
  input: Omit<RecurringGame, "id" | "createdDates" | "updatedAt"> & { id?: string }
): Promise<RecurringGame | null> {
  const payload = {
    name: input.name.trim(),
    course_id: input.courseId,
    tee_id: input.teeId,
    day_of_week: input.dayOfWeek,
    tee_time: input.teeTime || null,
    player_ids: input.playerIds,
    settings: input.settings,
    active: input.active,
    updated_at: new Date().toISOString(),
  };
  if (!isSupabaseConfigured) {
    const list = loadLocalRecurring();
    if (input.id) {
      const row = list.find((g) => g.id === input.id);
      if (!row) return null;
      Object.assign(row, {
        name: payload.name,
        courseId: input.courseId,
        teeId: input.teeId,
        dayOfWeek: input.dayOfWeek,
        teeTime: input.teeTime,
        playerIds: input.playerIds,
        settings: input.settings,
        active: input.active,
      });
      saveLocalRecurring(list);
      return row;
    }
    const created: RecurringGame = {
      id: crypto.randomUUID(),
      name: payload.name,
      courseId: input.courseId,
      teeId: input.teeId,
      dayOfWeek: input.dayOfWeek,
      teeTime: input.teeTime,
      playerIds: input.playerIds,
      settings: input.settings,
      active: input.active,
      createdDates: [],
    };
    list.push(created);
    saveLocalRecurring(list);
    return created;
  }
  if (input.id) {
    const { data, error } = await supabase.from("recurring_games").update(payload).eq("id", input.id).select().maybeSingle();
    if (error || !data) return null;
    return mapRecurring(data);
  }
  const { data, error } = await supabase.from("recurring_games").insert({ ...payload, created_dates: [] }).select().maybeSingle();
  if (error || !data) return null;
  return mapRecurring(data);
}

export async function setRecurringActive(id: string, active: boolean): Promise<boolean> {
  if (!isSupabaseConfigured) {
    const list = loadLocalRecurring();
    const row = list.find((g) => g.id === id);
    if (!row) return false;
    row.active = active;
    saveLocalRecurring(list);
    return true;
  }
  const { error } = await supabase.from("recurring_games").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
  return !error;
}

/** Next date on or after today for this weekday, as YYYY-MM-DD in local time. */
export function nextOccurrenceDate(dayOfWeek: number, today: Date = new Date()): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const delta = (dayOfWeek - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + delta);
  const pad = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

export async function markRecurringCreated(id: string, date: string, expectedDates: string[]): Promise<boolean> {
  const next = [...new Set([...expectedDates, date])];
  if (!isSupabaseConfigured) {
    const list = loadLocalRecurring();
    const row = list.find((g) => g.id === id);
    if (!row) return false;
    if (row.createdDates.includes(date)) return false;
    row.createdDates = next;
    saveLocalRecurring(list);
    return true;
  }
  const { data, error } = await supabase
    .from("recurring_games")
    .update({ created_dates: next, updated_at: new Date().toISOString() })
    .eq("id", id)
    .filter("created_dates", "eq", JSON.stringify(expectedDates))
    .select("id");
  if (error) return false;
  return !!data && data.length > 0;
}

export async function unmarkRecurringCreated(id: string, date: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = loadLocalRecurring();
    const row = list.find((g) => g.id === id);
    if (!row) return;
    row.createdDates = row.createdDates.filter((d) => d !== date);
    saveLocalRecurring(list);
    return;
  }
  const { data } = await supabase.from("recurring_games").select("created_dates").eq("id", id).maybeSingle();
  const dates = Array.isArray(data?.created_dates) ? data.created_dates.filter((d: unknown) => d !== date) : [];
  await supabase.from("recurring_games").update({ created_dates: dates }).eq("id", id);
}
