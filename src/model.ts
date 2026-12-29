import { z } from "zod";
export const basics = [
  "Squat",
  "Bench Press",
  "Barbell Row",
  "Overhead Press",
  "Deadlift",
];
export const choices = ["+2.5", "+5", "Repeat", "−5"] as const;
const id = z.string().regex(/^[a-zA-Z0-9-]{1,80}$/);
const weight = z
  .string()
  .regex(/^\d+(\.\d+)?$/)
  .refine((v) => Number.isFinite(+v))
  .nullable();
const kind = z.enum(["Barbell", "Standard", "Bodyweight"]);
const time = z.int().min(0).max(8640000000000000);
const letter = z.enum(["A", "B"]);
const exercise = z.strictObject({
  id,
  name: z.string().trim().min(1).max(60),
  kind,
  rack: z.string().max(48),
  target: weight,
});
const prescription = z.strictObject({
  id,
  sets: z.int().positive(),
  reps: z.int().positive(),
});
const result = z.strictObject({
  used: weight,
  next: weight,
  choice: z.enum([...choices, "Done"]),
  durations: z.array(time),
});
const item = exercise.extend({
  ...prescription.shape,
  outcome: result.nullable(),
});
const active = z.strictObject({
  id,
  corrected: weight.optional(),
  phase: z.enum(["warm", "ready", "work", "rest", "finish"]),
  at: time,
  durations: z.array(time),
});
const frame = z.strictObject({
  letter,
  items: z.array(item),
  active: active.nullable(),
});
const session = z.strictObject({
  letter,
  ended: time,
  week: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  items: z.array(item),
});
const schema = z.strictObject({
  version: z.literal(1),
  exercises: z.array(exercise),
  templates: z.strictObject({
    A: z.array(prescription),
    B: z.array(prescription),
  }),
  history: z.array(session),
  draft: frame.extend({ undo: frame.nullable() }).nullable(),
});
export type Data = z.infer<typeof schema>;
export type Exercise = z.infer<typeof exercise>;
export type Item = z.infer<typeof item>;
export type Letter = "A" | "B";
export type Draft = NonNullable<Data["draft"]>;
export type Choice = z.infer<typeof result>["choice"];
export function fresh(): Data {
  const row = (n: number) => ({
    id: String(n),
    sets: n === 4 ? 1 : 5,
    reps: 5,
  });
  return {
    version: 1,
    exercises: basics.map((name, i) => ({
      id: String(i),
      name,
      kind: "Barbell",
      rack: "",
      target: null,
    })),
    templates: { A: [0, 1, 2].map(row), B: [0, 3, 4].map(row) },
    history: [],
    draft: null,
  };
}
// Scale decimal strings to integers so arbitrary fractional inputs survive additions.
function calculate(value: string, multiplier: number, tenths: number) {
  const [whole, part = ""] = value.split(".");
  const places = Math.max(1, part.length);
  const n =
    BigInt(whole + part.padEnd(places, "0")) * BigInt(multiplier) +
    BigInt(tenths) * 10n ** BigInt(places - 1);
  if (n < 0n) return null;
  const digits = String(n).padStart(places + 1, "0");
  return (digits.slice(0, -places) + "." + digits.slice(-places)).replace(
    /\.?0+$/,
    "",
  );
}
export const total = (v: string) => calculate(v, 2, 450)!;
export function next(v: string | null, c: Choice) {
  if (v === null || c === "Done") return null;
  return c === "Repeat"
    ? v
    : calculate(v, 1, c === "+2.5" ? 25 : c === "+5" ? 50 : -50);
}
export const suggest = (d: Data): Letter =>
  d.history.at(-1)?.letter === "A" ? "B" : "A";
export function recent(d: Data) {
  const map = new Map<string, Item>();
  for (const s of [...d.history].reverse())
    for (const i of s.items) if (!map.has(i.id)) map.set(i.id, i);
  return map;
}
export function monday(now: number) {
  const date = new Date(now);
  const stamp = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - ((date.getDay() + 6) % 7),
  );
  return new Date(stamp).toISOString().slice(0, 10);
}
export function weekly(d: Data, id: string) {
  const points = new Map<string, string>();
  for (const s of d.history) {
    const v = s.items.find((i) => i.id === id)?.outcome?.used;
    if (v != null) points.set(s.week, v);
  }
  return points;
}
export function begin(d: Data, l: Letter) {
  if (d.draft) throw Error("Workout in progress");
  d.draft = {
    letter: l,
    items: d.templates[l].map((p) => ({
      ...d.exercises.find((e) => e.id === p.id)!,
      ...p,
      outcome: null,
    })),
    active: null,
    undo: null,
  };
}
export function remember(d: Draft) {
  const { undo, ...rest } = d;
  d.undo = structuredClone(rest);
}
export const current = (d: Draft) =>
  d.items.find((i) => i.id === d.active?.id)!;
export function select(d: Draft, id: string) {
  const i = d.items.find((i) => i.id === id);
  if (!i || i.outcome || d.active || (!i.target && i.kind !== "Bodyweight"))
    return;
  remember(d);
  d.active = { id, phase: "warm", at: 0, durations: [] };
}
export type Action =
  "warm" | "ready" | "work" | "rest" | "extend" | "undo" | "abort";
export function step(d: Draft, action: Action, now: number) {
  if (action === "undo") {
    if (d.undo) Object.assign(d, d.undo, { undo: null });
    return;
  }
  const a = d.active;
  if (!a) return;
  if (action === "abort") {
    d.active = null;
    d.undo = null;
    return;
  }
  if (action === "extend" ? a.phase !== "rest" : action !== a.phase) return;
  remember(d);
  switch (action) {
    case "warm":
      a.phase = "ready";
      break;
    case "ready":
    case "rest":
      a.phase = "work";
      a.at = now;
      break;
    case "extend":
      a.at = Math.max(now, a.at) + 30000;
      break;
    case "work":
      a.durations.push(Math.max(0, now - a.at));
      a.phase = a.durations.length === current(d).sets ? "finish" : "rest";
      a.at = a.phase === "rest" ? now + 180000 : 0;
  }
}
export function finish(
  d: Draft,
  choice: Choice,
  used = d.active?.corrected ?? current(d).target,
) {
  const i = current(d),
    a = d.active;
  if (a?.phase !== "finish") return;
  const target = next(i.target, choice);
  if (
    i.kind === "Bodyweight"
      ? choice !== "Done" || used !== null
      : !target || !used
  )
    throw Error("Invalid load");
  remember(d);
  i.outcome = { used, next: target, choice, durations: a.durations };
  d.active = null;
}
export function save(d: Data, now: number) {
  const w = d.draft;
  if (!w) return;
  const items = w.items.filter((i) => i.outcome);
  for (const i of items) {
    let ex = d.exercises.find((e) => e.id === i.id);
    if (!ex) {
      ex = { id: i.id, name: i.name, rack: i.rack, kind: i.kind, target: null };
      d.exercises.push(ex);
    }
    ex.target = i.outcome!.next;
  }
  d.history.push({ letter: w.letter, ended: now, week: monday(now), items });
  d.draft = null;
}
export function validate(input: unknown) {
  const d = schema.parse(input);
  function check(ok: unknown) {
    if (!ok) throw Error("Inconsistent backup");
  }
  function unique(rows: { id: string }[]) {
    check(new Set(rows.map((r) => r.id)).size === rows.length);
  }
  unique(d.exercises);
  check(
    new Set(d.exercises.map((e) => e.name.toLowerCase())).size ===
      d.exercises.length,
  );
  const find = (id: string) => d.exercises.find((e) => e.id === id);
  basics.forEach((_, n) => check(find(String(n))?.kind === "Barbell"));
  for (const e of d.exercises)
    check(e.kind !== "Bodyweight" || e.target === null);
  for (const rows of Object.values(d.templates)) {
    unique(rows);
    for (const r of rows) check(find(r.id));
  }
  function verify(items: Item[], saved: boolean) {
    unique(items);
    for (const i of items) {
      const e = find(i.id),
        o = i.outcome,
        body = i.kind === "Bodyweight";
      check(e ? e.kind === i.kind : !saved);
      if (body) check(i.target === null);
      if (saved) check(o);
      if (o) {
        check(
          o.durations.length === i.sets && o.next === next(i.target, o.choice),
        );
        check(
          body
            ? o.choice === "Done" && o.used === null
            : o.choice !== "Done" && i.target && o.used && o.next,
        );
      }
    }
  }
  for (const s of d.history) {
    const date = new Date(s.week);
    check(date.getUTCDay() === 1 && date.toISOString().startsWith(s.week));
    verify(s.items, true);
  }
  for (const w of [d.draft, d.draft?.undo])
    if (w) {
      check(w.letter === d.draft?.letter);
      verify(w.items, false);
      const a = w.active;
      if (a) {
        const i = w.items.find((i) => i.id === a.id)!,
          n = a.durations.length;
        if (a.corrected) check(a.phase === "finish" && i.kind !== "Bodyweight");
        check(i && !i.outcome && (i.target || i.kind === "Bodyweight"));
        check(
          a.phase === "finish"
            ? n === i.sets
            : n < i.sets &&
                (a.phase === "work" || (a.phase === "rest" ? n > 0 : n === 0)),
        );
      }
    }
  return d;
}
