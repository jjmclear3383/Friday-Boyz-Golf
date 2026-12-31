"use client";

import { useMemo, useState } from "react";
import { formatHandicap } from "@/lib/handicaps";
import { loadBuddyIds, saveBuddyIds, type RegisteredPlayer } from "@/lib/directory";

export default function BuddyPicker({
  directory,
  alreadyNames,
  onAdd,
}: {
  directory: RegisteredPlayer[];
  alreadyNames: string[];
  onAdd: (player: RegisteredPlayer) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [buddyIds, setBuddyIds] = useState<string[]>(() => loadBuddyIds());
  const [busyId, setBusyId] = useState<string | null>(null);

  const taken = useMemo(
    () => new Set(alreadyNames.map((n) => n.trim().replace(/\s+/g, " ").toLowerCase())),
    [alreadyNames]
  );

  const visible = directory
    .filter((p) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return p.fullName.toLowerCase().includes(q) || p.ghin.includes(q);
    })
    .sort((a, b) => {
      const af = buddyIds.includes(a.id) ? 0 : 1;
      const bf = buddyIds.includes(b.id) ? 0 : 1;
      if (af !== bf) return af - bf;
      return a.fullName.localeCompare(b.fullName);
    });

  const toggleBuddy = (id: string) => {
    const next = buddyIds.includes(id) ? buddyIds.filter((x) => x !== id) : [...buddyIds, id];
    setBuddyIds(next);
    saveBuddyIds(next);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div>
        <h2 className="font-semibold text-slate-700">Registered players</h2>
        <p className="text-xs text-slate-500 mt-0.5">Tap a name to add them. Star someone to keep them at the top on this device.</p>
      </div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name or GHIN"
        aria-label="Search registered players"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-base"
      />
      {directory.length === 0 && (
        <p className="text-sm text-slate-500">No registered players yet. Players can register from the home screen.</p>
      )}
      <div className="divide-y border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
        {visible.map((p) => {
          const added = taken.has(p.fullName.trim().replace(/\s+/g, " ").toLowerCase());
          const fav = buddyIds.includes(p.id);
          return (
            <div key={p.id} className="flex items-center gap-2 px-3 py-2">
              <button
                type="button"
                aria-label={fav ? "Remove " + p.fullName + " from my buddies" : "Add " + p.fullName + " to my buddies"}
                onClick={() => toggleBuddy(p.id)}
                className={"text-lg leading-none " + (fav ? "text-amber-500" : "text-slate-300")}
              >
                {fav ? "★" : "☆"}
              </button>
              <button
                type="button"
                disabled={added || busyId === p.id}
                onClick={async () => {
                  setBusyId(p.id);
                  try {
                    await onAdd(p);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="flex-1 text-left disabled:opacity-50"
              >
                <div className="font-medium text-slate-800">{p.fullName}</div>
                <div className="text-xs text-slate-500">
                  GHIN {p.ghin}
                  {typeof p.handicapIndex === "number" ? " · Index " + formatHandicap(p.handicapIndex) : " · Handicap not saved yet"}
                  {added ? " · Added" : ""}
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
