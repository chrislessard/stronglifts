import {
  type Data,
  type Exercise,
  type Letter,
  type Item,
  recent,
} from "./model";
import { btn, esc, load, previous } from "./view";
export const field = (
  label: string,
  key: string,
  value: string | number,
  attrs = "required",
) =>
  `<label>${label}<input name="${key}" value="${esc(String(value))}" ${attrs}></label>`;
export const rackField = (e: Exercise) =>
  field("Rack position", "rack", e.rack, 'maxlength=48 placeholder="Optional"');
export function weightField(e: Exercise, label: string, optional = false) {
  return `<div id=weight ${e.kind === "Bodyweight" ? "hidden" : ""}>${field(label + (e.kind === "Barbell" ? " · lb/side" : " · lb"), "weight", e.target ?? "", `inputmode=decimal maxlength=24 ${optional ? 'placeholder="Unset"' : "required"} ${e.kind === "Bodyweight" ? "disabled" : ""}`)}<div id=preview></div></div>`;
}
export function form(content: string, label = "Save") {
  return `<form>${content}<p class=danger role=alert></p><button class=primary>${label}</button></form>`;
}
const counts = (row = { sets: 3, reps: 10 }) =>
  "<div class=pair>" +
  field(
    "Sets",
    "sets",
    row.sets,
    "type=number min=1 step=1 inputmode=numeric required",
  ) +
  field(
    "Reps",
    "reps",
    row.reps,
    "type=number min=1 step=1 inputmode=numeric required",
  ) +
  "</div>";
export function settings(d: Data) {
  return `<header>${btn("home", "‹ Home", "quiet")}<strong>Settings</strong></header><h1>Exercises</h1><p>Next working weights · 45 lb bar</p>
 ${d.exercises.map((e) => btn("edit:" + e.id, `<strong>${esc(e.name)}</strong><span>${load(e)}</span><small>Rack · ${esc(e.rack) || "—"}</small>`, "entry")).join("")}
 <h2>Templates</h2>${(["A", "B"] as Letter[]).map((l) => `<section><h3>Workout ${l}</h3>${d.templates[l].map((p) => btn("prescribe:" + l + ":" + p.id, `<span>${esc(d.exercises.find((e) => e.id === p.id)!.name)}</span> ${p.sets} × ${p.reps} ›`, "row wide")).join("")}${btn("add:" + l, "+ Add exercise", "quiet")}</section>`).join("")}
 <h2>Data</h2><div class=pair>${btn("export", "Export JSON")}${btn("import", "Import JSON")}</div><input hidden id=file type=file accept=".json,application/json"><p>Stored on this device. Export before switching devices or sites.</p>`;
}
export const nameField = (s: string) =>
  field("Name", "name", s, "required maxlength=60");
export function picker(d: Data, l: Letter | undefined, q: string) {
  const last = recent(d),
    rows = l ? d.templates[l] : d.draft!.items;
  const all = l
    ? d.exercises
    : [
        ...last.keys(),
        ...d.exercises.filter((e) => !last.has(e.id)).map((e) => e.id),
      ].map((id) => d.exercises.find((e) => e.id === id)!);
  const term = q.trim().toLowerCase();
  const match = all.some((e) => e.name.toLowerCase() === term);
  return (
    (term && !match
      ? btn("new", "Create “" + esc(q.trim()) + "”", "wide accent")
      : "") +
    all
      .filter((e) => e.name.toLowerCase().includes(term))
      .map((e) => {
        const p = last.get(e.id),
          added = rows.some((i) => i.id === e.id);
        return btn(
          "pick:" + e.id,
          `<strong>${esc(e.name)}</strong><span>${added ? "Already added" : p ? "Last · " + load(e, p.outcome!.used) : "No history"}</span>`,
          "entry",
          added ? "disabled" : "",
        );
      })
      .join("")
  );
}
export function review(e: Exercise, isNew: boolean, l?: Letter, p?: Item) {
  return form(
    (isNew
      ? nameField(e.name) +
        "<label>Load type<select name=kind><option>Standard</option><option>Barbell</option><option>Bodyweight</option></select></label>"
      : "<h3>" + esc(e.name) + "</h3>" + previous(p)) +
      counts(p) +
      (l && !isNew
        ? load(e)
        : weightField(e, l ? "Starting weight" : "Today’s load", !!l)) +
      (isNew ? rackField(e) : ""),
    l ? "Add to workout " + l : "Add for this session",
  );
}
export function prescription(d: Data, l: Letter, id: string) {
  return (
    form(counts(d.templates[l].find((p) => p.id === id))) +
    btn("remove:" + l + ":" + id, "Remove from " + l, "danger quiet")
  );
}
