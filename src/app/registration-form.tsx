"use client";

import { useEffect, useState } from "react";
import { Trip } from "@/types";
import { FOREST_CREEK_NORTH, getCourseById } from "@/lib/course-data";
import { getPlayerRegistration, registerPlayer } from "@/lib/store";
import { loadSavedProfile, normalizePlayerName, SAVED_PROFILE_KEY, validateRegistration } from "@/lib/registration";

interface Props {
  trip: Trip;
  editPlayerId?: string;
  initialPlayerId?: string;
  onCancel: () => void;
  onSaved: (playerId: string) => Promise<void>;
}

const inputClass = "w-full border border-slate-300 rounded-lg px-3 py-3 text-base bg-white";
const labelClass = "block text-sm font-medium text-slate-700 mb-1";

export default function RegistrationForm({ trip, editPlayerId, initialPlayerId, onCancel, onSaved }: Props) {
  const course = getCourseById(trip.courseId) || FOREST_CREEK_NORTH;
  const editing = !!editPlayerId;
  const [selectedId, setSelectedId] = useState(editPlayerId || initialPlayerId || "");
  const [fullName, setFullName] = useState(() => trip.players.find((p) => p.id === initialPlayerId)?.name || "");
  const [ghin, setGhin] = useState("");
  const [email, setEmail] = useState("");
  const [handicap, setHandicap] = useState("");
  const [teeId, setTeeId] = useState(
    course.tees.some((t) => t.id === trip.selectedTeeId) ? trip.selectedTeeId : course.tees[0].id
  );
  const [transport, setTransport] = useState<"walking" | "riding">("riding");
  const [readOnly, setReadOnly] = useState(editing);
  const [loading, setLoading] = useState(editing);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedProfile] = useState(() => (editing ? null : loadSavedProfile()));

  useEffect(() => {
    if (!editPlayerId) return;
    let active = true;
    getPlayerRegistration(trip.id, editPlayerId)
      .then((profile) => {
        if (!active) return;
        if (!profile) {
          setLoadFailed(true);
          setError("Could not load your profile. Go back and try again.");
        } else {
          setFullName(profile.fullName);
          setGhin(profile.ghin);
          setEmail(profile.email);
        }
      })
      .catch(() => {
        if (active) {
          setLoadFailed(true);
          setError("Could not load your profile. Go back and try again.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [editPlayerId, trip.id]);

  const selected = trip.players.find((p) => p.id === selectedId);
  const alreadyRegistered = !editing && !!selected?.registered;
  const matches = !editing && !selectedId && fullName.trim()
    ? trip.players.filter((p) => normalizePlayerName(p.name) === normalizePlayerName(fullName))
    : [];

  const choosePlayer = (id: string) => {
    const previous = selected;
    setSelectedId(id);
    setError("");
    const player = trip.players.find((p) => p.id === id);
    if (player) setFullName(player.name);
    else if (previous && fullName === previous.name) setFullName("");
  };

  const applySaved = () => {
    if (!savedProfile) return;
    setFullName(savedProfile.fullName);
    setGhin(savedProfile.ghin);
    setEmail(savedProfile.email);
    if (!selectedId) {
      const found = trip.players.filter(
        (p) => !p.registered && normalizePlayerName(p.name) === normalizePlayerName(savedProfile.fullName)
      );
      if (found.length === 1) setSelectedId(found[0].id);
      if (typeof savedProfile.handicapIndex === "number") setHandicap(String(savedProfile.handicapIndex));
      if (savedProfile.transport) setTransport(savedProfile.transport);
    }
    setError("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || loading || loadFailed) return;
    setError("");
    const invalid = validateRegistration({ fullName, ghin, email });
    if (invalid) return setError(invalid);
    if (alreadyRegistered) return;
    if (matches.length > 0) {
      return setError("A player with this name is already in this game. Choose that player above to add your information.");
    }
    const handicapIndex = Number(handicap.trim());
    if (!selectedId && (!handicap.trim() || !Number.isFinite(handicapIndex))) {
      return setError("Enter a valid Handicap Index.");
    }
    setSaving(true);
    try {
      const result = await registerPlayer(trip.id, {
        fullName,
        ghin,
        email,
        playerId: selectedId || undefined,
        editing,
        handicapIndex: selectedId ? undefined : handicapIndex,
        teeId,
        transport,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      try {
        const previous = loadSavedProfile();
        const selectedHandicap = selected ? selected.handicapIndex : handicapIndex;
        localStorage.setItem(
          SAVED_PROFILE_KEY,
          JSON.stringify({
            ...previous,
            fullName: fullName.trim().replace(/\s+/g, " "),
            ghin: ghin.trim(),
            email: email.trim(),
            handicapIndex: selectedHandicap,
            transport: selected ? selected.transport : transport,
          })
        );
      } catch {
        // The profile is still saved in the game if device storage is unavailable.
      }
      await onSaved(result.playerId);
    } catch {
      setError("Could not save your information. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const gh = ghin.trim();
  const unusualGhin = /^[0-9]+$/.test(gh) && (gh.length < 7 || gh.length > 8);

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
      <div className="sticky top-0 z-10 bg-white border-b flex items-center justify-between px-4 py-3">
        <h1 className="text-lg font-bold text-slate-800">{editing ? "My Profile" : "Player Registration"}</h1>
        <button type="button" onClick={onCancel} disabled={saving} className="text-sm text-green-700 font-medium py-1">
          {readOnly ? "Back" : "Cancel"}
        </button>
      </div>
      <div className="flex-1 p-4">
        {loading ? (
          <p className="text-sm text-slate-500">Loading your profile...</p>
        ) : loadFailed ? (
          <p role="alert" className="text-sm text-red-600">{error}</p>
        ) : readOnly ? (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <dl className="space-y-3 text-sm">
              <div><dt className="text-slate-500">Full name</dt><dd className="font-medium text-slate-800 break-words">{fullName}</dd></div>
              <div><dt className="text-slate-500">GHIN number</dt><dd className="font-medium text-slate-800">{ghin}</dd></div>
              <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-800 break-words">{email}</dd></div>
            </dl>
            <button type="button" onClick={() => setReadOnly(false)} className="w-full bg-green-700 text-white font-semibold py-3 rounded-lg">
              Edit Profile
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            {!editing && (
              <>
                <p className="text-sm text-slate-500">
                  Save your information for {trip.name}. No password is needed.
                </p>
                {savedProfile && (
                  <button type="button" onClick={applySaved} className="w-full border border-green-200 text-green-700 font-medium py-2.5 rounded-lg text-sm">
                    Use saved information for {savedProfile.fullName}
                  </button>
                )}
                <div>
                  <label htmlFor="register-player" className={labelClass}>Who are you registering as?</label>
                  <select id="register-player" className={inputClass} value={selectedId} onChange={(e) => choosePlayer(e.target.value)}>
                    <option value="">I&apos;m a new player</option>
                    {trip.players.map((p) => (
                      <option key={p.id} value={p.id} disabled={!!p.registered}>
                        {p.name}{p.registered ? " (already registered)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">Already in this game? Choose yourself to keep your handicap and scores.</p>
                </div>
              </>
            )}
            <div>
              <label htmlFor="register-name" className={labelClass}>Full name</label>
              <input id="register-name" required autoComplete="name" autoCapitalize="words" className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            {matches.map((p) => (
              <div key={p.id} className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                {p.registered ? (
                  <p>{p.name} is already registered. Go back and pick yourself to open your profile.</p>
                ) : (
                  <button type="button" onClick={() => choosePlayer(p.id)} className="text-left font-medium underline">
                    Add my information to existing player {p.name}
                  </button>
                )}
              </div>
            ))}
            <div>
              <label htmlFor="register-ghin" className={labelClass}>GHIN number</label>
              <input id="register-ghin" required type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" className={inputClass} value={ghin} onChange={(e) => setGhin(e.target.value)} />
              <p className="mt-1 text-xs text-slate-500">
                {unusualGhin ? "GHIN numbers are usually 7 or 8 digits. You can still save this number if it is correct." : "Digits only, usually 7 or 8 digits."}
              </p>
            </div>
            <div>
              <label htmlFor="register-email" className={labelClass}>Email</label>
              <input id="register-email" required type="email" inputMode="email" autoComplete="email" autoCapitalize="none" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
              <p className="mt-1 text-xs text-slate-500">Your email is only shown on your profile.</p>
            </div>
            {!selectedId && !editing && (
              <>
                <div>
                  <label htmlFor="register-handicap" className={labelClass}>Handicap Index</label>
                  <input id="register-handicap" required type="number" step="0.1" className={inputClass} value={handicap} onChange={(e) => setHandicap(e.target.value)} placeholder="12.4" />
                </div>
                <div>
                  <label htmlFor="register-tee" className={labelClass}>Tee</label>
                  <select id="register-tee" className={inputClass} value={teeId} onChange={(e) => setTeeId(e.target.value)}>
                    {course.tees.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.yards} yds)</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="register-transport" className={labelClass}>Walking or Riding?</label>
                  <select id="register-transport" className={inputClass} value={transport} onChange={(e) => setTransport(e.target.value as "walking" | "riding")}>
                    <option value="riding">Riding</option>
                    <option value="walking">Walking</option>
                  </select>
                </div>
              </>
            )}
            {alreadyRegistered && <p role="alert" className="text-sm text-red-600">This player is already registered.</p>}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={saving || alreadyRegistered} className="w-full bg-green-700 text-white font-semibold py-3 rounded-lg disabled:opacity-50">
              {saving ? "Saving..." : editing ? "Save Changes" : "Register"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
