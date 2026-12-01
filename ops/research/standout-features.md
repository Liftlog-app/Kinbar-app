# Standout features: beating the flood of lifting apps

Researcher, 2026-11-30, for Nheil (app being renamed, leaning **Kinbar**, "Never lift alone"). Research only; nothing built. All sources were checked on 2026-11-30 unless a different date is given. **Opinion** and **guess** are marked. Evidence quality is rated for each idea: **strong** (peer-reviewed study or meta-analysis), **medium** (vendor page, store listing, competitor roadmap), **weak** (one blog post, an anecdote, or my own reasoning).

---

## 1. What every vibecoded lifting app looks like

**Short version:** a fast-built logger, plus an AI that writes your plan, plus streaks and a dark UI, sold at $10–13/mo. Building fast is no longer an edge.

**Evidence that the field is crowded**
- An idea-tracking site that rechecks the "vibe-coded fitness tracker" idea weekly counted **7 competitors in June 2026 and 67 by 2026-11-23**. It now calls the space saturated and a fast build "table stakes rather than a moat". Its market numbers are model estimates, so treat them as weak, but the trend is clear. [IdeasBerg, rechecked 2026-11-23](https://ideasberg.com/ideas/vibe-coded-fitness-wellness-tracker-app-lyomoc)
- A May 2026 vibe-coding tutorial lists the "standard" four parts of a workout app: logging, an exercise library, AI suggestions and progress charts. [Vibe Coder Blog, 2026-05-01](https://blog.vibecoder.me/build-workout-log-exercise-suggestions)

**The same app, over and over** (sampled 2026-11-30)

| App (2025–26) | What it pitches | Traction seen |
|---|---|---|
| TrackStrength | AI-generated workouts, "coach reviews", 1,000+ exercises, $12.99/mo or $99.99/yr | not enough ratings to show ([App Store](https://apps.apple.com/ca/app/trackstrength/id6760619658)) |
| LiftCrew AI | AI workouts, **live group sessions**, AI calorie/macro photos | not enough ratings ([App Store](https://apps.apple.com/app/id6762237223)) |
| GymStreak | AI session generator, streaks, dark UI, $10/mo, **no export** | review below ([Indie Hackers, 2026-04-30](https://www.indiehackers.com/post/gym-streak-review-2026-my-honest-take-on-gymstreak-app-359b48d0e3)) |
| AIFitLog | "AI analyzes your workouts and tells you exactly what to fix" | 0 reviews, 1 follower ([Product Hunt](https://www.producthunt.com/p/aifitlog)) |
| FitAI Tracker | AI-built plan, strength ranking, auto gym detection | 0 reviews, 2 followers ([Product Hunt](https://www.producthunt.com/p/fitai-tracker)) |
| MyTrainer | chatbot that writes workout and nutrition plans, $6.99/mo | rated "Mid": a common chatbot-wrapper pattern ([HN Showcase, 2026-03-24](https://hnshowcase.com/post/47505688/i-built-the-first-ai-agentic-fitness-coaching-app)) |
| Gym Buds / Gymspot / SYNCT | find gym partners, feeds, likes, streaks, leaderboards | 0–6 ratings each ([Gym Buds](https://apps.apple.com/us/app/id6757264190), [Gymspot](https://apps.apple.com/app/id6756526158), [SYNCT](https://apps.apple.com/app/6759366019)) |

**Patterns to avoid**
1. An LLM chat "coach" or AI-written plan as the headline feature.
2. A questionnaire that generates a plan, then simple add-weight rules.
3. Daily streaks, badges and a dark card UI as the "motivation".
4. Calorie and macro photo scanning bolted onto a lifting app.
5. Public feeds, likes and stranger matching, launched with no users (the cold start).
6. No export and no import, so data is locked in.

**What users and reviewers complain about**
- **AI plans ignore fatigue and context.** GymStreak's reviewer saw heavy rows programmed the day after heavy deadlifts, and found the strength score "meaningless". [Indie Hackers, 2026-04-30](https://www.indiehackers.com/post/gym-streak-review-2026-my-honest-take-on-gymstreak-app-359b48d0e3)
- **Chatbot plans are incomplete.** A 2024 evaluation found ChatGPT exercise advice covered only about 41% of a proper ACSM prescription (what it did cover was about 91% accurate). In a 12-week trial, a human-coached group out-gained a GPT-4 plan group. GPT-based plans also tend to lack progression. [Rep Fitness, 2026-06-30, updated 2026-08-03](https://repfitness.com/blogs/training/ai-personal-trainer-worth-it)
- **Bad maths and flattery.** People using chatbots as coaches report wrong weekly totals, praise that felt like flattery, and an AI that "exists in a pure vacuum" without context. [NYT via The Star, 2026-04-20](https://www.thestar.com.my/tech/tech-news/2026/04/20/to-reach-their-fitness-goals-they-hired-coachgpt). The same article cites an industry survey saying two-thirds of gymgoers used AI fitness software in 2025, so "AI" alone no longer stands out.
- **Experienced lifters don't lack knowledge; they lack consistency.** One indie founder makes this argument (weak evidence: one post). [Indie Hackers, 2026-05-14](https://www.indiehackers.com/post/i-ve-trained-for-years-and-realized-i-didn-t-need-another-workout-app-39f0a62660)
- **Security in AI-built apps is often broken.** An audit of 50 vibe-coded apps found **88% had Supabase row-level security disabled** and 78% exposed secret keys. This is one author's audit, not a controlled study. [DEV, ~May 2026](https://dev.to/rishabh_kumar_6d865c83a4d/i-audited-50-vibe-coded-apps-heres-what-broke-1pb6). A Lovable-hosted app exposed about 18,700 user records through inverted auth logic and missing RLS. [The Register, 2026-02-27](https://www.theregister.com/2026/02/27/lovable_app_vulnerabilities)
- **Big apps track people too.** 4 of the 5 top workout apps Surfshark checked disclose tracking, and Strava says it trains AI on user data. [Surfshark, 2026-04-07](https://surfshark.com/research/chart/ai-fitness)

**The one counter-example worth copying:** WhyRep's founder argues the methodology, not the AI, is the product. Rule engines make the coaching decisions, and the LLM only explains them. [DEV, July](https://dev.to/arqamwd/logging-workouts-is-solved-im-building-what-comes-after-36cc). *Opinion:* Lift Log already works this way (rule-based RPE, plateau and readiness logic). We should **show it** instead of hiding it.

---

## 2. What lifters want and can't get (new findings this run)

| App | Unmet need or complaint | Source |
|---|---|---|
| Hevy | Single vs double weight logging is the most-raised request ("You've raised this a lot"). Injury management in Trainer is still only planned | [Hevy community update, July 2026](https://www.hevyapp.com/community-updates/july-26/) |
| RP Hypertrophy | Wants sets split by side for single-arm and split-stance lifts; no calendar of past workouts; price ($34.99/mo, $299.99/yr) | [App Store](https://apps.apple.com/us/app/rp-hypertrophy/id1555614554) |
| Liftosaur | Praised for flexibility and a $99.99 lifetime option; scripting is powerful but takes effort | [App Store](https://apps.apple.com/us/app/liftosaur/id1661880849) |
| Alpha Progression | Per-set recommendations, periodization and deloads are Pro only ($79.99/yr); a user asked for a 1RM estimate; privacy label lists tracking | [App Store](https://apps.apple.com/us/app/gym-workout-alpha-progression/id1462277793) |
| GymStreak | No data export | [Indie Hackers, 2026-04-30](https://www.indiehackers.com/post/gym-streak-review-2026-my-honest-take-on-gymstreak-app-359b48d0e3) |
| MacroFactor Workouts | No data import | `competitors.md` (checked 2026-11-24) |
| Newer apps (Lift Heavy, JustGains, Repko) | Market "import from Strong and Hevy" as a selling point, which shows that switching cost is real | [Lift Heavy](https://apps.apple.com/us/app/-/id6757272174), [JustGains](https://www.producthunt.com/p/justgains), [Repko board](https://repko.featurebase.app/p/import-workout-history-from-strong-and-hevy-csv) |

**Could not check this run:** Reddit threads directly (r/weightroom, r/Fitness, r/SideProject, r/vibecoding). Search returned no Reddit pages, and an aggregator page failed to load. Complaint data comes from store pages and blogs instead.

---

## 3. Training science behind the ideas

| Finding | Evidence | Quality |
|---|---|---|
| Lifters **under-predict reps left** by about 1 rep on average, regardless of training status. Accuracy is better close to failure and in later sets | [Halperin et al. 2021, Sports Medicine](https://pure.solent.ac.uk/en/publications/accuracy-in-predicting-repetitions-to-task-failure-in-resistance-/) | strong (meta-analysis, but heterogeneity was high) |
| Trained people under-predicted by 2.0 reps (0.8–2.8 across experiments) | [Armes et al. 2020, Front. Psychol.](https://frontiersin.org/articles/10.3389/fpsyg.2020.565416/full) | medium (small samples) |
| **Supervised** lifters chose heavier loads, progressed faster and gained more 1RM over 12 weeks | [Mazzetti et al. 2000, MSSE](https://pubmed.ncbi.nlm.nih.gov/10862549/) | medium (n = 18, supervision by a trainer, not a peer) |
| Max strength is mostly kept for up to about 4 weeks off. Regaining takes about half the time off. Suggested return: about −20% loads after a break under a month | [Stronger by Science, citing Bosquet 2013 and others](https://www.strongerbyscience.com/detraining/) | strong (meta-analysis summarized by a reputable source) |
| An **external-focus** cue gives a small acute strength boost (SMD 0.34). Long-term effects are unclear, and hypertrophy may even favour an internal focus | [Grgic et al. 2021, Sports](https://mdpi.com/2075-4663/9/11/153) | medium (few long-term studies) |
| 65.5% of weight-training ER injuries were from **weights dropping on the person**, and 90.4% involved free weights | [Kerr et al. 2010](https://pubmed.ncbi.nlm.nih.gov/20139328/) | strong (national ER data, 1990–2007) |
| Tonal partner workouts: alternate sets, each person gets their own weights, stats saved to each profile | [Tonal, 2023-03-10](https://tonal.com/blogs/all/discover-tonals-partner-workouts/) | medium (vendor; hardware product) |

---

## 4. Standout feature ideas (11)

Effort: **S** = one PR in `src/index.html`; **M** = a larger PR or a new data field; **L** = needs Supabase changes or a native bridge. None of these add trackers or third-party servers.

### 1. Kin Mode: train with a partner on one phone
- **What:** "Add a kin" when starting a workout. The app alternates sets between two lifters, gives **each person their own RPE-coached weights**, and the rest timer calls who's up next ("Alex, you're up: 185 × 6").
- **Why it beats the crowd:** this is the slogan as a feature. Loggers assume one person per phone. The new social apps match strangers or post feeds; none we found coach two people through one session. It is hard to copy because it needs per-person coaching logic (RPE, ghost, plate math), not just a second column. LiftCrew AI has "live group sessions", but it is new with no ratings, and Tonal does this only on its own hardware.
- **Evidence:** [Tonal partner workouts](https://tonal.com/blogs/all/discover-tonals-partner-workouts/) (medium); [LiftCrew AI](https://apps.apple.com/app/id6762237223) (medium, shows the idea is emerging); supervised lifters chose heavier loads ([Mazzetti 2000](https://pubmed.ncbi.nlm.nih.gov/10862549/)), though that was a trainer, not a partner, so the partner benefit is a **guess**.
- **Effort:** M. The partner is a local "kin" profile (new field, e.g. `profile.kin[]`), and their sets are saved as sessions tagged with the kin id. Hand-off: export the partner's sets as a file to import into their own app. Later, sync through accounts.
- **Brand fit:** the clearest "Never lift alone" proof. "Kin" + "bar" = lifting with your people.

### 2. "Why this weight?": open coaching
- **What:** tap any suggested weight to see the rule trail in plain words, e.g. "Last time 185 × 8 at RPE 9 → today's target RPE 8 → −2.5% → 180. Readiness low → −5% → 170."
- **Why it beats the crowd:** AI apps give answers with no reasons, and chatbots get the maths wrong. Showing a rule trail requires real rules, which a prompt wrapper doesn't have. It also teaches lifters to trust the coach, or to correct it.
- **Evidence:** [WhyRep methodology post](https://dev.to/arqamwd/logging-workouts-is-solved-im-building-what-comes-after-36cc) (weak, one founder); [NYT/The Star](https://www.thestar.com.my/tech/tech-news/2026/04/20/to-reach-their-fitness-goals-they-hired-coachgpt) (bad maths, flattery); [Rep Fitness](https://repfitness.com/blogs/training/ai-personal-trainer-worth-it) (incomplete AI plans).
- **Effort:** S. The suggestion functions already compute each step; collect them into a short list.
- **Brand fit:** the coach as a training partner who explains, not a black box. Good share and screenshot material.

### 3. Comeback mode: a smart return after a break
- **What:** after about 10 or more days with no workout, Home shows "Welcome back". The first week's loads drop by gap length (about −10–20% under 4 weeks off, more for longer) and ramp back over about half the time off. Comeback weeks don't trigger plateau alerts and don't count as failed progress.
- **Why it beats the crowd:** most apps either pretend nothing happened (so the old weights crush you) or reset everything. A consistency problem ("I fell off") is what experienced lifters actually have. *Guess:* I didn't see this in any competitor source, but I did not check every app. Also check that readiness and plateau logic don't already do part of this.
- **Evidence:** [Stronger by Science on detraining](https://www.strongerbyscience.com/detraining/) (strong); [Indie Hackers consistency post](https://www.indiehackers.com/post/i-ve-trained-for-years-and-realized-i-didn-t-need-another-workout-app-39f0a62660) (weak).
- **Effort:** S. A load multiplier from days since the last session, plus a Home card.
- **Brand fit:** "Never lift alone" also means the app doesn't shame you; it brings you back.

### 4. Switch in 2 minutes: import from Strong, Hevy and FitNotes
- **What:** pick the CSV export from Strong, Hevy or FitNotes. Kinbar maps the exercises, and PRs, e1RM, ghosts and the History calendar work from day one.
- **Why it beats the crowd:** the people most likely to switch (experienced lifters, Nheil's gym audience) already have years of data elsewhere. New apps are adding importers because empty history is a reason not to switch. It is harder than it looks: name mapping, units and dates.
- **Evidence:** [MacroFactor "no import" complaint](https://apps.apple.com/us/app/6737156524) (via `competitors.md`); [Lift Heavy](https://apps.apple.com/us/app/-/id6757272174), [JustGains](https://www.producthunt.com/p/justgains), [Repko plan](https://repko.featurebase.app/p/import-workout-history-from-strong-and-hevy-csv) (medium).
- **Effort:** M. A file picker plus parsing on the device (no network), an exercise-name map with "match manually", and a test with sample CSVs. **Need:** real export samples, since the formats were not verified this run.
- **Brand fit:** "Bring your history. Keep your progress."

### 5. Spot Call: safety on heavy sets
- **What:** before a bench or squat set planned at RPE 9+ or about 90%+ of e1RM, a one-tap check appears: "Safeties set? Spotter?" In Kin Mode, the partner's screen says "Spot Alex: 3 reps target". A **"spotted rep"** toggle keeps assisted reps out of PRs and e1RM.
- **Why it beats the crowd:** no app we checked treats spotting as part of the set. Counting assisted reps inflates e1RM, which then inflates the next suggestion; the toggle keeps the coach honest.
- **Evidence:** dropped weights cause 65.5% of weight-training ER injuries, and 90.4% involve free weights ([Kerr 2010](https://pubmed.ncbi.nlm.nih.gov/20139328/), strong). That spotting prompts reduce injuries is a **guess**.
- **Effort:** S (one new optional set field, e.g. `spot:1`).
- **Brand fit:** literally "Never lift alone". Safety is also a CLAUDE.md rule 7 fit.

### 6. RPE calibration check
- **What:** about every 4 weeks, on a safe lift (machine or dumbbell, never heavy barbell work without safeties), the app asks "How many reps could you do?" and then has the lifter go to technical failure on that set. It learns each lifter's bias ("you under-call by about 2 reps") and corrects future RPE-based weights.
- **Why it beats the crowd:** every RPE app trusts the lifter's guess, and research says the guess is usually off. A coach that measures and corrects the input is real training knowledge, not a prompt.
- **Evidence:** [Halperin 2021](https://pure.solent.ac.uk/en/publications/accuracy-in-predicting-repetitions-to-task-failure-in-resistance-/) (strong); [Armes 2020](https://frontiersin.org/articles/10.3389/fpsyg.2020.565416/full) (medium). This differs from the backlog's "RPE coach for beginners", which explains RPE but doesn't measure the error.
- **Effort:** M. Store a per-lift bias (new field), and use a shrunken average so one bad test doesn't swing it.
- **Brand fit:** "coach every set", made honest.

### 7. Crew: a private group of 2–8 lifters
- **What:** a crew you join with an invite code. A weekly **crew bar** fills as each member completes their planned sessions. Members can send a "kin check-in" to someone who missed. There is no public feed, no likes and no stranger matching.
- **Why it beats the crowd:** social apps launch with empty feeds (0–6 ratings). Nheil's audience is the starting crew. It also offers group accountability without the feed that divides Hevy users.
- **Evidence:** [Gym Buds](https://apps.apple.com/us/app/id6757264190), [Gymspot](https://apps.apple.com/app/id6756526158), [SYNCT](https://apps.apple.com/app/6759366019) (show demand and cold start, medium); Hevy's feed divides users (`competitors.md`, competitor source).
- **Effort:** L. It needs Supabase tables with **correct row-level security** (the main failure in vibe-coded apps), an invite flow and a privacy-policy update. Share only completion counts, never weights or bodyweight, unless the member opts in.
- **Brand fit:** the "kin" in Kinbar. A witnessed-PR badge could later live here (an untested guess).

### 8. Per-side logging for single-arm and single-leg lifts
- **What:** single-arm and split-stance lifts log left and right reps (and weight if needed). An imbalance of 15%+ over 3 weeks is flagged, and a link to the pain log offers itself.
- **Why it beats the crowd:** this is Hevy's most-raised request and also an RP review complaint. It is a small feature, but it shows we listen.
- **Evidence:** [Hevy, July 2026](https://www.hevyapp.com/community-updates/july-26/); [RP Hypertrophy App Store](https://apps.apple.com/us/app/rp-hypertrophy/id1555614554) (medium). The 15% threshold is a guess.
- **Effort:** S–M (new optional fields `rl`/`rr`; old sets keep working).
- **Brand fit:** progress on both sides; the pain log already knows the body map.

### 9. One cue per set
- **What:** a short external cue pinned to each main lift ("push the floor away", "bend the bar"), shown on the set card. Lifters can write their own, and the cue can be turned off for accessories.
- **Why it beats the crowd:** generic apps show long how-to text or videos. One cue at the moment of the set is what a coach or partner actually says.
- **Evidence:** [Grgic 2021](https://mdpi.com/2075-4663/9/11/153): a small acute strength benefit; long-term evidence is thin, and hypertrophy may favour an internal focus. So default cues go on main lifts only (medium).
- **Effort:** S (a cue list in the app plus an optional user field).
- **Brand fit:** the partner in your ear.

### 10. Train with Nheil: creator ghost
- **What:** Nheil's own program, plus a weekly "Nheil's session". Followers race a ghost of Nheil's logged sets, **scaled to their own e1RM %**, so a beginner and Nheil can race fairly. The ghost data is a JSON file on Nheil's own GitHub Pages (the same pattern as the planned `partners.json`; no new third-party server).
- **Why it beats the crowd:** a vibecoded app can't copy a real lifter's training log or audience. This turns Nheil's social posts into in-app sessions ("race me this week").
- **Evidence:** Boostcamp gives away 99 of 132 coach programs ([Boostcamp](https://www.boostcamp.app/is-boostcamp-free), checked 2026-11-28); `monetization.md` §5 (Nheil's programs). That it drives installs is a **guess**.
- **Effort:** M (reuses ghost race; needs a publish script for Nheil). This is a new angle on "Ghost race a friend" and "Nheil's paid programs" in the backlog.
- **Brand fit:** a progress bar you chase together.

### 11. Trust page: "Your data, your bar"
- **What:** a Settings page that states plainly that the app works offline, where data lives (phone, plus Supabase only if you sign in), when the last backup ran and that there are no trackers, with one-tap full export (JSON + CSV). Before launch, run a written RLS self-audit of the Supabase tables.
- **Why it beats the crowd:** most top apps track, many vibe-coded apps leak, and some (GymStreak) don't export at all. Being provably clean is a moat a rushed app can't fake.
- **Evidence:** [Surfshark 2026-04-07](https://surfshark.com/research/chart/ai-fitness); [DEV audit](https://dev.to/rishabh_kumar_6d865c83a4d/i-audited-50-vibe-coded-apps-heres-what-broke-1pb6) (weak); [The Register](https://www.theregister.com/2026/02/27/lovable_app_vulnerabilities) (medium). CSV export is already in Next; the new angle is the trust page plus the RLS audit.
- **Effort:** S (page plus export); the audit is an ops task.
- **Brand fit:** black-and-white, honest, no noise.

---

## 5. Top 3 (ranked, opinion)

1. **Kin Mode.** It turns the slogan into the product, nobody does it well on a phone, and it brings a second person into the app every session (built-in growth).
2. **"Why this weight?"** It is small (S) and makes our real coaching visible next to the AI wrappers. It also builds the trust every later Pro feature needs.
3. **Switch in 2 minutes (import).** Growth matters more than price (`monetization.md`), and the experienced lifters Nheil reaches all have history in Strong or Hevy.

Honourable mention: **Comeback mode** has the best effort-to-value ratio and could ship in one small PR.

---

## 6. Don't build

| Feature | Why not |
|---|---|
| Generic LLM chat coach | It is the main pattern every new app copies, and reviewers call it a common wrapper. It needs a third-party AI server (CLAUDE.md rule 3), adds prompt-injection risk, gets maths wrong and flatters ([HN Showcase](https://hnshowcase.com/post/47505688/i-built-the-first-ai-agentic-fitness-coaching-app), [The Star](https://www.thestar.com.my/tech/tech-news/2026/04/20/to-reach-their-fitness-goals-they-hired-coachgpt), [DEV audit](https://dev.to/rishabh_kumar_6d865c83a4d/i-audited-50-vibe-coded-apps-heres-what-broke-1pb6)) |
| Calorie/macro photo camera | A commodity (LiftCrew AI and others). It needs a vision server, estimates are guesses, and it pulls toward diet advice (rule 7). The Cut coach stays training-only |
| Questionnaire-generated AI plan | Everyone has one, and it ignores fatigue ([GymStreak review](https://www.indiehackers.com/post/gym-streak-review-2026-my-honest-take-on-gymstreak-app-359b48d0e3)). We already have a real periodized plan |
| Public feed, likes, follower counts | Cold start, moderation load, and a feed that divides Hevy users. Use private crews instead |
| Stranger or location gym-partner matching | Safety and privacy risk (apps are rated 13+; Gym Buds collects location). Kin are people you already know |
| Daily streaks that break on rest days | Rest days are part of the plan. *Guess:* punishing them pushes overtraining or quitting. Keep the weekly plan-based streak |
| Global strength leaderboards / rankings | Unverifiable numbers, and they reward chasing maxes. Compare to your past self, your kin or your crew instead |
| AI form "scores" from the camera | Claims of judging safety from a phone video are risky. If Velocity Coach goes ahead, keep it to bar path and speed, not "form is safe" |

---

## What I could not check

- Reddit threads directly (search returned none, and an aggregator page failed to load). Complaints come from store pages, blogs and Product Hunt.
- Two PubMed Central pages needed approval that nobody answered (the Grgic and Halperin findings came from MDPI and Solent mirrors instead).
- Liftcue/Ironcue: no app found under those names.
- Whether Strong, Hevy or Fitbod already have any comeback-after-break logic (not seen in the sources, not proven absent).
- The real CSV export formats of Strong, Hevy and FitNotes.
- Several new apps show dates without years; "2025–26" is inferred from IDs and copyright lines.
