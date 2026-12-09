# Kinbar Expo rebuild: step checklist

Owner: Nheil. Decided 2026-12-01 after the prototype scorecard (Expo 23 vs HTML 15). PRD: the Kinbar PRD Claude Doc, linked from `ops/PRD.md` (replaces the 2026-12-01 PRD doc)

**How runs use this file:** each daily build run does **exactly ONE step**: the first step marked `[ ]` whose "Needs" steps are all `[x]` (merged). Small steps on purpose, so a run finishes well inside usage limits.

## Rules for every rebuild run

1. Read `CLAUDE.md`, `ops/decisions.md` and this file first. Port features as they work today in `src/index.html` (same behaviour, same saved-data shape). No new features beyond what a step names.
2. The new app lives in `mobile/` (Expo SDK pinned to what `expo-proto/` uses unless a step says otherwise, plain JavaScript, Jest tests). Never change `src/`, `app/`, `ios/` or `docs/` (the current HTML app keeps shipping until the switch-over step).
3. Branch `agent/expo-<step-slug>` from the latest `main`. **Commit and push after every finished piece**, not only at the end. Open a **draft PR early** (`gh api ... -F draft=true`) and mark it ready when tests pass.
4. Every step adds or updates Jest tests in `mobile/` and keeps them passing. Run `npm test` in `mobile/` before marking the PR ready.
5. Design: follow the Kinbar brand sheet (chrome logo #FFFFFF→#7C838D, Iron #0B0C0E, Chalk #FFFFFF, Graphite #2B2F36, Barlow / Barlow Condensed), the `ui-ux-pro-max` skill rules, 44 px tap targets, dark first + light mode. Use Mobbin for references when available (patterns, never copies).
6. When done, on `main` (ops edits are allowed directly) change the step's line to `[~] … PR #N` . Nheil merges; the next run turns `[~]` into `[x]` once the PR shows as merged.
7. If the only next steps depend on an unmerged PR: first address any review comments on open rebuild PRs; otherwise pick another step whose needs are met; if none, stop and send Nheil a one-line message saying what's waiting for him.
8. If a step is marked **Needs Nheil**, never do the Nheil part (accounts, secrets, payments). Prepare everything else and say exactly what he must do.
9. Finish by sending Nheil a short message (3 lines max): the step done, the PR link, what to test on his phone.

## Steps

> **Paused (Nheil, 2026-12-02):** no new steps for now. We polish one tab at a time, the tab Nheil picks, before going back to the steps below.

- [x] **S0 Setup** · PR #15 · Needs: none · `mobile/` Expo project (app name "Kinbar", dev app ID `com.nheil.kinbar.dev`), Jest, `.github/workflows/mobile.yml` (tests on PRs touching `mobile/**`; on pushes to `main` touching `mobile/**`, build a debug-signed dev APK and publish a prerelease `kinbar-dev-N`), add `mobile/**` and `expo-proto/**` to `paths-ignore` in `build.yml`, and a "Mobile app" section in `CLAUDE.md`.
- [x] **S1 Theme and components** · PR #16 · Needs: S0 · tokens from the brand sheet, Barlow fonts, base components (React Native Reusables style: Button, Card, Text, Input, Sheet, Chip), dark and light.
- [x] **S2 App shell** · PR #17 · Needs: S1 · tab navigation (Home, Workout, Program, History, More), placeholder screens, chrome Progress bar app icon and splash.
- [x] **S3 Data layer** · PR #18 · Needs: S0 · on-device storage with the same `{profile, sessions}` shape as `liftlog.v1`, read/write API, tests.
- [x] **S4 Coaching logic** · PR #20 · Needs: S0 · port all pure logic from `src/index.html` (from `expo-proto/coach.js` plus readiness, plateau, periodize, pplPlan, warm-ups, plates, ghost) with equivalence tests against the HTML app.
- [x] **S5 Workout A** · PR #21 · Needs: S2, S3, S4 · start/end workout, log sets (weight, reps, RPE), next-weight suggestions, workout clock.
- [x] **S6 Workout B** · PR #22 · Needs: S5 · rest timer with locked-phone notification, haptics, keep awake (check Google Play's exact-alarm policy; fall back to a normal scheduled notification).
- [x] **S7 Workout C** · PR #23 · Needs: S5 · warm-up sets, plate math, ghost race, exercise swaps with photos (copy `docs/img/ex` images).
- [x] **S8 Workout D** · PR #24 · Needs: S5 · readiness check, plateau fixer, pain-aware swaps.
- [x] **S9 Home** · PR #25 · Needs: S5 · today's workout, week bar, End week with Undo, streak, recent records, weekly coach report.
- [x] **S10 Program (current)** · PR #26 · Needs: S4, S2 · presets, the current editor, the 15-week PPL plan, timeline and swaps, as today.
- [x] **S11 Program Builder 2.0, part 1** · PR #28 · Needs: S10 · blocks/weeks/days, weekday or rotation schedule, per-exercise sets, reps or ranges, RPE or % of max, rest, notes, progression rules; data model with a migration from today's custom programs.
- [ ] **S12 Program Builder 2.0, part 2** · Needs: S11 · copy a day or week, repeat a week, drag to reorder, supersets, custom exercises, weekly volume warnings, share by link or QR code.
- [x] **S13 History** (PR: agent/history) · Needs: S3, S2 · month calendar, workout cards, monthly summary, search, delete.
- [ ] **S14 Body** · Needs: S3, S2 · pain log with body map and disclaimer, bodyweight and cut tracker.
- [ ] **S15 Lift Rank, data** · Needs: S0 · build the bundled percentile snapshot (vs gym lifters from FitnessVolt open strength data, CC BY 4.0, attribution; vs competitive powerlifters from OpenPowerlifting, public domain) with the scripts kept in the repo.
- [ ] **S16 Lift Rank, screen** · Needs: S15, S4 · percentile per lift, overall tier, progress to next tier, private, labelled as an estimate, sources credited.
- [ ] **S17 Settings** · Needs: S3, S2 · units, plates, backup/restore/export, analytics on/off switch (switch only), About with credits.
- [ ] **S18 Accounts and sync** · Needs: S3 · Supabase sign-in, cloud backup, delete account, works without an account. Also check the Supabase database protection (row-level security) settings and report.
- [ ] **S19 Usage analytics** · Needs: S17 · **Needs Nheil** (create the analytics account, Aptabase recommended). Anonymous events per CLAUDE.md rule 3.
- [ ] **S20 Move saved data** · Needs: S3, S18 · import existing users' `liftlog.v1` data into the new app (cloud restore for signed-in users plus an export/import path), with tests.
- [ ] **S20b Smoothness pass** · Needs: S5–S18, S20 · required before the Play Store upload (Nheil, 2026-12-02). Measure first on a real mid-range Android phone in a release build (not Expo Go or a debug build): frame rate, cold start time and dropped frames on Workout, Program, History and Home. Targets: 60 fps scrolling and animations, cold start under 2 s, taps respond at once, no stutter while typing in the set grid or the Program Builder. Typical fixes: the rest timer and workout clock re-draw only their own text, not the whole screen; memoize exercise cards and set rows; virtualized lists (FlatList) for History and the exercise picker; native-driver animations; no heavy work on the main thread during a workout; images sized for the phone. Report before and after numbers in the PR.
- [ ] **S21 Switch-over** · Needs: all above (including S20b) · **Needs Nheil** (private signing key in GitHub secrets, final app name confirmed). App ID `com.nheil.liftlog` so it installs as an update, release builds, store assets.
