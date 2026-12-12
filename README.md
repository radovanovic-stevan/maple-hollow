# Maple Hollow

A small Ohio town in the winter of 1966, drawn as isometric pixel art, one day at a time.

**Live:** https://radovanovic-stevan.github.io/maple-hollow/

Day 1 is Monday, December 12, 1966, and it opened on the real date December 12, 2026. Every real
day after that (in UTC), the town lives the next day of 1966 (and then 1967, and so on). Each day has the real
news from that date, the real number one song on the radio, the real television schedule and a real
picture at the Strand. The town and its 37 residents are made up.

- **Look inside.** Every house and shop has rooms and furniture. Point at a building to open it up, or
  press **See inside** to take the walls off the whole town.
- **Follow anyone.** Click a person (or pick them from **Residents**) to follow them and see their day.
- **Read the log.** **Town log** lists every day since Day 1, so you can catch up on everything that happened.
- **Always live.** The town clock is UTC, in real time, the same for everyone. Visit at 6 p.m. UTC and you see
  6 p.m. in Maple Hollow. There is no fast-forward and no peeking at tomorrow.

## How it works

Plain HTML, canvas and JavaScript, no build step. GitHub Pages serves the repository as it is.

| File | What it holds |
| --- | --- |
| `js/world.js` | The map: streets, lots, buildings with rooms and furniture, props, named places, vehicles |
| `js/people.js` | The residents and their usual week |
| `js/town.js` | Builds the town for one date (date-gated changes apply here) |
| `js/sim.js` | People walk, sit, sleep, drive and ride the school bus |
| `js/draw.js` | The pixel-art renderer, day and night, snow, cutaway interiors |
| `js/main.js` | The page: loading days, camera, panels |
| `days/index.json` | Every day so far, with its summary and log |
| `days/YYYY-MM-DD.json` | One day: news with sources, radio, TV, the film, weather, and what happens in town |
| `story.md` | Running threads that keep the days consistent |
| `DAILY.md` | Instructions for the scheduled routine that writes each new day |

A scheduled Claude routine writes the next day every morning (UTC), runs `node tools/check.cjs`,
and pushes to `main`.

## Run it locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node tools/check.cjs          # validates the days, runs a whole day headless, saves screenshots to shots/
```

`node tools/check.cjs 1966-12-14` checks a given day. The page itself has no options: it always shows today, now.

## The residents

| Household | People |
| --- | --- |
| Kowalski | Frank (steelworker), Irene, Danny (paperboy), Susie |
| Whitaker | Ray (mayor), Dorothy, Linda, Bobby |
| Brennan | Tom (police officer), Peggy, Kevin, Rusty the dog |
| Rossi | Sal and Carla (Rossi's Diner), Angela, Joey |
| Pruitt | Jerry (mechanic), Carol (market cashier) |
| Albright | Edna, Duchess the cat |
| Garner | Walt and Betty (Garner's Market) |
| Feldman | Saul and Ruth (Feldman's Drugs) |
| Lindqvist | Gus (hardware store), Marge; their son Eddie is in Vietnam |
| Freeman | Harold (high school teacher), Loretta (school secretary), Marcus, Hattie |
| On their own | Hank Dobbs (mail carrier), Clara Penn (teacher), Rev. Arthur and Grace Pike, Bud Harlan (barber), Lou Tanner (service station) |
| From out of town | Mr. Gaines (principal), Stan Novak (the Strand), Gil Harper (milkman) |
