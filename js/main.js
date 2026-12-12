/* Maple Hollow: the page. Loads the day, runs the town, draws it, and fills the panels. */
(() => {
  "use strict";
  const MH = window.MH;
  const { hm, fmt, hash } = MH.util;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const params = new URLSearchParams(location.search);

  const REAL_START = "2026-12-12";     // the real day the town opened
  const SPEEDS = [
    { id: "pause", label: "❚❚", title: "Pause", rate: 0 },
    { id: "live", label: "Live", title: "Real time, in step with your clock", rate: 1 / 60 },
    { id: "1", label: "1 min/s", title: "One town minute every second", rate: 1 },
    { id: "5", label: "5 min/s", title: "Five town minutes every second", rate: 5 },
    { id: "15", label: "15 min/s", title: "Fifteen town minutes every second", rate: 15 },
  ];

  const state = { index: null, day: null, T: null, S: null, R: null, speed: "live", inside: false, hover: null, hoverB: null, follow: null, selB: null, cam: { x: 0, y: 0 }, scale: 2, ready: false, error: null };
  window.__town = state;

  // ---------------------------------------------------------------- dates
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const diffDays = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
  const localISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const localMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
  const longDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  const shortDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const clock12 = (m) => { m = ((Math.floor(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`; };

  // ---------------------------------------------------------------- loading
  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  }
  // which day to show: ?day=N or ?date=YYYY-MM-DD, otherwise the one that matches today's real date
  function pickDay(index) {
    const days = index.days;
    if (!days.length) throw new Error("no days yet");
    const n = diffDays(index.realStart || REAL_START, localISO()) + 1;
    state.todayN = n;
    const byNum = params.get("day"), byDate = params.get("date");
    if (byNum) { const d = days.find((x) => String(x.day) === byNum); if (d) return { entry: d, live: false }; }
    if (byDate) { const d = days.find((x) => x.date === byDate); if (d) return { entry: d, live: false }; }
    const want = days.find((x) => x.day === n);
    if (want) return { entry: want, live: true };
    const latest = days[days.length - 1];
    return { entry: n > latest.day ? latest : days[0], live: n > latest.day, behind: n > latest.day };
  }

  async function loadDay(entry, startMin) {
    const day = await getJSON(`days/${entry.date}.json`);
    state.day = day;
    state.entry = entry;
    const T = MH.build(day);
    const S = MH.Sim(T);
    S.start(startMin);
    const R = MH.Renderer(T, S);
    R.drawGround();
    Object.assign(state, { T, S, R });
    state.follow = state.follow && T.pById[state.follow.id] ? T.pById[state.follow.id] : null;
    state.selB = null;
    fillToday(); fillLog(); fillResidents(); updateHeader();
    if (!state.camSet) { centerOn(...R.P(T.N / 2, T.N / 2)); state.camSet = true; }
  }

  // ---------------------------------------------------------------- canvas and camera
  const cv = $("#town"), ctx = cv.getContext("2d");
  let dpr = 1, CW = 0, CH = 0;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    CW = Math.max(1, Math.round(r.width * dpr)); CH = Math.max(1, Math.round(r.height * dpr));
    cv.width = CW; cv.height = CH;
    if (!state.scaleSet && state.R) fitScale();
  }
  function fitScale() {
    // pick the scale that shows most of the town width but never below one buffer pixel per device pixel
    const want = CW / (state.R.BW * 0.62);
    state.scale = Math.max(1, Math.round(want));
    state.scaleSet = true;
  }
  const toBuf = (sx, sy) => [(sx * dpr - CW / 2) / state.scale + state.cam.x, (sy * dpr - CH / 2) / state.scale + state.cam.y];
  const toScreen = (bx, by) => [((bx - state.cam.x) * state.scale + CW / 2) / dpr, ((by - state.cam.y) * state.scale + CH / 2) / dpr];
  function centerOn(x, y) { state.cam.x = x; state.cam.y = y; clampCam(); }
  function clampCam() {
    if (!state.R) return;
    const { BW, BH } = state.R;
    state.cam.x = Math.max(0, Math.min(BW, state.cam.x));
    state.cam.y = Math.max(60, Math.min(BH - 40, state.cam.y));
  }
  function zoom(dir, sx, sy) {
    const steps = [1, 2, 3, 4, 6, 8];
    const i = steps.findIndex((s) => s >= state.scale);
    const ni = Math.max(0, Math.min(steps.length - 1, (i < 0 ? steps.length - 1 : i) + dir));
    if (steps[ni] === state.scale) return;
    const before = sx !== undefined ? toBuf(sx, sy) : null;
    state.scale = steps[ni];
    if (before) { const after = toBuf(sx, sy); state.cam.x += before[0] - after[0]; state.cam.y += before[1] - after[1]; }
    clampCam();
  }

  // pointer: drag to pan, click to pick, wheel or pinch to zoom
  const ptrs = new Map();
  let drag = null, pinch = null;
  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; drag = null; return; }
    drag = { x: e.offsetX, y: e.offsetY, cx: state.cam.x, cy: state.cam.y, moved: false };
  });
  cv.addEventListener("pointermove", (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d / pinch.d > 1.35) { zoom(1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch.d = d; }
      else if (d / pinch.d < 0.74) { zoom(-1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch.d = d; }
      return;
    }
    if (drag) {
      const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) { state.cam.x = drag.cx - (dx * dpr) / state.scale; state.cam.y = drag.cy - (dy * dpr) / state.scale; clampCam(); if (state.follow) setFollow(null); }
      return;
    }
    hoverAt(e.offsetX, e.offsetY);
  });
  const endPtr = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (drag && !drag.moved && e.type === "pointerup") clickAt(e.offsetX, e.offsetY);
    drag = null;
  };
  cv.addEventListener("pointerup", endPtr);
  cv.addEventListener("pointercancel", endPtr);
  cv.addEventListener("pointerleave", () => { state.hover = null; state.hoverB = null; });
  cv.addEventListener("wheel", (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1, e.offsetX, e.offsetY); }, { passive: false });

  function personAt(sx, sy) {
    const [bx, by] = toBuf(sx, sy);
    let best = null, bd = 9;
    for (const p of state.T.people) {
      if (!p.screen) continue;
      const d = Math.hypot(p.screen[0] - bx, p.screen[1] + 4 - by);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function buildingAt(sx, sy) {
    const [bx, by] = toBuf(sx, sy), R = state.R;
    let best = null;
    for (const b of state.T.buildings) if (R.inHull(R.outline(b), bx, by) && (!best || b.x + b.w + b.y + b.d > best.x + best.w + best.y + best.d)) best = b;
    return best;
  }
  function hoverAt(sx, sy) {
    if (!state.T) return;
    state.hover = personAt(sx, sy);
    state.hoverB = state.hover ? null : buildingAt(sx, sy);
    cv.style.cursor = state.hover || state.hoverB ? "pointer" : "grab";
  }
  function clickAt(sx, sy) {
    if (!state.T) return;
    const p = personAt(sx, sy);
    if (p) { setFollow(p); return; }
    const b = buildingAt(sx, sy);
    if (b) { state.selB = state.selB === b ? null : b; setFollow(null); showBuilding(b); return; }
    state.selB = null; setFollow(null); closeCard();
  }
  function setFollow(p) {
    state.follow = p;
    if (p) { state.selB = null; showPerson(p); } else if (!state.selB) closeCard();
  }

  // ---------------------------------------------------------------- the frame
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (!state.ready) return;
    const { S, T, R } = state;
    const sp = SPEEDS.find((s) => s.id === state.speed) || SPEEDS[1];
    if (state.speed === "live" && state.live) {
      // stay in step with the viewer's clock; a jump (sleep, tab switch) is simply caught up
      const target = localMin();
      if (target < S.min - 30) rollover(); else if (target > S.min) { let n = 0; while (S.min < target && n++ < 600) S.update(Math.min(0.5, target - S.min)); }
    } else if (sp.rate > 0) {
      let dt = real * sp.rate;
      while (dt > 0) { const s = Math.min(0.5, dt); S.update(s); dt -= s; }
      if (S.min >= 1440) rollover();
    }
    if (S.min >= 1440) rollover();
    // which buildings are opened up
    const cut = new Set();
    if (state.inside) for (const b of T.buildings) cut.add(b.id);
    if (state.follow && state.follow.inside && state.follow.inside !== "away") cut.add(state.follow.inside);
    if (state.hoverB && !drag) cut.add(state.hoverB.id);
    if (state.selB) cut.add(state.selB.id);
    // buildings standing in front of the person we follow go see-through
    for (const b of T.buildings) {
      let a = 1;
      if (state.follow && !cut.has(b.id) && !state.follow.inCar && state.follow.inside !== "away" && R.hides(b, state.follow.x, state.follow.y)) a = 0.35;
      b.alpha += (a - b.alpha) * Math.min(1, real * 8);
    }
    if (state.follow) {
      const f = state.follow;
      const v = f.inCar ? T.vById[f.inCar] : null;
      const at = v && v.pos ? R.P(v.pos[0], v.pos[1], 8) : f.inside === "away" ? null : R.P(f.x, f.y, 10);
      if (at) { state.cam.x += (at[0] - state.cam.x) * Math.min(1, real * 4); state.cam.y += (at[1] - state.cam.y) * Math.min(1, real * 4); }
    }
    const [vx0, vy0] = toBuf(0, 0), [vx1, vy1] = toBuf(CW / dpr, CH / dpr);
    R.setView(vx0, vy0, vx1, vy1);
    R.render(S.min % 1440, cut);
    paint(real);
    uiTick(now);
  }

  // sky, far fields, the town, snow and speech
  const flakes = Array.from({ length: 260 }, (_, i) => ({ x: hash(i, 1), y: hash(i, 2), s: 0.5 + hash(i, 3), w: hash(i, 4) * 6.28 }));
  function paint(real) {
    const { R, S, T } = state, m = S.min % 1440;
    const [top, bottom] = R.sample(R.SKY, m);
    const over = R.overcast;
    const g = ctx.createLinearGradient(0, 0, 0, CH);
    g.addColorStop(0, over ? mixHex(top, "#9aa0a8", over * 0.55 * (1 - darkness(m))) : top);
    g.addColorStop(1, over ? mixHex(bottom, "#c8ccd0", over * 0.5 * (1 - darkness(m))) : bottom);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
    ctx.imageSmoothingEnabled = false;
    const s = state.scale;
    ctx.setTransform(s, 0, 0, s, CW / 2 - state.cam.x * s, CH / 2 - state.cam.y * s);
    // stars on clear nights
    if (darkness(m) > 0.4 && !over) {
      ctx.fillStyle = "rgba(255,255,240,0.8)";
      for (let i = 0; i < 120; i++) { const x = hash(i, 7) * R.BW, y = hash(i, 8) * R.TOP * 1.4 - 60; if ((Math.floor(performance.now() / 900) + i) % 23) ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
    }
    backdrop(m);
    ctx.drawImage(R.buf, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // snow falling across the whole view
    const rate = R.snowRate(m);
    if (rate > 0) {
      const n = Math.round(flakes.length * Math.min(1, rate));
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      const t = performance.now() / 1000, sz = Math.max(1, Math.round(dpr * 1.5));
      for (let i = 0; i < n; i++) {
        const f = flakes[i];
        const y = ((f.y + t * 0.05 * f.s) % 1) * CH, x = ((f.x + Math.sin(t * 0.8 + f.w) * 0.01 + t * 0.006) % 1) * CW;
        ctx.fillRect(Math.round(x), Math.round(y), sz * (f.s > 1.2 ? 2 : 1), sz * (f.s > 1.2 ? 2 : 1));
      }
    }
    // speech bubbles and name tags, in screen pixels so the text stays sharp
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const nowMs = performance.now();
    const shown = [];
    for (const p of T.people) {
      if (!p.screen) continue;
      const talk = p.bubble && nowMs - p.bubble.t < p.bubble.dur ? p.bubble.text : null;
      const tag = p === state.hover || p === state.follow;
      if (!talk && !tag) continue;
      shown.push([p, talk, tag]);
    }
    if (state.scale < 2 && !state.follow) shown.length = Math.min(shown.length, 0); // too far out to read
    // the person you follow or point at first, then everyone else; a bubble that would cover another waits its turn
    shown.sort((a, b) => (b[0] === state.follow || b[0] === state.hover) - (a[0] === state.follow || a[0] === state.hover));
    const placed = [];
    for (const [p, talk, tag] of shown) {
      const [sx, sy] = toScreen(p.screen[0], p.screen[1]);
      if (sx < -100 || sy < -60 || sx > CW / dpr + 100 || sy > CH / dpr + 60) continue;
      const box = bubble(sx, sy - 6, talk || p.name.split(" ")[0], !talk, placed);
      if (box) placed.push(box);
    }
    if (state.follow && state.follow.inCar) {
      const v = T.vById[state.follow.inCar];
      if (v && v.pos) { const [bx, by] = R.P(v.pos[0], v.pos[1], 12); const [sx, sy] = toScreen(bx, by); bubble(sx, sy - 6, `${state.follow.name.split(" ")[0]} (in the car)`, true); }
    }
  }
  function bubble(x, y, text, tag, placed) {
    ctx.font = tag ? "600 12px Archivo, sans-serif" : "13px Archivo, sans-serif";
    const words = text.split(" "), lines = [];
    let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > 190 && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14, h = lines.length * 16 + 8;
    const bx = Math.round(x - w / 2), by = Math.round(y - h - 7);
    if (placed && placed.some((r) => bx < r[2] && bx + w > r[0] && by < r[3] && by + h + 7 > r[1])) return null;
    ctx.fillStyle = tag ? "rgba(40,32,28,0.88)" : "#fffdf6";
    ctx.strokeStyle = "rgba(40,32,28,0.8)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(bx, by, w, h, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, by + h - 1); ctx.lineTo(x, by + h + 6); ctx.lineTo(x + 5, by + h - 1); ctx.fill();
    ctx.fillStyle = tag ? "#fff6e0" : "#2a2420"; ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, bx + 7, by + 5 + i * 16));
    return [bx, by, bx + w, by + h + 7];
  }
  const darkness = (m) => state.R.sample(state.R.LIGHT, m)[0];
  function mixHex(a, b, t) {
    const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
    const ch = (n, k) => (n >> k) & 255;
    const c = [16, 8, 0].map((k) => Math.round(ch(A, k) + (ch(B, k) - ch(A, k)) * t));
    return `rgb(${c.join(",")})`;
  }
  // rolling farmland and a grain elevator beyond the town, drawn in buffer space
  function backdrop(m) {
    const { R, T } = state, N = T.N, d = darkness(m), snow = (state.day.weather && state.day.weather.snow) || 0;
    const far = mixHex(snow > 0.2 ? "#c8d0d8" : "#7a8a68", "#0e1428", d * 0.9), near = mixHex(snow > 0.2 ? "#dde4ea" : "#6a7a58", "#121a30", d * 0.9);
    const L = R.P(0, N), Tp = R.P(0, 0), Rr = R.P(N, 0);
    for (const [col, lift, amp] of [[far, 26, 14], [near, 8, 8]]) {
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(L[0] - 400, L[1] + 40);
      for (let x = L[0] - 400; x <= Rr[0] + 400; x += 8) {
        const edge = x < Tp[0] ? Tp[1] + ((Tp[0] - x) / (Tp[0] - L[0])) * (L[1] - Tp[1]) : Tp[1] + ((x - Tp[0]) / (Rr[0] - Tp[0])) * (Rr[1] - Tp[1]);
        ctx.lineTo(x, edge - lift - Math.sin(x / 70 + lift) * amp - Math.sin(x / 23) * 2);
      }
      ctx.lineTo(Rr[0] + 400, Rr[1] + 40); ctx.closePath(); ctx.fill();
    }
    // grain elevator and a barn on the far ridge
    const ex = Tp[0] - 330, ey = Tp[1] + 130 - 40;
    ctx.fillStyle = mixHex("#b8b0a0", "#141a2c", d * 0.85); ctx.fillRect(ex, ey - 46, 22, 46); ctx.fillRect(ex + 22, ey - 30, 10, 30);
    ctx.fillStyle = mixHex("#8a8270", "#101626", d * 0.85); ctx.fillRect(ex + 4, ey - 54, 14, 8);
    const bx = Tp[0] + 300, by = Tp[1] + 120 - 34;
    ctx.fillStyle = mixHex("#8a3a2a", "#141a2c", d * 0.85); ctx.fillRect(bx, by - 14, 22, 14);
    ctx.beginPath(); ctx.moveTo(bx - 2, by - 14); ctx.lineTo(bx + 11, by - 24); ctx.lineTo(bx + 24, by - 14); ctx.fill();
    ctx.fillStyle = mixHex("#c8c0b0", "#141a2c", d * 0.85); ctx.fillRect(bx + 26, by - 26, 6, 26);
    if (d > 0.4) { ctx.fillStyle = "#ffd67a"; ctx.fillRect(bx + 9, by - 9, 3, 3); }
  }

  // ---------------------------------------------------------------- day rollover at midnight
  let rolling = false;
  async function rollover() {
    if (rolling) return;
    rolling = true;
    try {
      try { state.index = await getJSON("days/index.json"); } catch {}
      if (state.live) state.todayN = diffDays(state.index.realStart || REAL_START, localISO()) + 1;
      const days = state.index.days, i = days.findIndex((x) => x.date === state.entry.date);
      const next = days[i + 1];
      if (next) { await loadDay(next, 0); }
      else { state.S.start(state.speed === "live" ? Math.min(localMin(), 1439) : 0); toast(state.live ? "Tomorrow's paper isn't out yet. The town goes on with today." : "That was the last day so far. Starting it again."); }
    } catch (e) { console.error(e); } finally { rolling = false; }
  }

  // ---------------------------------------------------------------- header and controls
  function updateHeader() {
    const { day, entry } = state;
    $("#date").textContent = longDate(day.date);
    $("#dayno").textContent = `Day ${day.day}`;
    const w = day.weather || {};
    $("#weather").textContent = [w.high !== undefined ? `${w.high}°/${w.low}°` : "", w.short || w.sky || ""].filter(Boolean).join(" · ");
    $("#notlive").hidden = state.live && !state.behind;
    $("#notlive").innerHTML = state.behind
      ? `The paper for today is late. Showing Day ${entry.day}. <a href="./">Refresh</a> later.`
      : `You are watching Day ${entry.day}, ${shortDate(entry.date)}. <a href="./">Back to today</a>`;
    document.title = `Maple Hollow · Day ${day.day} · ${shortDate(day.date)}`;
  }
  function buildControls() {
    const box = $("#speeds");
    box.innerHTML = SPEEDS.filter((s) => s.id !== "live" || state.live).map((s) => `<button data-speed="${s.id}" title="${esc(s.title)}">${s.label}</button>`).join("");
    box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; setSpeed(b.dataset.speed); });
    $("#inside").addEventListener("click", () => { state.inside = !state.inside; $("#inside").classList.toggle("on", state.inside); $("#inside").textContent = state.inside ? "Put the walls back" : "See inside"; });
    $("#zin").addEventListener("click", () => zoom(1));
    $("#zout").addEventListener("click", () => zoom(-1));
    for (const t of document.querySelectorAll(".tabs button")) t.addEventListener("click", () => openTab(t.dataset.tab));
    $("#card-close").addEventListener("click", () => { setFollow(null); state.selB = null; closeCard(); });
    window.addEventListener("keydown", (e) => {
      if (e.target.closest("input,textarea")) return;
      if (e.key === " ") { e.preventDefault(); setSpeed(state.speed === "pause" ? (state.live ? "live" : "1") : "pause"); }
      if (e.key === "i") $("#inside").click();
      if (e.key === "+" || e.key === "=") zoom(1);
      if (e.key === "-") zoom(-1);
      if (e.key === "Escape") { setFollow(null); state.selB = null; closeCard(); }
    });
  }
  function setSpeed(id) {
    // leaving Live means the clock no longer matches the viewer's; coming back jumps to now
    if (id === "live" && state.live) { const t = localMin(); if (Math.abs(t - state.S.min) > 1) state.S.start(t); }
    state.speed = id;
    for (const b of document.querySelectorAll("#speeds button")) b.classList.toggle("on", b.dataset.speed === id);
  }
  function openTab(id) {
    for (const t of document.querySelectorAll(".tabs button")) t.classList.toggle("on", t.dataset.tab === id);
    for (const p of document.querySelectorAll(".tab")) p.hidden = p.id !== `tab-${id}`;
  }
  let toastT = 0;
  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 6000); }

  // ---------------------------------------------------------------- Today
  function fillToday() {
    const d = state.day;
    const html = [];
    html.push(`<article class="paper"><div class="masthead">The Maple Hollow Courier</div><div class="dateline">${esc(longDate(d.date))} · Ten cents</div>`);
    if (d.paper) html.push(`<h2>${esc(d.paper.headline)}</h2>${d.paper.sub ? `<p class="sub">${esc(d.paper.sub)}</p>` : ""}`);
    html.push(`</article>`);
    if (d.summary) html.push(`<section><h3>In town today</h3><p>${esc(d.summary)}</p>${(d.log || []).length ? `<ul class="townlog">${d.log.map((l) => `<li>${l.at ? `<span class="t">${esc(clock12(hm(l.at)))}</span> ` : ""}${esc(l.text || l)}</li>`).join("")}</ul>` : ""}</section>`);
    if ((d.history || []).length) html.push(`<section><h3>In the news, ${esc(new Date(d.date + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }))}</h3><ul class="news">${d.history.map((h) => `<li>${esc(h.text)}${h.source ? ` <a href="${esc(h.source)}" target="_blank" rel="noopener">source</a>` : ""}</li>`).join("")}</ul></section>`);
    if (d.radio) html.push(`<section><h3>On the radio</h3><p class="radio"><b>“${esc(d.radio.song)}”</b> by ${esc(d.radio.artist)}${d.radio.note ? `<br><span class="muted">${esc(d.radio.note)}</span>` : ""}${d.radio.source ? ` <a href="${esc(d.radio.source)}" target="_blank" rel="noopener">source</a>` : ""}</p></section>`);
    if (d.movie) html.push(`<section><h3>At the Strand</h3><p><b>${esc(d.movie.title)}</b>${d.movie.note ? `. ${esc(d.movie.note)}` : ""}${d.movie.source ? ` <a href="${esc(d.movie.source)}" target="_blank" rel="noopener">source</a>` : ""}</p></section>`);
    if ((d.tv || []).length) {
      const nets = ["CBS", "NBC", "ABC"].filter((n) => d.tv.some((e) => e.net === n));
      const rows = d.tv.slice().sort((a, b) => hm(a.at) - hm(b.at) || a.net.localeCompare(b.net));
      html.push(`<section><h3>Television tonight</h3><table class="tv" id="tvtable"><tbody>${rows.map((e) => `<tr data-at="${hm(e.at)}" data-end="${hm(e.end || e.at) + (e.end ? 0 : 30)}"><td class="t">${esc(clock12(hm(e.at)))}</td><td class="net">${esc(e.net)}</td><td>${esc(e.show)}</td></tr>`).join("")}</tbody></table>${d.tvNote ? `<p class="muted">${esc(d.tvNote)}</p>` : ""}${nets.length ? "" : ""}</section>`);
    }
    const w = d.weather || {};
    if (w.note) html.push(`<section><h3>Weather</h3><p>${esc(w.note)}</p></section>`);
    $("#tab-today").innerHTML = html.join("");
  }

  // ---------------------------------------------------------------- the log, every day since Day 1
  function fillLog() {
    // days written ahead of time stay hidden until their real day comes
    const upto = Math.max(state.todayN || 0, state.entry.day);
    const days = state.index.days.filter((x) => x.day <= upto).reverse();
    $("#tab-log").innerHTML = `<p class="muted">Every day in Maple Hollow since Day 1, newest first. Each real day the town moves one day forward.</p>` + days.map((x) => `
      <details class="logday"${x.date === state.day.date ? " open" : ""}>
        <summary><span class="dn">Day ${x.day}</span> <span class="dd">${esc(shortDate(x.date))}</span><br><span class="dt">${esc(x.title || "")}</span></summary>
        ${x.headline ? `<p class="hl">“${esc(x.headline)}”</p>` : ""}
        ${x.summary ? `<p>${esc(x.summary)}</p>` : ""}
        ${(x.log || []).length ? `<ul>${x.log.map((l) => `<li>${esc(l.text || l)}</li>`).join("")}</ul>` : ""}
        ${x.date === state.day.date ? `<p class="muted">You are watching this day.</p>` : `<p><a href="?day=${x.day}">Watch this day</a></p>`}
      </details>`).join("");
  }

  // ---------------------------------------------------------------- residents
  function fillResidents() {
    const { T } = state;
    const groups = new Map();
    for (const p of T.people) {
      const key = p.visitor ? "Visiting today" : p.home === "away" ? "From out of town" : (T.byId[p.home] || {}).name || p.home;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    const order = [...groups.keys()].sort((a, b) => (a.startsWith("The ") ? 0 : 1) - (b.startsWith("The ") ? 0 : 1));
    $("#tab-people").innerHTML = `<p class="muted">${T.people.filter((p) => p.kind !== "dog" && p.kind !== "cat").length} people, a dog and a cat. Pick anyone to follow them.</p>` + order.map((k) => `
      <div class="house"><h4>${esc(k)}</h4>${groups.get(k).map((p) => `<button class="who" data-pid="${esc(p.id)}"><span class="nm">${esc(p.name)}</span> <span class="role">${esc(p.role || "")}</span><span class="now" data-now="${esc(p.id)}"></span></button>`).join("")}</div>`).join("");
    $("#tab-people").onclick = (e) => { const b = e.target.closest(".who"); if (b) setFollow(T.pById[b.dataset.pid]); };
  }

  // ---------------------------------------------------------------- cards
  function where(p) {
    const T = state.T;
    if (p.inCar) return p.awayIn || p.inside === "away" ? "out of town" : "in a car";
    if (p.inside === "away") return "out of town";
    if (p.inside) { const b = T.byId[p.inside], r = T.room[T.I(Math.floor(p.x), Math.floor(p.y))]; return `${r && b.rooms.length > 1 ? `the ${r.name}, ` : ""}${b.name}`; }
    return "outdoors";
  }
  function showPerson(p) {
    const card = $("#card");
    card.hidden = false;
    card.dataset.kind = "person"; card.dataset.id = p.id;
    const sched = p.sched.map((e, i) => `<li data-i="${i}"><span class="t">${esc(clock12(e.at))}</span> ${esc(e.label)}</li>`).join("");
    $("#card-body").innerHTML = `<h3>${esc(p.name)}</h3><p class="role">${p.age ? `${p.age}, ` : ""}${esc(p.role || "")}</p>${p.bio ? `<p>${esc(p.bio)}</p>` : ""}
      <p class="nowline"><b>Now:</b> <span id="card-now"></span></p><h4>Today</h4><ol class="sched">${sched}</ol>`;
    updateCard();
  }
  function showBuilding(b) {
    const card = $("#card");
    card.hidden = false;
    card.dataset.kind = "building"; card.dataset.id = b.id;
    $("#card-body").innerHTML = `<h3>${esc(b.name)}</h3>${b.about ? `<p>${esc(b.about)}</p>` : ""}<p class="muted">Opened up so you can look in. Click it again to close it.</p><h4>Inside right now</h4><ul id="card-in"></ul>`;
    updateCard();
  }
  function closeCard() { $("#card").hidden = true; }
  function updateCard() {
    const card = $("#card");
    if (card.hidden || !state.T) return;
    if (card.dataset.kind === "person") {
      const p = state.T.pById[card.dataset.id];
      if (!p) return closeCard();
      const now = $("#card-now");
      if (now) now.textContent = `${p.doing || "At home"}, ${where(p)}`;
      const cur = p.entry;
      for (const li of card.querySelectorAll(".sched li")) li.classList.toggle("cur", Number(li.dataset.i) === cur);
    } else {
      const b = state.T.byId[card.dataset.id], ul = $("#card-in");
      if (!b || !ul) return;
      const folk = state.T.people.filter((p) => p.inside === b.id && !p.inCar);
      const html = folk.length ? folk.map((p) => `<li><a href="#" data-pid="${esc(p.id)}">${esc(p.name)}</a>: ${esc(p.doing || "")}</li>`).join("") : `<li class="muted">Nobody</li>`;
      if (ul.innerHTML !== html) ul.innerHTML = html;
      ul.onclick = (e) => { const a = e.target.closest("a"); if (a) { e.preventDefault(); setFollow(state.T.pById[a.dataset.pid]); } };
    }
  }

  // ---------------------------------------------------------------- once a second: clocks and lists
  let lastUi = 0;
  function uiTick(now) {
    if (now - lastUi < 400) return;
    lastUi = now;
    const m = state.S.min % 1440;
    $("#clock").textContent = clock12(m);
    for (const el of document.querySelectorAll("[data-now]")) { const p = state.T.pById[el.dataset.now]; if (p) { const t = p.doing || ""; if (el.textContent !== t) el.textContent = t; } }
    for (const tr of document.querySelectorAll("#tvtable tr")) tr.classList.toggle("on", m >= Number(tr.dataset.at) && m < Number(tr.dataset.end));
    updateCard();
  }

  // ---------------------------------------------------------------- self-check for tools/check.cjs
  state.check = function check() {
    const { T, S } = state, out = { problems: [...T.problems, ...S.problems], people: T.people.length, buildings: T.buildings.length, date: T.date };
    for (const p of T.people) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) out.problems.push(`${p.id} has no position`);
    return out;
  };
  state.set = function set(min) { state.speed = "pause"; state.S.start(min); };
  state.run = function run(mins) { let n = mins; while (n > 0) { const s = Math.min(0.5, n); state.S.update(s); n -= s; } return state.S.min; };

  // ---------------------------------------------------------------- start
  async function main() {
    resize();
    window.addEventListener("resize", resize);
    try {
      state.index = await getJSON("days/index.json");
      const pick = pickDay(state.index);
      state.live = pick.live; state.behind = !!pick.behind;
      const t = params.get("t");
      const start = t ? hm(t) : pick.live ? localMin() : 8 * 60;
      buildControls();
      await loadDay(pick.entry, start);
      if (params.get("inside")) $("#inside").click();
      setSpeed(params.get("speed") || (pick.live && !t ? "live" : "1"));
      fitScale();
      openTab("today");
      state.ready = true;
      $("#loading").hidden = true;
    } catch (e) {
      console.error(e);
      state.error = String(e);
      $("#loading").textContent = `The town could not load: ${e.message}`;
    }
  }
  requestAnimationFrame(frame);
  main();
})();
