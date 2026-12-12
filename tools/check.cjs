// Checks Maple Hollow before a push.
//  1. validates days/index.json and every day file,
//  2. loads the page in headless Chromium for the newest day (or the date given), runs window.__town.check(),
//  3. runs the whole day minute by minute in the page and makes sure nobody gets stuck and nothing throws,
//  4. saves screenshots to shots/ (morning, noon, dusk with the walls off, night, and a close-up).
// Usage: node tools/check.cjs [YYYY-MM-DD] [--no-shots]
const http = require("http"), fs = require("fs"), path = require("path"), { execSync } = require("child_process");

function loadPlaywright() {
  const tries = [
    () => require("playwright"),
    () => require(path.join(execSync("npm root -g").toString().trim(), "playwright")),
    () => require(path.join(process.env.HOME || "", "Desktop/Personal/techtonnik-site/node_modules/playwright")),
  ];
  for (const t of tries) { try { return t(); } catch {} }
  console.error("Playwright is not installed. Run: npm i -g playwright && npx playwright install chromium");
  process.exit(2);
}

const root = path.join(__dirname, "..");
const args = process.argv.slice(2);
const noShots = args.includes("--no-shots");
const out = path.join(root, "shots");
const problems = [];

// ---------------------------------------------------------------- data files
const DATE = /^\d{4}-\d{2}-\d{2}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
let index;
try { index = JSON.parse(fs.readFileSync(path.join(root, "days/index.json"), "utf8")); } catch (e) { console.error("days/index.json:", e.message); process.exit(1); }
if (!Array.isArray(index.days) || !index.days.length) problems.push("index.json has no days");
index.days.forEach((d, i) => {
  const where = `index.json day ${i + 1}`;
  if (d.day !== i + 1) problems.push(`${where}: day number is ${d.day}, expected ${i + 1}`);
  if (d.date !== addDays(index.start, i)) problems.push(`${where}: date ${d.date}, expected ${addDays(index.start, i)}`);
  for (const k of ["title", "summary"]) if (typeof d[k] !== "string" || !d[k]) problems.push(`${where}: missing ${k}`);
  if (!Array.isArray(d.log) || !d.log.length) problems.push(`${where}: log should list what happened`);
  const file = path.join(root, "days", `${d.date}.json`);
  let day;
  try { day = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { problems.push(`${d.date}.json: ${e.message}`); return; }
  const w = `${d.date}.json`;
  if (day.day !== d.day || day.date !== d.date) problems.push(`${w}: day/date do not match index.json`);
  if (!day.paper || !day.paper.headline) problems.push(`${w}: paper.headline missing`);
  if (!Array.isArray(day.history) || !day.history.length) problems.push(`${w}: history is empty`);
  for (const h of day.history || []) if (!h.text || !/^https?:\/\//.test(h.source || "")) problems.push(`${w}: every history item needs text and a source URL`);
  if (!day.weather || typeof day.weather.high !== "number" || typeof day.weather.low !== "number") problems.push(`${w}: weather.high/low missing`);
  for (const s of (day.weather && day.weather.snowfall) || []) if (!HM.test(s[0]) || !HM.test(s[1])) problems.push(`${w}: snowfall times must be HH:MM`);
  for (const e of day.tv || []) if (!HM.test(e.at) || (e.end && !HM.test(e.end)) || !e.net || !e.show) problems.push(`${w}: bad tv entry ${JSON.stringify(e)}`);
  for (const l of day.log || []) if (typeof l !== "string" && (!l.text || (l.at && !HM.test(l.at)))) problems.push(`${w}: bad log entry ${JSON.stringify(l)}`);
  for (const [pid, list] of Object.entries(day.today || {})) for (const e of Array.isArray(list) ? list : list.entries || []) if (!HM.test(e.at)) problems.push(`${w}: today.${pid} entry has a bad time ${e.at}`);
  const text = JSON.stringify(day);
  if (/—/.test(text)) problems.push(`${w}: contains an em dash`);
});

// ---------------------------------------------------------------- the page
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html");
  const f = path.normalize(path.join(root, rel));
  if (!f.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f, (err, data) => { if (err) { res.writeHead(404); res.end(); } else { res.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); res.end(data); } });
});

(async () => {
  const playwright = loadPlaywright();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const date = args.find((a) => DATE.test(a)) || index.days[index.days.length - 1].date;
  const base = `http://127.0.0.1:${server.address().port}/`;
  const opts = fs.existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {};
  let browser;
  try { browser = await playwright.chromium.launch(opts); } catch { browser = await playwright.chromium.launch(); }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.g/.test(m.text())) errors.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => { if (!/fonts\.g/.test(r.url())) errors.push(`failed to load ${r.url()}`); });
  try {
    // the page has no URL options; the check freezes the clock on the date through a test hook instead
    await page.addInitScript(([d, t]) => { window.__MH_TEST = { date: d, t }; }, [date, "05:00"]);
    await page.goto(base);
    await page.waitForFunction(() => window.__town && (window.__town.ready || window.__town.error), null, { timeout: 20000 });
    const err = await page.evaluate(() => window.__town.error);
    if (err) throw new Error(err);
    const c = await page.evaluate(() => window.__town.check());
    problems.push(...c.problems);

    // the whole day, checking every half hour that people moved and nothing broke
    const moved = await page.evaluate(() => {
      const t = window.__town, seen = {};
      t.set(5 * 60);
      for (let m = 5 * 60; m < 24 * 60 - 1; m += 30) {
        t.run(30);
        for (const p of t.T.people) (seen[p.id] = seen[p.id] || new Set()).add(`${p.x.toFixed(1)},${p.y.toFixed(1)},${p.inside || ""},${p.inCar || ""}`);
      }
      return { counts: Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, v.size])), problems: t.check().problems, stuck: t.S.stuck || 0 };
    });
    for (const [id, n] of Object.entries(moved.counts)) if (n < 3) problems.push(`${id} hardly moved all day`);
    for (const p of moved.problems) if (!problems.includes(p)) problems.push(p);
    if (moved.stuck) problems.push(`${moved.stuck} walks had no path`);

    if (!noShots) {
      fs.mkdirSync(out, { recursive: true });
      const shot = async (name, t, extra = {}) => {
        await page.evaluate(([m, e]) => {
          const s = window.__town;
          s.set(m);
          if (e.inside !== undefined && s.inside !== e.inside) document.querySelector("#inside").click();
          s.follow = null;
          if (e.scale) s.scale = e.scale;
          if (e.at) { const [x, y] = s.R.P(e.at[0], e.at[1]); s.cam.x = x; s.cam.y = y; }
        }, [t, extra]);
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(out, `${name}.png`) });
      };
      await shot("morning", 8 * 60 + 5, { inside: false, scale: 1, at: [28, 28] });
      await shot("noon", 12 * 60 + 15, { inside: false, scale: 2, at: [24, 12] });
      await shot("dusk-inside", 17 * 60 + 50, { inside: true, scale: 2, at: [20, 46] });
      await shot("night", 21 * 60, { inside: false, scale: 1, at: [28, 28] });
      await shot("closeup", 19 * 60 + 40, { inside: true, scale: 4, at: [11, 47] });
      await page.evaluate(() => document.querySelector('.tabs button[data-tab="log"]').click());
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(out, "log.png") });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => document.querySelector('.tabs button[data-tab="today"]').click());
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(out, "phone.png") });
    }
  } catch (e) {
    problems.push(`check failed: ${e.message}`);
  }
  await browser.close();
  server.close();
  const all = [...problems, ...errors];
  console.log(all.length ? "PROBLEMS:\n- " + all.join("\n- ") : `OK: ${date} has no problems`);
  if (!noShots) console.log(`screenshots in ${out}`);
  process.exit(all.length ? 1 : 0);
})();
