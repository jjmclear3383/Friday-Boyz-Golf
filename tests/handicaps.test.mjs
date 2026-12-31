// Run with: npm test
import fs from "node:fs";
import path from "node:path";
import Module, { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const filenameHere = fileURLToPath(import.meta.url);
const require = createRequire(filenameHere);
const root = path.resolve(path.dirname(filenameHere), "..");
function load(file) {
  const filename = path.resolve(root, file);
  if (require.cache[filename]) return require.cache[filename].exports;
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017, esModuleInterop: true },
  }).outputText;
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  require.cache[filename] = mod;
  mod.require = (id) => {
    if (id.startsWith("@/")) {
      const base = path.join(root, "src", id.slice(2)) + ".ts";
      return load(base);
    }
    if (id.startsWith(".")) return load(path.resolve(path.dirname(filename), id) + ".ts");
    return require(id);
  };
  mod._compile(output, filename);
  return mod.exports;
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("ok - " + name);
  } catch (e) {
    console.error("not ok - " + name);
    throw e;
  }
}
const c = load("src/lib/calculations.ts");
const h = load("src/lib/handicaps.ts");
const holes = Array.from({ length: 18 }, (_, i) => i + 1);
const alloc = (ch) => holes.map((si) => c.strokesOnHole(ch, si));

test("plus 2 gives one stroke on stroke indexes 17 and 18", () => {
  assert.deepEqual(alloc(-2), holes.map((si) => (si >= 17 ? -1 : 0)));
  assert.equal(h.netScore(4, c.strokesOnHole(-2, 18)), 5);
});
test("scratch gets no strokes", () => assert.deepEqual(alloc(0), Array(18).fill(0)));
test("20 receives two strokes on 1-2 and one elsewhere", () => {
  assert.deepEqual(alloc(20), holes.map((si) => (si <= 2 ? 2 : 1)));
});
test("allocation cycles in both directions beyond 18", () => {
  for (let ch = -60; ch <= 60; ch++) {
    const a = alloc(ch);
    assert.equal(a.reduce((x, y) => x + y, 0), ch);
    for (const si of holes) assert.equal(c.netStrokesOnHole(ch, si), a[si - 1]);
  }
  assert.deepEqual(alloc(-20), holes.map((si) => (si >= 17 ? -2 : -1)));
});
test("handicap entry and display preserve plus notation", () => {
  assert.equal(h.parseHandicap("+2"), -2);
  assert.equal(h.parseHandicap("+2.4"), -2.4);
  assert.equal(h.parseHandicap(" -2 "), -2);
  assert.equal(h.parseHandicap("12.4"), 12.4);
  assert.equal(h.parseHandicap(".5"), 0.5);
  assert.equal(h.parseHandicap("0"), 0);
  assert.equal(h.formatHandicap(h.parseHandicap("+0")), "0");
  for (const v of [-4, -2.4, 0, 1, 18.5]) assert.equal(h.parseHandicap(h.formatHandicap(v)), v);
  assert.equal(h.formatHandicap(-2), "+2");
  for (const v of ["", " ", "+", "-", "abc", "2abc", "++2", "Infinity", "1.2.3"]) {
    assert.ok(Number.isNaN(h.parseHandicap(v)), v);
  }
});
test("course handicap conversion keeps the plus sign", () => {
  const tee = { id: "t", name: "t", yards: 6000, rating: 71, slope: 135 };
  assert.equal(c.calculateCourseHandicap(h.parseHandicap("+2"), tee, 72), -3);
  assert.equal(c.calculateCourseHandicap(-2, { ...tee, slope: 113, rating: 72 }, 72), -2);
  assert.equal(c.calculateCourseHandicap(10, { ...tee, slope: 113, rating: 72 }, 72), 10);
  assert.equal(c.calculateCourseHandicap(-1, { ...tee, slope: 113, rating: 75 }, 72), 2);
});

// Reverse the course order so tests depend on stroke index, not hole number.
const course = {
  id: "c", name: "c", location: "", par: 72, tees: [],
  holes: holes.map((n) => ({ number: n, par: 4, strokeIndex: 19 - n, yardsByTee: {} })),
};
const player = (id, courseHandicap) => ({ id, name: id, handicapIndex: courseHandicap ?? 0, teeId: "t", transport: "riding", courseHandicap });
const roundsFor = (players, score = () => 4) => players.map((p) => ({
  playerId: p.id,
  scores: holes.map((n) => ({ hole: n, score: score(p, n) })),
}));

test("Stableford and Skins add strokes for plus players", () => {
  const players = [player("plus", -2), player("scratch", 0)];
  const rounds = roundsFor(players);
  assert.equal(c.calculatePlayerStableford(rounds[0], players[0], course), 34);
  assert.equal(c.calculatePlayerStableford(rounds[1], players[1], course), 36);
  const skins = c.calculateSkins(rounds, players, course);
  assert.equal(skins.holeWinners[1], "scratch");
  assert.equal(skins.holeWinners[2], "scratch");
  assert.equal(skins.holeWinners[3], null);
  assert.equal(skins.skinsCount.scratch, 2);
});

const expected = (ch, n) => 4 - alloc(ch)[19 - n - 1];
function checkMatch(players, format, mode, expectedA, expectedB) {
  const size = players.length / 2;
  const a = players.slice(0, size), b = players.slice(size);
  const A = { id: "A", name: "A", playerIds: a.map((p) => p.id) };
  const B = { id: "B", name: "B", playerIds: b.map((p) => p.id) };
  const match = { id: "m", type: size === 1 ? "1v1" : "2v2", sideA: A, sideB: B, frontAmount: 1, backAmount: 1, overallAmount: 1, format, handicapMode: mode };
  const result = c.calculateNassauMatch(A, B, players, roundsFor(players), course, 1, 1, 1, "none", [], { format, handicapMode: mode });
  const combine = (chs, n) => {
    const nets = chs.map((ch) => expected(ch, n));
    return format === "aggregate" ? nets.reduce((x, y) => x + y, 0) : Math.min(...nets);
  };
  for (const n of holes) {
    assert.equal(result.holes[n - 1].teamANet, combine(expectedA, n));
    assert.equal(result.holes[n - 1].teamBNet, combine(expectedB, n));
    players.forEach((p, i) => {
      const ch = [...expectedA, ...expectedB][i];
      assert.equal(c.nassauMatchStrokes(match, p.id, players, 19 - n), alloc(ch)[19 - n - 1]);
    });
    delete match.handicapMode;
    if (mode === "off_low") {
      const low = Math.min(...players.map((p) => p.courseHandicap));
      assert.equal(c.nassauMatchStrokes(match, players[0].id, players, 19 - n), alloc(players[0].courseHandicap - low)[19 - n - 1]);
    }
    match.handicapMode = mode;
  }
}
test("10 against low man plus 2 receives 12 strokes on indexes 1-12", () => {
  const diff = h.playingHandicap(10, h.lowestHandicap([-2, 10]), "off_low");
  assert.deepEqual(alloc(diff), holes.map((si) => (si <= 12 ? 1 : 0)));
  checkMatch([player("a", -2), player("b", 10)], "best_ball", "off_low", [0], [12]);
});
test("1v1 full handicaps", () => {
  checkMatch([player("a", -2), player("b", 10)], "best_ball", "full", [-2], [10]);
});
for (const format of ["best_ball", "aggregate"]) {
  for (const mode of ["off_low", "full"]) {
    test("2v2 " + format + " " + mode, () => {
      const players = [player("a", -4), player("b", 8), player("c", -1), player("d", 20)];
      if (mode === "full") checkMatch(players, format, mode, [-4, 8], [-1, 20]);
      else checkMatch(players, format, mode, [0, 12], [3, 24]);
    });
  }
}
test("regular positive-handicap behavior is unchanged", () => {
  const legacy = (ch, si) => {
    if (ch <= 0) return 0;
    let n = ch >= si ? 1 : 0;
    if (ch > 18 && si <= ch - 18) n++;
    if (ch > 36 && si <= ch - 36) n++;
    return n;
  };
  for (let ch = 0; ch <= 54; ch++) for (const si of holes) assert.equal(c.strokesOnHole(ch, si), legacy(ch, si));
  checkMatch([player("a", 5), player("b", 10)], "best_ball", "off_low", [0], [5]);
});
console.log(passed + " tests passed");
