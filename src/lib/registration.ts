export interface RegistrationProfile {
  fullName: string;
  ghin: string;
  email: string;
}

export type RegistrationMap = Record<string, Omit<RegistrationProfile, "fullName">>;

export const REGISTRATION_MARKER = "__player_registrations__";
export const SAVED_PROFILE_KEY = "friday-boyz-golf-profile";

export function normalizePlayerName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function validateRegistration(profile: RegistrationProfile): string | null {
  if (!profile.fullName.trim()) return "Enter your full name.";
  if (!/^[0-9]{1,12}$/.test(profile.ghin.trim())) {
    return "Enter your GHIN number using digits only (usually 7 or 8 digits).";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
    return "Enter a valid email address.";
  }
  return null;
}

interface HiddenRegistrationEntry {
  id: string;
  name: string;
  playerIds: string[];
  registrations: RegistrationMap;
}

export function isRegistrationEntry(entry: unknown): boolean {
  return !!entry && typeof entry === "object" && (entry as { id?: unknown }).id === REGISTRATION_MARKER;
}

export function readRegistrations(raw: unknown): RegistrationMap {
  if (!Array.isArray(raw)) return {};
  const entry = raw.find(isRegistrationEntry) as HiddenRegistrationEntry | undefined;
  const result: RegistrationMap = {};
  if (entry?.registrations && typeof entry.registrations === "object") {
    for (const [id, value] of Object.entries(entry.registrations)) {
      if (value && typeof value.ghin === "string" && typeof value.email === "string") {
        result[id] = { ghin: value.ghin, email: value.email };
      }
    }
  }
  return result;
}

export function registrationEntries(registrations: RegistrationMap): HiddenRegistrationEntry[] {
  if (Object.keys(registrations).length === 0) return [];
  return [{ id: REGISTRATION_MARKER, name: REGISTRATION_MARKER, playerIds: [], registrations }];
}

export function loadSavedProfile(): (RegistrationProfile & { handicapIndex?: number; transport?: "walking" | "riding" }) | null {
  try {
    const raw = localStorage.getItem(SAVED_PROFILE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && typeof p.fullName === "string" && typeof p.ghin === "string" && typeof p.email === "string") return p;
  } catch {
    // Ignore unavailable or unreadable local storage.
  }
  return null;
}

export interface DeviceProfile extends RegistrationProfile {
  handicapIndex?: number;
  transport?: "walking" | "riding";
  // Games and player records previously linked to this device's profile.
  linkedPlayers?: Record<string, string>;
  // Invite signups where the player changed the GHIN for that game only.
  customInvitePlayers?: Record<string, string>;
}

export function saveDeviceProfile(profile: DeviceProfile): void {
  const invalid = validateRegistration(profile);
  if (invalid) throw new Error(invalid);
  localStorage.setItem(SAVED_PROFILE_KEY, JSON.stringify({
    ...profile,
    fullName: profile.fullName.trim().replace(/\s+/g, " "),
    ghin: profile.ghin.trim(),
    email: profile.email.trim(),
  }));
}

export function findProfilePlayer<T extends { id: string; name: string }>(
  players: T[],
  profile: DeviceProfile,
  tripId: string
): T | undefined {
  const linked = profile.linkedPlayers?.[tripId];
  if (linked) {
    const p = players.find((x) => x.id === linked);
    if (p) return p;
  }
  const name = normalizePlayerName(profile.fullName);
  const matches = players.filter((p) => normalizePlayerName(p.name) === name);
  return matches.length === 1 ? matches[0] : undefined;
}
