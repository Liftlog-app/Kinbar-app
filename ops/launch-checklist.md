# Kinbar launch checklist (Google Play)

Everything left before Kinbar goes live on the Play Store, Android first. Made 2026-12-07 from `ops/rebuild-plan.md`, `ops/roadmap.md`, `ops/decisions.md` and the app as it is on `main` (kinbar-dev-79).

How to read it:
- `[x]` done, `[ ]` to do. **Nheil** = only Nheil can do it (accounts, money, decisions). Everything else Claude can build as a PR.
- Size: **S** = under a day, **M** = 1–2 days of PRs, **L** = several PRs.
- Work through the phases in order. Inside a phase the order doesn't matter much.

---

## Phase 1 · Decisions (Nheil, about 15 minutes, unblocks the rest)

- [X] **Nheil** · Final name is "Kinbar"? (Ironsong is on hold.) The store name, icon and listing all hang on this. S
- [x] **Nheil** · Which "nice to have" steps wait until after launch? **Decided 2026-12-09/10: Builder part 2 (S12), Lift Rank (S15–S16), usage analytics (S19), Pro, light mode and iPhone wait; accounts + cloud sync (S18) ship at launch; Body uses the 3D body; Home = crisp orb + Up next + weekly streak.** Full split: "At launch / After launch" below and the PRD. S
- [X] **Nheil** · Free at launch, Pro later? (Recommended: yes. Pricing questions stay open in `roadmap.md`.) S
- [x] **Nheil** · **Decided 2026-12-09: new app ID `com.nheil.kinbar`. No Lift Log import (2026-12-13: Nheil was its only user).** App ID: ship as `com.nheil.liftlog` so it updates over the old Lift Log APK (the current plan), or start fresh as `com.nheil.kinbar`. Lift Log was never on the Play Store, so fresh is simpler if few people use the old APK. S

## Phase 2 · Finish the app

**Already done**
- [x] Workout: start, log sets, rest timer with notification, warm-ups, plates, ghost, swaps, readiness, plateau and pain-aware swaps (S5–S8)
- [x] Workout tab: Routines | Programs, focus screen, mini bar, editing with Keep / Just today
- [x] Programs: guided 4-question setup, magazine day pages, plan switching
- [x] Home: orb with coach chips, your lifts, records, coach report
- [x] Floating glass tab bar, More tab, units lb/kg with conversion
- [x] App icon, splash, notification icon

**Core workflow (open Workout → start → log sets → finish → coach sets up next)**
- [ ] Setup questions open on their own the first time the app is opened (and guess lb/kg from the phone's region). S
- [ ] Sets come pre-filled with the coach's suggestion; one tap ✓ logs a set; RPE shown by default (can be skipped). M
- [ ] Weeks roll over on their own (End week moves under Advanced). S
- [ ] Readiness: one tap at Start workout, not a red dot. S
- [ ] Home in the launch look: total, DOTS/GL and weeks to meet, an "Up next" row (no orb, decided 2026-12-13) and a weekly streak; lift trends show squat, bench and deadlift. S
- [ ] Launch look everywhere: pure black, Volt lime `#C6F432` as the one accent, no day colours, Appearance switch hidden (dark only). M

**Powerlifting (audience narrowed 2026-12-10: powerlifters only)**
Core loop now: pick your block or set a meet → open Workout → start → log sets with RPE → finish → coach updates your maxes and sets up next. "No meet planned" = off-season blocks.
- [ ] Setup: meet date or "No meet planned", current maxes, days a week, bodyweight, comp style chips (sumo/conventional, high/low bar). Drops goal and gym/home. M
- [ ] Off-season blocks: volume or hypertrophy, then strength, 4–6 weeks each with a deload, aimed at estimated total. M
- [ ] Meet plan: peaks back from the meet date, then tapers; rebuilds when the date moves; whole plan visible. L
- [ ] Attempt picker: opener, second, third from recent top sets and RPE, in kg and lb. S
- [ ] Home numbers: estimated total, DOTS with IPF GL beside it, weeks to meet (off-season: what changed this block). M
- [ ] RPE in half steps with RIR; RPE and estimated 1RM on by default (blocks and % not behind Advanced). S
- [ ] Optional top single at RPE 8. S
- [ ] Notes per lift carry forward to the next session. S
- [ ] Comp-lift variations: Spoto press, Larsen press, pin press, deficit deadlift, block pull, SSB squat. S
- [ ] Plate math with comp collars (2.5 kg each) and a kg-first option. S
- [ ] Meet results log next to training. S
- [ ] Plan and attempt guardrails (wireframe v2 edge cases): meet under 6 weeks away runs Peak + Taper only; over 16 weeks starts with off-season blocks; 7+ days missed asks to pick up or stay on schedule. M
- [ ] CSV export in Settings (with backup/restore). S
- [ ] One meet per plan, aimed at the final meet; smaller meets on the way are not planned for. Rule
- [ ] End block early (off-season only) from Plan settings: pick the next block, done weeks stay, new block starts at week 1. Meet prep never switches blocks. S
- [ ] Build my own program: you set blocks and %, Kinbar fills weights; Your programs sheet (switch pauses, never deletes; Resume or Start over); program-done screen; All programs list with rename/delete. M
- [ ] Workout screen as one list of all lifts with a keypad sheet (kg, reps, RPE, plate math) and mid-session swap from each lift's ⋯. M
- [ ] Programs first in Workout; Routines shrink to "Free session": a blank one-day workout (pick lifts or start empty), counts for history and maxes, never moves the plan. Hypertrophy presets leave setup (existing plans keep working). S
- Rule: readiness stays one tap; accessories stay lean.
- Decided 2026-12-13: no Home orb; 3D body ships at launch; plan weeks follow the calendar and RPE 10 singles read true (PR 64, merged).

**Missing screens**
- [x] History (S13): calendar, workout list, edit/delete, records (PR 53).
- [ ] Settings (S17) under More: You (bodyweight, sex, class, federation), units and score, gym (bar, plates, collars), workout options, notifications, data (**import · CSV export**, backup / restore, delete all), About with credits. Plan options stay in the plan's ⚙. M
- [ ] Body (S14): pain log on the rotatable 3D body (search to zoom) + disclaimer, bodyweight tracker. Built light: simplified model, draws only while the Body screen is open, glow baked in, still-picture fallback on very old phones. L
- [ ] Empty states for a brand-new user (no workouts yet) on every tab. S
- [ ] Health disclaimer shown once at setup ("training guidance, not medical advice"). S

**Accounts and old data (in v1, decided 2026-12-09)**
- [ ] Accounts + cloud sync (S18): **Google login required** (Nheil, 2026-12-23), private backup on Supabase, works offline after the first login. Built in build 22 (PR open); check with two real Google accounts on a phone. Email codes come later. L
- [ ] Delete account in the app (built in build 22) **and** on a web page that works without the app (Google Play rule); deleting removes the server data too. S
- [ ] Importer (S20): Strong or Hevy CSV (the user exports it from that app), so lifters bring their history. Lift Log import dropped from v1 (2026-12-13). M

**After launch (not v1)**
- Builder part 2 (S12): copy weeks, supersets, custom exercises, share by QR
- Lift Rank (S15–S16): first update after launch, ranked against real meet results
- Read-only share link for a coach; meet-day mode (warm-up room timing between attempts); federation qualifying totals
- Not planned: velocity tracking (needs extra hardware), tools for coaches managing clients
- Usage analytics (S19) and the Pro subscription
- Light mode and the iPhone app
- Ideas list (coach share link, meet-day mode, federation qualifying totals, "Why this weight?", PR forecast, PR share cards, Comeback mode, Kin Mode, weight-class cut helper, AI program import: paste text, a sheet, a PDF or a screenshot, AI fills Build my own, needs a server, ~1–2 weeks)
- Retired with the powerlifting-only decision: for-everyone/beginner-first defaults, Routines as half of Workout, goal and gym/home setup questions, hypertrophy presets, short-workout mode, plan tweak chips, general Cut coach (full list in PRD section 13)

## Phase 3 · Smoothness pass (required before upload)

Your rule from 2026-12-02: measure on a real mid-range Android phone in a release build, then fix.
- [ ] Measure first: cold start time, frame rate scrolling Home / Workout / Program / History, typing in the set grid. S
- [ ] Targets: 60 fps, cold start under 2 s, taps answer at once. Fix what misses (memoised rows, long lists that only draw what's on screen, timers that redraw only their own text, no live blur on Android). M
- [ ] 3D body: 60 fps while rotating on a cheap Android phone, stops drawing off-screen; fallback to the still picture if it can't keep up. S
- [ ] Before/after numbers written in the PR. S

## Phase 4 · Quality and safety checks

- [ ] Full test run on 2 phones (yours + one cheaper/older Android): dark and light, small screen, big text setting. S
- [ ] Works fully offline (airplane mode, whole workout). S
- [ ] Update test: install build N, log a workout, install build N+1 over it, data still there. S
- [ ] Notifications: ask for permission at the first rest timer (not on launch); rest alert works with the phone locked. S
- [ ] Remove dev-only things (test seeds, debug menus, console logs). S
- [ ] Basic accessibility: buttons have labels for TalkBack, 44 px tap targets, readable contrast. S

## Phase 5 · Store build

- [ ] **Nheil** · Create the Google Play developer account ($25 one time) and finish identity verification (can take a few days, so start early). S
- [ ] **Nheil** · Create the Supabase account (free plan for testing; Pro $25/month once real users rely on it, since free projects pause after a week unused). S
- [ ] **Nheil** · Google sign-in key in Google Cloud (Claude gives the steps; needs the release key's fingerprint). S
- [ ] Private release signing key: Claude makes the workflow; **Nheil** creates/stores the key in GitHub secrets and keeps a backup somewhere safe (losing it means no updates). Play App Signing on. S
- [ ] Release workflow: builds an **.aab** (Play needs this, not an APK) from a version tag, with the real app ID. Dev APKs keep working as now. M
- [ ] Version numbers: version name 1.0.0, version code always going up (already uses the build number). S
- [ ] Target Android 16 (API 36), which Play requires for new apps now. Check the Expo SDK 58 default. S
- [ ] Permissions check: only notifications, vibration, keep-awake. Exact alarms stay blocked (already done). S
- [ ] Crash reports: use Play Console's built-in crash and freeze reports (Android vitals), no extra service needed. A crash tool in the app (e.g. Sentry) would need your OK under the privacy rule. S

## Phase 6 · Store listing and legal

- [ ] Privacy policy page (e.g. on GitHub Pages or the domain): what's stored (on the phone; workouts in Supabase only for signed-in users), no ads, no tracking, no selling data, how to delete, contact email, and that Kinbar is for 18 and over. S
- [ ] Terms page, saying you must be 18 or older, linked from the login screen and the 18+ pop-up (the Terms and Privacy Policy links only say "not written yet" for now). S
- [ ] 18+ pop-up after Continue with Google or Continue with email, before login goes on: "By continuing, you confirm you're 18 or older and agree to the Terms." Asked once per phone, no birthday question (Nheil, 2026-12-25). Drawn in the onboarding design, goes in with the new onboarding. S
- [ ] A lawyer checks the Terms, the Privacy Policy and the 18+ rule. M
- [ ] Google login for the store app: publish the Google app (it's in testing mode) and add an Android client for `com.nheil.kinbar` with the store signing key. S
- [ ] Account deletion web page (e.g. GitHub Pages), linked in the Data safety form. S
- [ ] **Nheil** · Support email address (a free Gmail is fine to start). S
- [ ] Data safety form in Play Console: declares health & fitness data for signed-in users, encrypted in transit, deletable, plus the deletion link (Claude writes the answers, **Nheil** pastes them). S
- [ ] Content rating questionnaire, target audience **18 and over** (Nheil, 2026-12-25), "no ads" declaration, health apps declaration. Claude drafts, **Nheil** submits. S
- [ ] **Nheil** · Turn on the Play Console setting that blocks users Google knows are minors ([how](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en)). S
- [ ] Check whether US state age laws mean the app must read the age information Google Play provides, even at 18+ (Texas now; Alabama and California due January 1, 2027). S
- [ ] Store text: app name, 80-character short description, full description (update the Lift Log draft in `ops/marketing/store-listing.md` to Kinbar). S
- [ ] Graphics: 512×512 icon, 1024×500 feature graphic, 4–8 phone screenshots (1080×1920 or more). M
- [ ] Credits in About: Free Exercise DB photos (public domain), Barlow fonts (open font licence), plus Lift Rank sources if it ships. S
- [ ] Quick name check that "Kinbar" isn't taken by another fitness app in the stores. S

## Phase 7 · Testing track, then launch

- [ ] Upload the first .aab to **closed testing**. S
- [ ] **Nheil** · Get 12+ testers (gym friends) opted in and using it for 14 days straight. Play requires this for new personal accounts before production. S (but 2 weeks of waiting)
- [ ] Fix what testers report during the 14 days; push updates to the same track. M
- [ ] **Nheil** · Apply for production access in Play Console (answers about the test). S
- [ ] **Nheil** · Press release to production (a staged rollout, e.g. 20% first, is safest). S
- [ ] Watch crash reports and reviews the first week. S

---

## Suggested order

1. Phase 1 decisions (you, today).
2. **Start the Play account now** (Phase 5, first item): identity checks take days and the 14-day test can't start without it.
3. Core workflow friction items and Home, the powerlifting items, then Settings with export, accounts + sync, the 3D Body and the importer.
4. Smoothness pass.
5. Store build + privacy policy + listing, in parallel.
6. Closed test for 14 days with 12+ testers; fix as you go.
7. Production.

Rough time with accounts, the 3D body and the powerlifting items in v1: about 6.5–7.5 weeks of building, including 2 days of plan and attempt guardrails (5.5–6.5 without the 3D body), then the 14-day test.

Sources: [Play target API requirement](https://support.google.com/googleplay/android-developer/answer/11926878), [Play testing requirement for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465), [Play preview asset sizes](https://support.google.com/googleplay/android-developer/answer/9866151).
