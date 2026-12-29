import "./style.css";
import { load as read, persist } from "./storage";
import {
  begin,
  select,
  step,
  finish,
  save,
  validate,
  recent,
  current,
  remember,
  weekly,
  type Data,
  type Exercise,
  type Letter,
  type Choice,
} from "./model";
import { home, historyScreen, workout, lift, btn, esc, load } from "./view";
import {
  settings,
  field,
  form,
  review,
  picker,
  prescription,
  weightField,
  nameField,
  rackField,
} from "./forms";

const main = document.querySelector("main")!,
  dialog = document.querySelector("dialog")!;
let data: Data,
  page = "home",
  offset = 0,
  busy = false;
let audio: AudioContext | undefined, alarm: number | undefined;
function unlock() {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
  } catch {}
}
function beep() {
  if (audio?.state !== "running") return;
  const oscillator = audio.createOscillator(),
    gain = audio.createGain(),
    t = audio.currentTime;
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.18, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(t + 0.46);
}
function tick() {
  const timer = document.getElementById("timer"),
    a = data?.draft?.active;
  if (!timer || !a) return;
  const now = Date.now(),
    rest = a.phase === "rest";
  const seconds = Math.max(
    0,
    rest ? Math.ceil((a.at - now) / 1000) : Math.floor((now - a.at) / 1000),
  );
  const value =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  if (timer.textContent !== value) timer.textContent = value;
  if (rest && !seconds) {
    const cue = document.getElementById("cue")!;
    if (cue.textContent !== "Rest complete") cue.textContent = "Rest complete";
    if (alarm === a.at && !document.hidden && now - a.at < 1500) beep();
    alarm = undefined;
  }
}
function schedule() {
  const a = data?.draft?.active;
  alarm =
    !document.hidden && a?.phase === "rest" && a.at > Date.now()
      ? a.at
      : undefined;
  tick();
}
document.addEventListener("visibilitychange", schedule);
window.addEventListener("pageshow", schedule);
setInterval(tick, 150);
function render(reset = true) {
  const w = data.draft;
  main.innerHTML = w
    ? w.active
      ? lift(w, w.active.corrected ?? undefined)
      : workout(data, w) + btn("backup", "Backup & restore", "quiet wide")
    : page === "settings"
      ? settings(data)
      : page === "history"
        ? historyScreen(data, offset)
        : home(data);
  schedule();
  if (reset) window.scrollTo(0, 0);
}
function sheet(title: string, html: string, submit?: (f: FormData) => void) {
  dialog.innerHTML = `<header><h2>${esc(title)}</h2>${btn("close", "×", "arrow", 'aria-label="Close"')}</header>${html}`;
  dialog.oncancel = null;
  dialog.onsubmit = (event) => {
    event.preventDefault();
    try {
      submit?.(new FormData(event.target as HTMLFormElement));
    } catch (e) {
      dialog.querySelector("[role=alert]")!.textContent = (e as Error).message;
    }
  };
  dialog.showModal();
  dialog.scrollTop = 0;
  preview();
}
function preview() {
  const input = dialog.querySelector<HTMLInputElement>("[name=weight]");
  if (!input) return;
  const group = input.closest("label")!,
    label = group.firstChild!;
  const kind =
    dialog.querySelector<HTMLSelectElement>("select")?.value ??
    (label.textContent!.includes("/side") ? "Barbell" : "Standard");
  input.disabled = dialog.querySelector<HTMLElement>("#weight")!.hidden =
    kind === "Bodyweight";
  label.textContent =
    label.textContent!.split(" · ")[0] +
    (kind === "Barbell" ? " · lb/side" : " · lb");
  const v = input.value.trim().replace(",", ".");
  dialog.querySelector("#preview")!.innerHTML =
    /^\d+(\.\d+)?$/.test(v) && kind === "Barbell"
      ? load({ kind: "Barbell" } as Exercise, v)
      : "";
}
dialog.oninput = (e) => {
  if ((e.target as HTMLInputElement).name === "filter") filter();
  else preview();
};
function confirmAction(
  title: string,
  message: string,
  action: string,
  label: string,
) {
  sheet(
    title,
    `<p>${message}</p>${btn("close", "Keep training", "wide")}${btn(action, label, "wide danger")}`,
  );
}
let retry: undefined | (() => void);
async function change(edit: (d: Data) => void, reset = true) {
  if (busy) return;
  const copy = structuredClone(data);
  edit(copy);
  busy = true;
  try {
    await persist(copy);
    data = copy;

    dialog.close();
    render(reset);
  } catch (err) {
    retry = () => void change(edit, reset);
    const conflict = err === "conflict";
    sheet(
      "Changes not saved",
      conflict
        ? "<p>Another window updated your log. Reload to use the latest saved state.</p>" +
            btn("reload", "Reload", "primary")
        : "<p>Your last saved state is intact. Check available storage and try again.</p>" +
            btn("retry", "Retry save", "primary"),
    );
  } finally {
    busy = false;
  }
}
const find = (d: Data, id: string) => d.exercises.find((e) => e.id === id)!;
const str = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
function weight(f: FormData) {
  const v = str(f, "weight").replace(",", ".");
  if (!v) {
    if (
      dialog
        .querySelector<HTMLInputElement>("[name=weight]")
        ?.matches(":enabled:required")
    )
      throw Error("Enter a weight.");
    return null;
  }
  if (!/^\d+(\.\d+)?$/.test(v))
    throw Error("Enter a nonnegative weight, such as 17.5.");
  return v;
}
function counts(f: FormData) {
  const sets = +str(f, "sets"),
    reps = +str(f, "reps");
  if (![sets, reps].every((n) => Number.isSafeInteger(n) && n > 0))
    throw Error("Enter whole numbers above zero.");
  return { sets, reps };
}
function name(f: FormData, id: string) {
  const v = str(f, "name");
  if (
    !v ||
    [...data.exercises, ...(data.draft?.items ?? [])].some(
      (e) => e.id !== id && e.name.toLowerCase() === v.toLowerCase(),
    )
  )
    throw Error("Choose a unique exercise name.");
  return v;
}
let template: Letter | undefined;
const query = () =>
  dialog.querySelector<HTMLInputElement>("[name=filter]")!.value;
function filter() {
  dialog.querySelector("#list")!.innerHTML = picker(data, template, query());
}
function add(id?: string) {
  const l = template;
  const ex: Exercise = id
    ? find(data, id)
    : {
        id: crypto.randomUUID(),
        kind: "Standard",
        name: query().trim(),
        target: null,
        rack: "",
      };
  const p = recent(data).get(ex.id);
  sheet(
    l ? "Workout " + l : "This session only",
    review(ex, !id, l, p),
    (f) => {
      const e = { ...ex };
      if (!id) {
        e.name = name(f, e.id);
        e.kind = str(f, "kind") as Exercise["kind"];
        e.rack = str(f, "rack");
      }
      if (!id || !l) e.target = weight(f);
      const row = { id: e.id, ...counts(f) };
      change((d) => {
        if (l) {
          if (!id) d.exercises.push(e);
          d.templates[l].push(row);
        } else {
          remember(d.draft!);
          d.draft!.items.push({ ...e, ...row, outcome: null });
        }
      }, false);
    },
  );
}
function backup() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.download = "stronglifts-" + Date.now() + ".backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
let imported: Data;
document.addEventListener("change", async (event) => {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  (event.target as HTMLInputElement).value = "";
  try {
    imported = validate(JSON.parse(await file.text()));
    sheet(
      "Replace all data?",
      `<p>This replaces your log, settings and draft with the backup (${imported.history.length} workouts).</p>${btn("close", "Cancel", "wide")}${btn("replace", "Replace all data", "danger wide")}`,
    );
  } catch {
    sheet(
      "Invalid backup",
      "<p>Nothing changed. Choose a valid version 1 JSON export.</p>",
    );
  }
});
let lastTap = -Infinity;
document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>(
    "button[data-act]",
  );
  if (!button || button.disabled || busy) return;
  const [act, id, arg] = button.dataset.act!.split(":"),
    l = id as Letter;
  const w = data.draft,
    now = Date.now();
  if (
    ["warm", "ready", "work", "rest", "finish", "save", "select"].includes(act)
  ) {
    if (performance.now() - lastTap < 280) return;
    lastTap = performance.now();
  } else lastTap = -Infinity;
  switch (act) {
    case "close":
      dialog.close();
      break;
    case "retry":
      retry?.();
      break;
    case "reload":
      location.reload();
      break;
    case "history":
    case "settings":
    case "home":
      offset = 0;
      page = act;
      render();
      break;
    case "older":
    case "newer":
      offset += act === "older" ? 5 : -5;
      render(false);
      break;
    case "point": {
      const e = find(data, id);
      sheet(
        e.name,
        "<p>Week of " + arg + "</p>" + load(e, weekly(data, id).get(arg)),
      );
      break;
    }
    case "log":
      sheet(
        "Session log",
        [...data.history]
          .reverse()
          .map(
            (s) =>
              `<section><h3>Workout ${s.letter} · ${new Date(s.ended).toLocaleDateString()}</h3>${s.items.map((i) => `<p>${esc(i.name)} · ${i.sets} × ${i.reps}</p>${load(i, i.outcome!.used)}<small>${i.outcome!.durations.map((t) => t / 1000 + "s").join(" · ")}</small>`).join("") || "No lifts finished"}</section>`,
          )
          .join("") || "<p>Completed workouts will appear here.</p>",
      );
      break;
    case "begin":
      change((d) => begin(d, l));
      break;
    case "abortWorkout":
      confirmAction(
        "Abort workout?",
        "Discard all lifts, timings and pending targets for this workout.",
        "discard",
        "Abort workout",
      );
      break;
    case "discard":
      change((d) => (d.draft = null));
      break;
    case "save":
      change((d) => save(d, now));
      break;
    case "abortLift":
      confirmAction(
        "Abort lift?",
        "Discard only this attempt at " + esc(current(w!).name) + ".",
        "abort",
        "Abort lift",
      );
      break;
    case "select": {
      const i = w!.items.find((i) => i.id === id)!;
      if (i.kind !== "Bodyweight" && !i.target) {
        sheet(
          i.name,
          form(weightField(i, "Working weight"), "Continue to warm-up"),
          (f) => {
            const v = weight(f);
            change((d) => {
              d.draft!.items.find((x) => x.id === id)!.target = v;
              select(d.draft!, id);
            });
          },
        );
      } else change((d) => select(d.draft!, id));
      break;
    }
    case "warm":
    case "ready":
    case "work":
    case "extend":
    case "rest":
    case "undo":
    case "abort":
      if (
        act === "ready" ||
        act === "work" ||
        act === "rest" ||
        act === "extend"
      )
        unlock();
      change((d) => step(d.draft!, act, now), act !== "extend");
      break;
    case "correct": {
      const i = current(w!);
      sheet(
        "Edit weight used",
        form(
          weightField(
            { ...i, target: w!.active!.corrected ?? i.target },
            "Weight used",
          ) +
            "<p>Next weights still use the original target of " +
            load(i) +
            ".</p>",
        ),
        (f) => {
          const v = weight(f)!;
          change((d) => {
            remember(d.draft!);
            d.draft!.active!.corrected = v;
          }, false);
        },
      );
      break;
    }
    case "finish":
      change((d) => finish(d.draft!, id as Choice));
      break;
    case "rack": {
      const i = w!.items.find((i) => i.id === id)!;
      sheet(i.name, form(rackField(i)), (f) =>
        change((d) => {
          const e = find(d, id);
          if (e) e.rack = str(f, "rack");
          for (const snapshot of [d.draft, d.draft?.undo]) {
            const row = snapshot?.items.find((r) => r.id === id);
            if (row) row.rack = str(f, "rack");
          }
        }, false),
      );
      break;
    }
    case "edit": {
      const e = find(data, id);
      sheet(
        e.name,
        form(
          nameField(e.name) +
            weightField(e, "Next weight", true) +
            rackField(e) +
            "<p>Clear the weight to reset it. Past results stay unchanged.</p>",
        ),
        (f) => {
          const update = {
            name: name(f, id),
            rack: str(f, "rack"),
            target: weight(f),
          };
          change((d) => Object.assign(find(d, id), update), false);
        },
      );
      break;
    }
    case "add":
      template = l;
      sheet(
        l ? "Add exercise" : "Add lift",
        field("Name", "filter", "", "maxlength=60 autocomplete=off") +
          "<div id=list></div>",
      );
      filter();
      break;
    case "pick":
    case "new":
      add(id);
      break;
    case "prescribe":
      sheet(find(data, arg).name, prescription(data, l, arg), (f) => {
        const update = counts(f);
        change(
          (d) =>
            Object.assign(
              d.templates[l].find((r) => r.id === arg)!,
              update,
            ),
          false,
        );
      });
      break;
    case "remove":
      change(
        (d) => (d.templates[l] = d.templates[l].filter((r) => r.id !== arg)),
        false,
      );
      break;
    case "backup":
      sheet(
        "Backup & restore",
        btn("export", "Export JSON", "wide") +
          btn("import", "Import JSON", "wide") +
          '<input hidden type=file id=file accept=".json,application/json">',
      );
      break;
    case "export":
      backup();
      break;
    case "import":
      document.getElementById("file")!.click();
      break;
    case "replace":
      page = "home";
      change((d) => Object.assign(d, imported));
      break;
  }
});
read()
  .then((d) => {
    data = d;
    render();
  })
  .catch(() => {
    main.innerHTML =
      "<p>Unable to open local storage. Check Safari storage and reload.</p>" +
      btn("reload", "Reload");
  });
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {
    main.insertAdjacentHTML(
      "beforeend",
      "<p>Offline setup failed. Reload online to retry.</p>",
    );
  });
