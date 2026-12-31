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



const settings = {
  buyIn: 0, stablefordPct: 100, skinsPct: 0, placePcts: [50, 30, 20],
  selectedGames: ["stableford"], nassauFront: 0, nassauBack: 0,
  nassauOverall: 0, nassauPress: "none", junkAllowed: false, junkAmount: 0,
};
const template = (extra = {}) => ({
  name: "Friday game", courseId: "forest-creek-north", teeId: "long",
  dayOfWeek: 5, teeTime: "08:00", playerIds: [], settings: clone(settings),
  active: true, ...extra,
});
const week1 = new Date(2026, 11, 30);
const friday1 = new Date(2027, 0, 1, 20, 0);
const saturday1 = new Date(2027, 0, 2);
const week3 = new Date(2027, 0, 9);

for (const remote of [false, true]) {
  const mode = remote ? "Supabase mock" : "local storage";
  await test(mode + ": every generated week gets a fresh unique code", async () => {
    const env = setup(remote);
    // Recurring templates are kept local here; trip creation uses the selected storage.
    const weekly = env.load("src/lib/directory.ts");
    const recurring = env.load("src/lib/recurring.ts");
    if (remote) {
      const make = async (name) => env.store.createTrip({
        name, startDate: "2027-01-01", endDate: "2027-01-01",
        courseId: "forest-creek-north", selectedTeeId: "long",
        buyIn: 0, stablefordPct: 100, skinsPct: 0,
      });
      const random = Math.random;
      try {
        const codeFor = (v) => {
          Math.random = () => v;
          return env.load("src/lib/calculations.ts").generateInviteCode();
        };
        const firstValue = 0.123456;
        const secondValue = 0.654321;
        const first = await make("first");
        env.db.trips.find((t) => t.id === first.id).invite_code = codeFor(firstValue);
        let calls = 0;
        const previousCode = codeFor(firstValue);
        Math.random = () => (++calls <= 1 ? firstValue : secondValue);
        const second = await make("second");
        assert.notEqual(second.inviteCode, previousCode);
        assert.equal(second.inviteCode, codeFor(secondValue));
      } finally {
        Math.random = random;
      }
      return;
    }

    await weekly.saveRecurringGame(template());
    assert.equal(await recurring.ensureRecurringGames(week1), 1);
    assert.equal(await recurring.ensureRecurringGames(friday1), 0);
    assert.equal(await recurring.ensureRecurringGames(saturday1), 1);
    assert.equal(await recurring.ensureRecurringGames(week3), 1);
    const trips = (await env.store.loadTrips()).filter((t) => t.recurringOccurrence);
    assert.deepEqual(trips.map((t) => t.startDate).sort(), ["2027-01-01", "2027-01-08", "2027-01-15"]);
    const codes = trips.map((t) => t.inviteCode);
    assert.equal(new Set(codes).size, 3);
    for (const code of codes) assert.match(code, /^[A-Z0-9]{6}$/);
    for (const trip of trips) assert.equal(trip.players.length, 0);
  });
}

await test("regular registered players and guests prefill each new week", async () => {
  const env = setup(false);
  localStorage.setItem("friday-boyz-golf-directory", JSON.stringify([
    { id: "r1", fullName: "Regular One", ghin: "1111111", email: "one@example.com", handicapIndex: 9 },
  ]));
  const directory = env.load("src/lib/directory.ts");
  const recurring = env.load("src/lib/recurring.ts");
  await directory.saveRecurringGame(template({
    playerIds: ["r1"],
    settings: { ...clone(settings), guests: [{ name: "Guest One", handicapIndex: -1.5, transport: "walking" }] },
  }));
  await recurring.ensureRecurringGames(week1);
  await recurring.ensureRecurringGames(saturday1);
  const trips = (await env.store.loadTrips()).filter((t) => t.recurringOccurrence);
  assert.equal(trips.length, 2);
  for (const trip of trips) {
    assert.deepEqual(trip.players.map((p) => p.name), ["Regular One", "Guest One"]);
    assert.equal(trip.players[0].ghin, "1111111");
    assert.equal(trip.players[1].handicapIndex, -1.5);
    assert.equal(trip.players[1].transport, "walking");
    assert.ok(trip.recurringOccurrence);
  }
  assert.notEqual(trips[0].players[0].id, trips[1].players[0].id);
});

await test("joining with a code adds only to that week", async () => {
  const env = setup(false);
  const directory = env.load("src/lib/directory.ts");
  const recurring = env.load("src/lib/recurring.ts");
  const { joinGameWithCode } = env.load("src/lib/join-code.ts");
  const t = await directory.saveRecurringGame(template());
  await recurring.ensureRecurringGames(week1);
  await recurring.ensureRecurringGames(saturday1);
  let trips = (await env.store.loadTrips()).filter((t) => t.recurringOccurrence);
  const first = trips.find((x) => x.startDate === "2027-01-01");
  const second = trips.find((x) => x.startDate === "2027-01-08");

  localStorage.setItem("friday-boyz-golf-profile", JSON.stringify({
    fullName: "Signup Player", ghin: "2222222", email: "signup@example.com", handicapIndex: 6,
  }));
  const joined = await joinGameWithCode(" " + second.inviteCode.toLowerCase() + " ");
  assert.equal(joined.trip.id, second.id);
  assert.ok(joined.playerId);
  await joinGameWithCode(second.inviteCode);

  trips = (await env.store.loadTrips()).filter((t) => t.recurringOccurrence);
  assert.deepEqual(trips.find((x) => x.id === first.id).players, []);
  const secondNow = trips.find((x) => x.id === second.id);
  assert.deepEqual(secondNow.players.map((p) => p.name), ["Signup Player"]);
  assert.equal(secondNow.players[0].ghin, "2222222");
  assert.equal((await directory.listRecurringGames()).find((g) => g.id === t.id).playerIds.length, 0);
  assert.equal(await joinGameWithCode("NOPE00"), null);

  localStorage.setItem("friday-boyz-golf-profile", JSON.stringify({
    fullName: "No Index", ghin: "3333333", email: "none@example.com",
  }));
  const needs = await joinGameWithCode(first.inviteCode);
  assert.equal(needs.needsProfileJoin, true);
  assert.equal((await env.store.getTrip(first.id)).players.length, 0);

  await recurring.ensureRecurringGames(week3);
  const third = (await env.store.loadTrips()).find((x) => x.startDate === "2027-01-15");
  assert.equal(third.players.length, 0);
});

await test("per-week edits leave the template and other weeks unchanged; template edits affect future weeks", async () => {
  const env = setup(false);
  const directory = env.load("src/lib/directory.ts");
  const recurring = env.load("src/lib/recurring.ts");
  const t = await directory.saveRecurringGame(template({
    settings: { ...clone(settings), guests: [{ name: "Regular Guest", handicapIndex: 10, transport: "riding" }] },
  }));
  await recurring.ensureRecurringGames(week1);
  await recurring.ensureRecurringGames(saturday1);
  let trips = (await env.store.loadTrips()).filter((t) => t.recurringOccurrence);
  const first = trips.find((x) => x.startDate === "2027-01-01");
  const second = trips.find((x) => x.startDate === "2027-01-08");

  await env.store.removePlayerFromTrip(first.id, first.players[0].id);
  await env.store.addPlayerToTrip(first.id, "Only First Week", 4, "long", "riding");
  assert.deepEqual((await directory.listRecurringGames())[0], { ...t, createdDates: ["2027-01-01", "2027-01-08"] });
  assert.deepEqual((await env.store.getTrip(second.id)).players.map((p) => p.name), ["Regular Guest"]);

  await recurring.ensureRecurringGames(saturday1);
  assert.deepEqual((await env.store.getTrip(first.id)).players.map((p) => p.name), ["Only First Week"]);

  await directory.saveRecurringGame({
    ...t,
    settings: { ...clone(settings), guests: [{ name: "New Regular", handicapIndex: 3, transport: "walking" }] },
  });
  await recurring.ensureRecurringGames(saturday1);
  assert.deepEqual((await env.store.getTrip(first.id)).players.map((p) => p.name), ["Only First Week"]);
  assert.deepEqual((await env.store.getTrip(second.id)).players.map((p) => p.name), ["Regular Guest"]);
  await recurring.ensureRecurringGames(week3);
  trips = (await env.store.loadTrips()).filter((t) => t.recurringOccurrence);
  assert.deepEqual(trips.find((x) => x.startDate === "2027-01-15").players.map((p) => p.name), ["New Regular"]);
});

console.log(passed + " weekly signup tests passed");
