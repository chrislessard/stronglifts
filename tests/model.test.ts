import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  begin,
  step,
  save,
  select,
  finish,
  choices,
  next,
  total,
  validate,
  suggest,
  weekly,
  recent,
  type Draft,
} from "../src/model";
function setup() {
  const d = fresh();
  d.exercises.forEach((e) => (e.target = "15"));
  return d;
}
function run(w: Draft, id: string) {
  select(w, id);
  step(w, "warm", 0);
  step(w, "ready", 0);
  let count = 0;
  while (w.active!.phase === "work") {
    step(w, "work", ++count * 100000);
    if ((w.active!.phase as string) === "rest")
      step(w, "rest", count * 100000 + 50000);
  }
  return count;
}
test("override, abort, repeated B and empty saves", () => {
  const d = fresh();
  assert.equal(suggest(d), "A");
  begin(d, "B");
  d.draft = null;
  assert.deepEqual(d, fresh());
  for (let n = 1; n <= 2; n++) {
    begin(d, "B");
    save(d, 0);
    save(d, 0);
    assert.equal(suggest(d), "A");
    assert.equal(d.history.length, n);
    assert.deepEqual({ ...d, history: [] }, fresh());
  }
});
test("exact side arithmetic and guard", () => {
  const values = choices.map((c) => next("15", c)!);
  assert.deepEqual(values, ["17.5", "20", "15", "10"]);
  assert.deepEqual(values.map(total), ["80", "85", "75", "65"]);
  assert.equal(next("4.999", "−5"), null);
  assert.equal(next("5", "−5"), "0");
  assert.equal(total("0.123456789123456789"), "45.246913578246913578");
});
test("partial save, correction, shared squat and aborted two decisions", () => {
  const d = setup();
  begin(d, "A");
  const w = d.draft!;
  assert.equal(run(w, "0"), 5);
  finish(w, "+2.5");
  step(w, "undo", 0);
  assert.equal(w.items[0].outcome, null);
  finish(w, "+2.5", "12");
  save(d, 0);
  assert.equal(suggest(d), "B");
  assert.deepEqual(
    d.exercises.map((e) => e.target),
    ["17.5", "15", "15", "15", "15"],
  );
  assert.equal(recent(d).get("0")!.outcome!.used, "12");
  const before = structuredClone(d);
  begin(d, "B");
  assert.equal(d.draft!.items[0].target, "17.5");
  assert.equal(run(d.draft!, "4"), 1);
  finish(d.draft!, "+5");
  select(d.draft!, "0");
  step(d.draft!, "abort", 0);
  assert.equal(d.draft!.items[2].outcome!.next, "20");
  run(d.draft!, "0");
  finish(d.draft!, "Repeat", "10");
  assert.equal(d.draft!.items[0].outcome!.next, "17.5");
  d.draft = null;
  assert.deepEqual(d, before);
});
test("timestamps, extension, undo, reload, late rest and stale events", () => {
  const d = setup();
  begin(d, "A");
  let w = d.draft!;
  select(w, "0");
  step(w, "warm", 0);
  step(w, "undo", 1);
  assert.equal(w.active!.phase, "warm");
  step(w, "warm", 0);
  step(w, "ready", 1000);
  step(w, "work", 3000);
  step(w, "undo", 5000);
  step(w, "work", 11000);
  step(w, "work", 11001);
  assert.equal(w.active!.at, 191000);
  step(w, "extend", 12000);
  step(w, "extend", 14000);
  assert.equal(w.active!.at, 251000);
  step(w, "extend", 300000);
  assert.equal(w.active!.at, 330000);
  step(w, "undo", 310000);
  w = validate(JSON.parse(JSON.stringify(d))).draft!;
  step(w, "rest", 260000);
  step(w, "undo", 270000);
  assert.equal(w.active!.at, 251000);
  step(w, "rest", 281000);
  step(w, "work", 306000);
  assert.deepEqual(w.active!.durations, [10000, 25000]);
});
test("weekly gaps, latest shared load, immutable record and validation", () => {
  const d = setup();
  for (const day of [4, 6, 18]) {
    begin(d, suggest(d));
    run(d.draft!, "0");
    finish(d.draft!, "+5");
    save(d, new Date(2027, 0, day).getTime());
  }
  begin(d, "B");
  run(d.draft!, "0");
  finish(d.draft!, "Repeat");
  d.draft = null;
  d.templates.A.shift();
  d.exercises[0].target = null;
  d.exercises[0].name = "Back squat";
  assert.deepEqual(
    [...weekly(d, "0")],
    [
      ["2027-01-04", "20"],
      ["2027-01-18", "25"],
    ],
  );
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))), d);
  assert.throws(() => validate({}));
  const bad = structuredClone(d);
  bad.history[0].items[0].outcome!.durations = [];
  assert.throws(() => validate(bad));
});
