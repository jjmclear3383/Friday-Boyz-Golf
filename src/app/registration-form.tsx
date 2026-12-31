"use client";

import { useState } from "react";
import { loadSavedProfile, saveDeviceProfile, validateRegistration, type DeviceProfile } from "@/lib/registration";
import { syncDeviceProfileToDirectory } from "@/lib/directory";

interface Props {
  onCancel: () => void;
  onSaved: (profile: DeviceProfile) => void;
}

const inputClass = "w-full border border-slate-300 rounded-lg px-3 py-3 text-base bg-white";
const labelClass = "block text-sm font-medium text-slate-700 mb-1";

export default function RegistrationForm({ onCancel, onSaved }: Props) {
  const [existing] = useState(() => loadSavedProfile() as DeviceProfile | null);
  const [fullName, setFullName] = useState(existing?.fullName || "");
  const [ghin, setGhin] = useState(existing?.ghin || "");
  const [email, setEmail] = useState(existing?.email || "");
  const [readOnly, setReadOnly] = useState(!!existing);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const invalid = validateRegistration({ fullName, ghin, email });
    if (invalid) return setError(invalid);
    setSaving(true);
    try {
      saveDeviceProfile({ ...existing, fullName, ghin, email });
      await syncDeviceProfileToDirectory();
      onSaved(loadSavedProfile() as DeviceProfile);
    } catch {
      setError("Could not save your information on this device. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const gh = ghin.trim();
  const unusualGhin = /^[0-9]+$/.test(gh) && (gh.length < 7 || gh.length > 8);

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
      <div className="sticky top-0 z-10 bg-white border-b flex items-center justify-between px-4 py-3">
        <h1 className="text-lg font-bold text-slate-800">{existing ? "My Profile" : "Player Registration"}</h1>
        <button type="button" onClick={onCancel} className="text-sm text-green-700 font-medium py-1">
          {readOnly ? "Back" : "Cancel"}
        </button>
      </div>
      <div className="flex-1 p-4">
        {readOnly ? (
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
            <p className="text-sm text-slate-500">Save your information on this device to use in your games. No password is needed.</p>
            <div>
              <label htmlFor="register-name" className={labelClass}>Full name</label>
              <input id="register-name" required autoComplete="name" autoCapitalize="words" className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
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
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={saving} className="w-full bg-green-700 text-white font-semibold py-3 rounded-lg disabled:opacity-50">
              {saving ? "Saving..." : existing ? "Save Changes" : "Register"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
