# Writing the next day

Maple Hollow lives one day of the 1960s for every real day. Day 1 was Monday, December 12, 1966,
shown on the real date December 12, 2026. Day N is the date `1966-12-12 + (N - 1)` and is shown on
the real date `2026-12-12 + (N - 1)`, in UTC. The page runs in real time on the UTC clock: a visitor at
6 p.m. UTC sees 6 p.m. in town, with no way to speed up or look at another day. A day written ahead of time
stays hidden until its UTC date comes. If a day is missing, the page shows an ordinary routine day with no
news until the file appears. A scheduled Claude routine writes each new day ahead of time.
These are its instructions.

## What one run does

1. Work out the target. `days/index.json` lists every day so far. The target is the real date of
   **tomorrow (UTC)**. Write every day that is missing up to and including the target, oldest first,
   usually exactly one. If the target already exists, there is nothing to write: stop without a commit.
   Never write more than 3 days in one run.
2. Read `story.md`, the last three day files and the `log` of the last week in `days/index.json`, so the
   new day follows on from what came before.
3. Research the real date (see below).
4. Write `days/YYYY-MM-DD.json` and append its entry to `days/index.json`.
5. Optionally make one persistent change to the town (see "Lasting changes").
6. Update `story.md`.
7. Run the check, look at the screenshots, fix what it reports.
8. Commit and push to `main` with the message `Day N: <weekday, Month D, YYYY>. <title>`.

## Research: only real, checked facts

Everything under "In the news", the radio, the television and the Strand's film is real. The town and
its people are made up. Never invent a news fact, a chart position, a TV listing or a film date.
If you can't confirm something, leave it out.

- **News (`history`, 3 to 6 items).** Start from the Wikipedia month page (`https://en.wikipedia.org/wiki/December_1966`,
  `https://en.wikipedia.org/wiki/January_1967`, ...) and its section for the date. Prefer things a small Ohio town
  would hear about: national news, Vietnam, space, sports, music and film, plus one or two world items. Each item
  needs a `source` URL you actually opened that states the fact. Rewrite in your own words, one or two plain sentences.
  An item from the previous day is fine when the morning paper would carry it, but say so ("On Sunday, ...").
- **Front page (`paper`).** The `headline` is the biggest real story from the date or the day before, written like a
  1960s headline (short, no period). `sub` is one sentence that explains it.
- **Radio (`radio`).** The Billboard Hot 100 number one on the chart dated the most recent Saturday on or before the
  date. Source: `https://en.wikipedia.org/wiki/List_of_Billboard_Hot_100_number_ones_of_1966` (or `_of_1967`). Say
  which chart week in `note`.
- **Television (`tv`).** Prime time for that weekday from
  `https://en.wikipedia.org/wiki/1966%E2%80%9367_United_States_network_television_schedule` (Eastern time; Ohio is
  Eastern). Include all three networks from 7:30 to 11:00 p.m. Add a real special or a daytime show only if a source
  shows it aired that day. Holidays and specials replace regular shows: when the schedule page or another source says
  so, follow it. Put the source in `tvSource` and anything unusual in `tvNote`.
- **The Strand (`movie`).** A real film that a small-town theater could plausibly be showing that week: in US release
  at least four weeks before the date. Keep the same film for about a week (Friday is change-over day). Give a `source`
  for the release date. Stan says the title out loud and the marquee shows it.
- **Weather** is made up, but plausible for north-central Ohio in that season and continuous with the day before:
  `snow` (snow lying on the ground, 0 to 1) only grows when it snows and shrinks slowly when the high is above 35°F.
  `snowfall` is a list of `["HH:MM", "HH:MM", rate]` with rate 0.1 (flurries) to 1 (heavy). Say in `note` that the
  weather is made up.

## The town's day

The people already have a full routine for each kind of day in `js/people.js`. A day file adds a little to it. Each
day should differ from the one before in a few visible ways, and the news should reach the town through what people say.

- **`summary`**: 2 to 4 sentences about the day in Maple Hollow, past tense.
- **`log`**: 3 to 6 entries, `{ "at": "HH:MM", "text": "..." }`, past tense, one sentence each, about things a viewer
  can actually watch happen that day (scheduled in `today`, or part of someone's routine). `index.json` gets the same
  sentences as plain strings (no times).
- **`talk`**: what people say. `"pid": ["line", ...]` replaces nothing, it just adds lines a person says when idle;
  `"*"` is for anyone. Tie a few lines to the news, the weather, the song, the show and the town's own stories. Speech
  can use `{headline}`, `{song}`, `{artist}`, `{movie}`, `{temp}`, `{show}`.
- **`today`**: changes to individual schedules for this day only, 1 to 4 people a day. `"pid": [entries]`. An entry with
  the same `at` as a usual entry replaces it; `{ "at": "HH:MM", "skip": true }` removes one; `{ "replace": true,
  "entries": [...] }` replaces the whole day. Entry format:

  ```json
  { "at": "16:00", "do": "Buying a Christmas tree at the hardware store",
    "steps": [ { "go": "hardware:window", "stay": 20, "say": "That one, by the door" }, { "go": "home@living", "carry": "lights", "stay": 30 } ] }
  ```

  Steps: `{ "go": place, "stay": minutes, "say": text, "carry": item|null, "tv": true, "radio": true, "chat": true,
  "wander": true }`, `{ "wait": minutes }`, `{ "drive": "away"|"home"|"lot:main"|"lot:church"|"curb:<building id>",
  "near": "<building id>", "with": [pids], "car": "<vehicle id>" }`, `{ "ride": "<driver pid>" }`, `{ "bus": true }`,
  `{ "follow": "<pid>", "mins": n }`, `{ "loop": true }` (repeat the entry's steps).
  Places: `home`, `work`, a building id, `building:kind` (furniture: bed, table, sofa, armchair, chair, stool, pew,
  counter, window, desk, stove, sink, tub, tv, shelf, organ, fountain, tseat, sdesk ...), `building@room`,
  `building@room:kind`, or a named place from `W.places` in `js/world.js` (tree, pond, park, bandstand, memorial,
  playground, swings, schoolyard, flagpole, busstop, churchsteps, mainst, corner, paperbox, mailbox, feeder, ...).
  Carry items: paper, papers, bag, books, lunchbox, briefcase, mailbag, milk, tray, broom, wrench, shovel, lights,
  comb, chalk, crate, ledger, knitting, sewing, book, letter, present, phone, rag, rake, knife.
- **`visitors`**: out-of-towners for this day only, shaped like a person in `people.js` with `"home": "away"`, a `look`
  and a `week` list (the entries for this day). Use sparingly: a relative for Christmas, a salesman, the county nurse.
- **`kind`** and **`school`**: the day kind is worked out from the weekday. Set `"kind": "holiday"` for Christmas Day,
  New Year's Day and similar; set `"school": false` on weekdays without school.
- **`world`**: things that exist only today. `"furniture": [["<building id>", kind, x, y, face]]` and
  `"props": [[kind, x, y]]` (for example a `snowman` after a snowfall).

### The town calendar (keep it consistent)

- Maple Hollow Elementary and Madison County High: Christmas break from Saturday, December 17, 1966 through
  Monday, January 2, 1967. School resumes Tuesday, January 3. After that, follow a normal 1960s Ohio school year
  (Presidents' and Memorial Day off, spring break the week after Easter, summer from early June).
- Sundays: church at 11:00 (people leave home about 10:10). The Christmas pageant is Sunday, December 18, in the
  evening. Christmas Eve service is at 11 p.m. on Saturday, December 24.
- Christmas Day 1966 and New Year's Day 1967 are Sundays; Monday, January 2, 1967 is the observed New Year holiday.
- The Feldmans are Jewish: Hanukkah 1966 began at sundown on December 7, and their menorah is already up. They keep
  Friday evening at home.
- Eddie Lindqvist, Gus and Marge's son, is serving in Vietnam. His letters come every week or two.

## Lasting changes

Over weeks and months the town should change: people get jobs, babies are born, someone moves in, a shop
redecorates for spring, the Christmas lights come down in January, the pond thaws in March. At most one lasting
change per run, and only when it makes sense for the story.

- Edit `js/world.js` or `js/people.js`, and **always date-gate it** with `from: "YYYY-MM-DD"` (and `until` when
  something ends) so earlier days still replay exactly as they were. Buildings, furniture, props, vehicles and people
  all accept `from`/`until`. To change how someone's week runs, add a new person-level schedule key gated by date
  only if the code supports it; otherwise use `today` overrides in each day file.
- Never remove people, buildings or vehicles, and never rename an `id`: past days refer to them. End things with `until`.
- New buildings must have a door that opens onto a sidewalk or a road, must not overlap anything, and must be
  reachable. The check reports problems.
- Seasonal: the `xmas` dates on houses switch decorations on. When they come down in January, add an `xmasUntil`
  date (supported by `showXmas`), or ask yourself whether the code needs a small change first.

## story.md

`story.md` is the town's memory between runs: ongoing threads, what is planned (a council vote, a wedding, a birth),
running jokes, and anything a later day must stay consistent with. Keep it short. Remove threads that ended.

## Style

- American English, plain words, short sentences. No em dashes, no exclamation marks in log, summary or news text
  (people may exclaim in speech). Don't mention code, the routine or Claude anywhere on the page.
- The town is kind and ordinary. Real news can be serious (Vietnam, civil rights); people react the way neighbors
  in 1966 would, with care, without lecturing.
- Never use real private people as characters. Public figures appear only in the news.

## The check

```sh
npm i -g playwright@1 >/dev/null 2>&1 || true; npx playwright install chromium >/dev/null 2>&1 || true
node tools/check.cjs           # checks the newest day
node tools/check.cjs 1966-12-13 # or a given date
```

It validates every day file and `index.json`, loads the page in headless Chromium, runs the whole day, and fails on
unknown places, unreachable furniture, people who never move, missing sources or malformed times. It must print
`OK`. Then look at `shots/` (ignored by git): the new day's details should be visible and nothing should float or clip.
If a check fails because of the code, fix the code; don't weaken the check.
