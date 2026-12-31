"use client";

import { useRef, useState } from "react";
import type { Player } from "@/types";
import { formatHandicap } from "@/lib/handicaps";
import {
  confirmationMessage,
  formatInviteDate,
  formatInviteTime,
  submitInviteSignup,
  validateSignup,
  type InviteResolution,
  type SignupContext,
  type SignupDraft,
  type SignupErrors,
} from "@/lib/invite-signup";

export type InviteView =
  | { kind: "loading" }
  | { kind: "error"; message: string; retryCode?: string }
  | Exclude<InviteResolution, { kind: "legacy" } | { kind: "invalid" } | { kind: "expired" }>
  | { kind: "confirmed"; context: SignupContext; player: Player; already: boolean };

export default function InviteSignup({
  view,
  onConfirmed,
  onGoToGame,
  onHome,
  onRetry,
}: {
  view: InviteView;
  onConfirmed: (view: Extract<InviteView, { kind: "confirmed" }>) => void;
  onGoToGame: (tripId: string, playerId: string) => void;
  onHome: () => void;
  onRetry: (code: string) => void;
}) {
  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50">
      <div className="bg-green-800 text-white px-6 py-5 text-center">
        <h1 className="text-xl font-bold">{view.kind === "confirmed" ? "Registration confirmation" : "Join weekly game"}</h1>
      </div>
      <div className="flex-1 p-4 space-y-4">
        {view.kind === "loading" && <p role="status" className="text-center text-slate-600 py-10">Opening your invitation...</p>}
        {view.kind === "error" && (
          <div className="bg-white border border-red-200 rounded-xl p-4 space-y-4">
            <p role="alert" className="text-red-700">{view.message}</p>
            {view.retryCode && (
              <button type="button" onClick={() => onRetry(view.retryCode!)} className="w-full bg-green-700 text-white rounded-lg py-3 font-semibold">
                Try again
              </button>
            )}
            <button type="button" onClick={onHome} className="w-full border border-slate-300 rounded-lg py-3 font-medium">
              Back to home
            </button>
          </div>
        )}
        {(view.kind === "form" || view.kind === "confirmed" || view.kind === "already") && (
          <GameContext context={view.context} />
        )}
        {view.kind === "form" && (
          <SignupForm context={view.context} initial={view.draft} onConfirmed={onConfirmed} onHome={onHome} />
        )}
        {view.kind === "confirmed" && (
          <div className="space-y-4">
            <div role="status" className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-3">
              <h2 className="text-lg font-bold text-green-900">
                {view.already ? "You're already signed up" : "Registration confirmed"}
              </h2>
              <p className="text-green-900">{confirmationMessage(view.context)}</p>
              <div className="text-sm text-green-800">
                <div className="font-semibold break-words">{view.player.name}</div>
                <div>Handicap Index: {formatHandicap(view.player.handicapIndex)}</div>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="font-semibold text-slate-700 mb-2">Also signed up</h3>
              {view.context.trip.players.filter((p) => p.id !== view.player.id).length > 0 ? (
                <ul className="divide-y text-sm text-slate-700">
                  {view.context.trip.players.filter((p) => p.id !== view.player.id).map((p) => (
                    <li key={p.id} className="py-2 break-words">{p.name}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No other players have signed up yet.</p>
              )}
            </div>
            <button type="button" onClick={() => onGoToGame(view.context.trip.id, view.player.id)} className="w-full bg-green-700 text-white font-semibold py-3 rounded-xl">
              Go to game
            </button>
            <button type="button" onClick={onHome} className="w-full text-slate-600 py-2 text-sm">Back to home</button>
          </div>
        )}
      </div>
    </div>
  );
}

function GameContext({ context }: { context: SignupContext }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h2 className="text-lg font-bold text-slate-800 break-words">{context.trip.name}</h2>
      <div className="text-sm text-slate-600 mt-1">{context.courseName}</div>
      <div className="text-sm text-slate-600">
        {formatInviteDate(context.trip.startDate)}
        {context.teeTime ? " · " + formatInviteTime(context.teeTime) : ""}
      </div>
    </div>
  );
}

function SignupForm({
  context,
  initial,
  onConfirmed,
  onHome,
}: {
  context: SignupContext;
  initial: SignupDraft;
  onConfirmed: (view: Extract<InviteView, { kind: "confirmed" }>) => void;
  onHome: () => void;
}) {
  const [draft, setDraft] = useState<SignupDraft>(initial);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const inputClass = "w-full border border-slate-300 rounded-lg px-3 py-3 text-base";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const invalid = validateSignup(draft);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    busy.current = true;
    setSaving(true);
    try {
      const result = await submitInviteSignup(context, draft);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      onConfirmed({ kind: "confirmed", context: result.context, player: result.player, already: result.already });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
      <h2 className="font-semibold text-slate-700">Add Player</h2>
      <div>
        <label htmlFor="invite-name" className="block text-sm font-medium text-slate-700 mb-1">Name</label>
        <input id="invite-name" autoComplete="name" value={draft.name} onChange={(e) => { setDraft({ ...draft, name: e.target.value }); setErrors((prev) => ({ ...prev, name: undefined })); }}
          aria-invalid={!!errors.name} aria-describedby={errors.name ? "invite-name-error" : undefined} className={inputClass} />
        {errors.name && <p id="invite-name-error" role="alert" className="text-sm text-red-600 mt-1">{errors.name}</p>}
      </div>
      <div>
        <label htmlFor="invite-handicap" className="block text-sm font-medium text-slate-700 mb-1">Handicap Index</label>
        <input id="invite-handicap" placeholder="12.4 or +2" value={draft.handicap} onChange={(e) => { setDraft({ ...draft, handicap: e.target.value }); setErrors((prev) => ({ ...prev, handicap: undefined })); }}
          aria-invalid={!!errors.handicap} aria-describedby={errors.handicap ? "invite-handicap-error" : undefined} className={inputClass} />
        <p className="text-xs text-slate-500 mt-1">For a plus handicap, enter +2 or +2.4.</p>
        {errors.handicap && <p id="invite-handicap-error" role="alert" className="text-sm text-red-600 mt-1">{errors.handicap}</p>}
      </div>
      <div>
        <label htmlFor="invite-ghin" className="block text-sm font-medium text-slate-700 mb-1">GHIN (optional)</label>
        <input id="invite-ghin" inputMode="numeric" value={draft.ghin} onChange={(e) => { setDraft({ ...draft, ghin: e.target.value }); setErrors((prev) => ({ ...prev, ghin: undefined })); }}
          aria-invalid={!!errors.ghin} aria-describedby={errors.ghin ? "invite-ghin-error" : undefined} className={inputClass} />
        {errors.ghin && <p id="invite-ghin-error" role="alert" className="text-sm text-red-600 mt-1">{errors.ghin}</p>}
      </div>
      <fieldset>
        <legend className="block text-sm font-medium text-slate-700 mb-2">Walking or Riding?</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["walking", "riding"] as const).map((t) => (
            <label key={t} className={"flex items-center justify-center gap-2 border rounded-lg px-3 py-2 " + (draft.transport === t ? "border-green-600 bg-green-50" : "border-slate-200")}>
              <input type="radio" name="invite-transport" checked={draft.transport === t} onChange={() => setDraft({ ...draft, transport: t })} className="accent-green-700" />
              <span className="text-sm capitalize">{t}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {errors.form && <p role="alert" className="text-sm text-red-600">{errors.form}</p>}
      <button type="submit" disabled={saving} className="w-full bg-green-700 text-white font-semibold py-3 rounded-xl disabled:opacity-50">
        {saving ? "Adding..." : "Add Player"}
      </button>
      <button type="button" disabled={saving} onClick={onHome} className="w-full text-slate-600 py-2 text-sm">Back to home</button>
    </form>
  );
}
