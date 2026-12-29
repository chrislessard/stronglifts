import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function tap(p: Page, name: string) {
  await p.waitForTimeout(310);
  await button(p, name).click();
}
test("small screens, settings, one set, rack, chart, offline resume", async ({
  page: p,
  context,
}, info) => {
  p.on("pageerror", (err) => console.log(err.message));
  p.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  await p.goto("/");
  await expect(p.locator("h1")).toHaveText("Workout A");
  await expect(p.locator(".charts")).toHaveCount(0);
  await expect(button(p, "Session log")).toHaveCount(0);
  await p.screenshot({ path: info.outputPath("home.png") });
  await tap(p, "History");
  await expect(p.locator("h1")).toHaveText("Workout history");
  await expect(p.locator("article")).toHaveCount(5);
  await p.screenshot({ path: info.outputPath("history.png") });
  await tap(p, "‹ Home");
  await p.setViewportSize({ width: 320, height: 568 });
  expect(await p.evaluate(() => document.body.scrollWidth)).toBe(320);
  await tap(p, "Settings");
  await p.locator(".entry").last().click();
  await p.locator("[name=weight]").fill("15");
  await tap(p, "Save");
  await tap(p, "‹ Home");
  await tap(p, "Workout B");
  await p.locator(".rack").first().click();
  await p.locator("[name=rack]").fill("Unknown (~14)");
  await tap(p, "Save");
  await p.locator(".tile").last().click();
  await tap(p, "✓ Warm-up done");
  await tap(p, "Start");
  await expect(button(p, "Done")).toBeVisible();
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await p.reload();
  await expect(button(p, "Done")).toBeVisible();
  await tap(p, "Done");
  await expect(p.locator(".choice")).toHaveCount(4);
  await p.screenshot({ path: info.outputPath("finish.png") });
  await tap(p, "Edit weight used");
  await p.locator("[name=weight]").fill("10");
  await tap(p, "Save");
  await p.locator(".choice").nth(2).click();
  await tap(p, "✓ Complete workout");
  await tap(p, "History");
  await expect(p.locator("circle")).toHaveCount(1);
  await p.locator(".plot button").click();
  await expect(p.locator("dialog")).toContainText("10 lb/side (65 lb total)");
  await tap(p, "Close");
  await tap(p, "‹ Home");
  await tap(p, "Start workout");
  await expect(p.locator(".rack").first()).toContainText("Unknown (~14)");
  await tap(p, "× Abort workout");
  await tap(p, "Abort workout");
  await tap(p, "Workout B");
  await expect(p.locator(".tile").last()).toContainText(
    "15 lb/side (75 lb total)[10 lb/side (65 lb total)]",
  );
});
test("one-off accessory, export, invalid import and restore", async ({
  page: p,
}) => {
  p.on("pageerror", (err) => console.log(err.message));
  p.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  await p.goto("/");
  await tap(p, "Workout A");
  await tap(p, "+ Add lift");
  await p.locator("[name=filter]").fill("Curl");
  await tap(p, "Create “Curl”");
  await p.locator("[name=sets]").fill("1");
  await p.locator("[name=weight]").fill("3");
  await tap(p, "Add for this session");
  await p.locator(".tile").last().click();
  await tap(p, "✓ Warm-up done");
  await tap(p, "Start");
  await tap(p, "Done");
  await expect(p.locator(".choice").last()).toBeDisabled();
  await p.waitForTimeout(310);
  await p.locator(".choice").first().click();
  await tap(p, "✓ Complete workout");
  await tap(p, "Workout B");
  await expect(p.locator(".tile")).toHaveCount(3);
  await tap(p, "+ Add lift");
  await expect(p.locator(".entry").first()).toContainText("CurlLast · 3 lb");
  await p.locator(".entry").first().click();
  await expect(p.locator("[name=weight]")).toHaveValue("5.5");
  await tap(p, "Close");
  await tap(p, "Backup & restore");
  const download = p.waitForEvent("download");
  await tap(p, "Export JSON");
  const path = await (await download).path();
  await p.locator("#file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(p.locator("dialog")).toContainText("Nothing changed");
  await tap(p, "Close");
  await tap(p, "× Abort workout");
  await tap(p, "Abort workout");
  await tap(p, "Settings");
  await p.locator("#file").setInputFiles(path);
  await tap(p, "Replace all data");
  await expect(p.locator("h1")).toHaveText("Workout B");
});
test("rest alerts, late reload, rapid tap, five sets and undo", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const real = Date.now();
    Date.now = () => real + Number(sessionStorage.getItem("offset"));
    Object.defineProperty(document, "hidden", {
      get: () => sessionStorage.hidden === "1",
    });
    Object.defineProperty(window, "AudioContext", {
      value: class {
        state = "running";
        resume() {
          return Promise.resolve();
        }
        createOscillator() {
          return {
            frequency: {},
            connect(node: AudioNode) {
              return node;
            },
            start() {
              sessionStorage.beeps = String(
                Number(sessionStorage.beeps || 0) + 1,
              );
            },
            stop() {},
          };
        }
        createGain() {
          return {
            gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {},
          };
        }
      },
    });
  });
  const skip = (ms: number) =>
    p.evaluate(
      (n) =>
        (sessionStorage.offset = String(
          Number(sessionStorage.offset || 0) + n,
        )),
      ms,
    );
  const beeps = () => p.evaluate(() => Number(sessionStorage.beeps || 0));
  await p.goto("/");
  await tap(p, "Workout A");
  await p.locator(".tile").first().click();
  await p.locator("[name=weight]").fill("10");
  await tap(p, "Continue to warm-up");
  await tap(p, "✓ Warm-up done");
  await tap(p, "Start");
  await expect(button(p, "Done")).toBeVisible();
  await button(p, "Done").evaluate((b) => (b as HTMLButtonElement).click());
  await expect(button(p, "Done")).toBeVisible();
  await tap(p, "Done");
  await tap(p, "↶ Undo");
  await tap(p, "Done");
  await tap(p, "+30 sec");
  await tap(p, "+30 sec");
  await expect(p.locator("#cue")).toHaveText("Rest");
  await expect(p.locator("#timer")).toHaveText("4:00");
  await skip(240000);
  await expect(p.locator("#cue")).toHaveText("Rest complete");
  expect(await beeps()).toBe(1);
  await tap(p, "Complete rest");
  await tap(p, "Done");
  await expect(p.locator("#timer")).toHaveText("3:00");
  await p.evaluate(() => {
    sessionStorage.hidden = "1";
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await skip(210000);
  await p.evaluate(() => {
    sessionStorage.hidden = "0";
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(p.locator("#cue")).toHaveText("Rest complete");
  await p.reload();
  await expect(p.locator("#cue")).toHaveText("Rest complete");
  expect(await beeps()).toBe(1);
  for (let i = 3; i <= 5; i++) {
    await tap(p, "Complete rest");
    await tap(p, "Done");
  }
  await tap(p, "Repeat 10 lb/side (65 lb total)");
  await tap(p, "↶ Undo");
  await expect(p.locator(".choice")).toHaveCount(4);
  await tap(p, "× Abort lift");
  await tap(p, "Abort lift");
  await expect(p.locator(".tile").first()).not.toContainText("Finished");
});
test("failed transaction retains draft, retry commits once", async ({
  page: p,
}) => {
  await p.goto("/");
  await tap(p, "Workout B");
  await expect(p.locator("h1")).toHaveText("Workout B");
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put;
      const req = put.apply(this, args);
      this.transaction.abort();
      return req;
    };
  });
  await tap(p, "✓ Complete workout");
  await expect(p.locator("dialog")).toContainText("Changes not saved");
  await expect(p.locator("main h1")).toHaveText("Workout B");
  await tap(p, "Retry save");
  await tap(p, "History");
  await tap(p, "Session log");
  await expect(p.locator("dialog h3")).toHaveCount(1);
});
test("shared bodyweight exercise, independent prescriptions and editing", async ({
  page: p,
}) => {
  await p.goto("/");
  await tap(p, "Settings");
  await button(p, "+ Add exercise").first().click();
  await p.locator("[name=filter]").fill("Chin-up");
  await tap(p, "Create “Chin-up”");
  await p.locator("select").selectOption("Bodyweight");
  await tap(p, "Add to workout A");
  await expect(p.locator("dialog")).not.toBeVisible();
  await button(p, "+ Add exercise").last().click();
  await p.locator("dialog .entry").last().click();
  await p.locator("[name=sets]").fill("1");
  await tap(p, "Add to workout B");
  await expect(p.locator("dialog")).not.toBeVisible();
  await expect(p.locator("section").first()).toContainText("3 × 10");
  await tap(p, "‹ Home");
  await tap(p, "Workout B");
  await p.locator(".tile").last().click();
  await tap(p, "✓ Warm-up done");
  await tap(p, "Start");
  await tap(p, "Done");
  await tap(p, "✓ Finish lift");
  await tap(p, "✓ Complete workout");
  await tap(p, "Settings");
  await p.locator("main .entry").last().click();
  await p.locator("[name=name]").fill("Chin-ups");
  await tap(p, "Save");
  await expect(p.locator("section").first()).toContainText("Chin-ups");
  await expect(p.locator("section").last()).toContainText("Chin-ups");
});
