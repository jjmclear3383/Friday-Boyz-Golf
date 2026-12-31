// Run with: npm test
import fs from "node:fs";
import path from "node:path";
import Module, { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function setup(remote) {
  const db = {
    trips: [{ id: "t", name: "Game", course_id: "forest-creek-north", selected_tee_id: "long", teams: [
      { id: "team", name: "Team", playerIds: ["a", "b"] },
      { id: "__score_groups__", name: "__score_groups__", playerIds: [], scoreGroups: [{ id: "g", name: "Group 1", playerIds: ["a", "b"] }] },
    ], nassau_matches: [] }],
    players: [
      { id: "a", trip_id: "t", name: "Alex", handicap_index: 8, tee_id: "long", transport: "riding", course_handicap: 10 },
      { id: "b", trip_id: "t", name: "Blair", handicap_index: 12, tee_id: "long", transport: "walking", course_handicap: 15 },
    ],
    scores: [{ id: "s", trip_id: "t", player_id: "a", hole: 1, score: 5, junk: 1 }],
  };
  let seq = 0;
  let failTripWrite = false;
  const supabase = {
    from(table) {
      let op = "select", payload, single = false;
      const filters = [];
      const run = () => {
        const matches = (r) => filters.every(([k, v]) => r[k] === v);
        if (op === "update" && table === "trips" && failTripWrite) return { data: null, error: { code: "FAIL" } };
        let rows;
        if (op === "insert") {
          rows = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: "new-" + ++seq, ...clone(r) }));
          db[table].push(...rows);
        } else if (op === "update") {
          rows = db[table].filter(matches);
          rows.forEach((r) => Object.assign(r, clone(payload)));
        } else if (op === "delete") {
          rows = db[table].filter(matches);
          db[table] = db[table].filter((r) => !matches(r));
        } else {
          rows = db[table].filter(matches);
        }
        return { data: clone(single ? rows[0] ?? null : rows), error: null };
      };
      const q = {
        select() { return q; },
        order() { return q; },
        eq(k, v) { filters.push([k, v]); return q; },
        insert(v) { op = "insert"; payload = v; return q; },
        update(v) { op = "update"; payload = v; return q; },
        delete() { op = "delete"; return q; },
        single() { single = true; return q; },
        then(resolve, reject) { return Promise.resolve().then(run).then(resolve, reject); },
      };
      return q;
    },
  };

  const memory = new Map();
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, String(v)),
    removeItem: (k) => memory.delete(k),
  };
  if (!remote) {
    localStorage.setItem("friday-boyz-golf-trips", JSON.stringify([{
      id: "t", name: "Game", courseId: "forest-creek-north", selectedTeeId: "long",
      players: [
        { id: "a", name: "Alex", handicapIndex: 8, teeId: "long", transport: "riding", courseHandicap: 10 },
        { id: "b", name: "Blair", handicapIndex: 12, teeId: "long", transport: "walking", courseHandicap: 15 },
      ],
      rounds: [
        { playerId: "a", scores: [{ hole: 1, score: 5, junk: 1 }] },
        { playerId: "b", scores: [] },
      ],
      teams: [{ id: "team", name: "Team", playerIds: ["a", "b"] }],
      scoreGroups: [{ id: "g", name: "Group 1", playerIds: ["a", "b"] }],
      nassauMatches: [],
    }]));
  }

  const cache = new Map();
  function load(file) {
    const filename = path.resolve(root, file);
    if (cache.has(filename)) return cache.get(filename).exports;
    if (filename.endsWith(path.join("src", "lib", "supabase.ts"))) {
      return { supabase, isSupabaseConfigured: remote };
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
    load,
    db,
    store: load("src/lib/store.ts"),
    validation: load("src/lib/registration.ts"),
    fail: (v) => { failTripWrite = v; },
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


const base = {
  name: "Separate pots",
  startDate: "2099-01-01",
  endDate: "2099-01-01",
  courseId: "forest-creek-north",
  selectedTeeId: "long",
  buyIn: 100,
  stablefordPct: 80,
  skinsPct: 20,
  placePcts: [50, 30, 20],
  selectedGames: ["stableford", "skins"],
};

for (const remote of [false, true]) {
  const mode = remote ? "Supabase mock" : "local storage";

  await test(mode + ": distinct pots persist and drive payouts", async () => {
    const env = setup(remote);
    const { store } = env;
    const pots = env.load("src/lib/pots.ts");
    const calc = env.load("src/lib/calculations.ts");
    const created = await store.createTrip({
      ...base,
      ...pots.legacyPotFields({ stablefordBuyIn: 40, skinsBuyIn: 15 }),
    });
    assert.equal(created.stablefordBuyIn, 40);
    assert.equal(created.skinsBuyIn, 15);
    await store.addPlayerToTrip(created.id, "Alex", 0, "long", "riding");
    await store.addPlayerToTrip(created.id, "Blair", 0, "long", "riding");
    await store.addPlayerToTrip(created.id, "Casey", 0, "long", "riding");
    let trip = await store.getTrip(created.id);
    const ids = trip.players.map((p) => p.id);

    await store.saveTeams(created.id, [{ id: "team", name: "Team", playerIds: ids }]);
    await store.saveScoreGroups(created.id, [{ id: "g", name: "Group", playerIds: ids }]);
    await store.attachPlayerRegistration(created.id, ids[0], "1234567", "alex@example.com");
    await store.markTripOccurrence(created.id, { recurringGameId: "weekly", occurrenceDate: "2099-01-01" });
    await store.removePlayerFromTrip(created.id, ids[2]);

    trip = await store.getTrip(created.id);
    assert.equal(trip.stablefordBuyIn, 40);
    assert.equal(trip.skinsBuyIn, 15);
    assert.equal(trip.buyIn, 55);
    assert.ok(!(trip.teams || []).some((t) => t.id === pots.POTS_MARKER));

    const result = pots.calculateGamePots(trip, trip.players.length);
    assert.equal(result.stablefordPot, 80);
    assert.equal(result.skinsPot, 30);
    assert.equal(result.totalPot, 110);
    const stableford = calc.calculateStablefordPayouts(
      [{ playerId: ids[0], pts: 4 }, { playerId: ids[1], pts: 2 }],
      result.stablefordPot,
      [75, 25]
    );
    assert.deepEqual(stableford, { [ids[0]]: 60, [ids[1]]: 20 });

    const rounds = [
      { playerId: ids[0], scores: [{ hole: 1, score: 3 }, { hole: 2, score: 3 }] },
      { playerId: ids[1], scores: [{ hole: 1, score: 4 }, { hole: 2, score: 4 }] },
    ];
    const course = env.load("src/lib/course-data.ts").FOREST_CREEK_NORTH;
    const skins = calc.calculateSkins(rounds, trip.players, course);
    assert.equal(skins.skinsCount[ids[0]] * result.skinsPot / 2, 30);

    assert.equal(await store.updateTripPots(created.id, { stablefordBuyIn: 0, skinsBuyIn: 12.5 }), true);
    trip = await store.getTrip(created.id);
    assert.equal(trip.stablefordBuyIn, 0);
    assert.equal(trip.skinsBuyIn, 12.5);
    const edited = pots.calculateGamePots(trip, trip.players.length);
    assert.equal(edited.stablefordPot, 0);
    assert.equal(edited.skinsPot, 25);
    assert.equal((await store.listTripOccurrences())[0].recurringGameId, "weekly");
    assert.equal((await store.getPlayerRegistration(created.id, ids[0]))?.ghin, "1234567");
    assert.equal(await store.updateTripPots(created.id, { stablefordBuyIn: -1, skinsBuyIn: 5 }), false);
  });

  await test(mode + ": legacy single buy-in remains unchanged until edited", async () => {
    const env = setup(remote);
    const pots = env.load("src/lib/pots.ts");
    const created = await env.store.createTrip(base);
    let trip = await env.store.getTrip(created.id);
    assert.equal(pots.explicitPots(trip), null);
    const legacy = pots.calculateGamePots(trip, 4);
    assert.equal(legacy.separate, false);
    assert.equal(legacy.stablefordPot, 320);
    assert.equal(legacy.skinsPot, 80);
    assert.equal(legacy.totalPot, 400);

    await env.store.saveTeams(created.id, []);
    trip = await env.store.getTrip(created.id);
    assert.equal(pots.explicitPots(trip), null);
    assert.deepEqual(pots.draftFromSource(trip), { stableford: "80", skins: "20" });

    assert.equal(await env.store.updateTripPots(created.id, { stablefordBuyIn: 30, skinsBuyIn: 10 }), true);
    trip = await env.store.getTrip(created.id);
    assert.equal(pots.calculateGamePots(trip, 4).stablefordPot, 120);
    assert.equal(pots.calculateGamePots(trip, 4).skinsPot, 40);
  });
}

await test("draft validation and single selected game", () => {
  const env = setup(false);
  const pots = env.load("src/lib/pots.ts");
  assert.deepEqual(pots.parsePotDraft({ stableford: "", skins: "25" }, ["skins"]).pots,
    { stablefordBuyIn: 0, skinsBuyIn: 25 });
  assert.ok(pots.parsePotDraft({ stableford: "", skins: "25" }, ["stableford", "skins"]).error);
  assert.ok(pots.parsePotDraft({ stableford: "-2", skins: "25" }, ["stableford"]).error);
  assert.ok(pots.parsePotDraft({ stableford: "2.555", skins: "25" }, ["stableford"]).error);
  const single = pots.calculateGamePots({ ...base, selectedGames: ["skins"], stablefordBuyIn: 40, skinsBuyIn: 15 }, 3);
  assert.equal(single.stablefordPot, 0);
  assert.equal(single.skinsPot, 45);
  assert.equal(pots.formatMoney(12.5), "$12.50");
});

await test("weekly games carry separate pots and retain legacy fallback", async () => {
  const env = setup(false);
  const directory = env.load("src/lib/directory.ts");
  const recurring = env.load("src/lib/recurring.ts");
  const pots = env.load("src/lib/pots.ts");
  const settings = {
    buyIn: 100, stablefordPct: 80, skinsPct: 20, placePcts: [50, 30, 20],
    selectedGames: ["stableford", "skins"], nassauFront: 0, nassauBack: 0,
    nassauOverall: 0, nassauPress: "none", junkAllowed: false, junkAmount: 0,
  };
  const common = {
    courseId: "forest-creek-north", teeId: "long", dayOfWeek: 5,
    teeTime: "", playerIds: [], active: true,
  };
  await directory.saveRecurringGame({
    ...common, name: "New weekly",
    settings: { ...settings, ...pots.legacyPotFields({ stablefordBuyIn: 50, skinsBuyIn: 10 }) },
  });
  await directory.saveRecurringGame({ ...common, name: "Old weekly", settings });
  assert.equal(await recurring.ensureRecurringGames(new Date(2026, 11, 30)), 2);
  const trips = await env.store.loadTrips();
  const fresh = trips.find((t) => t.name === "New weekly");
  const old = trips.find((t) => t.name === "Old weekly");
  assert.equal(fresh.stablefordBuyIn, 50);
  assert.equal(fresh.skinsBuyIn, 10);
  assert.equal(pots.explicitPots(old), null);
  assert.equal(pots.calculateGamePots(old, 2).stablefordPot, 160);
  assert.equal(pots.calculateGamePots(old, 2).skinsPot, 40);
});

await test("weekly Supabase settings preserve separate pots", async () => {
  const env = setup(true);
  // Load a separate directory module against a minimal recurring-games query.
  const fsModule = await import("node:fs");
  const Module = (await import("node:module")).default;
  const file = new URL("../src/lib/directory.ts", import.meta.url);
  const row = {
    id: "w", name: "Weekly", course_id: "forest-creek-north", tee_id: "long",
    day_of_week: 5, player_ids: [], active: true, created_dates: [],
    settings: { ...base, stablefordBuyIn: 35, skinsBuyIn: 0 },
  };
  const q = {
    select() { return q; },
    order() { return q; },
    then(resolve) { return Promise.resolve({ data: [row], error: null }).then(resolve); },
  };
  const mod = new Module(file.pathname);
  mod.require = (id) => {
    if (id === "./supabase") return { isSupabaseConfigured: true, supabase: { from() { return q; } } };
    return env.load("src/lib/" + id.replace("./", "") + ".ts");
  };
  const tsModule = (await import("typescript")).default;
  mod._compile(tsModule.transpileModule(fsModule.readFileSync(file, "utf8"), {
    compilerOptions: { module: tsModule.ModuleKind.CommonJS, target: tsModule.ScriptTarget.ES2017 },
  }).outputText, file.pathname);
  const [game] = await mod.exports.listRecurringGames();
  assert.equal(game.settings.stablefordBuyIn, 35);
  assert.equal(game.settings.skinsBuyIn, 0);
});

console.log(passed + " pot tests passed");
