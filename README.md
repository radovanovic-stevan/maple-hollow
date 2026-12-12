# Maple Hollow

A small Ohio town in the winter of 1966, drawn as isometric pixel art, one day at a time.

**Live:** https://radovanovic-stevan.github.io/maple-hollow/

Day 1 is Monday, December 12, 1966, and it opened on the real date December 12, 2026. Every real
day after that, the town lives the next day of 1966 (and then 1967, and so on). Each day has the real
news from that date, the real number one song on the radio, the real television schedule and a real
picture at the Strand. The town and its 37 residents are made up.

- **Look inside.** Every house and shop has rooms and furniture. Point at a building to open it up, or
  press **See inside** to take the walls off the whole town.
- **Follow anyone.** Click a person (or pick them from **Residents**) to follow them and see their day.
- **Read the log.** **Town log** lists every day since Day 1. Any past day can be watched again.
- **Live by default.** The clock matches yours. Switch to 1, 5 or 15 town minutes a second to speed up.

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

URL options: `?day=3` or `?date=1966-12-14` to watch a past day, `?t=19:30` to start at a time,
`?speed=15`, `?inside=1`.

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
