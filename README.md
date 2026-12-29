# StrongLifts

A single-user, offline-capable training log. No account or server. The default A/B templates follow the [StrongLifts quick-start guide](https://stronglifts.com/stronglifts-5x5/workout-program/). A typical schedule is three days per week with a rest day between sessions. There is no schedule enforcement.

## First session

1. Open Settings and enter starting weights. Barbell entries are pounds on **one side** of a 45 lb bar. Zero means the empty bar. Standard weights are single values. Bodyweight has no load.
2. Start the suggested workout or choose A or B. Select lifts in any order. Rack notes are shared settings and save immediately. Add lift applies to this session only.
3. Acknowledge your warm-up, tap Start, then Done per set. Complete rest starts the next set immediately. At zero the app waits for you. Sound depends on foreground playback permissions. Do not rely on a locked-screen alert.
4. Choose the next target manually. Use Repeat for missed reps. Edit weight used changes the recorded load for the lift. Progression uses the original prescription. For an accessory the form shows the previous result separately from the editable next load.
5. Complete workout saves finished lifts and rotates even if none were finished. Confirmed abort discards the draft. Undo covers one recent action before save or abort.

Open History beside Settings for charts and the session log. Charts show the last load used per local Monday–Sunday week. Use the arrows to page through weeks and tap a point for details. Gaps indicate no observation. The heading shows the latest performance across the log.

## Run and verify

Use Node 22.13.1 or a compatible Node 22 release, npm and Chrome.

```sh
npm ci
npm run dev
# In a separate shell, or stop dev first
npm test
npm run build
npx playwright install webkit
npm run test:e2e
npm run preview
```

The browser suite starts its own production preview on port 4173. Stop any other preview first. Test data lives in temporary browser profiles. Development mode does not register a service worker. The production build generates a cache list from dist. Use localhost or HTTPS.

## Deploy and back up

Connect GitHub to Cloudflare Pages, selecting only this repository. Use main, repository root, npm run build and dist. No secrets or environment variables are required. The site may be public. Only the static app shell is deployed.

Open the HTTPS URL in Safari and add it to the Home Screen. Launch the installed app online first. Keep using the same installed app and origin. IndexedDB is local to that browser storage context. Safari, the installed app, previews and other devices may have separate data. Clearing site data or losing the device can erase the log.

Export JSON from Settings or Backup & restore on the workout overview. Keep backups private and outside the checkout. Import validates a versioned file before asking to replace the entire local state, including any draft. Export before moving devices, changing origins or removing the app. Updates install when online and activate after old windows close. Reopen online to pick them up.

## Code

- src/model.ts contains the state machine, exact decimal arithmetic, rotation, history and backup checks.
- src/storage.ts stores committed data and the separate draft in one version-checked IndexedDB snapshot. A stale window cannot overwrite newer changes.
- src/main.ts handles events, timestamp display and foreground sound. src/view.ts and src/forms.ts render the screens.
- cache.mjs builds the service worker after Vite emits the production files.
