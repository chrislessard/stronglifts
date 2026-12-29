import {
  basics,
  weekly,
  total,
  monday,
  recent,
  suggest,
  current,
  choices,
  next,
  type Data,
  type Exercise,
  type Draft,
  type Item,
} from "./model";
export const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const btn = (action: string, label: string, cls = "", extra = "") =>
  `<button type=button data-act="${action}" class="${cls}" ${extra}>${label}</button>`;
export function load(e: Exercise, v = e.target) {
  if (e.kind === "Bodyweight") return "Bodyweight";
  if (v === null) return "<span class=accent>Set weight</span>";
  return `<b>${v}</b> lb${e.kind === "Barbell" ? "/side <span class=muted>(" + total(v) + " lb total)</span>" : ""}`;
}
export const previous = (p?: Item) =>
  p?.outcome?.used != null ? `<small>[${load(p, p.outcome.used)}]</small>` : "";
export const rack = (e: Exercise) =>
  btn("rack:" + e.id, "Rack · " + (esc(e.rack) || "Add"), "quiet rack");
export const week = (offset: number) =>
  new Date(Date.parse(monday(Date.now())) - offset * 604800000)
    .toISOString()
    .slice(0, 10);
export const dateLabel = (s: string) =>
  new Date(s).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
function charts(d: Data, offset: number) {
  const weeks = Array.from({ length: 5 }, (_, i) => week(offset + 4 - i));
  const rows = basics
    .map((_, n) => {
      const e = d.exercises.find((x) => x.id === String(n))!,
        map = weekly(d, e.id);
      const values = weeks.map((w) => map.get(w)),
        nums = values.filter((v) => v !== undefined).map(Number);
      const low = Math.min(...nums),
        high = Math.max(...nums);
      const y = values.map((v) =>
        v === undefined
          ? null
          : high === low
            ? 22
            : 37 - (30 * (+v - low)) / (high - low),
      );
      const graph = y
        .map((v, i) => {
          if (v === null) return "";
          const before = y[i - 1];
          return `${before == null ? "" : `<line x1="${i * 60 - 30}" y1="${before}" x2="${i * 60 + 30}" y2="${v}"/>`}<circle cx="${i * 60 + 30}" cy="${v}" r="3.7"/>`;
        })
        .join("");
      const last = recent(d).get(e.id)?.outcome?.used;
      const axis = (n: number) => {
        const v = values.find((v) => v !== undefined && +v === n)!;
        return (
          "<span><b>" +
          v +
          "</b> <span class=muted>(" +
          total(v) +
          ")</span></span>"
        );
      };
      return `<article><div class=row><strong>${esc(e.name)}</strong><span>${last ? load(e, last) : "—"}</span></div>
 <div class=graph><div class=scale>${nums.length ? (low === high ? axis(low) : axis(high) + axis(low)) : ""}</div><div class=plot><svg viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden=true>${graph}</svg>
 ${values.map((v, i) => (v ? btn("point:" + n + ":" + weeks[i], "", "", `aria-label="${esc(e.name)}, ${weeks[i]}, ${v} lb per side, ${total(v)} lb total"`) : "<span></span>")).join("")}
 ${!nums.length ? "<small>No sets logged</small>" : ""}</div></div></article>`;
    })
    .join("");
  return `<div class=row><h2>Workout history</h2>${btn("log", "Session log", "quiet")}</div><section class=charts>
 <div class=row>${btn("older", "‹", "arrow", 'aria-label="Earlier weeks"')}<small>lb/side (total)</small>${btn("newer", "›", "arrow", 'aria-label="Later weeks" ' + (!offset ? "disabled" : ""))}</div>
 <div class=weeks><span>Week</span>${weeks.map((w) => "<span>" + dateLabel(w) + "</span>").join("")}</div>${rows}</section>`;
}
export function home(d: Data, offset: number) {
  const l = suggest(d);
  return `<header><div class=brand><img width=32 height=32 src="/icon-192.png" alt="">StrongLifts</div>${btn("settings", "Settings", "pill")}</header>
 <section class=hero><div class=eyebrow>Up next</div><h1>Workout <em>${l}</em></h1>
 <p>${d.templates[l].map((r) => esc(d.exercises.find((e) => e.id === r.id)!.name)).join(" · ") || "Open session"}</p>
 ${btn("begin:" + l, "Start workout <span aria-hidden=true>→</span>", "primary launch")}</section>
 <div class=pair>${btn("begin:A", "Workout A")}${btn("begin:B", "Workout B")}</div>
 ${
   d.exercises.some(
     (e) =>
       e.target === null &&
       e.kind !== "Bodyweight" &&
       Object.values(d.templates)
         .flat()
         .some((p) => p.id === e.id),
   )
     ? "<p class=hint>Set starting weights in Settings. Enter 0 for an empty bar.</p>"
     : ""
 }
 ${charts(d, offset)}`;
}
export const undo = (w: Draft) =>
  btn("undo", "↶ Undo", "quiet", w.undo ? "" : "disabled");
export function workout(d: Data, w: Draft) {
  const last = recent(d);
  return `<header>${btn("abortWorkout", "× Abort workout", "danger quiet")}${undo(w)}</header><h1>Workout ${w.letter}</h1>
 <p>${w.items.filter((i) => i.outcome).length} of ${w.items.length} finished · Any order</p>
 ${w.items.map((i) => `<section class=lift>${btn("select:" + i.id, `<span class=row><strong>${esc(i.name)} · ${i.sets} × ${i.reps}</strong><span class=accent>${i.outcome ? "✓ Finished" : "›"}</span></span><span class=weight>${load(i, i.outcome ? i.outcome.used : i.target)}</span>${previous(last.get(i.id))}`, "tile", i.outcome ? "disabled" : "")}${rack(i)}</section>`).join("")}
 ${btn("add", "+ Add lift", "wide")}<footer>${btn("save", "✓ Complete workout", "primary green")}</footer>`;
}
export function lift(w: Draft, corrected?: string) {
  const a = w.active!,
    i = current(w),
    phase = a.phase;
  const used = corrected ?? i.target;
  let content = "",
    actions = "";
  switch (phase) {
    case "warm":
      content = "<h1>Warm-up</h1>" + rack(i);
      actions = btn("warm", "✓ Warm-up done", "primary green");
      break;
    case "ready":
      content = "<h1>Ready</h1>";
      actions = btn("ready", "Start", "primary");
      break;
    case "work":
    case "rest":
      content = `<h2 id=cue>${phase === "work" ? "Working" : "Rest"}</h2><div id=timer></div>`;
      actions =
        phase === "rest"
          ? btn("extend", "+30 sec", "wide") +
            btn("rest", "Complete rest", "primary")
          : btn("work", "Done", "primary");
      break;
    case "finish":
      content = "<h2>Finish lift</h2>";
      if (i.kind === "Bodyweight")
        actions = btn("finish:Done", "✓ Finish lift", "primary green");
      else {
        content +=
          btn("correct", "Edit weight used", "quiet") +
          "<p>Choose next target · Repeat for missed reps</p>";
        actions = choices
          .map((c) => {
            const v = next(i.target, c);
            return btn(
              "finish:" + c,
              `<span>${c}${c === "Repeat" ? "" : i.kind === "Barbell" ? " lb/side" : " lb"}</span><span>${v ? load(i, v) : "Unavailable"}</span>`,
              "choice",
              v ? "" : "disabled",
            );
          })
          .join("");
      }
  }
  return `<header>${btn("abortLift", "× Abort lift", "quiet danger")}${undo(w)}</header><div class="focus ${phase === "finish" ? "finishing" : ""}">
 <div class=eyebrow>${phase === "finish" ? "Weight used" : "Working weight"}</div><h1>${esc(i.name)}</h1><div class=big>${load(i, used)}</div>
 <p>${phase === "rest" ? "Next · " : ""}Set ${Math.min(i.sets, a.durations.length + 1)} of ${i.sets} · ${i.reps} reps</p>
 <div class=phase>${content}</div></div><footer>${actions}</footer>`;
}
