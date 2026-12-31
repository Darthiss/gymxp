# Bro roadmap

Work top to bottom. Each step is one branch, small enough to ship alone. Tick it here when it merges.

**Sizes:** S = one focused change. M = several files, one sitting. L = several sittings.

**How requests are tracked.** Everything lives in this file, so the plan, its order and its reasons are in one place that every session reads first. A new request goes in on the day it arrives:
1. The owner's words, shortened, as a row in [Requests](#requests), with the step that answers it.
2. A step in the phase it belongs to, with a size and a short section saying what done looks like. If it isn't going to be scheduled yet, it becomes a line in [Backlog](#backlog-not-scheduled) (B.1, B.2…) instead, and moves into a phase when its turn comes.
3. A place in [Up next](#up-next), if it changes the order, with the reason added to [Why this order](#why-this-order).

A step keeps its id for life, and ids are never reused. When a step merges, tick it here and give it a short paragraph under Shipped.

## Where things stand

*As of 31 December 2026.* Phases 1, 2, 3 and 5 are live: the star system, the new end screen, trophies, legends (shelved since), a full balance review and training insights. The app is now called Bro, with a new look and mascot. Phase 5 went before Phase 4 at the owner's request, and so did body and strength goals. **Phase A is live:** private accounts on Supabase, end-to-end encrypted, with a guest list and a nightly backup. The owner moved over on 23 November 2026. **Bro's gym** (Phase R) is live as a prototype, with its own tab: the room is saved and synced, and its trophies are now figures. On 2 December the owner added a backlog: a docs review (D.1, done the same day), a lighter app (Phase U), a fourth round for the gym (R.5–R.10) and two ideas for later. By 3 December Phase U was done, U.5's pictures included, and the gym had Christmas, day and night, switches, new posters, floor zones with painted words, cardio machines and an Argentine corner. The same day the owner asked for a pink corner, with the second user in mind (R.11), and for Bro to wear his gym clothes all over the app (R.12); both shipped that evening. At the end of December the gym became something to use, not only to look at (R.13), and Bro started using it himself (R.15). [Up next](#up-next) has the order. The public launch has no date and no target.

**Open checks, all for the owner:**
- [ ] **On an iPhone,** log a workout afterwards and confirm "Add time" shows and opens the picker (step 1.1).
- [ ] **Playtest for 2–4 weeks** and tune Phases 2 and 3 together (step 2.5).
- [ ] **From March 2027,** run the calibration again, when it has enough history to judge the third star (step 2.3).
- [ ] **Body and strength goals:** after a month of use, check whether "Go up" filling in the heavier weight feels right at the gym, and whether the rate bands match how the gain actually looks in the photos.

## Up next

One step at a time, in this order. [Why this order](#why-this-order) explains it.

1. **R.4** The frame rate on an older phone, now that R.6, R.9, R.13 and R.15 have added the most to draw
2. **[Phase 4](#phase-4-spanish),** Spanish

**These go ahead of the list when they're due:** [S.3](#s3-her-setup--s) on the day she's ready; A.7 once the account has run a week or two without trouble (it started on 23 November); and whatever the playtest (2.5) turns up.

**Later, not scheduled:** [B.1](#b1-leaderboards-with-friends--l), leaderboards with friends, once friends are on the app (S.6). [B.2](#b2-a-name-for-the-app--s), a name for the app, before Phase 6.

## Status

- [x] **0** `CLAUDE.md`, this roadmap and the [game design](docs/GAME_DESIGN.md)

**Phase D: Docs** (from the owner's backlog, December 2026)
- [x] **D.1** Docs review: every doc matches the app as it is now · M

**Phase U: A lighter app** (from the owner's backlog, December 2026)
- [x] **U.1** Show or hide "Muscles worked" on a workout page · S
- [x] **U.2** One name for trophies, and their 3D figures on Career · M
- [x] **U.3** Less text on screen: an ⓘ for the details · M
- [x] **U.4** Bro's gym in the tab bar · S
- [x] **U.5** Pictures for the five exercises without one · S
- [x] **U.6** Career says where you are: the season's medals and the Trophies tab · M
- [x] **U.7** Easier to read and tap · M
- [x] **U.8** Today: one obvious Start, and one list of goals · M
- [x] **U.9** Start and end times, and the duration worked out from them · S
- [x] **U.10** Ranks without metal names · S
- [x] **U.11** Weigh-in at the top of Body, and shorter lists · S

**Phase 1: Fix daily friction**
- [ ] **1.1** Start time always visible on iOS · S · *live, needs an iPhone check*
- [x] **1.2** Reorder exercises during a workout · M
- [x] **1.3** Make the engine cheaper to recompute · S

**Phase 2: New progression system**
- [x] **2.1** Shelve Hero Physique behind a flag · M
- [x] **2.2** Star engine · L
- [x] **2.3** Calibrate on a real log · S · *first pass done, recheck from March 2027*
- [x] **2.4** Switch the app from XP to stars · L
- [ ] **2.5** Playtest and tune for 2–4 weeks · S · *in progress*

**Phase 3: Make the big moments matter**
- [x] **3.1** New end-of-workout screen · M
- [x] **3.2** Trophies and milestones · M
- [x] **3.3** Legends rework · M
- [x] **3.4** Balance review: ranks, rarity, long-term trophies · M

**Phase A: Private accounts** (live since November 2026; A.7 left)
- [x] **A.1** Owner: create the two Supabase projects · S · *[owner's guide](docs/ACCOUNTS.md)*
- [x] **A.2** A seam for sync, with GitHub still behind it · M
- [x] **A.3** End-to-end encryption and the recovery key · M
- [x] **A.4** Sign-up, sign-in, sync and photos on Supabase · L
- [x] **A.5** Nightly backup, privacy page and account deletion · S
- [x] **A.6** Move the owner over · S
- [ ] **A.7** Retire the GitHub path, after a week or two on the account · S

**Phase S: A second user** (S.3 when she's ready)
- [x] **S.1** Sex-specific health review: every body and health formula checked for women · M
- [x] **S.2** Glute and lower-body exercises, and the staples women train most · S
- [ ] **S.3** Her setup: account, install, profile and routine · S
- [ ] **S.4** Her first month: playtest and fix what's missing · S
- [ ] **S.5** Decide the open questions for her · S
- [ ] **S.6** Friends: up to five more, after her first month · S

**Phase 4: Spanish**
- [ ] **4.1** i18n foundation · M
- [ ] **4.2** Translate the app and add the setting · L
- [ ] **4.3** Translate the exercise catalog · L

**Phase 5: Training insights**
- [x] **5.1** Muscle volume library · S
- [x] **5.2** Body map · M
- [x] **5.3** Routine check: what's missing · M

**Phase R: Bro's gym** (an idea of the owner's, December 2026; a prototype, live from the card on Today)
- [x] **R.1** Prototype: the 3D room, nineteen machines loaded with your heaviest sets, decor, the wardrobe, and what training earns · L · *shipped December 2026*
- [ ] **R.2** Owner: play with it on a phone (or in `?demo#/room`), then settle prices and the room sizes (earned versus bought is settled) · S
- [x] **R.3** Save the room with the rest of the data, synced and end-to-end encrypted · M
- [ ] **R.4** Polish on a real phone: framing, item details, the frame rate on an older phone · L
- [x] **R.5** Christmas in the gym, and seasonal decor after it · M
- [x] **R.6** Day and night, and lights you switch · M
- [x] **R.7** Turn things at an angle · S
- [x] **R.8** Floors and zones · M
- [x] **R.9** More to buy: gym extras and an Argentine corner · M
- [x] **R.10** Funny Bro posters · S
- [x] **R.11** A pink corner: bubble tea, Pilates, a selfie mirror, and clothes for Bro · M
- [x] **R.12** Bro wears his gym clothes all over the app · M
- [x] **R.13** A gym you can use: the workout on the whiteboard, things that work when tapped, and the models rechecked · L
- [x] **R.14** A holiday present: 50 stars for the shop · S
- [x] **R.15** Bro uses everything, close-ups, livelier pets and a card you read at a glance · L

**Phase 6: Public launch** (last, no date and no target)
- [ ] **6.1** Settle what can't change later · M
- [ ] **6.2** Open sign-up to anyone · M
- [ ] **6.3** Install flow and reminders · M
- [ ] **6.4** Friends and leagues · L

**Backlog** (wanted eventually, not scheduled)
- [ ] **B.1** Leaderboards with friends, opt-in: absolute, and fair across sex and bodyweight · L · *once friends are on the app*
- [ ] **B.2** A name for the app, with Bro staying the mascot · S · *before Phase 6*
- [x] **B.3** What the December design review found · M · *became U.7, U.8, U.10 and U.11; the rest timer was declined*

## Decisions made

| Decision | Choice |
|---|---|
| Progression system | Stars per workout, levels, weekly streak, machine medals. Full reasoning in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) |
| Third star | Stays at half your exercises. The first real log ran high, which is expected early, and a stricter rule would break the long term |
| Trophies | A big collection on purpose: plenty to unlock, each worth having. Rep Factory and Volume Beast stayed at the owner's request, even if rarely reached |
| Olympian | About 2,500 workouts, roughly a decade of hard training. Level 125. Nobody gets there in under 7 years |
| Imported history | A head start, not a shortcut: it earns stars up to Seasoned Lifter (960★), then only logged workouts do |
| Hero Physique | Shelved behind a flag, with code and tests kept. Decide its future before Phase 6 |
| Legends | Shelved behind a flag in November 2026, at the owner's request, with code and tests kept. Their challenges pay no stars while off. Decide with Hero |
| Spanish register | Neutral Latin American |
| Accounts | Supabase on the free plan, built next (Phase A) for the owner, the second user and up to five friends. Email and password, with sign-up limited to a guest list. No GitHub. Google can come later if it works in an iPhone Home Screen app; Apple needs a paid developer account |
| Privacy | End-to-end encrypted. Each phone locks the data before uploading it, so Supabase, the backups and the owner as admin see only emails, sync times and sizes. A forgotten password is fixed with the recovery key; losing both loses the data, by design |
| Public launch | No date and no target. Private accounts first, then Spanish, then decide |
| Next user | A second user, a woman, once Phase A is live and before Spanish. Health formulas follow the profile's sex wherever the science differs |
| Training insights | Rule-based, not AI. An LLM would need a new CSP host, an API key in a client-only app, and training data sent to a third party, for checks that plain rules handle well |
| Trophy naming | "Trophy" everywhere a person reads it (December 2026). The code keeps `ACHIEVEMENTS` and every trophy id |
| Seasonal decor and new posters | Some free, the best bought with stars (December 2026). Whatever is for sale stays for sale all year, so nothing has to be bought before it disappears |
| Rank names | No metals: Bronze, Silver, Gold, Platinum and Diamond Lifter became Steady, Strong, Seasoned and Veteran Lifter, and Powerhouse (December 2026). Metals belong to season and machine medals. Levels didn't move |
| Rest timer | Declined by the owner (December 2026). Routines still show their rest times |
| Tracking requests | All in this roadmap: steps in phases, unscheduled ideas in the Backlog, the owner's words in Requests. No issue tracker, so the order, the reasons and the decisions stay in the one file every session reads first (December 2026) |

## Open question

**Should logged minutes keep earning the second star on short workouts?** The rule is 10+ sets, or 30+ logged minutes. That helps cardio days, but it also means 8 sets with a 40-minute watch reading earns ★2, and the same workout without a watch doesn't. The alternative is to count minutes only on days with no sets. It's a one-line change in `computeGame`, best decided after the playtest.

## Why this order

1. **Friction first.** Small, independent fixes you feel at every workout.
2. **The new system before anything built on it.** The end screen, trophies and legends all display progression, so rebuilding them first would have meant doing them twice.
3. **Rewards next,** on top of the new system. These shipped before the playtest finished, at the owner's request.
4. **Spanish after the rewrites,** so we didn't translate text about to be deleted. It was planned before insights, but the owner wanted the body map sooner, so Phase 5 shipped first and its text joins the 4.2 translation.
5. **Insights** share one library (5.1), so it comes first.
6. **Private accounts before her,** because she has no GitHub account and the log is health data. Phase A is sized for seven people, not the public: one free Supabase setup, a guest list, end-to-end encryption. The owner moves over first, so the owner's long log tests it before anyone else's data is on it.
7. **A second user before Spanish,** at the owner's request. One real person who isn't the owner, and the first woman, will show what the app gets wrong for someone else, and that's cheaper to learn now than after translating it. If she'd rather use it in Spanish, Phase 4 comes straight after.
8. **Public launch last, with no date.** Phase A does the hard technical part. What's left is opening sign-up, and the responsibilities that come with strangers' data.
9. **The owner's December backlog, docs first.** Every later step edits these docs, and a doc that's wrong misleads every session after it.
10. **Then effort against reward,** at the owner's request: small steps felt at once go first, and a step that makes others easier goes before them. U.1 and R.7 are small. U.4 puts the gym one tap away for every gym step after it. R.6 builds the glow and the on-off switch that R.5's tree and lights reuse.
11. **Christmas has a date.** It has to ship by mid-December or wait a year, so if anything before it drags, it moves up.
12. **The text pass before Spanish.** U.3 rewrites text across the app, and U.2's renaming goes in the same pass, so Spanish translates the final words, and fewer of them.
13. **Then more to see:** the figures, posters, floors and things to buy. U.5 waited for its pictures, which became drawings, and R.4's frame-rate check comes after the steps that add the most to draw. Spanish follows, unless she needs it sooner (S.4).
14. **Leaderboards and the name wait.** Leaderboards need friends on the app (S.6) and a server feature. The name only matters before strangers see the app (Phase 6).

## Working rules

- **Before merging:** `npm test`, `npm run build`, and a real look at the change with `?demo`. Unit tests didn't catch either of the two worst bugs in Phase 3.
- **Shipping:** `main` deploys immediately and there is no staging. After pushing, confirm the Actions run and check the live site. iOS-specific fixes need a real iPhone, which means after deploying or through an HTTPS tunnel.
- **Accounts:** from Phase A on, local dev uses the `bro-test` Supabase project. Try account and sync changes there, never on real accounts.
- **Rules:** scoring is recomputed from the log, so any change re-scores all history. This is cheap now, with one real user, and gets expensive after the public launch. Settle the rules before Phase 6.
- **Language:** from step 4.2 on, new text ships in both languages.
- **Seams:** keep network code behind `Store` and the engine pure. That's what makes Phase A a swap and not a rewrite.
- **Privacy:** nothing readable leaves the phone. A later server feature (reminders, leagues) gets only the little it needs, sent on purpose, never the log.
- **Public repo:** these docs are public, so keep real training data and people's names out of them. The Supabase project URL and publishable key are public by design and can live in the repo. The secret key and the database password never do.

---

## Shipped

### Phase 1: Fix daily friction

- **1.1 Start time on iOS.** "Log it afterwards" leaves the start time blank on purpose, and iOS Safari draws nothing for an empty time input, so the row looked empty until you tapped the right spot. `PickerField` shows "Add time" with the real input stretched invisibly over it, for date inputs too. The code path matches the report, but it's still unconfirmed on a device.
- **1.2 Reordering.** "Do next" moves an exercise right after the last one you started, and a Reorder sheet handles anything else, in both the logger and the gym checklist. It affects today only: the saved routine changes only in the editor. It uses arrows because HTML5 drag doesn't work on iOS touch; add pointer-based drag only if arrows feel slow. Since November 2026 each exercise card also has a ↕ button that opens the sheet with that exercise highlighted, and the top button reads "Change order" with its own icon: the old grey "Reorder" shared the machine-settings icon and went unnoticed, including when editing a saved workout.
- **1.3 Engine speed.** Recomputing 2 years of workouts went from about 100 ms to under 10 ms on a desktop, by caching the week count behind `seasonOf` and sharing one result across components (`gameFor()`).

### Phase 2: New progression system

The design and its reasoning are in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

- **2.1 Hero Physique shelved** behind `FEATURES.hero`. Old Hero workouts still open, its plain strength milestones moved to Strength, and tests run with the flag both off and on.
- **2.2 Star engine.** Stars per gym day, level from stars (`n² − 1`), ranks by level, a one-visit weekly streak with shields, Perfect Weeks with flame multipliers, season medals, machine medals, bonus stars and one weekly challenge, all derived from the log. It also fixed an old bug: changing your weekly goal rewrote every past week. `Profile.goalHistory` now holds changes, which start the following Monday.
- **2.3 Calibration.** `npm run calibrate -- path/to/bro-backup.json` compares a real log with the [targets](docs/GAME_DESIGN.md#how-well-know-it-works) and says which number to adjust. On the first pass (November 2026, 10 real gym days) the second star and level pace were on target. The third star ran well above the long-run range, which is expected this early, so the rule stayed and the tool now says `WAIT` until it has 6 months and 30 gym days of history.
- **2.4 The switch.** XP, rank points and the visit requirement on ranks are gone from every screen. Today leads with the streak, the logger shows live stars and what it takes to beat last time, and history shows star ratings.
- **2.5 Playtest: still open.** The riskiest question is whether you actually look at "to beat" while training, because the whole system leans on that moment. The design doc lists what else to check.

### Phase 3: Make the big moments matter

Built before the playtest finished, so expect to tune it.

- **3.1 End of workout.** The stars land one by one, then each exercise shows what changed, with records as old → new. Small rewards share rows or chips, the week's status and next routine sit under the level bar, and Done stays pinned. A normal workout fits a phone screen without scrolling. It compares the whole game before and after saving, so edited and backdated workouts show what really changed. **To tune:** whether 2.2 seconds is the right wait before a reveal, and how long the screen gets on a day with many rewards.
- **3.2 Trophies and milestones.** [A collection of trophies](docs/GAME_DESIGN.md#trophies): 14 cut, 20 added, 12 legend challenges. The Awards tab has a rarity summary, 4 groups, one card per ladder with a sheet for its tiers, and "See all" for the rest. It went from about 7 screens to about 4. Epic-or-better trophies and new ranks get a full-screen reveal (`bigMoments()`), Career has a dated story (`careerStory()`), and Today's closest goal skips Common trophies.
- **3.3 Legends.** [Career clock, equivalents, 3 challenges each](docs/GAME_DESIGN.md#legends), and lift bars only for lifts you've logged. The percentage score that barely moved is gone. The card only needs a name, a short story and a list of challenges, so a friend can use the same layout in 6.4.
- **3.4 Balance review.** 40-year simulated careers showed Olympian was too close and the ladder too front-loaded. [The review](docs/GAME_DESIGN.md#balance-review-november-2026) has the numbers. Olympian moved from about 6 to about 9 years for a flawless 5× lifter, with a new Demigod rank and re-spaced ranks. Rarity now follows real unlock time, with a new Mythic tier and bigger pay, for 136 trophies in total. Goals above 5 pay like 5, and imported workouts stop paying stars at Gold Lifter. The level formula didn't change, so levels only shift slightly through trophy stars, but ranks now sit at different levels.

### Phase 5: Training insights

Shipped before Phase 4, at the owner's request.

- **5.1 Muscle volume.** `lib/muscles.ts` turns logged workouts or a planned routine into weighted sets per muscle: 1 for a primary muscle, 0.5 for a secondary one. Custom exercises split their sets across their group's main muscles, and benchmarks don't count. The 4-week average divides by the weeks you've actually been training, so a new log isn't diluted, and keeps each exercise's real total so the parts add up on screen.
- **5.2 Body map.** A Muscles tab in Progress with hand-drawn front and back figures (`components/BodyMap.tsx`), shaded in one lime ramp by weekly band: under 4, 4–9, 10–20, over 20. The ramp passed an ordinal palette check. It switches between a 4-week average (the default, since a partial week reads as "low" everywhere) and this week. The same numbers appear as most- and least-trained lists, and tapping a muscle opens a sheet with where its sets come from. Each workout page has a small "Muscles worked" map, shaded relative to that workout's busiest muscle, because weekly bands don't fit one session. The end screen was left alone; it still only just fits a phone.
- **5.3 Routine check.** `lib/routineCheck.ts` runs plain rules over the rotation, at your weekly goal: missing major muscles, planned exercises not logged in 4 weeks, push against pull, quads against hamstrings, muscles under 4 sets a week, and missing movement patterns, with lunges and carries offered as ideas. It shows at most 3 findings. Each suggests one exercise, preferring ones you've logged, and the routine it fits best, and a tap adds it (`withExercise()` keeps `exerciseIds` in sync). The Routines list checks the whole rotation, and the editor shows the ideas for the routine being edited. The catalog gained a `pattern` field in `CURATED`, regenerated from the unchanged upstream dataset. **To tune:** whether the 4-set "light" threshold and the 1.5× and 2× balance ratios feel right on a real plan.

### Also shipped

- **Health review.** Every piece of training and body content was checked for accuracy: [what changed and why](docs/GAME_DESIGN.md#health-review-november-2026). In short: corrected muscle data with shoulders split in three, warm-ups left out of set counts, estimated 1RM capped at 12 reps, heavier lifts needing half the reps to count as a beat, session titles by split, a goal-weight floor and trend, waist ÷ height beside BMI, no star for heat, an age-based heart-rate trophy, fixed instruction cues and a "not medical advice" line. It re-scores history slightly, so recheck the third star at the next calibration.

- **Body and strength goals.** A coach's plan, reviewed and adjusted: [what was built and why](docs/GAME_DESIGN.md#body-and-strength-review-november-2026). The Body tab reads weight as a weekly average with a monthly rate judged against a phase (lean gain, cut or maintain), adds tape measurements (waist, neck, arm and chest; for women, hips and thigh in place of chest since S.1) to the weigh-in they're taken with, and estimates body fat, lean mass and FFMI. A gain gets a check-in when the waist is up 4 cm, and a gain-quality number after 8 weeks. Strength has a "Lift someone" goal with three benchmarks, barbell lifts show estimated 1RM ÷ bodyweight, sets can be marked as warm-ups, and the logger fills in the next weight ("Go up") once every working set reaches the top of the routine's range. Goblet Squat and two new carries, Front Carry and Goblet Carry, joined the catalog. The legends no longer compare your lifts with their records.

- **Routine days.** Routines are numbered as days of the rotation (1, 2, 3…) on the Routines tab, Today, the logger and the end screen, and "Reorder days" sets the order. Until then they keep their name order. "Up next" is still the routine done longest ago, so a missed day comes back; ties go to the earlier day.

- **Docs review (D.1, December 2026).** The README, CLAUDE.md, the accounts guide, this roadmap and the design doc were checked against the app. Accounts are now described as the main way in, with GitHub as the path A.7 retires. Bro's gym is in the README, and the CSP's Supabase host is in CLAUDE.md. Plans for shipped work (Phase 5, Phase A) were cut down to what they decided. A new rule says how requests are tracked, and another says how app text should read.

- **Farmer's Walk,** logged as weight per hand and seconds walked. Adding it made time records work on any timed exercise, and exercise pages show the longest time in place of an estimated 1RM.

- **Kettlebell March (December 2026),** marching in place with one kettlebell held at the chest by its horns, logged as the kettlebell and seconds, like the carries. It counts as core work rather than a carry, because you don't travel and your grip barely works, so a routine with only marches still gets the carry idea. The dataset doesn't have it, so it's written by hand with a pair of drawings, and on Bro's gym it trains at the kettlebell rack.

- **Front raise with one dumbbell (December 2026).** Dumbbell Front Raise asks how you held it: one in each hand, or one in both. They compare by total weight, so one of 10 kg equals 5 kg in each hand, and switching never fakes a record or costs you one. Weights filled in from last time follow the switch, and Progress shows everything the way you last held it. One arm at a time still counts as one in each hand. Another dumbbell exercise can offer the same choice with `oneDumbbell` in `CURATED`.

- **Glute Med Kickback (December 2026),** the cable kickback turned out to the side, for the glute medius. The dataset doesn't have it, so it's written by hand with a pair of drawings, and the second one has a corner view from above, because the angle is what sets it apart. It counts fully for the abductors and the glutes, and half for the hamstrings.

---

## Phase D: Docs

### D.1 Docs review · M

Check every doc against the code and the live app: `README.md`, `CLAUDE.md`, this roadmap, `docs/GAME_DESIGN.md` and `docs/ACCOUNTS.md`.
- **Fix** what's wrong.
- **Add** a line for what shipped without one.
- **Cut** what no longer helps. Plans for steps shipped long ago can shrink to their decisions: Phase 5's plan, for instance, repeats its summary under Shipped.

**Keep:** every decision and its reason, every "never rename" rule, and anything a later step builds on. A.7 will rewrite the GitHub parts, so make those correct, not polished.

**Done when** someone new to the code could build the next step from the docs alone, and nothing in them contradicts the app.

## Phase U: A lighter app

From the owner's backlog, December 2026: small things felt at every visit. Most of it changes text, so it comes before Spanish.

### U.1 Show or hide "Muscles worked" · S

The workout page's muscle map folds away with a tap on its heading. The phone remembers the choice in plain localStorage, as it does `logmode`: it isn't sensitive and doesn't need to sync.

**Shipped, December 2026.** A tap on the heading hides the map and shows it again. Hidden, the section keeps one sentence, such as "Mostly abdominals, glutes and quadriceps." The choice is stored as `gymxp:musclemap`.

### U.2 One name for trophies, and their 3D figures · M

**The name: trophy,** everywhere a person reads it, decided in December 2026. One thing went by four names: the tab said Career, its segment Awards, the line under it Trophies, and the code achievements. Career keeps its name, for the whole tab, and Awards becomes Trophies. The code keeps `ACHIEVEMENTS` and every trophy id, which are never renamed. The renaming shipped with U.3, so this step is now the figures.

**The figures.** Trophy cards and sheets show the trophy's 3D figure from the cabinet (`buildTrophy()`) in place of today's emoji. three.js loads only with the room today, about 165 KB compressed. Two ways to get the figures onto Career:
- **Load three.js on Career too,** keeping the emoji until it's ready. The service worker caches it after the first visit.
- **Make the figures into pictures ahead of time:** 20 shapes in 5 rarities, so 100 small images.

Measure how long Career takes to show the figures on an iPhone, then pick.

**Shipped, December 2026.** Trophy cards and ladder cards on Career show the cabinet's figure for their category, in the rarity's colour once won and as a ghost before, as the cabinet shows them. The first way won: three.js loads on Career the first time it's needed, from the same chunk the room uses (`room/thumbs.ts`, about 169 KB compressed), and the emoji shows until each figure is drawn. In a headless browser drawing on the CPU, the first figure took about a second (making the renderer and compiling its shaders) and each one after it about 5 ms, spread over several frames so scrolling stays smooth; a second visit shows them at once. Still to check on the iPhone: if the first visit feels slow there, pictures made ahead of time remain the fallback. The room's thumbnails moved into the same module, so the room and Career share one renderer for them.

### U.3 Less text on screen · M

**Less, not terse.** The aim is fewer big blocks of text, not clipped phrases. What stays on screen reads as a natural sentence, and the app should feel simple and obvious to use. Long explanations and disclaimers go behind a tap.

**Add one primitive** to `components/ui.tsx`: a short line with an ⓘ, which opens the rest in a `Sheet`.

**Then do one pass** over the wordiest screens: the routine check, the strength goal, the Body tab, and whatever else the pass turns up.

**Two things stay on screen:**
- The one-line "information, not medical advice" note next to every health number.
- What a finding asks you to do, since that's the part you act on.

**Shipped, December 2026.** `InfoLine` in `components/ui.tsx` is one sentence on screen with an ⓘ; a tap anywhere on it opens the rest in a sheet. The pass moved the long text behind it on the Body tab (the pace and how it's worked out, gain quality, the weight and body-composition notes, when and how to measure, which used to fill the open measurement form), the strength goal, the muscle-volume note, the 1-rep-max and relative-strength notes, Import's introduction and the profile in Settings. The logger's "Go up" line and the Apple Watch card got shorter. Every health card still ends with the "not medical advice" line, now the one with the ⓘ, and the check-ins that ask you to do something stay on screen. The routine check was already short and stayed as it was. U.2's renaming came with it: Career's second segment is now Trophies, and so are the docs.

### U.4 Bro's gym in the tab bar · S

**The problem:** the bar already holds five tabs (Today, Routines, Progress, Guide and Career) and the + button, so a sixth is tight on a phone.

**Compare, at 390 px wide:**
- six tabs;
- the gym taking a tab's place, with that tab moving inside another.

The owner picks from screenshots. If six don't fit, the owner's choice is a menu button (☰) holding the tabs used less often.

**What stays the same:** the room still loads three.js only when it opens.

**Do R.2 by then:** once the gym is in the bar it's a main feature, so R.2 (prices and room sizes) matters more.

**Shipped, December 2026.** Six labelled tabs touched each other at 390 px wide and ran together at 375 px. So phones show Today, Routines, Progress, Career and **Gym**, with a ☰ at the start of the bar. It opens a short menu: the exercise guide, Import past workouts and Settings. The desktop sidebar has room, so it keeps Guide and shows no ☰. The bar's side margins are a little smaller, and on phones under 380 px wide the labels are slightly smaller too. The room still loads three.js only when it opens.

### U.5 Pictures for the five exercises without one · S

**The five:** Of 135 exercises, only Hip Thrust Machine, Glute Kickback Machine, Kettlebell Deadlift, Knee Push-up and Front Carry have no pictures. The dataset has none for them.

**Adding them:** by hand, as Goblet Carry's were: `photos: n` in `CURATED`, and the files in `public/ex/<id>/`.

**The rule:** the repo is public, so every picture must be free to publish and show nobody recognisable.

**Where they could come from:**
- the owner's photos of the two machines;
- simple drawings in the app's style for the three movements.

**Shipped, December 2026.** All five are drawings, the machines too, so they look alike and nothing waits on a photo. `scripts/make-drawings.mjs` draws them as SVG from code, with no dependencies, the way the app icon is drawn: one faceless figure, side on, at the start and the end of the movement, in the app's dark greys and Bro's cast iron, with a lime arrow for the way it moves. The machines are generic, with no brand. The importer now takes a `.svg` as well as a `.jpg`, and a test checks that every exercise in the catalog has a picture. If the owner takes photos of the two machines, they can replace the drawings: same ids, `.jpg` in place of `.svg`.

---

### U.6 Career says where you are · M

**The problem,** in the owner's words: the season's medals don't say where you are, and the trophies section is confusing.

**Why it happened:**
- The season's gold ring marked the *next* medal, not yours, and the bar started again from zero after each medal, so it was empty at 10 of 12.
- A trophy ladder's card named the tier you'd won beside the numbers for the next one ("Quarter Century · 37 of 50"), and its bar had the same fault.
- Won and locked trophies shared one long page, in two layouts, with the locked ones first.

**Shipped, 31 December 2026.** The season card names your medal, marks it "You" on a track of five drawn medals, and says how many more Perfect Weeks the next takes. If there's no time left for it, it says when the new season starts. The rank ladder has the same "You". Trophies has two views, **Next up** and **Won**, one kind of row, and bars that match their numbers. Every trophy opens. No trophy, rule or star changed. The logic is `seasonTrack()` in `today.ts` and `trophyShelves()` in `career.ts`, both tested.

### U.7 to U.11 The rest of the design review

From [B.3](#b3-what-the-design-review-found--m), minus the rest timer, plus the owner's idea for start and end times. Built 31 December 2026.

- **U.7 Easier to read and tap.** The faintest text went from about 3.4:1 contrast to at least 4.5:1. No label is under 11 px, except the tab bar's on phones under 340 px wide. Buttons, chips and tabs are 40 to 44 px, and small controls answer to a wider area than they show. With Reduce Transparency or Increase Contrast on, the glass bars turn solid, and Increase Contrast also strengthens faint text and edges.
- **U.8 Today.** The main button names the routine that's due and opens it, with the plan, the other days and an empty log a tap away. The closest goal, the week's challenge, the strength goal and the level are one list. Bro's gym moved to the bottom.
- **U.9 Start and end times.** Type both, or tap **Now** when you finish, and the minutes fill in. Past midnight works, and more than 6 hours asks you to check the times. Minutes that are typed or come from the Watch replace the end time, so the three always agree. They count exactly as logged minutes always have. The logic is `lib/workoutTime.ts`.
- **U.10 Ranks.** See Rank names under [Decisions made](#decisions-made).
- **U.11 Body and lists.** The weigh-in form opens the Body tab. The weigh-ins show the last 7 and Activity the last 12 workouts, with the rest behind a button.

## Phase A: Private accounts

For the owner, the second user and up to five friends, and nobody else yet. She has no GitHub account and the log is health data, so the bar is: no GitHub, free, private by design, and simple on an iPhone. The owner's part, step by step, is in [docs/ACCOUNTS.md](docs/ACCOUNTS.md).

**The shape, decided in November 2026:**
- **Supabase on the free plan:** database, sign-in and file storage in one service. Two projects: `bro` for real accounts and `bro-test` for development, which is all the free plan allows. Free projects [pause after a week without database activity](https://supabase.com/docs/guides/platform/free-project-pausing), and the nightly backup (A.5) keeps them awake. Pro ($25 a month) removes that if it ever matters.
- **Email and password.** There are no redirects, so it works inside an iPhone Home Screen app, and iPhone suggests and saves the password. Magic links are out: they open in Safari, whose storage is separate from the installed app. Google can come later, once tested on an iPhone. Apple needs the paid developer account.
- **A guest list.** Sign-up only accepts emails the owner has added, enforced by Supabase's [Before User Created hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook). There's no confirmation email, since the list already vouches for the address.
- **End-to-end encrypted.** The server stores a locked box per person. Merging already happens on the device, and `crypto.ts` already does AES-256-GCM with PBKDF2 at 600,000 iterations, so this costs little.
- **The same data shape.** One sealed `data.json` per person, saved only if nobody else saved first, otherwise fetch, merge and retry, as GitHub's SHA check works today. App changes never need a database change, because the server can't read the shape.

### Shipped, A.1 to A.6 (November 2026)

- **A.1 The projects:** `bro` and `bro-test` on the free plan, set up by the owner ([guide](docs/ACCOUNTS.md#1-create-the-projects)).
- **A.2 A seam for sync:** `Store` talks to a `Remote`, which loads the data with a version, saves against it (a `ConflictError` when someone saved first), and puts and gets files. GitHub went first, with no change in behaviour.
- **A.3 Encryption:**
  - One random AES-256-GCM data key per person seals the log and the photos.
  - The password goes through PBKDF2, salted with the email (as Bitwarden does, so the salt is known before sign-in), then HKDF. That gives the login secret Supabase checks, and a separate key that wraps the data key.
  - A random recovery key, shown once, wraps the data key a second time.
  - The phone keeps the data key in IndexedDB, in a form that can't be read back out, so the app opens without typing anything. Signing out deletes it.
  - A new password or email rewraps the data key, after you type the current password.
  - A forgotten password takes an emailed code plus the recovery key. Without both nobody can open the data, and sign-up says so plainly.
- **A.4 Accounts on Supabase:**
  - Each person has one row (sealed data, version and wrapped keys), behind Row Level Security. A function saves it only when the version matches.
  - Photos are sealed in a private bucket, one folder per person.
  - Every field sets `autocomplete`, so iPhone offers a strong password and fills it later.
  - The reset email carries a code, not a link, so it never lands in Safari. On the free plan that needs the owner's own sender, a dedicated Gmail ([guide, step 2](docs/ACCOUNTS.md#2-with-a4-an-email-sender-for-password-resets)).
- **A.5 Backup, privacy and deletion:**
  - A nightly GitHub Action in the owner's private data repo (template: `supabase/backup.yml`) keeps 30 days of sealed rows, emails and the guest list as workflow artifacts. It uses artifacts rather than commits, because sealed data doesn't compress or diff, so daily commits would add gigabytes a year.
  - Photos aren't backed up.
  - Never run the backup from a public repo: the wrapped keys would be open to offline password guessing.
  - Settings has a privacy page and **Delete account**, which removes the photos through the Storage API first, because Supabase refuses SQL deletes there.
- **A.6 The move:**
  - **Move to a Bro account** copies the log as it is (goal history, tombstones and imported workouts untouched) and the custom exercise photos, then reads them back.
  - It lets the phone switch only once nothing's missing and the recovery key is saved.
  - The owner moved on 23 November 2026. The GitHub repo is untouched, as an archive.

### A.7 Retire the GitHub path · S

After a week or two on the account: remove `github.ts`, the vault and PIN, the token and setup screens, the Move card, and "Use a GitHub repo instead". The old data repo stays as an archive, and as the backup's home. An optional app lock can come back later, if anyone wants one. Update the README, CLAUDE.md and ACCOUNTS.md in the same change.

## Phase S: A second user

The next user is a woman, and she comes before Spanish and the public launch, on the private accounts from Phase A. Bro was built and tuned around one man's training, so this phase makes every body and health number right for her and fills the catalog with what she's likely to train.

### S.1 Sex-specific health review · M · ✓

Every formula and range that differs between women and men now follows the profile's sex: max heart rate, the lean-gain pace, the body-fat formula and where to measure the waist, healthy body-fat ranges by age, FFMI and its benchmarks, which tape measurements to take, and notes on the menstrual cycle and on eating enough during a cut. [The review](docs/GAME_DESIGN.md#sex-specific-review-november-2026) lists each change, its source, and what stays the same because the science doesn't differ.

### S.2 Glute and lower-body exercises · S · ✓

14 exercises: Hip Thrust Machine, Glute Kickback Machine, Glute Bridge, Single-Leg Glute Bridge, Donkey Kick, Kettlebell Swing, Bulgarian Split Squat, Dumbbell Reverse Lunge, Dumbbell Step-Up, Dumbbell Sumo Squat, Single-Leg Romanian Deadlift, Sumo Deadlift, Incline Push-up and Knee Push-up. Each has its muscles set, Spanish search names and, where the dataset has them, photos; the two machines and the knee push-up are written by hand. The routine check can now suggest hip thrusts, glute bridges and reverse lunges too.

### S.3 Her setup · S

- **Her account.** The owner adds her email to the guest list. On her iPhone: open the link in Safari, Add to Home Screen, then create the account inside the installed app, not in Safari, whose storage is separate. Save the recovery key in Passwords together. Steps in [the guide](docs/ACCOUNTS.md#6-with-s3-add-her).
- **Profile first:** sex, height and birth year, before her first weigh-in, since they pick the formulas. Then a weekly goal she can keep, and her routine in Routines.
- **Check on her phone** the Body tab and the logger.

### S.4 Her first month · S

Watch for what doesn't fit, and fix it as it comes up:
- Does she follow the app in English? If not, Phase 4 comes next.
- Exercises she does that aren't in the catalog. Cardio machines (stair climber, incline walking) still count only through watch minutes.
- Whether her stars, trophies and weekly challenges feel winnable. The engine was calibrated on one man's log.
- Whether the Body tab's numbers match what she sees in the mirror and the photos.

### S.5 Open questions for her · S

Product choices, best made with her after S.4:
- **Strength trophies** use absolute numbers set for men (a 140 kg bench, a 180 kg deadlift). Keep them as long-term goals, or add relative ones scaled for women? Never rename an id; add new ones.
- **Legends** are shelved for now. If they return, they're four men: add women, with commonly reported facts only?
- **Lift someone** sets the deadlift at 1.5× her own bodyweight. If the person she'd lift is much heavier than her, that target may need to follow their weight instead.
- **Hero Physique** is shelved, and was built around a male actor's training. If it returns, it needs a version for women or a neutral one.

### S.6 Friends · S

Up to five more, after her first month, each set up the same way as S.3. Fix what her month turned up first, so they start on a better app. Seven people sit well inside the free plan.

## Phase 4: Spanish

Neutral Latin American. Starting terms are in the [design doc](docs/GAME_DESIGN.md#spanish-terms-neutral-latin-american).

### 4.1 i18n foundation · M

**Do.** Add a small dependency-free `lib/i18n.ts` with `t(key, params)`, with English as the fallback and source of the types.

- **Language setting:** store it in plain localStorage as `gymxp:lang`, because the sign-in screens run before the vault opens. Default from `navigator.language`. Guard the read, because tests run in Node, where `localStorage` doesn't exist.
- **Changing language reloads the app.** `ACHIEVEMENTS`, `RANKS`, `FLAMES` and `QUESTS` are built at import time, and reloading lets them call `t()` directly with no restructuring. `i18n.ts` reads the setting when it's imported, so it must not import anything that uses `t()`.
- **Stop comparing display text.** These break once translated: `rank.title` in `Backfill.tsx` and `Celebration.tsx`, and `t.name === 'Gold'` in `engine.ts`. Trophy family and group names double as keys in `Awards.tsx`, which is safe only because language changes reload the app.
- **Replace sentence-building with templates.** These glue English together, and Spanish word order differs: `plural()` in `util.ts`, `fmtBeat`, `fmtPr` and `toBeatText` in `exercises.ts`, `weekMessage` and `streakNote` in `today.ts`, `careerClock` in `legends.ts`, and the star item labels in `computeGame`.
- **Formatting:** replace the hard-coded `en-GB` and `en-US` in `util.ts`, `trophies.ts`, `engine.ts` and `WorkoutRow.tsx`, translate the `MTWTFSS` week letters in `today.ts`, and set `<html lang>`.

Tests assert on English text, so keep them running in English.

Nothing visible changes yet.

### 4.2 Translate the app and add the setting · L

Move all text into the dictionaries: every screen and component (15 and 18 today), engine text in `engine.ts`, `trophies.ts`, `today.ts`, `career.ts` and `legends.ts` (136 trophies, 18 ranks, the challenges, flames, season names, legend facts), errors in `vault.ts` and the account code (`github.ts` goes with A.7), the text of Bro's gym in `room.ts` (items, posters, the shop and the cabinet), and Phase 5's text and the health review's: `body.ts`, muscle names and bands in `muscles.ts`, every finding in `routineCheck.ts`, `screens/Muscles.tsx` and `components/RoutineCheck.tsx`. Muscle names are also catalog data, so translate them through a display map and keep the English names as the keys. Type the Spanish dictionary from the English one, so a missing key fails the build.

**Leave in English:** Hero Physique while it's shelved, the calibration tool, and quotes such as Ronnie's "Yeah buddy! Light weight!". Feriado names are already in Spanish.

Add the language setting to Settings and the sign-in screens, but keep it hidden until 4.3's first slice ships. `num()` already accepts decimal commas, and `extractDate` already understands Spanish months.

### 4.3 Translate the exercise catalog · L

About 20,500 words, so ship in slices with English as the fallback:

| Slice | Words | Value |
|---|---|---|
| Names and Spanish search aliases | ~1,000 | Highest. Only a handful of aliases are in Spanish today, so searching in Spanish mostly finds nothing |
| `look` ("how to recognize the machine") | ~3,100 | High |
| `instructions` | ~16,400 | Lower. Fine to finish last |

Use `src/data/exercises.es.json` keyed by id, loaded with a dynamic import only for Spanish. Search should match both languages, because people use English names at the gym too. **The owner should review the machine names:** real gym vocabulary ("polea al pecho", "camilla de femorales", "vuelos laterales") is what makes this feel native. Some of these terms are regional, so list synonyms as search aliases.

**Done when.** The first slice is in, the setting is visible, and the whole app can be used in Spanish.

---

## Phase R: Bro's gym

A little 3D room, cosy-game style, that grows with your training. Stars finally have something to buy, and what you've earned becomes something you can see. The rules are in [the game design](docs/GAME_DESIGN.md#bros-gym-prototype-december-2026).

### R.1 Prototype · L · ✓ shipped

`src/room/`: every model is built from shapes in code (no model files), three.js loads only when the room opens (about 165 KB compressed), and it only draws when something moves. Medals bring machines and better medals upgrade their frames, trophies fill a shelf, the banner shows your rank, the torch your best streak, and the room grows with rank. Decor, walls, floors and Bro's clothes cost stars from a separate balance, and can be tried in the room before buying.

The owner's first round of feedback is in: a bigger starting room (7×7), horizontal bars that were standing upright, try-on for clothes, a proper torch, machine frames in place of floating medals, a darker gym look with more walls and floors, and most decoration bought rather than earned.

The second round: a machine for each lift the owner trains most (bench press, adjustable bench, pec deck, lat pulldown, seated row, leg extension, leg curl, hip machine, calf raise, plus a deadlift platform and a glute machine), and plates that show progress. Bars and the leg press carry the plates of your heaviest set in competition colours, and weight stacks are drawn mid-rep with your best pinned.

The third round: the trophy shelf became a cabinet that shows progress (a shelf per Awards group, empty spots, a gold bar per shelf, the count and the closest trophy), and gym visits unlock twelve motivational posters starring Bro.

### R.2 Owner: decide the economy · S

Play with it on a phone, from the card on Today (or in `?demo#/room`). Then decide: prices (about 20★ a week at 3 workouts, so small things cost 15–30★ and big ones 40–70★), the room sizes by rank, and whether a new item every Monday is wanted. Earned versus bought is settled: progress is earned, decoration is bought.

### R.3 Save the room · M · ✓

The room is saved as `profile.room`, an optional field on a record every build already has, because an older build that saves keeps it, where it would silently drop a new top-level collection. The room merges as a whole, newest wins, on its own `updatedAt`: a room change never bumps the profile's, so decorating on one phone and changing the profile on another both survive. Whole-room last-writer-wins is fine for one person on a phone or two; if rooms ever need to merge item by item, move to a collection once every phone runs a build that knows it.

The room you see is the saved one brought up to date with your training (`syncRoom()`). Changes save as one write each (a purchase with its placement, a drag when it's dropped), and what training placed is saved only once the data is fresh from the cloud, so a phone that's behind can't save its old room over a newer one. Spending never lowers a level: `balance()` stays separate from `totalStars`.

### R.4 Polish on a real phone · L

First look on an iPhone 15, installed: it runs well, with an occasional dropped frame. Fixed since: a long press no longer selects text or shows the magnifier, the room starts at 10×10 (7×7 felt cramped), posters open up close, and a pinch zooms in further. The trophies became figures that say what they're for (a sneaker for visits, a torch for streaks, a barbell for strength, a globe for exploring: one per Awards category), standing at the front of each shelf where the shelf above can't hide them, and the cabinet opens up close with every trophy named. Still to do: the frame rate on an older phone, best checked after R.6 and R.9. More items moved to their own steps, R.5 to R.10.

### R.5 Christmas in the gym · M

**It has a date:** live by mid-December, or it waits a year.

**Add a small seasonal system** to `room.ts`. Each set has a date window and items that come out during it, such as a tree, string lights, a wreath and a Santa hat for Bro. In Argentina December is summer, so the set should suit a hot Christmas as much as a snowy one.

**Decided:** some items free, the best bought with stars. Bought ones stay in the shop all year, as everything there does, so nothing has to be bought before it disappears. Every item, free or bought, comes out in its window and is packed away after it, kept rather than deleted, so next December the tree comes back where you left it.

Prices follow R.2's bands until the owner settles them. The same system can serve later sets, such as New Year or the national holidays already in `holidays.ts`.

**Shipped, December 2026.** Christmas runs from 1 December to 6 January (`SEASONS` in `room.ts`, a window that wraps the new year). A Christmas tree and a Santa hat are free every year; a grand tree (its lights switch like a lamp's), a pile of presents, string lights and a wreath are for sale, ★20–60, and stay in the shop all year, listed last out of season with when they come out. Out of season everything stays where it was placed but drops out of the room and Bro's look, and coming back it never moves what was placed meanwhile. Nothing is snowy, so it suits a hot Christmas.

### R.6 Day and night, and lights you switch · M

**Day and night:** the room's light follows the phone's clock when it opens: daylight, a warm evening, then a dark night where lamps and signs light the room.

**Switches:** a tap on a lamp or a sign turns it on or off, and the room saves it with the item. That's an optional field on `Placed`: check that a save from an older build keeps it.

**Frame rate:** keep to the scene's two real lights, and fake each lamp's glow with a glowing shade and a soft halo. Every extra real light costs every pixel, every frame.

**Shipped, December 2026.** The room reads the clock when it opens (`dayTime()`: day from 7:00, dusk 18:00–21:00 and 5:00–7:00, night otherwise). It sets the scene's two real lights to match: warm daylight, a low orange sun, or dim blue moonlight. The window shows clouds, a sunset, or the moon and stars. Lamps and the neon sign glow through flat additive quads instead of real lights: a pool on the floor, a halo on the wall, and a glow around the shade after dark. The floor lamp's and the neon sign's cards switch them off and on, saved as `off: true`, which survives re-placing. In development, `?time=night` (or `dusk`, `day`) picks the light.

### R.7 Turn things at an angle · S

**Today:** items turn only in quarter turns (`Placed.rot`).

**Do:** let one-tile floor items, the streak torch first, also turn by eighths, to stand diagonally in a corner. A one-tile item fills the same tile at any angle, so the floor plan doesn't change. Bigger items stay on quarter turns.

**Check:** what an older build does with a `rot` of 0.5, before shipping.

**Shipped, December 2026.** Turn moves one-tile floor items by an eighth (`turnStep()` in `room.ts`), so the torch can stand diagonally in a corner. Everything else still turns by quarters. An older build draws a half-way `rot` at the same angle and fits it in the same tile, so the change needs nothing from it.

### R.8 Floors and zones · M

Make the floor say what each area is for, as a real gym does:
- **Bigger rugs and floor pieces,** sized for the 10×10 room: rubber tiles for free weights, a lifting platform, a strip of turf for carries, a cardio corner.
- **Painted markings** such as LEGS, PUSH and PULL, drawn like the poster text.

**To decide in the step:** whether training should also place each new machine in its zone (legs, push, pull), as `findSpot()` places it today, or leave arranging to you.

**Shipped, December 2026.** A new Zones and markings section of the shop sells four floor pieces, 3×3 unless noted: rubber tiles (grey by default, so they stand out on the black floor), a lifting platform with boards down the middle and rubber either side, a 2×5 turf lane with a line every metre, and a cardio corner, a bend of running track that fits a corner of the room. They're ★40–60, and a big 4×3 rug joined Furniture. Five words can be painted on the floor for ★15 each: LEGS, PUSH, PULL, CORE and CARDIO, in block capitals, a little worn. The floor now has three layers, each colliding only with itself: things that stand, rugs and floor pieces under them, and paint on top of either, so a word can go on bare floor or on the turf, under a machine. **Decided:** a new machine goes beside the word for its zone if you've painted one, facing it, on the side the letters point to, and otherwise along the walls as before. Nothing already placed ever moves. Each machine's zone follows the movement it trains (`STATION_ZONE` in `room.ts`); the cable tower, dumbbells and kettlebells do a bit of everything, so they have none. CARDIO is for R.9's bike, treadmill and rower. The room also now keeps anything only a newer build knows exactly where it is, taking no space, so from now on a phone that hasn't updated can't move a newer build's things about. (A phone still on a build from before R.8 treats an item it doesn't know as Bro, as before.)

### R.9 More to buy: gym extras and an Argentine corner · M

**Gym extras:** a spin bike, a treadmill, a rower, a protein shaker and tub, a water cooler, a punching bag. They're decor you buy, not machines. They hold no medals, because cardio only counts through watch minutes.

**An Argentine corner:** a mate with its bombilla, a thermos, a flag, and a football scarf in plain colours.

**Rules:** no club crests, logos or brand names, here or anywhere in the room. Prices come from R.2's bands until the owner settles them.

**Shipped, December 2026.** A Gym extras section sells a spin bike (★50), a treadmill (★70), a rowing machine (★60) and a shake station (★25), a cart with a tub of protein and two shakers, unlabelled. The water cooler and punching bag were already for sale and moved into it. The three cardio machines are decor: no medals, and they belong to the cardio zone, so once CARDIO is painted they arrive beside it. An Argentine corner sells a mate and thermos on a little stool (★35), the flag with the Sun of May (★40) and a football scarf in plain colours that says VAMOS BRO (★25).

### R.10 Funny Bro posters · S

**New posters** in the existing set (`POSTERS` and `POSTER_ART`), drawn with `drawBro()`, for example:
- Bro with a six-pack;
- Bro under a bar that bends with plates;
- Bro flexing in a mirror.

**Decided:** some free, the best bought. The free ones continue the visits ladder after the current twelve, so long-time members keep finding new ones.

**Rule:** original jokes only. No parodies of real posters, films or brands.

**Shipped, December 2026.** Eight new posters. Four continue the visits ladder: "Cardio" at 750 visits, "One thousand" at 1,000, "Inner peace" at 1,500 and "The long game" at 2,500. Four are sold for ★40 each in a new Bro posters section of the shop: "Six-pack" (a carton of eggs), "Heavy day" (the bar bends under the plates), "Form check" (flexing in the mirror) and "Spot me". A poster now has either `visits` or `price`, and only the visits ladder counts toward "your next poster".

### R.11 A pink corner · M · ✓

**Asked for:** more for the gym with a girly side, such as bubble tea, girly clothes and gym things, for the second user when she starts.

**Shipped, December 2026.** A new shop section, A pink corner: bubble tea on a café table (★30), a Pilates reformer (★60), a yoga mat with cork blocks and a strap (★25), pastel dumbbells on a little stand (★30), a selfie mirror ringed with bulbs that switch (★50), tulips (★20), a heart rug (★25) and a neon heart that switches (★50). Blush walls with little hearts (★40), a pink terrazzo floor (★55) and a "Glow up" poster, Bro in a bow (★40). Bro's wardrobe gained a bow, cat ears and a flower crown, heart sunglasses and cat-eye glasses, scrunchies and a tutu (★15–30). Everything comes in other pastels too, and pink joined the cap, headphones, gloves, boxing gloves, belt, plyo boxes, punching bag, spin bike and treadmill, added after their old colours so saved choices keep theirs. The reformer and the yoga mat are decor in the core zone, so they arrive beside CORE once it's painted.

### R.12 Bro wears his gym clothes all over the app · M · ✓

**Asked for:** Bro's look across the app to follow the 3D gym: hats, clothes, glasses, but nothing on his arms or legs.

**Shipped, December 2026.** Wherever Bro turns up after the data is open (Today, the end screen, the gym card, the routine check, empty pages, the room's loading screen) he wears his band's colour and the hat, glasses, and belt or tutu he has on in the gym, each drawn in 2D after its 3D model. Seasonal things wait for their season, as in the gym. Hands stay in the gym, as asked, and so does anything a newer build adds until this one can draw it. The logo, the app icon, and the boot and lock screens stay plain.

### R.13 A gym you can use · L · ✓

**Asked for:** recheck the 3D models, since the squat rack had two loose disks. Then upgrade the gym with lights, decoration, posters, machines, things to do and things to tap, so that it's more useful and people open it more.

**Shipped, December 2026.**
- **The models.** The squat rack's two spare plates stood on edge behind it, leaning on nothing; they now hang on pegs. A new test builds every model and fails if a part of it touches nothing. It found floating parts on 17 other things, such as the leg press, the dumbbell rack and the Christmas trees, all fixed. It can't spot a part that touches the floor but would fall over, as those plates did, so new models still need a look.
- **Useful between sets.** A whiteboard shows your next workout. The **Workout** button lists it with what you did last time, or walks you from machine to machine with Bro. A machine's card says what you last did there and logs it in one tap (R.15 cut the card down to your medal and best). A calendar marks the month's gym days, and a bell rings for your latest record. All three are free: the board and the calendar from day one, the bell with your first record.
- **A reason to come back.** When you return, the room says what your training changed since your last visit and takes you to it. The card on Today shows a picture of your own room, with that news or your next workout.
- **It works when you tap it.** Machines do a few reps and Bro joins in. The bell rings, the fridge opens, the speaker plays a tune everyone dances to, the window changes the time of day, and a tap on the floor sends Bro there.
- **New in the shop:** a cat, a dog that follows Bro, a carpincho, a basketball hoop you can play, a vending machine with training tips, a stair climber, a push sled, a scale, an LED strip, track lights, a neon Bro, a disco ball and four posters. The shop has jump links and a New section.
- **Pictures.** A camera button makes a picture of your room to save or share.

**To check on a phone:** the frame rate with a full room (R.4), and how the bell and the music sound.

### R.14 A holiday present · S · ✓

**Asked for:** a gift of about 50 stars for everyone, as a holiday bonus to spend in the gym's shop, without counting as progress.

**Shipped, 31 December 2026.** Today's gym card says Bro has a present for you, and opening it in the gym adds 50 stars to spend. They count for nothing else: levels, trophies and seasons never see them. It's handed out until 6 January, and anyone who was already training by then can still open it later, so nobody misses it by being away. Another present is one more line in `GIFTS` (`src/room/room.ts`).

### R.15 Bro uses everything · L · ✓

**Asked for:** a machine's card with far less on it, only its metal and your best. A way to look closer at the board, the bell and the calendar. Bro drinking mate, tea or whatever the gym has. Bro in as many of the animations as possible, as with the squat. The bench press looked at, since it seemed broken. Pets that move now and then, or turn up somewhere else when you come back, a cat that gets on top of the fridge, and pets that sleep.

**Shipped, 31 December 2026.**
- **The card.** The medal in a ring that fills toward the next one, the metal's name and your best: "Silver, 45 kg". Nothing to read and no links. The torch, banner, calendar, bell and cabinet use the same card, and things with nothing to say, like a plant or a lamp, don't open one.
- **Bro on every machine.** He sits, lies, hangs or stands where you would, with his hands on the bar, and stays there after the set. On the bench press the bar used to press itself while he cheered; now he lies down, takes it off the hooks and presses it. He also rows, rides, climbs, pushes the sled, punches the bag, slams the ropes, bounces on the ball, does sit-ups and naps in the beanbag.
- **Drinks.** Mate with the thermos under his arm, bubble tea, a shake, water from the cooler, and a can from the fridge or the vending machine.
- **Close-ups.** A tap on the board, the bell, the calendar, the cabinet, the banner or a poster fills the screen with it, and whatever stands in front sinks out of the way. Another tap steps back. Bro rings the bell by its rope.
- **Pets.** Every visit finds them somewhere new. They stroll a few tiles now and then, nap curled up or flat out, more so at night, and wake up when you tap them. The cat gets on the fridge, the lockers, the vending machine and other high places.
- **When you leave it alone,** Bro does a set or has a drink by himself every so often. It all stops after four minutes untouched, to save battery, and never starts with reduced motion on.

It also fixed the workout walkthrough, which said "45 kg kg" when it suggested a new weight.

**To check on a phone:** the frame rate (R.4).

## Phase 6: Public launch

Anyone can register, not only the guest list. **No date and no target:** decide after Spanish whether to do it at all. Phase A already built accounts, sync and encryption, so this phase is mostly about strangers: opening the door safely and the responsibilities that come with it.

Research the details when this phase starts, since prices and platform rules will have moved by then.

### 6.1 Settle what can't change later · M

**Check the technical shape** built in Phase A: whether one sealed `data.json` per person still fits once logs are years long. If not, move to per-record sync, which the `Rec` merge rules already suit.

**Decide the responsibilities:**
- **Privacy:** Phase A already encrypts end to end and has export, deletion and a privacy page. Strangers' data also needs a proper privacy policy and terms, checked by someone who knows Argentine data law, where health data is sensitive data, and the law wherever else users are.
- **Real people:** a public product naming Arnold, Ronnie, Eddie and Thor, quoting one and using "Mr. Olympia" is different from a personal app. Check this, and decide whether Legends keeps real names. The same goes for Tom Holland in Hero Physique, along with whether Hero returns at all.

**Decide what's frozen, because rules re-score everyone:**
- "Levels never go down" only holds while the rules stand still. A rule change or a removed trophy can lower someone's level after they've earned it. Pick a policy: only ever add trophies and tune upward, or store each person's highest level.
- Run `npm run calibrate` on the owner's long log first, so the launch rules are ones you can keep.

**Decide what stops being Argentina-specific:**
- Feriado bonuses and holiday trophies use Argentine holidays (`holidays.ts`), and season names assume the southern hemisphere (`SEASON_NAMES`). Add a country setting, or make these Argentina-only and hide them elsewhere.
- Everything is in kilograms. Decide whether pounds are needed. Sets store kg, so that would be a display setting.

### 6.2 Open sign-up to anyone · M

- **Replace the guest list** with open sign-up, protected by a CAPTCHA (Supabase supports Cloudflare Turnstile and hCaptcha) and rate limits.
- **Email from your own domain** through a transactional email provider, in place of the Gmail sender, so mail doesn't land in spam.
- **Supabase Pro** ($25 a month) for daily backups and no pausing, once strangers depend on it.
- **A staging site,** so `main` doesn't deploy straight to strangers.
- **Google sign-in,** if it works inside an iPhone Home Screen app by then.

### 6.3 Install flow and reminders · M

- **Install:** iOS has no install prompt, so people need a clear "Add to Home Screen" guide. Android and desktop can use the browser's prompt.
- **Onboarding:** a new person should get the first-workout win quickly. The in-app "how it works" already fits one screen, so show it once and keep Import past workouts easy to find.
- **Reminders:** Web Push needs a small server job, which Supabase can run, and on iOS it [only works once the app is on the Home Screen](https://documentation.onesignal.com/docs/en/web-push-for-ios). The log is sealed, so the phone uploads only what a reminder needs, such as "nothing logged by Thursday", never the log. Send them sparingly: only when a streak is at risk, using the same logic as `weekMessage`, or on a day you usually train. Keep the no-guilt copy. Check the current state of iOS and EU rules at this point.

### 6.4 Friends and leagues · L

- **Share card:** a workout summary as an image through the Web Share API, for WhatsApp. It's the cheapest social feature, so do it first.
- **Friends and a weekly league,** opt-in, in small groups. **Score it on workout stars and Perfect Week stars only.** Trophies pay big one-offs and imported history could add a burst, either of which would swamp a weekly table. `SessionResult.items` already separates these by `kind`. The log stays sealed, so each phone shares only its weekly totals, on purpose, with its friends.
- **Friend cards** on the Legends tab can reuse `LegendCard`'s layout.
- **Friend streaks.**
- **Cheating:** scores are computed on the device, so anyone can fake them, and with the log sealed the server can't re-check them. The weekly cap on those two sources limits how much it helps, which is enough among friends.

The [design doc](docs/GAME_DESIGN.md#later-when-there-are-other-players) explains why stars suit this well.

---

## Backlog (not scheduled)

Things the owner wants eventually. Each moves into a phase, with a new step id, when its turn comes.

### B.1 Leaderboards with friends · L

Opt-in, and only among friends on the app, so after S.6. There are two kinds:

- **Absolute:** everyone is scored on the same numbers, such as stars this week or this season. 6.4 already plans a weekly league on workout stars and Perfect Week stars only, so trophies and imported history can't swamp it.
- **Relative:** strength compared fairly across sex and bodyweight. Powerlifting's scores (DOTS, IPF GL points) do this. None of the common ones adjusts for height, so leave height out unless a sound method turns up.

**What has to hold:**
- **Privacy:** the log is sealed, so each phone shares only the numbers its owner chooses, on purpose.
- **Cheating:** scores are worked out on the phone, so they can be faked. That's fine among friends.
- **The product rules:** nothing may reward maxing out or make anyone feel guilty.

**Check against the design doc first:** this would be the first time Bro compares your lifts with another person's.

**When:** it may merge into 6.4.

### B.2 A name for the app · S

Bro stays the mascot, and the app gets its own name.

**It should:**
- read well in English and Spanish;
- be free as a domain and in app stores;
- not clash with a gym brand's trademark.

**Only the UI changes,** as it did from GymXP to Bro. The internal `gymxp` names stay (see CLAUDE.md, "The old name is load-bearing").

**When:** before Phase 6, where strangers first see it.

---

### B.3 What the design review found · M

From the review of the whole app on 31 December 2026. The owner took all of it but the rest timer, so it became [U.7 to U.11](#u7-to-u11-the-rest-of-the-design-review).

## Requests

Each request in the owner's words, shortened, and the step that answers it.

| Original item | Step |
|---|---|
| mejorar la pantalla de fin de workout | 3.1 ✓ |
| si pongo una rutina, dejarme mover los ejercicios | 1.2 ✓ |
| en iOS no aparece el horario del starting time | 1.1, iPhone check open |
| sacar las estrellas / rank points, análisis gamificador | [Game design](docs/GAME_DESIGN.md), 2.2–2.4 ✓ |
| agregar farmers walk, con peso y segundos | ✓ |
| add the exercise Kettlebell March | ✓ |
| let Dumbbell Front Raise be done with only one dumbbell | ✓ |
| add Glute Med Kickback | ✓ |
| setting para tener la app en español latino | 4.1–4.3 |
| 2 o 3 amigos: cuenta y compararse | Phase A, S.6; comparing in 6.4 |
| registro sin GitHub, web app instalable desde el navegador | Phase A, S.3 |
| que ella y hasta 5 amigos entren sin GitHub: gratis, privado y seguro, con datos de salud | Phase A |
| orden: Supabase y migrar, después español, después lanzamiento público sin fecha | [Why this order](#why-this-order) |
| por ahora sacar y dejar guardado el hero physic | 2.1 ✓ |
| mejorar la parte de legends, más divertida | 3.3 ✓ |
| volver los achievements e hitos más importantes | 3.2 ✓ |
| diagrama o mapa del cuerpo con los músculos | 5.1, 5.2 |
| análisis de qué le falta a la rutina | 5.1, 5.3 |
| que la app funcione para ella: cada cálculo de salud y medidas según el sexo | S.1 ✓ |
| más ejercicios de glúteos y los más usados por mujeres | S.2 ✓ |
| ella es la próxima usuaria, antes del español y del lanzamiento | Phase A, S.3–S.5 |
| review all the docs so they match the app as it is now; remove old sections, keep what matters for development and decisions | D.1 ✓ |
| put the week torch at an angle in the 3D gym | R.7 ✓ |
| show the new 3D trophies in the app's trophies section; one name for achievements, trophies and awards | U.2 ✓ |
| bigger rugs, floor options, ways to set legs apart from upper body, like a real gym | R.8 ✓ |
| lamps and signs with lights you can toggle | R.6 ✓ |
| seasonal decor, like Christmas | R.5 ✓ |
| Argentine decor, like a mate | R.9 ✓ |
| day or night, depending on when you open the app | R.6 ✓ |
| decor like bicycles, treadmills, protein shakes | R.9 ✓ |
| funny posters of Bro with a six-pack or lifting a ton | R.10 ✓ |
| more girly content for the gym: bubble tea, girly clothes, girly gym things, for her when she starts | R.11 ✓ |
| Bro's look across the app based on the 3D gym: hats, clothes, glasses, no arms or legs | R.12 ✓ |
| recheck the 3D models (the squat rack's two loose disks), and upgrade the gym: lights, decoration, posters, machines, things to do and tap, so people use it more | R.13 ✓ |
| a holiday gift of 50 stars or so for the gym's shop, not counted as progress | R.14 ✓ |
| a machine card with only its metal and your best, close-ups of the board, bell and calendar, Bro drinking mate or tea and using every machine, the bench press fixed, and pets that move, climb and sleep | R.15 ✓ |
| less text: long explanations and disclaimers behind an "i" (routine check, strength goal, Body) | U.3 ✓ |
| a toggle to show or hide the muscles worked on a workout page | U.1 ✓ |
| the 3D gym as its own icon in the navigation | U.4 ✓ |
| pictures for exercises that don't have one | U.5 ✓ |
| leaderboards with friends, optional: absolute, and relative by sex, height and weight | B.1 |
| cool names for the app, keeping Bro as the mascot | B.2 |
| the season's logos don't make clear where I am, and the trophies section is a bit confusing | U.6 ✓ |
| review the whole app as a UX/UI expert: good practices, this year's trends, ideas | B.3, then U.7, U.8, U.10, U.11 ✓ |
| put start and end times and have the duration calculated | U.9 ✓ |
| keep track of all this and future requests, and decide the order | [How requests are tracked](#bro-roadmap), [Up next](#up-next) |
