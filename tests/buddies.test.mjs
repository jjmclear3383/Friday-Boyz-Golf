import fs from "node:fs";
import path from "node:path";
import Module, { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function setup() {
  const memory = new Map();
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, String(v)),
    removeItem: (k) => memory.delete(k),
  };
  const cache = new Map();
  function load(file) {
    const filename = path.resolve(root, file);
    if (cache.has(filename)) return cache.get(filename).exports;
    if (filename.endsWith(path.join("src", "lib", "supabase.ts"))) {
      return { supabase: {}, isSupabaseConfigured: false };
    }
    const mod = new Module(filename);
    mod.filename = filename;
    cache.set(filename, mod);
    mod.require = (id) => {
      if (id.startsWith("@/")) return load(path.join("src", id.slice(2)) + ".ts");
      if (id.startsWith(".")) return load(path.resolve(path.dirname(filename), id) + ".ts");
      return require(id);
    };
    const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017, esModuleInterop: true },
    }).outputText;
    mod._compile(output, filename);
    return mod.exports;
  }
  return {
    directory: load("src/lib/directory.ts"),
    store: load("src/lib/store.ts"),
    recurring: load("src/lib/recurring.ts"),
    memory,
  };
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log("ok - " + name);
  } catch (e) {
    console.error("not ok - " + name);
    throw e;
  }
}

await test("next occurrence is today or the next matching weekday", () => {
  const { directory } = setup();
  // Wednesday Dec 30, 2026
  const wed = new Date(2026, 11, 30);
  assert.equal(wed.getDay(), 3);
  assert.equal(directory.nextOccurrenceDate(3, wed), "2026-12-30");
  assert.equal(directory.nextOccurrenceDate(5, wed), "2027-01-01");
  assert.equal(directory.nextOccurrenceDate(2, wed), "2027-01-05");
});

await test("existing device profile is added to the directory and remembered", async () => {
  const { directory, memory } = setup();
  memory.set("friday-boyz-golf-profile", JSON.stringify({
    fullName: "Justin McLear",
    ghin: "1234567",
    email: "justin@example.com",
    handicapIndex: 8.2,
  }));
  const first = await directory.syncDeviceProfileToDirectory();
  assert.ok(first);
  assert.equal(first.fullName, "Justin McLear");
  const saved = JSON.parse(memory.get("friday-boyz-golf-profile"));
  assert.equal(saved.registeredPlayerId, first.id);
  const again = await directory.syncDeviceProfileToDirectory();
  assert.equal(again.id, first.id);
  const list = await directory.listRegisteredPlayers();
  assert.equal(list.length, 1);
});

await test("directory matches an existing player by GHIN, then by unique name", async () => {
  const { directory, memory } = setup();
  memory.set("friday-boyz-golf-directory", JSON.stringify([
    { id: "p1", fullName: "Alex Smith", ghin: "111", email: "old@example.com" },
    { id: "p2", fullName: "Blair Jones", ghin: "222", email: "blair@example.com" },
  ]));
  memory.set("friday-boyz-golf-profile", JSON.stringify({
    fullName: "Someone Else",
    ghin: "111",
    email: "new@example.com",
  }));
  const byGhin = await directory.syncDeviceProfileToDirectory();
  assert.equal(byGhin.id, "p1");
  assert.equal(byGhin.fullName, "Someone Else");

  memory.set("friday-boyz-golf-profile", JSON.stringify({
    fullName: "Blair Jones",
    ghin: "999",
    email: "blair2@example.com",
  }));
  const byName = await directory.syncDeviceProfileToDirectory();
  assert.equal(byName.id, "p2");
  assert.equal((await directory.listRegisteredPlayers()).length, 2);
});

await test("weekly game creates the next occurrence once and keeps players", async () => {
  const { directory, store, recurring, memory } = setup();
  memory.set("friday-boyz-golf-directory", JSON.stringify([
    { id: "p1", fullName: "Alex Smith", ghin: "111", email: "alex@example.com", handicapIndex: 6.1, transport: "walking" },
  ]));
  const saved = await directory.saveRecurringGame({
    name: "Friday game",
    courseId: "forest-creek-north",
    teeId: "long",
    dayOfWeek: 5,
    teeTime: "08:00",
    playerIds: ["p1"],
    settings: {
      buyIn: 100,
      stablefordPct: 80,
      skinsPct: 20,
      placePcts: [50, 30, 20],
      selectedGames: ["stableford", "skins"],
      nassauFront: 5,
      nassauBack: 5,
      nassauOverall: 5,
      nassauPress: "none",
      junkAllowed: false,
      junkAmount: 1,
    },
    active: true,
  });
  assert.ok(saved);
  const wed = new Date(2026, 11, 30);
  assert.equal(await recurring.ensureRecurringGames(wed), 1);
  assert.equal(await recurring.ensureRecurringGames(wed), 0);
  const trips = await store.loadTrips();
  assert.equal(trips.length, 1);
  assert.equal(trips[0].name, "Friday game");
  assert.equal(trips[0].startDate, "2027-01-01");
  assert.equal(trips[0].players.length, 1);
  assert.equal(trips[0].players[0].name, "Alex Smith");
  assert.equal(trips[0].players[0].ghin, "111");
  assert.equal(trips[0].players[0].handicapIndex, 6.1);
  assert.ok(!(trips[0].teams || []).some((t) => t.id === "__recurring_occurrence__"));

  const occurrences = await store.listTripOccurrences();
  assert.equal(occurrences.length, 1);
  assert.equal(occurrences[0].occurrenceDate, "2027-01-01");

  await store.saveTeams(trips[0].id, [{ id: "team", name: "Team", playerIds: [trips[0].players[0].id] }]);
  const after = await store.listTripOccurrences();
  assert.equal(after.length, 1);
  assert.equal(after[0].recurringGameId, saved.id);

  // Deleting the generated game should not recreate that same date.
  await store.deleteTripIfEmpty(trips[0].id);
  assert.equal(await recurring.ensureRecurringGames(wed), 0);
  assert.equal((await store.loadTrips()).length, 0);
});

await test("paused weekly games are not created", async () => {
  const { directory, store, recurring } = setup();
  const saved = await directory.saveRecurringGame({
    name: "Paused",
    courseId: "forest-creek-north",
    teeId: "long",
    dayOfWeek: 5,
    teeTime: "",
    playerIds: [],
    settings: {
      buyIn: 0, stablefordPct: 100, skinsPct: 0, placePcts: [50, 30, 20],
      selectedGames: ["stableford"], nassauFront: 0, nassauBack: 0, nassauOverall: 0,
      nassauPress: "none", junkAllowed: false, junkAmount: 0,
    },
    active: true,
  });
  await directory.setRecurringActive(saved.id, false);
  assert.equal(await recurring.ensureRecurringGames(new Date(2026, 11, 30)), 0);
  assert.equal((await store.loadTrips()).length, 0);
});

console.log(passed + " buddies tests passed");
