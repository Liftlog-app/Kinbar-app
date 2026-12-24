# Lift Log: project guide for agents

Lift Log is a strength-training tracker for Android, iPhone and the web. The goal is to become the best lifting app in the stores: the one that coaches every set, not just records it. The owner is Nheil, a college student and lifter who will also grow it through his gym social media.

## How the app is built

- **One file is the whole app:** `src/index.html` (HTML + CSS + JavaScript, no framework, no build step). Edit only this file for app changes.
- **Generated copies (never edit by hand):** run `python3 scripts/sync.py` after every change to `src/index.html`. It writes:
  - `app/src/main/assets/index.html`: Android app (WebView wrapper in `app/`, built by `.github/workflows/build.yml`)
  - `docs/index.html`: iPhone app (WKWebView wrapper in `ios/`, built by `.github/workflows/ios.yml`) and the home-screen web version (GitHub Pages from `docs/`)
- **Exercise photos:** `docs/img/ex/<id>-0.jpg` (start) and `-1.jpg` (end), from Free Exercise DB (public domain). The `PHOTOS` map in `src/index.html` links exercise names to ids. Never add copyrighted images; when a photo is missing the app falls back to a drawn figure.
- **Data:** saved on the device in `localStorage` key `liftlog.v1` as `{profile, sessions}`. Inside Claude's hosted version it syncs through the artifact `db`. Existing users' data must keep working after every change: add fields, never rename or remove them without a migration.
- **Releases:** every push to `main` that touches app files builds a new Android APK (`build-N`) and iPhone .ipa (`ios-N`) on the repo's Releases page. All builds share one signing key so updates install over the old app and keep user data.

## Commands

```bash
npm install            # once (jsdom for tests)
python3 scripts/sync.py
npm test               # runs tests/*.test.cjs against src/index.html
```

Each test file loads the app in jsdom with a fixed date and fake data, clicks through a feature and prints results. A test fails if it crashes or the page logs errors. When you add a feature, add `tests/<feature>.test.cjs` that exercises it and checks the important outcome (throw an Error if it is wrong).

## Mobile app (Expo rebuild, `mobile/`)

The new native Kinbar app, built step by step from `ops/rebuild-plan.md`. The HTML app above keeps shipping until the switch-over step.

- Expo SDK 58, React Native 0.88, plain JavaScript, Jest (`jest-expo` + `@testing-library/react-native`). Entry `mobile/index.js` → `mobile/App.js`; config in `mobile/app.config.js`.
- App ID `com.nheil.kinbar.V2` (name "Kinbar V2", Nheil 2026-12-19, from the bento build on), so builds install as their own app next to the old Kinbar dev app (`com.nheil.kinbar.dev`) and Lift Log (`com.nheil.liftlog`) and never touch their data. The real store ID is set only at the switch-over.
- Bento look (Nheil 2026-12-18/19): theme tokens in `mobile/src/theme/tokens.js` (Plus Jakarta Sans only, sizes 12/14/16/20/28/40, cards #141414 r24, 8-pt spacing), building blocks in `mobile/src/components/Bento.js` (Cap, Num, Stat, Track, Pill, Feather). One lime main button per screen (GoButton / Button primary); gains green, drops red, no change grey. Renders: /mnt/project-files/open-style/bento-home/.
- Commands: `cd mobile && npm install && npm test`. `npx expo start` runs it in Expo Go.
- CI: `.github/workflows/mobile.yml` runs the Jest tests on PRs touching `mobile/**`. Pushes to `main` touching `mobile/**` also build a dev APK and publish a prerelease "Kinbar V2 build N" (tag `kinbar-v2-N`, counting from 1 since 2026-12-11; older builds are `kinbar-dev-N`) on the Releases page. N is the next number after the last `kinbar-v2-` release, not the run number; the run number still sets versionCode. The APK is signed with the public dev key `mobile/keys/kinbar-dev.keystore` (password `android`, alias `androiddebugkey`) so each dev APK updates the last one. It is a throwaway dev key, never use it for store builds. `build.yml` ignores `mobile/**` and `expo-proto/**`, so mobile changes don't make HTML app builds.
- Never commit the generated `mobile/android` or `mobile/ios` folders (`expo prebuild` makes them in CI).
- Coaching logic (`mobile/src/coach/core.js`) is copied unchanged from `src/index.html` by `node scripts/sync-coach.js` (run in `mobile/`), except three one-line Program Builder 2.0 hooks (`wkOf`, `planFor`, `nextDay`, listed in `HOOKS` in the script) that return null for every program that isn't a Builder one (`profile.program.v === 2`), so the HTML app's answers don't change. Exception (2026-12-04, plan switching): `wkOf` also counts a plan's own weeks when the program has `w0` (set only by Kinbar's plan switching, `src/program/plans.js`); programs without `w0` get the HTML app's answer. Builder code is `mobile/src/program/builder.js`. After changing any of those functions in `src/index.html`, re-run it in the same PR; `mobile/__tests__/coach.test.js` fails until you do, and it also checks both apps give the same answers. Exception (2026-12-06, the program waits) was REMOVED 2026-12-11: plan weeks follow the calendar again (PRD scheduling), so there is no `curW` hook. Exception (2026-12-09, routines repeat any time): a fifth hook, `sidFor`, gives a routine day (`r-<id>`) today's live run or its plain key, so a finished run (moved to `<key>_2`, `_3` … at End) never reopens; it is null for program days and off with `html: true`. Exception (2026-12-11, RPE chart): two hooks, `e1` (a set's estimated max) and `w1` (its inverse, used by `suggest`), use the RPE chart in `mobile/src/coach/rpeChart.js` instead of Epley, so a single at RPE 10 is exactly the weight lifted; off with `html: true`. Exception (2026-12-19, steady maxes): an `est` hook in `suggest` gives next session's weights from a steady max over the last few sessions (`mobile/src/coach/maxes.js`: only 1–6 reps at RPE 7+ count, max moves at most 2.5% a session), and Kinbar's `planFor` rewrites the 15-week plan's notes from the RPE chart (`mobile/src/coach/notes.js`); both off with `html: true`. Exception (2026-12-22, build 15): a `pain` hook uses the PRD's 1–5 pain rules (`mobile/src/coach/pain.js`) and a `readyAdj` hook makes a rough day trim the plan (`mobile/src/coach/today.js`) instead of lowering RPE; both only on Kinbar's own plans and off with `html: true`. Pain is stored as `n` (1–5) plus the old 0–10 `lvl`. Exception (2026-12-22, build 17): an `sW` hook gives workouts from before the start date week 0, so imported history doesn't count as week 1, and an `imported` hook keeps imported workouts out of the "Stalled for N workouts" count; both off with `html: true`. Exception (2026-12-22, build 18): on Kinbar's own plans `nextDay` skips days with nothing planned this week, and the first session after 7+ days off is about 5% lighter (`src/plan/life.js`, never in Peak, Taper or Recovery).
- Build 20 (2026-12-23), only on Kinbar's own plans: a guessed max (`profile.maxSrc[lift] === 'est'`) never rises until 2 heavy sets (5 reps or fewer, RPE 7+) confirm it (`maxCheck` in `src/program/builder.js`); attempts are worked out from `planMax`, never from light plan sets. Plan settings > Advanced (`src/plan/Advanced.js`) adds optional `profile.plan.lens` / `seq` (block lengths) and `top` (a single at RPE 8 before the main sets), `profile.targets` (RPE / % / both, wording only) and `profile.jumps` (how much a max may rise in one session: 1.25 / 2.5 / 4%, dated so past sessions don't change; drops stay 2.5%). Missing fields mean the defaults.
- Build 21 (2026-12-23): your own programs (wireframes 28, 35, 39, 40). Model `mobile/src/program/own.js`, editor `BuildOwn.js`, switcher / Resume or start over / All programs `ProgramSheets.js`. A program made there is a Builder program with `own: true`, optional `meet`, `s0` (day this run started) and `did` (`{wk, ks}`, days done before a pause); a paused entry in `profile.plans` can have `fin` (finished on) and `neu` (never started). Kinbar only fills in weights: readiness, pain and "Why it changed" never touch or show on it (PRD), and edits get no plan warnings. % targets only for barbell squat, bench and deadlift lifts (`liftBase`), RPE for the rest. Start over gives the days new keys so old workouts don't tick them off. `profile.plan` is `{kind:'own', start}` when there has never been a Kinbar plan. Deleting a program never deletes workouts; Kinbar's plan and the running program can't be deleted.
- Build 22 (2026-12-23): accounts, backup and the new onboarding. **Accounts** (`mobile/src/account/`, setup in `ops/accounts/kinbar.md`): Google login is required (`src/onboard/LoginGate.js`), then profile and workouts back up to Kinbar's own Supabase project over plain fetch (`api.js`, no supabase-js; approved by Nheil as the one exception to rule 3). `createAccount` in `account.js` merges phone and cloud by each item's `updated` time (newest wins, a delete wins a tie); it only ever writes through the store, so the app works offline. Anything that removes workouts must leave delete records (`wipedData`, `delSession`), and anything that brings them back must clear them (`undelete` in `src/transfer/model.js`, `restoreSession`), or the backup undoes it. Only the publishable key may be in the app. **Onboarding** (`mobile/src/onboard/`): login plus five setup screens, matched to the interactive design (artifact JcLHVN8fhkNSFJXEo9sB54). One Skia line (`Line.js`, maths in `geo.js`) moves through every screen; keep it inside a `pointerEvents="none"` View or it eats taps. While the number pad is up (`typing` in `RoomContext`) the dock's graph folds to one slim row, so keep new number fields on screens that use `DockGraph` / `DockNext`; check new screens at 320 and 360 wide, not only 390. Motion (build 23): start a move with `drawn()` in `Onboarding.js`, never in the same frame a new screen mounts, or the phone skips its first frames; screens fade through `Stage`; numbers that count live in their own small component (`Count`, `Climb`), so a screen never re-renders per frame. `src/setup/PlanSetup.js` is only a Modal around `Onboarding`; saving is `saveSetup` in `src/setup/model.js`. Tests: `globalThis.__kinbarNoLogin` (on by default) skips the login, `__kinbarMotion = true` runs the animations, `test-utils/cloud.js` is a pretend server.
- Removed 2026-12-22 (Nheil): the old day overview, the Program / Your plans pages, the guided setup and the built-in Push Pull Legs plan. `dropOldPlan` in `mobile/src/data/shape.js` takes that plan out of saved profiles on load; workouts are never touched. `core.js` still falls back to PPL when no program is saved (it is the HTML app's code), which setup always covers in the app. Tests open a day with `mobile/test-utils/day.js`.
- Exercise photos for the mobile app are copied from `docs/img/ex` into `mobile/assets/ex` by `node scripts/sync-photos.js` (run in `mobile/`), which also writes `src/workout/photoFiles.js`. Re-run it after changing the `PHOTOS` map or the photos; `mobile/__tests__/workoutC.test.js` fails until you do.

## GitHub from Claude sessions

`gh pr …` and other GraphQL-based commands are blocked here. Use the REST API through `gh api`:

```bash
gh api "repos/Liftlog-app/Lift-log/pulls?state=all&per_page=10" --jq '.[]|"#\(.number) \(.state) merged=\(.merged_at!=null) \(.head.ref) \(.title)"'
gh api repos/Liftlog-app/Lift-log/pulls -f title='...' -f head='agent/<slug>' -f base=main -f body="$(cat /tmp/pr.md)"
gh api repos/Liftlog-app/Lift-log/pulls/<n>                 # one PR
gh api repos/Liftlog-app/Lift-log/issues/<n>/comments -f body="$(cat /tmp/comment.md)"   # comment on a PR
gh api "repos/Liftlog-app/Lift-log/actions/runs?branch=agent/<slug>&per_page=3"           # CI status
```

## Rules for every agent

1. **App code changes go through pull requests.** Work on a branch named `agent/<short-feature-name>`, open a PR, and stop. Never push app code to `main`, never merge a PR. Nheil reviews and merges.
2. Notes in `ops/`, `.claude/` and `CLAUDE.md` may be committed straight to `main` (they don't trigger app builds).
3. Keep the app one self-contained file. No frameworks and no new network calls to third-party servers, except the approved usage analytics below and Kinbar's own Supabase project for accounts and backup (Nheil, 2026-12-23). No ad networks, no cross-app tracking, no selling data.
   - **Usage analytics (Nheil, 2026-12-01):** allowed through ONE approved privacy-friendly analytics tool only. Anonymous counts of how the app is used (screens opened, features used, workouts started and finished, crashes). Never names, emails, workout contents or health/pain data. No advertising IDs, no session recordings. An on/off switch in Settings, and it's disclosed in the privacy policy and store privacy labels. The tool is chosen and added in its own PR.
   - **AI program import (Nheil, 2026-12-01, Pro feature):** the app may send a program the user pastes, photographs or describes to Kinbar's own Supabase function, which calls ONE approved AI provider. The AI key lives only on the server, never in the app. Send only the program input, never names, emails, workout history or health data. Validate the AI's answer against the program format and exercise list on the server, show it as an editable draft, run the volume checks before saving, limit uses per user, and disclose it in the privacy policy.
4. Mobile first: design for a 390 px wide phone in both dark and light mode. Tap targets at least 44 px. Follow the existing look: Barlow / Barlow Condensed type, plate colours (Push red `#d8342c`, Pull blue `#2a63d4`, Legs yellow `#e0a800`), cards with 14 px corners.
   - **Kinbar app (`mobile/`) look, Nheil 2026-12-02:** Open-style, rolled out one tab at a time starting with Workout. True black dark background, no filled cards (hairline dividers instead), big light Barlow titles (`hero`, `name`), small spaced capitals (`eyebrow`), pill buttons, underline input fields, and the day's plate colour for accents and a soft glow. Three tabs: Home, Workout, More (Program and History open from More).
   - **Launch look, Nheil 2026-12-09 (overrides the colour parts above):** pure black, dark only at launch, Volt lime `#C6F432` as the one accent (main button + reward states), no colour bloom/glow, no plate/day colours anywhere. Data colours only: gains green, drops red, pain red. History opens from More. Product rules live in the Kinbar PRD Claude Doc (link in `ops/PRD.md`).
5. Never break existing data, tests, or the start/end workout, rest timer, RPE suggestion, plateau, readiness, pain-log and ghost features.
6. Be honest in reports: say what you could not do or verify.
7. Health and safety: the app gives training guidance, not medical advice. Keep the pain-log disclaimer. Never promote extreme dieting or unsafe training.

## Where the team keeps its notes

- `ops/README.md`: how the agent team works
- `ops/WEEKLY_CYCLE.md`: the step-by-step weekly run
- `ops/roadmap.md`: what is being built now, next and later (Product Lead owns it)
- `ops/ideas.md`: scored idea backlog (Researcher adds, Product Lead scores)
- `ops/feedback.md`: feedback from Nheil and testers (read it every cycle)
- `ops/research/`: competitor and market notes with sources
- `ops/marketing/`: brand voice, store listing, content calendar, post drafts
- `ops/weekly/`: one report per weekly cycle
- `ops/decisions.md`: decisions and why
