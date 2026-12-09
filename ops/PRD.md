# Kinbar PRD (what we're building and why)

Owner: Nheil · Last updated: 2026-12-09 · Replaces the 2026-12-01 PRD doc

**How to use this page:** when you have a new idea, check it against sections 3 and 4. If it doesn't fit the core loop or breaks a principle, it goes to the Ideas list on the [design board](https://claude.ai/artifact/Dg9P1EXU22BCSX8Tb9CT8Z), not into the app. The *how and when* lives in `ops/rebuild-plan.md` and `ops/launch-checklist.md`; this page is the *what and why*.

Items marked **❓ Open** are not decided yet. They are collected in section 12.

---

## 1. What Kinbar is

A strength-training app that **coaches every set**. You open it, start your workout, log your sets, and Kinbar tells you what to lift next time, from how hard your sets felt. All the coaching runs on your phone, works offline, and your data stays yours.

Slogan: **Never lift alone.**

## 2. Who it's for

- **Everyone who lifts, equally** (Nheil, 2026-12-09): beginners (Kinbar makes the plan for them), intermediate and advanced lifters (coached weights, programs), people with their own routines, and Nheil's gym-content audience.
- **What this means for ideas:** a feature must work for a beginner by default (no-decision, plain words) and give experienced lifters depth behind "Advanced". An idea that serves only one group goes to the backlog unless it fits the core loop.
- **Not for (v1):** coaches managing clients, cardio or class tracking, calorie counting, social feeds.

## 3. The core loop (every feature must serve this)

```
Open Workout → Start → Log sets → Finish → Coach sets up next time
```

1. **Open Workout:** the Workout tab shows what's up next (a program day or a routine).
2. **Start:** one tap, a 2 s countdown, then the focus screen.
3. **Log sets:** one exercise per page, weight/reps/RPE, rest timer starts by itself.
4. **Finish:** a summary; any edits made today get "Keep these changes? Keep / Just today".
5. **Coach sets up next:** next time's weights are already set from today's sets.

Before building anything, say how it fits this loop. If it doesn't fit, it waits.

## 4. Product principles

1. **Frictionless.** The fewest taps from opening the app to logging a set.
2. **No-decision defaults.** Kinbar picks sensible answers; the user can change them but never has to.
3. **Advanced stays hidden.** Blocks, RPE targets, % of max, progression rules live behind one "Advanced".
4. **Minimal clutter, generous space.** Fewer things on screen, more room between them. No colored dots for the sake of color.
5. **Undo, not "Are you sure?"** Actions happen at once and show an Undo toast.
6. **Coach, not chatbot.** Answers come from real training rules and your own numbers, never a guessing AI.
7. **Your data is yours.** On the phone, works offline, no ads, no tracking, export any time.
8. **Glass only for floating things** (tab bar, mini bar, sheets); content stays flat.

### Launch look (Nheil, 2026-12-09)

Kinbar launches in the style being drafted now in "Give Kinbar's style more pop" (renders in `open-style/accent/` and `open-style/body-log/`):

- **Pure black background.** Dark only at launch; light mode (off-white) comes as an update. No colour bloom or glow behind screens.
- **Volt lime `#C6F432` is the one accent colour.** It marks the main button on each screen and reward states: set logged, done sets, progress line, new records. Everything else is chalk white and grey.
- **Data colours only where they mean something:** gains green, drops red, pain red.
- **Light mode (after launch):** lime only as a fill (button, ✓ circle) with dark ink content; never lime text or thin lime lines on a light background.
- Current fonts and layout stay (Barlow, thin condensed numbers, white pills become lime only for the main action). Glass stays on floating chrome only.
- Not final yet: the exact focus-screen layout (v2/v3 renders) and the body model look; they follow these rules.

## 5. v1 features, tab by tab (as of kinbar-dev-81)

Three tabs: **Home · Workout · More**. A floating glass tab bar with a sliding bubble; swipe between tabs. While a workout runs, the bar shows a mini timer (day, clock, rest countdown).

### Home: how am I doing?
| Feature | Status |
|---|---|
| Glowing orb (Skia) with a coach line; tap for 3–4 question chips (How am I doing, What should I train today, My records, Should I deload…) answered from your own numbers | ✅ Built |
| Orb asks: how you feel today, anything sore after a hard session, weekly goal (once) | ✅ Built |
| Your lifts: your 3 most-trained lifts with trend lines, gains green / drops red | ✅ Built |
| Latest record (taps to History), coach report, week count, streak | ✅ Built |
| No Start button on Home (starting lives in Workout) | ✅ Decided |

### Workout: the core loop
| Feature | Status |
|---|---|
| Routines \| Programs switch | ✅ Built |
| Routines: your own workouts, start any one any time; least-recent suggested; Empty workout (save as routine after) | ✅ Built |
| Programs: Kinbar makes a plan from 4 questions (goal, days, experience, gym or home); magazine day pages; pause/switch plans | ✅ Built |
| Start → countdown → focus screen, one exercise per page, ✕ keeps the workout running | ✅ Built |
| Logging: weight, reps, RPE; next-weight suggestions; warm-ups; plate math; ghost race (beat last time) | ✅ Built |
| Rest timer with alert when the phone is locked, haptics, screen stays awake | ✅ Built |
| Readiness check, plateau fixer, pain-aware swaps, exercise swaps with photos | ✅ Built |
| Editing: tap to change sets × reps, smart swaps, reorder, Undo, "Keep / Just today" at finish | ✅ Built |
| Setup questions open by themselves on first launch, lb/kg guessed from region | ⬜ To do |
| Sets pre-filled with the coach's pick, one tap ✓ logs a set, RPE optional | ⬜ To do |
| Weeks roll over by themselves (End week moves under Advanced) | ⬜ To do |
| Readiness asked once at Start, not as a dot | ⬜ To do |

### More: everything else
| Feature | Status |
|---|---|
| History: month calendar, workout list, workout detail, records, search, delete with Undo | ✅ Built (S13) |
| Units lb/kg with conversion | ✅ Built |
| Hide the Appearance switch (dark only at launch) | ⬜ To do |
| Backup, restore, export file (only safety net while there are no accounts) | ⬜ To do (S17) |
| Body: pain log with body map + disclaimer, bodyweight tracker | ⬜ To do (S14) |
| About with credits (exercise photos, fonts) and a "not medical advice" note | ⬜ To do |
| Empty states for a brand-new user on every screen | ⬜ To do |

## 6. After launch (not v1)

Decided 2026-12-09 (Lean v1): none of these ship at launch; they come as updates.

- **Program Builder part 2 (S12):** copy/repeat weeks, supersets, custom exercises, volume warnings, share by QR.
- **Lift Rank (S15–S16):** percentile per lift vs gym lifters. Was a launch Must on 2026-12-01; moved after launch 2026-12-09.
- **Accounts and cloud sync (S18):** Supabase sign-in. After launch; the export file covers lost phones meanwhile.
- **Usage analytics (S19)** and **Pro subscription** (free at launch is decided).
- **Ideas queue:** Kin Mode (two lifters, one phone), "Why this weight?", import from Strong/Hevy, Comeback mode, PR share cards, PR forecast, Only got X minutes, Cut coach, plan tweak chips, AI program import (Pro).
- **iPhone app.** Android (Google Play) first; iPhone after the Play launch (Nheil, 2026-12-09).

**Never (unless the PRD changes):** ads from ad networks, selling or sharing data, a chat AI coach, public feeds or follower counts, calorie scanning, extreme dieting advice.

## 7. Non-functional needs

| Need | Rule |
|---|---|
| Smooth on Android | 60 fps scrolling and animations, cold start under 2 s, taps answer at once, no lag typing sets. Measured on a mid-range Android in a release build before upload. |
| No live blur on Android | Fake frost (pre-blurred or tinted fills). Only the tab pill may blur, on Android 12+. |
| Cheap redraws | Clocks and timers redraw only their own text; glows drawn once and memoised. |
| Accessibility | WCAG AA contrast, 44–48 px tap targets, TalkBack labels on every button, works with big text, reduce motion = still. |
| Offline first | A full workout works in airplane mode. |
| On-device coach | All coaching runs on the phone. No AI service; any network AI feature needs Nheil's OK and its own privacy note. |
| Local data | Saved on the phone in the same `{profile, sessions}` shape. Never lose or silently rewrite saved workouts; new fields only, migrations tested. |
| Privacy | No ad SDKs, no tracking, no selling data. Crash reports from Play Console only. |
| Safety | "Training guidance, not medical advice"; pain-log disclaimer. |
| Dark only at launch | Light mode comes as an update; the Appearance switch is hidden until then (Nheil, 2026-12-09). |

## 8. Success measures

| Goal | Measure | Target |
|---|---|---|
| Never breaks a workout | Workouts finished without crash or data loss in the closed test | 100% over 14 days |
| Feels smooth | fps, cold start, dropped frames (section 7) | 60 fps, < 2 s |
| Pass Play's closed test | Testers opted in 14 days straight | 12 minimum, aim 15+ |
| Fast to log | Taps from opening the app to the first logged set | 3 or fewer |
| People come back | Testers who log a workout in week 2 | 40%+ |
| Habit | Workouts per active user per week | 3+ |
| Reputation | Play Store rating | 4.5+ |

Until analytics ship, week-2 and habit numbers come from asking testers and from Play Console.

## 9. The rebuild (how we got here and what's left)

The old Lift Log HTML app is being rebuilt as the Expo app in `mobile/`. Full steps: `ops/rebuild-plan.md`. Steps are paused (2026-12-02) while each tab gets polished; no new S-step starts without Nheil.

| Step | What | Status |
|---|---|---|
| S0–S4 | Setup, theme, app shell, data layer, coaching logic | ✅ Done (PRs 15–20) |
| S5–S8 | Workout: logging, rest timer, warm-ups/plates/ghost/swaps, readiness/plateau/pain | ✅ Done (PRs 21–24) |
| S9 | Home | ✅ Done (PR 25), since redesigned as the orb Home |
| S10–S11 | Program + Builder 2.0 part 1 | ✅ Done (PRs 26, 28), since simplified to guided setup + magazine pages |
| S12 | Builder part 2 | ⏸ After launch |
| S13 | History | ✅ Done (PR 53, kinbar-dev-81) |
| S14 | Body (pain log, bodyweight) | ⏸ Paused · v1 |
| S15–S16 | Lift Rank data + screen | ⏸ After launch |
| S17 | Settings: units, plates, backup/restore/export, About | ⏸ Paused · v1 (units done) |
| S18 | Accounts and sync | ⏸ After launch |
| S19 | Usage analytics | ⏸ After launch |
| S20 | Move old Lift Log data in | ⏸ v1 as an import file (new app ID) |
| S20b | Smoothness pass | ⏸ Required before upload |
| S21 | Switch-over to release builds | ⏸ Needs Nheil (signing key, app ID) |

Polish work done outside the S-steps: floating glass tab bar, routines, focus screen, editing, guided program setup, magazine Program, plan switching, orb Home, units conversion.

## 10. Launch phases

From `ops/launch-checklist.md` (Google Play, Android first).

1. **Decisions** (Nheil): name Kinbar ✅, free at launch ✅, which steps wait ✅ (Lean v1), app ID ✅ (new: `com.nheil.kinbar`).
2. **Finish the app:** core-loop friction items, Settings with export, Body, empty states, disclaimer.
3. **Smoothness pass:** measure, fix, write before/after numbers.
4. **Quality checks:** two phones, offline, update-over-install, notifications, accessibility.
5. **Store build:** Play developer account (Nheil, start early), private signing key, .aab release workflow, API 36.
6. **Listing and legal:** privacy policy, support email, data safety form, ratings, screenshots, credits.
7. **Closed test, then launch:** 12+ testers for 14 days, fix, apply for production, staged rollout.

Rough time: 2–3 weeks of building, then the 14-day test.

## 11. Decisions made here

- 2026-12-09 · **Lean v1:** launch with S14 Body, S17 Settings/export and S20b smoothness. S12, S15–S16 Lift Rank, S18 accounts and S19 analytics come after launch.
- 2026-12-09 · **For everyone equally:** no single main user; beginners get defaults, experienced lifters get depth behind Advanced.
- 2026-12-09 · **Launch look:** pure black + Volt lime accent (the style in drafting), no colour bloom. See "Launch look" under section 4.
- 2026-12-09 · **Android first:** Google Play launch, iPhone after.
- 2026-12-09 · **New app ID `com.nheil.kinbar`:** installs as a new app; old Lift Log users bring data over with an import file.
- 2026-12-09 · **Dark only at launch:** light mode comes as an update; hide the Appearance switch until then.

## 12. Open questions

Each has a recommended answer. Decided answers move into the sections above.

| # | Question | Recommended |
|---|---|---|
| 5 | Accounts and sync before or after launch? | After; export file meanwhile |
| 8 | Usage analytics at launch? | No; Play Console + tester feedback first |
| 9 | Plate colours per day (Push red, etc.): keep at all with the lime style? | Drop as screen colours; keep at most as a small day label |
