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

await test("validation", () => {
  const { validation: v } = setup(false);
  const good = { fullName: "Alex Smith", ghin: "01234567", email: "alex@example.com" };
  assert.equal(v.validateRegistration(good), null);
  assert.equal(v.validateRegistration({ ...good, ghin: "123456" }), null);
  for (const bad of [
    { fullName: " " }, { ghin: "" }, { ghin: "12ab345" }, { ghin: "-1234567" },
    { email: "" }, { email: "alex" }, { email: "alex@example" }, { email: "a b@example.com" },
  ]) assert.ok(v.validateRegistration({ ...good, ...bad }));
});

for (const remote of [false, true]) {
  await test((remote ? "Supabase mock" : "local storage") + ": create, claim, edit, preserve, remove", async () => {
    const ctx = setup(remote);
    const s = ctx.store;
    const created = await s.registerPlayer("t", {
      fullName: "Casey New", ghin: "01234567", email: "casey@example.com",
      handicapIndex: 5, teeId: "long", transport: "walking",
    });
    assert.equal(created.ok, true);
    assert.deepEqual(await s.getPlayerRegistration("t", created.playerId), {
      fullName: "Casey New", ghin: "01234567", email: "casey@example.com",
    });

    const duplicate = await s.registerPlayer("t", {
      fullName: " alex ", ghin: "12345678", email: "alex@example.com", handicapIndex: 1,
    });
    assert.equal(duplicate.ok, false);

    const claimed = await s.registerPlayer("t", {
      playerId: "a", fullName: "Alex Smith", ghin: "7654321", email: "alex@example.com",
    });
    assert.deepEqual(claimed, { ok: true, playerId: "a" });
    let trip = await s.getTrip("t");
    assert.equal(trip.players.length, 3);
    assert.equal(trip.players.find((p) => p.id === "a").courseHandicap, 10);
    assert.equal(trip.rounds.find((r) => r.playerId === "a").scores[0].score, 5);
    assert.equal(trip.teams.length, 1);
    assert.ok(!JSON.stringify(trip).includes("@example.com") || !remote);
    for (const p of trip.players) assert.equal("email" in p, false);

    const overwrite = await s.registerPlayer("t", {
      playerId: "a", fullName: "Other", ghin: "1111111", email: "other@example.com",
    });
    assert.equal(overwrite.ok, false);

    const edited = await s.registerPlayer("t", {
      playerId: "a", editing: true, fullName: "Alex Smith", ghin: "22222222", email: "new@example.com",
    });
    assert.equal(edited.ok, true);

    await s.saveTeams("t", [...trip.teams, { id: "team2", name: "Second", playerIds: [created.playerId] }]);
    await s.saveScoreGroups("t", []);
    await s.saveScoreGroups("t", [{ id: "g", name: "Group 1", playerIds: ["a", "b"] }]);
    await s.updatePlayerTee("t", "a", "medium");
    await s.updatePlayerDetails("t", "a", { name: "Alex Smith", handicapIndex: 9, teeId: "long", transport: "riding" });
    trip = await s.getTrip("t");
    assert.equal(trip.teams.length, 2);
    assert.equal(trip.players.find((p) => p.id === "a").ghin, "22222222");
    assert.equal((await s.getPlayerRegistration("t", "a")).email, "new@example.com");
    assert.equal((await s.getPlayerRegistration("t", created.playerId)).email, "casey@example.com");

    if (remote) {
      ctx.fail(true);
      const original = console.error;
      console.error = () => {};
      const failed = await s.registerPlayer("t", {
        fullName: "Failed Player", ghin: "1234567", email: "failed@example.com", handicapIndex: 2,
      });
      const failedRename = await s.registerPlayer("t", {
        playerId: "b", fullName: "Blair Changed", ghin: "1234567", email: "blair@example.com",
      });
      console.error = original;
      ctx.fail(false);
      assert.equal(failed.ok, false);
      assert.equal(failedRename.ok, false);
      assert.equal(ctx.db.players.length, 3);
      assert.equal(ctx.db.players.find((p) => p.id === "b").name, "Blair");
    }

    assert.equal(await s.removePlayerFromTrip("t", created.playerId), true);
    if (remote) await assert.rejects(() => s.getPlayerRegistration("t", created.playerId));
    else assert.equal(await s.getPlayerRegistration("t", created.playerId), null);
    assert.equal((await s.getPlayerRegistration("t", "a")).email, "new@example.com");
    const stored = remote ? JSON.stringify(ctx.db) : localStorage.getItem("friday-boyz-golf-trips");
    assert.ok(!stored.includes("casey@example.com"));
  });
}
for (const remote of [false, true]) {
  await test((remote ? "Supabase mock" : "local storage") + ": attach home profile to games", async () => {
    const ctx = setup(remote);
    const s = ctx.store;
    const v = ctx.validation;
    assert.deepEqual(await s.attachSavedProfile("t"), { playerId: null, changed: false });

    v.saveDeviceProfile({ fullName: "  blair ", ghin: "1234567", email: "blair@example.com" });
    assert.deepEqual(await s.attachSavedProfile("t", { playerId: "a" }), { playerId: null, changed: false });
    assert.equal(await s.getPlayerRegistration("t", "a"), null);

    assert.deepEqual(await s.attachSavedProfile("t"), { playerId: "b", changed: true });
    assert.deepEqual(await s.attachSavedProfile("t"), { playerId: "b", changed: false });
    assert.deepEqual(await s.getPlayerRegistration("t", "b"), {
      fullName: "Blair", ghin: "1234567", email: "blair@example.com",
    });

    // A previously registered player keeps their data.
    await s.registerPlayer("t", { playerId: "a", fullName: "Alex", ghin: "7654321", email: "alex@example.com" });

    v.saveDeviceProfile({ ...v.loadSavedProfile(), fullName: "Blair Jones", ghin: "1111111", email: "newblair@example.com" });
    await Promise.all([s.attachSavedProfile("t", { playerId: "b" }), s.attachSavedProfile("t")]);
    assert.equal((await s.getPlayerRegistration("t", "b")).email, "newblair@example.com");
    assert.equal((await s.getPlayerRegistration("t", "a")).email, "alex@example.com");
    let trip = await s.getTrip("t");
    assert.equal(trip.players.length, 2);
    assert.equal(trip.teams.length, 1);
    assert.equal(trip.scoreGroups.length, 1);
    assert.equal(trip.rounds.find((r) => r.playerId === "a").scores[0].score, 5);

    // A newly added matching player receives the profile.
    v.saveDeviceProfile({ fullName: "Casey New", ghin: "22222222", email: "casey@example.com" });
    const added = await s.addPlayerToTrip("t", "Casey New", 4, "long", "riding");
    assert.deepEqual(await s.attachSavedProfile("t", { playerId: added.id }), { playerId: added.id, changed: true });
    assert.equal((await s.getPlayerRegistration("t", added.id)).email, "casey@example.com");

    // Duplicate names are not linked automatically.
    v.saveDeviceProfile({ fullName: "Taylor", ghin: "33333333", email: "taylor@example.com" });
    await s.addPlayerToTrip("t", "Taylor", 4, "long", "riding");
    await s.addPlayerToTrip("t", "Taylor", 5, "long", "riding");
    assert.deepEqual(await s.attachSavedProfile("t"), { playerId: null, changed: false });

    if (remote) {
      v.saveDeviceProfile({ fullName: "Taylor", ghin: "33333333", email: "taylor@example.com" });
      trip = await s.getTrip("t");
      const a = trip.players.find((p) => p.id === "a");
      v.saveDeviceProfile({ fullName: a.name, ghin: "4444444", email: "changed@example.com" });
      ctx.fail(true);
      const failed = await s.attachSavedProfile("t");
      ctx.fail(false);
      assert.ok(failed.error);
      assert.equal((await s.getPlayerRegistration("t", "a")).email, "alex@example.com");
    }
  });
}
console.log(passed + " tests passed");
