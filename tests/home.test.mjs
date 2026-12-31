import fs from "node:fs";
import assert from "node:assert/strict";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/lib/game-status.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
}).outputText;
const mod = { exports: {} };
new Function("exports", js)(mod.exports);
const { isGameCompleted, localDateString } = mod.exports;

const full = (playerId) => ({
  playerId,
  scores: Array.from({ length: 18 }, (_, i) => ({ hole: i + 1, score: 4 })),
});
const game = (overrides = {}) => ({
  startDate: "2026-12-30",
  endDate: "2026-12-30",
  players: [{ id: "a" }, { id: "b" }],
  rounds: [],
  ...overrides,
});
const today = "2026-12-30";

assert.equal(isGameCompleted(game(), today), false);
assert.equal(isGameCompleted(game({ startDate: "2026-12-31", endDate: "2026-12-31" }), today), false);
assert.equal(isGameCompleted(game({ startDate: "2026-12-29", endDate: "2026-12-29" }), today), true);
assert.equal(isGameCompleted(game({ startDate: "2026-12-29", endDate: "" }), today), true);
assert.equal(isGameCompleted(game({ startDate: "2026-12-29", endDate: "2026-12-31" }), today), false);
assert.equal(isGameCompleted(game({ players: [], rounds: [] }), today), false);
assert.equal(isGameCompleted(game({ rounds: [full("a"), full("b")] }), today), true);
assert.equal(isGameCompleted(game({ rounds: [full("a")] }), today), false);
const partial = full("b");
partial.scores[17].score = null;
assert.equal(isGameCompleted(game({ rounds: [full("a"), partial] }), today), false);
assert.equal(isGameCompleted(game({ startDate: "", endDate: "" }), today), false);
assert.equal(localDateString(new Date(2026, 11, 30, 23, 30)), "2026-12-30");
console.log("ok - home screen completed games");
