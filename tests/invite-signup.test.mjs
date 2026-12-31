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
        maybeSingle() { single = true; return q; },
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



const today = "2026-12-30";
async function makeWeek(env, date = "2027-01-01") {
  const trip = await env.store.createTrip({
    name: "Friday game", startDate: date, endDate: date,
    courseId: "forest-creek-north", selectedTeeId: "long",
    buyIn: 0, stablefordPct: 100, skinsPct: 0,
  });
  await env.store.markTripOccurrence(trip.id, { recurringGameId: "weekly", occurrenceDate: date });
  return env.store.getTrip(trip.id);
}

await test("existing shared links and entered codes resolve to the same code", () => {
  const inv = setup(false).load("src/lib/invite-signup.ts");
  assert.equal(inv.inviteCodeFromSearch("?code=ABC123"), "ABC123");
  assert.equal(inv.inviteCodeFromSearch("?other=1&code=abc123"), "ABC123");
  assert.equal(inv.inviteCodeFromSearch(""), "");
  assert.equal(inv.parseInviteCode(" abc123 "), "ABC123");
  assert.equal(inv.parseInviteCode("https://example.com/?code=ABC123"), "ABC123");
  assert.equal(inv.parseInviteCode("HTTPS://EXAMPLE.COM/?CODE=ABC123"), "ABC123");
  assert.equal(inv.formatInviteTime("08:05"), "8:05 AM");
  assert.equal(inv.formatInviteTime("13:30"), "1:30 PM");
});

for (const remote of [false, true]) {
  await test((remote ? "Supabase mock" : "local storage") + ": prefill, confirm signup, and recognize existing player", async () => {
    const env = setup(remote);
    const inv = env.load("src/lib/invite-signup.ts");
    const first = await makeWeek(env);
    const second = await makeWeek(env, "2027-01-08");

    const weekly = {
      id: "weekly", name: "Friday game", course_id: "forest-creek-north", tee_id: "long",
      day_of_week: 5, tee_time: "08:00", player_ids: [], settings: {}, active: true, created_dates: [],
    };
    if (remote) {
      env.db.recurring_games = [weekly];
      env.db.registered_players = [{
        id: "r", full_name: "Alex Jones", ghin: "01234567", email: "alex@example.com",
        handicap_index: -2, transport: "walking",
      }];
    } else {
      localStorage.setItem("friday-boyz-golf-recurring", JSON.stringify([{ id: "weekly", teeTime: "08:00" }]));
      localStorage.setItem("friday-boyz-golf-directory", JSON.stringify([{
        id: "r", fullName: "Alex Jones", ghin: "01234567", email: "alex@example.com",
        handicapIndex: -2, transport: "walking",
      }]));
    }
    localStorage.setItem("friday-boyz-golf-profile", JSON.stringify({
      fullName: "Alex Jones", ghin: "01234567", email: "alex@example.com", registeredPlayerId: "r",
    }));

    const opened = await inv.resolveInvite(first.inviteCode, today);
    assert.equal(opened.kind, "form");
    assert.equal(opened.context.trip.id, first.id);
    assert.equal(opened.context.teeTime, "08:00");
    assert.deepEqual(opened.draft, { name: "Alex Jones", handicap: "+2", ghin: "01234567", transport: "walking" });
    assert.equal((await env.store.getTrip(first.id)).players.length, 0);

    const invalid = await inv.submitInviteSignup(opened.context, { ...opened.draft, name: "", handicap: "" }, today);
    assert.equal(invalid.ok, false);
    assert.ok(invalid.errors.name && invalid.errors.handicap);

    const submitted = await inv.submitInviteSignup(
      opened.context, { ...opened.draft, name: "Alexander Jones", handicap: "4.5" }, today
    );
    assert.equal(submitted.ok, true);
    assert.equal(submitted.player.name, "Alexander Jones");
    assert.equal(submitted.player.handicapIndex, 4.5);
    assert.equal(JSON.parse(localStorage.getItem(inv.DEVICE_IDENTITY_KEY))[first.id], submitted.player.id);
    assert.equal(JSON.parse(localStorage.getItem("friday-boyz-golf-profile"))[ "linkedPlayers" ][first.id], submitted.player.id);
    assert.match(inv.confirmationMessage(submitted.context), /You're signed up for Friday game on .*January 1, 2027 at Forest Creek/);
    assert.equal((await env.store.getTrip(second.id)).players.length, 0);

    const again = await inv.resolveInvite(first.inviteCode, today);
    assert.equal(again.kind, "already");
    assert.equal(again.player.id, submitted.player.id);
    const duplicate = await inv.submitInviteSignup(opened.context, opened.draft, today);
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.already, true);
    assert.equal((await env.store.getTrip(first.id)).players.length, 1);

    assert.equal((await inv.resolveInvite(first.inviteCode, "2027-01-02")).kind, "already");
    assert.equal((await inv.resolveInvite(second.inviteCode, "2027-01-09")).kind, "expired");
    assert.equal((await inv.resolveInvite("BAD999", today)).kind, "invalid");
    assert.equal((await inv.resolveInvite("", today)).kind, "invalid");
  });
}

await test("guest invite form starts empty and duplicate names show an inline error", async () => {
  const env = setup(false);
  const inv = env.load("src/lib/invite-signup.ts");
  const trip = await makeWeek(env);
  await env.store.addPlayerToTrip(trip.id, "Existing Player", 3, "long", "riding");
  const opened = await inv.resolveInvite(trip.inviteCode, today);
  assert.equal(opened.kind, "form");
  assert.deepEqual(opened.draft, { name: "", handicap: "", ghin: "", transport: "riding" });
  const result = await inv.submitInviteSignup(opened.context,
    { name: "existing player", handicap: "0", ghin: "", transport: "riding" }, today);
  assert.equal(result.ok, false);
  assert.ok(result.errors.name);
  assert.ok(inv.validateSignup({ name: "Guest", handicap: "0", ghin: "abc", transport: "riding" }).ghin);

  const normal = await env.store.createTrip({
    name: "One-time game", startDate: "2027-01-01", endDate: "2027-01-01",
    courseId: "forest-creek-north", selectedTeeId: "long",
    buyIn: 0, stablefordPct: 100, skinsPct: 0,
  });
  assert.equal((await inv.resolveInvite(normal.inviteCode, today)).kind, "legacy");
});

for (const remote of [false, true]) {
  for (const ghin of ["7654321", ""]) {
    await test((remote ? "Supabase mock" : "local storage") + ": opening game preserves edited GHIN (" + (ghin || "blank") + ")", async () => {
      const env = setup(remote);
      const inv = env.load("src/lib/invite-signup.ts");
      const trip = await makeWeek(env);
      if (remote) {
        env.db.recurring_games = [];
        env.db.registered_players = [];
      }
      localStorage.setItem("friday-boyz-golf-profile", JSON.stringify({
        fullName: "Alex Jones", ghin: "01234567", email: "alex@example.com",
      }));
      const opened = await inv.resolveInvite(trip.inviteCode, today);
      const submitted = await inv.submitInviteSignup(opened.context,
        { name: "Alex Jones", handicap: "5", ghin, transport: "riding" }, today);
      assert.equal(submitted.ok, true);
      const attached = await env.store.attachSavedProfile(trip.id);
      assert.equal(attached.changed, false);
      const player = (await env.store.getTrip(trip.id)).players.find((p) => p.id === submitted.player.id);
      assert.equal(player.ghin || "", ghin);
    });
  }
}

console.log(passed + " invite signup tests passed");
