/* Maple Hollow: drawing. An isometric pixel-art town drawn in code on a low-resolution buffer. */
(() => {
  "use strict";
  const MH = (window.MH = window.MH || {});
  const { hash, DIRS } = MH.util;

  const TW = 16, TH = 8, TOP = 210;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(hex, f) {
    const c = rgb(hex).map((v) => clamp(Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f), 0, 255));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function mix(a, b, t) { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(",")})`; }
  const mixHex = (a, b, t) => "#" + rgb(a).map((v, i) => Math.round(lerp(v, rgb(b)[i], t)).toString(16).padStart(2, "0")).join("");
  const OUT = "rgba(28,22,20,0.55)";

  // ------------------------------------------------------------------ 3x5 pixel font
  const FONT = {
    A: [".#.", "#.#", "###", "#.#", "#.#"], B: ["##.", "#.#", "##.", "#.#", "##."], C: [".##", "#..", "#..", "#..", ".##"], D: ["##.", "#.#", "#.#", "#.#", "##."],
    E: ["###", "#..", "##.", "#..", "###"], F: ["###", "#..", "##.", "#..", "#.."], G: [".##", "#..", "#.#", "#.#", ".##"], H: ["#.#", "#.#", "###", "#.#", "#.#"],
    I: ["###", ".#.", ".#.", ".#.", "###"], J: ["..#", "..#", "..#", "#.#", ".#."], K: ["#.#", "#.#", "##.", "#.#", "#.#"], L: ["#..", "#..", "#..", "#..", "###"],
    M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"], N: ["#..#", "##.#", "#.##", "#..#", "#..#"], O: [".#.", "#.#", "#.#", "#.#", ".#."], P: ["##.", "#.#", "##.", "#..", "#.."],
    Q: [".#.", "#.#", "#.#", "##.", ".##"], R: ["##.", "#.#", "##.", "#.#", "#.#"], S: [".##", "#..", ".#.", "..#", "##."], T: ["###", ".#.", ".#.", ".#.", ".#."],
    U: ["#.#", "#.#", "#.#", "#.#", "###"], V: ["#.#", "#.#", "#.#", "#.#", ".#."], W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"], X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
    Y: ["#.#", "#.#", ".#.", ".#.", ".#."], Z: ["###", "..#", ".#.", "#..", "###"],
    0: [".#.", "#.#", "#.#", "#.#", ".#."], 1: [".#.", "##.", ".#.", ".#.", "###"], 2: ["##.", "..#", ".#.", "#..", "###"], 3: ["##.", "..#", ".#.", "..#", "##."],
    4: ["#.#", "#.#", "###", "..#", "..#"], 5: ["###", "#..", "##.", "..#", "##."], 6: [".##", "#..", "###", "#.#", "###"], 7: ["###", "..#", ".#.", ".#.", ".#."],
    8: ["###", "#.#", "###", "#.#", "###"], 9: ["###", "#.#", "###", "..#", "##."],
    " ": ["..", "..", "..", "..", ".."], ".": [".", ".", ".", ".", "#"], ",": [".", ".", ".", "#", "#"], "'": ["#", "#", ".", ".", "."], "!": ["#", "#", "#", ".", "#"],
    ":": [".", "#", ".", "#", "."], "-": ["...", "...", "###", "...", "..."], "&": [".#.", "#.#", ".#.", "#.#", ".##"], "?": ["##.", "..#", ".#.", "...", ".#."],
    "/": ["..#", "..#", ".#.", "#..", "#.."], "¢": [".#.", "###", "#..", "###", ".#."], "$": [".##", "##.", ".#.", ".##", "##."], "·": [".", ".", "#", ".", "."],
  };
  const textWidth = (s) => [...s.toUpperCase()].reduce((w, ch) => w + (FONT[ch] || FONT[" "])[0].length + 1, -1);
  function pixText(c, s, x, y, color) {
    c.fillStyle = color;
    let cx = Math.round(x);
    for (const ch of s.toUpperCase()) {
      const g = FONT[ch] || FONT[" "];
      for (let r = 0; r < 5; r++) for (let k = 0; k < g[r].length; k++) if (g[r][k] === "#") c.fillRect(cx + k, Math.round(y) + r, 1, 1);
      cx += g[0].length + 1;
    }
  }
  MH.pixText = pixText; MH.textWidth = textWidth;

  // ------------------------------------------------------------------ the renderer
  MH.Renderer = function Renderer(T, S) {
    const N = T.N, day = T.day, I = T.I;
    const BW = N * TW * 2 + 40, BH = TOP + N * TH * 2 + 60;
    const OX = N * TW + 20, OY = TOP;
    const P = (x, y, z = 0) => [OX + (x - y) * TW, OY + (x + y) * TH - z];
    const buf = document.createElement("canvas"); buf.width = BW; buf.height = BH;
    const mainCtx = buf.getContext("2d");
    let ctx = mainCtx;
    const ground = document.createElement("canvas"); ground.width = BW; ground.height = BH;
    const dark = document.createElement("canvas"); dark.width = BW; dark.height = BH;
    const layer = document.createElement("canvas"); layer.width = BW; layer.height = BH;
    const R = { BW, BH, P, buf, OX, OY, TOP };
    const W = day.weather || {};
    const SNOW = clamp(W.snow ?? 0, 0, 1);       // snow lying on the ground, 0..1
    const ICE = W.ice !== undefined ? W.ice : (W.high ?? 40) < 36 || SNOW > 0.2;
    const lights = [];
    R.lights = lights;
    const now = () => performance.now() / 1000;

    function poly(c, pts, fill, stroke) {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
    }
    function box(x, y, z, w, d, h, color, o = {}) {
      const top = z + h;
      if (o.back) {
        poly(ctx, [P(x, y, z), P(x, y + d, z), P(x, y + d, top), P(x, y, top)], shade(color, 0.6), OUT);
        poly(ctx, [P(x, y, z), P(x + w, y, z), P(x + w, y, top), P(x, y, top)], shade(color, 0.8), OUT);
      }
      poly(ctx, [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, top), P(x, y + d, top)], o.left || color, o.noOut ? null : OUT);
      poly(ctx, [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, top), P(x + w, y, top)], o.right || shade(color, 0.74), o.noOut ? null : OUT);
      if (!o.noTop) poly(ctx, [P(x, y, top), P(x + w, y, top), P(x + w, y + d, top), P(x, y + d, top)], o.top || shade(color, 1.14), o.noOut ? null : OUT);
    }
    // a quad on a visible face: face "y" is the +y face (u runs along x), face "x" is the +x face (u runs along y)
    function faceQuad(b, face, u, z, w, h, fill, stroke) {
      if (face === "y") poly(ctx, [P(b.x + u, b.y + b.d, z), P(b.x + u + w, b.y + b.d, z), P(b.x + u + w, b.y + b.d, z + h), P(b.x + u, b.y + b.d, z + h)], fill, stroke);
      else poly(ctx, [P(b.x + b.w, b.y + u, z), P(b.x + b.w, b.y + u + w, z), P(b.x + b.w, b.y + u + w, z + h), P(b.x + b.w, b.y + u, z + h)], fill, stroke);
    }
    const faceCenter = (b, face, u, z) => (face === "y" ? P(b.x + u, b.y + b.d, z) : P(b.x + b.w, b.y + u, z));

    // ---------------------------------------------------------------- time of day (December in Ohio)
    const LIGHT = [[0, 0.72, "#0a1024"], [400, 0.72, "#0a1024"], [440, 0.42, "#2a2850"], [475, 0.12, "#e8a070"], [500, 0, "#ffffff"], [985, 0, "#ffffff"], [1010, 0.12, "#e07a50"], [1040, 0.4, "#3a2a5a"], [1080, 0.72, "#0a1024"], [1440, 0.72, "#0a1024"]];
    const SKY = [[0, "#070b1c", "#141a34"], [400, "#070b1c", "#141a34"], [440, "#2a2c5a", "#c07a6a"], [480, "#7aa0c8", "#f0c8a0"], [540, "#8ab4d8", "#dfe8ee"], [960, "#8ab4d8", "#dfe8ee"], [1000, "#6a7ab0", "#f0a878"], [1040, "#2a2c5a", "#a05a6a"], [1080, "#070b1c", "#141a34"], [1440, "#070b1c", "#141a34"]];
    function sample(keys, m) {
      for (let i = 1; i < keys.length; i++) if (m <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i], t = (m - a[0]) / (b[0] - a[0] || 1);
        return a.slice(1).map((v, k) => (typeof v === "number" ? lerp(v, b[k + 1], t) : mix(v, b[k + 1], t).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, r, g, bb) => "#" + [r, g, bb].map((n) => Number(n).toString(16).padStart(2, "0")).join(""))));
      }
      return keys[keys.length - 1].slice(1);
    }
    R.sample = sample; R.LIGHT = LIGHT; R.SKY = SKY;
    const darkness = (m) => sample(LIGHT, m)[0];
    const isNight = (m) => darkness(m) > 0.25;
    R.isNight = isNight;
    const overcast = W.sky === "overcast" ? 1 : W.sky === "cloudy" ? 0.55 : 0;
    R.overcast = overcast;
    const snowing = (m) => (W.snowfall || []).some(([a, b, k]) => { const A = MH.util.hm(a), B = MH.util.hm(b); return A <= B ? m >= A && m < B : m >= A || m < B; });
    const snowRate = (m) => { const f = (W.snowfall || []).find(([a, b]) => { const A = MH.util.hm(a), B = MH.util.hm(b); return A <= B ? m >= A && m < B : m >= A || m < B; }); return f ? f[2] ?? 0.5 : 0; };
    R.snowing = snowing; R.snowRate = snowRate;

    // ---------------------------------------------------------------- ground
    const GROUND = {
      grass: ["#7a8a58", "#6e7e50"], walk: ["#c8c2b4", "#bcb6a8"], path: ["#b8a888", "#ac9c7c"], drive: ["#7a7672", "#706c68"],
      lot: ["#5e5c5a", "#565452"], road: ["#4a4a4c", "#444446"], sand: ["#d8c8a0", "#ccbc94"], water: ["#4a6a8a", "#42627e"],
    };
    function drawGround() {
      const c = ground.getContext("2d");
      c.clearRect(0, 0, BW, BH);
      // the earth under the town
      const D = 22;
      poly(c, [P(0, N), P(N, N), P(N, N, -D), P(0, N, -D)], "#5a4634");
      poly(c, [P(N, 0), P(N, N), P(N, N, -D), P(N, 0, -D)], "#3e3024");
      for (let k = 0; k < 40; k++) {
        const t = hash(k, 3), [a, b] = [P(t * N, N), P(N, t * N)];
        c.fillStyle = "rgba(0,0,0,0.18)"; c.fillRect(Math.round(a[0]), Math.round(a[1] + 6 + hash(k, 4) * 12), 2, 1); c.fillRect(Math.round(b[0]), Math.round(b[1] + 6 + hash(k, 5) * 12), 2, 1);
      }
      poly(c, [[P(0, N)[0], P(0, N)[1]], [P(N, N)[0], P(N, N)[1]], [P(N, N)[0], P(N, N)[1] + 3], [P(0, N)[0], P(0, N)[1] + 3]], SNOW > 0.2 ? "#e8eef2" : "#6e7e50");
      poly(c, [[P(N, 0)[0], P(N, 0)[1]], [P(N, N)[0], P(N, N)[1]], [P(N, N)[0], P(N, N)[1] + 3], [P(N, 0)[0], P(N, 0)[1] + 3]], SNOW > 0.2 ? "#c8d2dc" : "#5a6a44");
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = I(x, y), type = T.tiles[k], r = hash(x, y);
        const pal = GROUND[type] || GROUND.grass;
        let fill = mix(pal[0], pal[1], r);
        // snow: lawns go white, sidewalks get shoveled paths, roads get slush at the edges
        const snowy = type === "grass" || type === "sand" ? SNOW : type === "lot" || type === "drive" ? SNOW * 0.5 : type === "walk" || type === "path" ? SNOW * 0.25 : type === "road" ? SNOW * 0.12 : 0;
        if (snowy > 0) fill = mix(fill.replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, a, b, cc) => "#" + [a, b, cc].map((n) => Number(n).toString(16).padStart(2, "0")).join("")), r > 0.5 ? "#eef2f6" : "#e2e8ee", Math.min(0.95, snowy));
        if (type === "water" && ICE) fill = mix("#a8c4d8", "#b8d0e0", r);
        poly(c, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], fill);
        const [cx, cy] = P(x + 0.5, y + 0.5);
        if (type === "grass" && SNOW < 0.7) {
          for (let q = 0; q < 4; q++) { c.fillStyle = q % 2 ? "rgba(40,50,20,0.35)" : "rgba(200,190,120,0.25)"; c.fillRect(Math.round(cx + (hash(x * 7 + q, y) - 0.5) * 20), Math.round(cy + (hash(y * 3 + q, x) - 0.5) * 8), 1, 1); }
        }
        if (type === "grass" && SNOW >= 0.3) { c.fillStyle = "rgba(160,180,200,0.35)"; if (r > 0.7) c.fillRect(Math.round(cx + (r - 0.5) * 14), Math.round(cy), 2, 1); }
        if (type === "walk") {
          c.strokeStyle = "rgba(0,0,0,0.12)";
          const a = P(x, y), b = P(x + 1, y), d = P(x, y + 1);
          c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.moveTo(a[0], a[1]); c.lineTo(d[0], d[1]); c.stroke();
        }
        if (type === "road" || type === "lot" || type === "drive") {
          for (let q = 0; q < 3; q++) { c.fillStyle = "rgba(255,255,255,0.05)"; c.fillRect(Math.round(cx + (hash(x * 5 + q, y * 3) - 0.5) * 22), Math.round(cy + (hash(y * 9 + q, x) - 0.5) * 9), 1, 1); }
        }
        if (type === "water" && ICE) { c.fillStyle = "rgba(255,255,255,0.5)"; if (r > 0.5) c.fillRect(Math.round(cx - 4 + r * 6), Math.round(cy), 4, 1); }
      }
      // road markings: a dashed yellow centre line, white stop bars, parking stripes
      for (const [id, r] of Object.entries(T.roads)) {
        for (let a = 0; a < N; a += 1) {
          const [x, y] = r.axis === "x" ? [a, r.c] : [r.c, a];
          if (r.axis === "y" && a < (r.from ?? 0) + 1) continue;
          if (T.tiles[I(Math.min(N - 1, Math.floor(x)), Math.min(N - 1, Math.floor(y)))] !== "road") continue;
          // skip inside crossings
          const crossing = Object.values(T.roads).some((o) => o !== r && o.axis !== r.axis && Math.abs((r.axis === "x" ? a + 0.5 : a + 0.5) - o.c) < 1.2 && (o.axis === "x" || a >= (o.from ?? -99)));
          if (crossing) continue;
          const p0 = r.axis === "x" ? P(a + 0.15, r.c) : P(r.c, a + 0.15), p1 = r.axis === "x" ? P(a + 0.6, r.c) : P(r.c, a + 0.6);
          c.strokeStyle = SNOW > 0.6 ? "rgba(220,190,80,0.5)" : "#d8b440"; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
          void id;
        }
      }
      for (const l of Object.values(T.lots)) for (const [x, y] of l.tiles) {
        const r = T.roads[l.road];
        const [a, b] = r.axis === "x" ? [P(x, y), P(x, y + 1)] : [P(x, y), P(x + 1, y)];
        c.strokeStyle = "rgba(240,240,230,0.55)"; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      }
      // shoveled snow banks along sidewalks
      if (SNOW > 0.3) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (T.tiles[I(x, y)] !== "walk" || hash(x * 3, y * 7) > 0.35) continue;
        const [cx, cy] = P(x + 0.5, y + 0.5);
        c.fillStyle = "#f4f7fa"; c.fillRect(Math.round(cx - 3), Math.round(cy - 1), 6, 2); c.fillStyle = "rgba(150,170,190,0.5)"; c.fillRect(Math.round(cx - 3), Math.round(cy + 1), 6, 1);
      }
    }
    R.drawGround = drawGround;

    // ---------------------------------------------------------------- buildings, full
    const FLOORS = {
      carpet: ["#a8907a", "#9c846e"], carpet2: ["#8aa0b8", "#7e94ac"], rug: ["#b89a6a", "#ac8e5e"], wood: ["#a87a4e", "#9a6e44"], lino: ["#e8e0c8", "#d84a3a"],
      checker: ["#f0ece4", "#2a2a2e"], tile: ["#d8e4e8", "#c4d4da"], concrete: ["#9a9a94", "#8e8e88"], carpetR: ["#8a2a32", "#7e242c"],
    };
    function windowColor(b, m, fcol) {
      const night = isNight(m), d = darkness(m);
      const lit = b.awake > 0 || (b.kind !== "house" && b.occ > 0);
      if (b.tv > 0 && night) return Math.floor(now() * 6 + b.idx) % 3 ? "#8ab0e8" : "#a8c8f0";
      if (lit && d > 0.12) return fcol || "#ffd67a";
      return night ? "#1a2238" : "#6a8aa8";
    }
    function pushWindowLight(b, face, u, z, col) {
      const [lx, ly] = faceCenter(b, face, u, z);
      lights.push({ x: lx, y: ly, r: 16, c: col || "255,210,130", a: 0.75 });
    }
    function roofTop(b) { return b.h + (b.roof.h || 0); }
    function drawBuilding(b, m) {
      const { x, y, w, d, h } = b, night = isNight(m), wc = b.wall;
      const snowRoof = SNOW > 0.15;
      // foundation and walls
      box(x - 0.04, y - 0.04, 0, w + 0.08, d + 0.08, 2, "#7a7268");
      const brick = b.kind === "civic" || b.kind === "school" || b.wall === "#b86a4e";
      box(x, y, 2, w, d, h - 2, wc, { noTop: b.roof.type !== "flat" });
      if (brick) {
        ctx.strokeStyle = "rgba(60,20,10,0.16)";
        for (let z = 5; z < h; z += 3) {
          let [a, c] = [P(x, y + d, z), P(x + w, y + d, z)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...c); ctx.stroke();
          [a, c] = [P(x + w, y, z), P(x + w, y + d, z)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...c); ctx.stroke();
        }
      } else if (b.kind === "house" || b.kind === "church") {
        ctx.strokeStyle = "rgba(0,0,0,0.07)";
        for (let z = 5; z < h; z += 2) {
          let [a, c] = [P(x, y + d, z), P(x + w, y + d, z)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...c); ctx.stroke();
          [a, c] = [P(x + w, y, z), P(x + w, y + d, z)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...c); ctx.stroke();
        }
      }
      // doors and windows on the two faces we can see
      const doorFace = b.doorSide === "y+" ? "y" : b.doorSide === "x+" ? "x" : null;
      const doorU = doorFace === "y" ? b.doorIn[0] - x + 0.5 : doorFace === "x" ? b.doorIn[1] - y + 0.5 : -9;
      for (const face of ["y", "x"]) {
        const len = face === "y" ? w : d;
        const shop = b.kind === "shop" || b.kind === "theater";
        if (shop && face === doorFace) {
          // a big shop window either side of the door
          const col = windowColor(b, m, "#ffe0a0");
          for (const [u0, u1] of [[0.25, doorU - 0.45], [doorU + 0.45, len - 0.25]]) if (u1 - u0 > 0.3) {
            faceQuad(b, face, u0, 3, u1 - u0, 9, col, OUT);
            faceQuad(b, face, u0, 3, u1 - u0, 1, shade(b.trim, 0.9));
            // goods in the window by day
            if (!night) for (let k = 0; k < (u1 - u0) * 3; k++) { const uu = u0 + 0.15 + k / 3; const [px, py] = faceCenter(b, face, uu, 4); ctx.fillStyle = ["#c04a3a", "#3a6a9a", "#e8c040", "#4a8a4a"][k % 4]; ctx.fillRect(Math.round(px), Math.round(py - 2), 2, 2); }
            if (night && col !== "#1a2238") pushWindowLight(b, face, (u0 + u1) / 2, 7, "255,220,150");
          }
        } else {
          const step = b.kind === "school" ? 1.2 : b.kind === "church" ? 2 : b.kind === "house" ? 1.6 : 1.5;
          for (let u = 0.6; u < len - 0.5; u += step) {
            if (face === doorFace && Math.abs(u + 0.35 - doorU) < 0.8) continue;
            const ww = b.kind === "house" && face === doorFace && u < 2 ? 1.1 : 0.7;
            const wz = b.kind === "church" ? 6 : 5, wh = b.kind === "church" ? 12 : b.kind === "school" ? 8 : 6;
            const col = windowColor(b, m);
            if (b.kind === "church") {
              faceQuad(b, face, u, wz, ww, wh, night && b.occ ? "#e8c070" : "#5a4a8a", OUT);
              const [px, py] = faceCenter(b, face, u + ww / 2, wz + wh); ctx.fillStyle = night && b.occ ? "#e8c070" : "#5a4a8a"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 2);
              if (!night || !b.occ) { const [qx, qy] = faceCenter(b, face, u + ww / 2, wz + 4); ctx.fillStyle = "#c04a3a"; ctx.fillRect(Math.round(qx) - 1, Math.round(qy) - 3, 2, 2); ctx.fillStyle = "#e8c040"; ctx.fillRect(Math.round(qx) - 1, Math.round(qy) - 6, 2, 2); }
              continue;
            }
            faceQuad(b, face, u, wz, ww, wh, col, OUT);
            faceQuad(b, face, u, wz + wh / 2 - 0.5, ww, 1, shade(b.trim || "#ffffff", 0.95));
            if (b.kind === "house") { faceQuad(b, face, u - 0.18, wz, 0.15, wh, shade(b.trim === "#ffffff" ? "#4a5a6a" : b.trim, 0.9)); faceQuad(b, face, u + ww + 0.03, wz, 0.15, wh, shade(b.trim === "#ffffff" ? "#4a5a6a" : b.trim, 0.9)); }
            if (b.candles && b.showXmas && night) { const [px, py] = faceCenter(b, face, u + ww / 2, wz + 1); ctx.fillStyle = "#fff0a0"; ctx.fillRect(Math.round(px), Math.round(py) - 3, 1, 2); ctx.fillStyle = "#f0f0f0"; ctx.fillRect(Math.round(px), Math.round(py) - 1, 1, 2); }
            if (b.menorah && b.menorah <= day.date && night && face === "x" && u < 1) { const [px, py] = faceCenter(b, face, u + ww / 2, wz + 1); ctx.fillStyle = "#e8c860"; ctx.fillRect(Math.round(px) - 3, Math.round(py) - 1, 7, 1); ctx.fillStyle = "#fff4b0"; for (let q = 0; q < 7; q += 2) ctx.fillRect(Math.round(px) - 3 + q, Math.round(py) - 3, 1, 1); }
            if (col !== "#1a2238" && col !== "#6a8aa8" && night) pushWindowLight(b, face, u + ww / 2, wz + wh / 2, b.tv > 0 ? "150,180,255" : "255,210,130");
          }
        }
        if (face === doorFace) {
          const dz = 2, dh = b.kind === "church" ? 13 : b.kind === "house" ? 9 : 10, dw = b.kind === "church" ? 1.1 : 0.62;
          faceQuad(b, face, doorU - dw / 2, dz, dw, dh, b.kind === "house" ? shade(b.trim === "#ffffff" ? "#8a3a2a" : b.trim, 0.8) : "#4a3a30", OUT);
          if (shop) faceQuad(b, face, doorU - dw / 2 + 0.08, dz + 3, dw - 0.16, dh - 5, windowColor(b, m, "#ffe0a0"));
          else { const [kx, ky] = faceCenter(b, face, doorU + 0.15, dz + 4); ctx.fillStyle = "#e8c860"; ctx.fillRect(Math.round(kx), Math.round(ky), 1, 1); }
          if (b.wreath && b.showXmas) { const [px, py] = faceCenter(b, face, doorU, dz + 7); ctx.fillStyle = "#2a6a3a"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4); ctx.fillStyle = "#c0392b"; ctx.fillRect(Math.round(px) - 1, Math.round(py) + 1, 2, 1); }
          if (b.kind === "house") faceQuad(b, face, doorU - 0.6, 0, 1.2, 2, "#bcb4a8", OUT); // stoop
          if (b.paper) { const [px, py] = faceCenter(b, face, doorU + 0.5, 1); ctx.fillStyle = "#e8e0d0"; ctx.fillRect(Math.round(px) - 1, Math.round(py) + 1, 3, 1); }
          if (b.milk) { const [px, py] = faceCenter(b, face, doorU - 0.5, 1); ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 2, 1, 3); ctx.fillRect(Math.round(px) + 1, Math.round(py) - 2, 1, 3); }
        }
      }
      if (b.awning && doorFace) {
        const len = doorFace === "y" ? w : d, z = h - 9;
        for (let u = 0; u < len; u += 0.5) {
          const col = Math.round(u * 2) % 2 ? "#f0ece4" : b.awning;
          const [a, c2] = doorFace === "y" ? [P(x + u, y + d, z), P(x + u + 0.5, y + d, z)] : [P(x + w, y + u, z), P(x + w, y + u + 0.5, z)];
          const [a2, c3] = doorFace === "y" ? [P(x + u, y + d + 0.55, z - 4), P(x + u + 0.5, y + d + 0.55, z - 4)] : [P(x + w + 0.55, y + u, z - 4), P(x + w + 0.55, y + u + 0.5, z - 4)];
          poly(ctx, [a, c2, c3, a2], col, "rgba(0,0,0,0.25)");
        }
      }
      if (b.chrome) { faceQuad(b, "y", 0, 13, w, 1.5, "#d8dce0"); faceQuad(b, "x", 0, 13, d, 1.5, "#b8bcc0"); faceQuad(b, "y", 0, 15, w, 1, b.trim); faceQuad(b, "x", 0, 15, d, 1, shade(b.trim, 0.75)); }
      if (b.bays) { for (const u of [0.5, 2.6]) { faceQuad(b, "x", u, 2, 1.7, 11, "#d8d4cc", OUT); for (let z = 4; z < 13; z += 2) faceQuad(b, "x", u, z, 1.7, 0.5, "rgba(0,0,0,0.12)"); } faceQuad(b, "y", 0, h - 5, w, 3, b.trim); faceQuad(b, "x", 0, h - 5, d, 3, shade(b.trim, 0.75)); }
      if (b.pole) { const [px, py] = faceCenter(b, "y", w - 0.25, 6); for (let k = 0; k < 9; k++) { ctx.fillStyle = (k + Math.floor(now() * 4)) % 3 === 0 ? "#c0392b" : (k + Math.floor(now() * 4)) % 3 === 1 ? "#f0f0f0" : "#2a4a8a"; ctx.fillRect(Math.round(px), Math.round(py) - k, 2, 1); } ctx.fillStyle = "#d8dce0"; ctx.fillRect(Math.round(px), Math.round(py) - 10, 2, 1); }
      // roof
      drawRoof(b, snowRoof);
      // marquee, signs, extras
      if (b.sign) drawSign(b, m);
      if (b.marquee) drawMarquee(b, m);
      if (b.cupola) drawCupola(b);
      if (b.steeple) drawSteeple(b, m);
      if (b.eagle) { const [px, py] = P(x + w / 2, y + d, h + 6); ctx.fillStyle = "#3a5a8a"; }
      if (b.bell) { const [px, py] = P(x + w / 2, y + d / 2, h + 3); ctx.fillStyle = "#8a5a3a"; ctx.fillRect(Math.round(px) - 3, Math.round(py) - 8, 6, 8); ctx.fillStyle = "#c8a040"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 6, 3, 3); }
      for (const c of b.chimneys) box(c.x - 0.25, c.y - 0.25, b.h, 0.5, 0.5, c.z - b.h, "#8a4a3a", snowRoof ? { top: "#f0f4f8" } : {});
      if (b.showXmas) xmasLights(b, m);
      if (b.star && b.showXmas) { const [px, py] = P(x + w / 2, y + d / 2, roofTop(b) + 3); ctx.fillStyle = night ? "#fff8c0" : "#e8c860"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 4, 3, 7); ctx.fillRect(Math.round(px) - 3, Math.round(py) - 2, 7, 3); if (night) lights.push({ x: px, y: py, r: 14, c: "255,240,180", a: 0.9 }); }
    }
    function drawRoof(b, snow) {
      const { x, y, w, d, h } = b, r = b.roof, o = 0.22, rh = r.h || 0;
      const col = snow ? mixHex(r.color, "#eef2f6", Math.min(0.82, 0.35 + SNOW * 0.8)) : r.color, top = null;
      const sl = (c, f) => shade(c, f);
      if (r.type === "flat") {
        poly(ctx, [P(x, y, h), P(x + w, y, h), P(x + w, y + d, h), P(x, y + d, h)], shade(col, 1.1), OUT);
        if (!snow) { ctx.fillStyle = "rgba(0,0,0,0.08)"; for (let k = 0; k < w * d / 3; k++) { const [px, py] = P(x + hash(k, b.idx) * w, y + hash(b.idx, k) * d, h); ctx.fillRect(Math.round(px), Math.round(py), 2, 1); } }
        if (b.kind !== "house") { const [vx, vy] = P(x + w * 0.3, y + d * 0.35, h); ctx.fillStyle = "#9aa0a6"; ctx.fillRect(Math.round(vx) - 3, Math.round(vy) - 5, 6, 5); ctx.fillStyle = "#7a8086"; ctx.fillRect(Math.round(vx) + 1, Math.round(vy) - 5, 2, 5); }
        // parapet
        box(x, y + d - 0.15, h, w, 0.15, rh, b.trim || r.color, { top: snow ? "#f4f7fa" : null });
        box(x + w - 0.15, y, h, 0.15, d, rh, b.trim || r.color, { top: snow ? "#f4f7fa" : null });
        return;
      }
      if (r.type === "gable" && r.dir === "x") {
        const ry = y + d / 2;
        poly(ctx, [P(x - o, y - o, h), P(x + w + o, y - o, h), P(x + w + o, ry, h + rh), P(x - o, ry, h + rh)], sl(col, 0.8), OUT);
        poly(ctx, [P(x + w, y, h), P(x + w, y + d, h), P(x + w, ry, h + rh)], shade(b.wall, 0.74), OUT);
        poly(ctx, [P(x - o, y + d + o, h), P(x + w + o, y + d + o, h), P(x + w + o, ry, h + rh), P(x - o, ry, h + rh)], top || shade(col, 1), OUT);
        if (snow) { ctx.strokeStyle = "rgba(120,140,160,0.35)"; const a = P(x - o, y + d + o, h), c = P(x + w + o, y + d + o, h); ctx.beginPath(); ctx.moveTo(a[0], a[1] + 1); ctx.lineTo(c[0], c[1] + 1); ctx.stroke(); }
        b.eaves = [[P(x - o, y + d + o, h), P(x + w + o, y + d + o, h)], [P(x + w + o, y + d + o, h), P(x + w + o, ry, h + rh)]];
      } else if (r.type === "gable") {
        const rx = x + w / 2;
        poly(ctx, [P(x - o, y - o, h), P(x - o, y + d + o, h), P(rx, y + d + o, h + rh), P(rx, y - o, h + rh)], sl(col, 0.8), OUT);
        poly(ctx, [P(x, y + d, h), P(x + w, y + d, h), P(rx, y + d, h + rh)], b.wall, OUT);
        poly(ctx, [P(x + w + o, y - o, h), P(x + w + o, y + d + o, h), P(rx, y + d + o, h + rh), P(rx, y - o, h + rh)], top || shade(col, 0.78), OUT);
        b.eaves = [[P(x + w + o, y - o, h), P(x + w + o, y + d + o, h)], [P(x - o, y + d + o, h), P(rx, y + d + o, h + rh)]];
      } else if (r.type === "hip") {
        const inset = Math.min(w, d) / 2, alongX = w >= d;
        const r0 = alongX ? [x + inset, y + d / 2] : [x + w / 2, y + inset], r1 = alongX ? [x + w - inset, y + d / 2] : [x + w / 2, y + d - inset];
        const A = P(x - o, y - o, h), B = P(x + w + o, y - o, h), C = P(x + w + o, y + d + o, h), D = P(x - o, y + d + o, h);
        const R0 = P(r0[0], r0[1], h + rh), R1 = P(r1[0], r1[1], h + rh);
        poly(ctx, alongX ? [A, B, R1, R0] : [A, B, R0], sl(col, 0.8), OUT);
        poly(ctx, alongX ? [A, D, R0] : [A, D, R1, R0], sl(col, 0.7), OUT);
        poly(ctx, alongX ? [B, C, R1] : [B, C, R1, R0], top || shade(col, 0.78), OUT);
        poly(ctx, alongX ? [D, C, R1, R0] : [D, C, R1], top || shade(col, 1), OUT);
        b.eaves = [[D, C], [C, B]];
      }
    }
    function xmasLights(b, m) {
      if (!b.eaves) return;
      const night = isNight(m), on = night && (m > 960 || m < 60 * 1);
      const cols = ["#ff4a3a", "#4aff6a", "#4a8aff", "#ffd84a", "#ff8af0"];
      let k = 0;
      for (const [a, c] of b.eaves) {
        const n = Math.max(2, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 4));
        for (let i = 0; i <= n; i++) {
          const px = Math.round(lerp(a[0], c[0], i / n)), py = Math.round(lerp(a[1], c[1], i / n)) + 1;
          const col = cols[(k++ + b.idx) % cols.length];
          const blink = on && (Math.floor(now() * 1.5 + k * 0.7) % 5 !== 0);
          ctx.fillStyle = blink ? col : shade(col, 0.45); ctx.fillRect(px, py, 1, 1);
          if (blink && k % 3 === 0) lights.push({ x: px, y: py, r: 7, c: rgb(col).join(","), a: 0.6 });
        }
      }
    }
    function drawSign(b, m) {
      const s = b.sign, night = isNight(m);
      const tw = textWidth(s.text), pad = 3;
      const face = b.doorSide === "y+" ? "y" : "x";
      const len = face === "y" ? b.w : b.d;
      const [cx, cy] = faceCenter(b, face, len / 2, b.h + (b.roof.h || 0) + 1);
      const x0 = Math.round(cx - tw / 2 - pad), y0 = Math.round(cy - 9);
      ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(x0 + 1, y0 + 1, tw + pad * 2, 9);
      ctx.fillStyle = s.bg; ctx.fillRect(x0, y0, tw + pad * 2, 9);
      ctx.fillStyle = shade(s.bg, 0.7); ctx.fillRect(x0, y0 + 8, tw + pad * 2, 1);
      const glow = s.neon && night && (b.occ > 0 || m < 1320);
      pixText(ctx, s.text, x0 + pad, y0 + 2, glow ? "#ffffff" : s.fg);
      if (glow) lights.push({ x: cx, y: y0 + 4, r: 24, c: rgb(s.neon).join(","), a: 0.9 });
      else if (night && b.occ > 0) lights.push({ x: cx, y: y0 + 4, r: 12, c: "255,230,180", a: 0.5 });
    }
    function drawMarquee(b, m) {
      const night = isNight(m), title = ((day.movie && day.movie.title) || "NOW SHOWING").toUpperCase();
      const face = "y", u = b.doorIn[0] - b.x + 0.5;
      const [cx, cy] = faceCenter(b, face, u, 15);
      const tw = Math.max(textWidth(title), textWidth("NOW SHOWING")) + 8;
      const x0 = Math.round(cx - tw / 2), y0 = Math.round(cy - 16);
      ctx.fillStyle = "#2a1a1e"; ctx.fillRect(x0 - 1, y0 - 1, tw + 2, 19);
      ctx.fillStyle = "#f0e8d0"; ctx.fillRect(x0, y0 + 2, tw, 14);
      pixText(ctx, "NOW SHOWING", Math.round(cx - textWidth("NOW SHOWING") / 2), y0 + 3, "#8a2a3a");
      pixText(ctx, title, Math.round(cx - textWidth(title) / 2), y0 + 10, "#1a1a1a");
      const on = night || true;
      for (let i = 0; i < tw; i += 3) {
        const blink = (Math.floor(now() * 4) + i / 3) % 2 === 0;
        ctx.fillStyle = on && blink ? "#fff4b0" : "#a88a40"; ctx.fillRect(x0 + i, y0, 1, 1); ctx.fillRect(x0 + i, y0 + 17, 1, 1);
      }
      if (night) lights.push({ x: cx, y: y0 + 8, r: 40, c: "255,230,160", a: 1 });
      // the tall blade sign
      const [bx, by] = P(b.x + b.w, b.y + b.d - 0.3, b.h + 14);
      const bl = b.blade || "STRAND";
      ctx.fillStyle = "#2a1a1e"; ctx.fillRect(Math.round(bx) - 4, Math.round(by) - 2, 9, bl.length * 6 + 4);
      ctx.fillStyle = "#8a2a3a"; ctx.fillRect(Math.round(bx) - 3, Math.round(by) - 1, 7, bl.length * 6 + 2);
      [...bl].forEach((ch, i) => pixText(ctx, ch, Math.round(bx) - 1, Math.round(by) + 1 + i * 6, night ? "#fff4b0" : "#f0d070"));
      if (night) lights.push({ x: bx, y: by + bl.length * 3, r: 30, c: "255,120,120", a: 0.8 });
    }
    function drawCupola(b) {
      const cx = b.x + b.w / 2 - 0.6, cy = b.y + b.d / 2 - 0.6;
      box(cx, cy, b.h + 3, 1.2, 1.2, 8, "#efe6d2");
      const [px, py] = P(cx + 0.6, cy + 1.2, b.h + 7); ctx.fillStyle = "#f8f4e8"; ctx.fillRect(Math.round(px) - 3, Math.round(py) - 3, 6, 6); ctx.fillStyle = "#2a2a2a"; ctx.fillRect(Math.round(px), Math.round(py) - 2, 1, 3); ctx.fillRect(Math.round(px), Math.round(py), 2, 1);
      const t = P(cx + 0.6, cy + 0.6, b.h + 20);
      poly(ctx, [P(cx - 0.1, cy + 1.3, b.h + 11), P(cx + 1.3, cy + 1.3, b.h + 11), t], "#4a6a6a", OUT);
      poly(ctx, [P(cx + 1.3, cy - 0.1, b.h + 11), P(cx + 1.3, cy + 1.3, b.h + 11), t], "#3a5a5a", OUT);
    }
    function drawSteeple(b, m) {
      const sx = b.x + b.w / 2 - 0.9, sy = b.y + b.d - 2.2;
      box(sx, sy, b.h, 1.8, 1.8, 22, b.wall);
      faceQuad({ x: sx, y: sy, w: 1.8, d: 1.8 }, "y", 0.55, b.h + 10, 0.7, 7, "#3a3a4a", OUT);
      faceQuad({ x: sx, y: sy, w: 1.8, d: 1.8 }, "x", 0.55, b.h + 10, 0.7, 7, "#2a2a3a", OUT);
      const top = P(sx + 0.9, sy + 0.9, b.h + 52);
      poly(ctx, [P(sx, sy + 1.8, b.h + 22), P(sx + 1.8, sy + 1.8, b.h + 22), top], "#5a5e68", OUT);
      poly(ctx, [P(sx + 1.8, sy, b.h + 22), P(sx + 1.8, sy + 1.8, b.h + 22), top], "#44474f", OUT);
      ctx.fillStyle = "#e8c860"; ctx.fillRect(Math.round(top[0]), Math.round(top[1]) - 7, 1, 7); ctx.fillRect(Math.round(top[0]) - 2, Math.round(top[1]) - 5, 5, 1);
    }
    R.roofTop = roofTop;

    // ---------------------------------------------------------------- buildings, cut away
    const STUB = 7;
    function drawFloors(b) {
      const z = 1;
      for (const r of b.rooms) {
        const f = FLOORS[r.floor] || FLOORS.wood;
        for (let y = r.y; y < r.y + r.d; y++) for (let x = r.x; x < r.x + r.w; x++) {
          let col = f[0];
          if (r.floor === "checker" || r.floor === "lino") col = (x + y) % 2 ? f[1] : f[0];
          else col = hash(x, y) > 0.5 ? f[0] : f[1];
          if (r.floor === "lino" && (x + y) % 2) col = "#c8b8a0";
          poly(ctx, [P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z)], col);
          if (r.floor === "wood") { ctx.strokeStyle = "rgba(60,30,10,0.25)"; const a = P(x, y + 0.5, z), c = P(x + 1, y + 0.5, z); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
          if (r.floor === "tile") { ctx.strokeStyle = "rgba(255,255,255,0.4)"; const a = P(x + 0.5, y, z), c = P(x + 0.5, y + 1, z); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
        }
        if (r.floor === "rug" || r.floor === "carpet") { const i = 0.35; poly(ctx, [P(r.x + i, r.y + i, z), P(r.x + r.w - i, r.y + i, z), P(r.x + r.w - i, r.y + r.d - i, z), P(r.x + i, r.y + r.d - i, z)], r.floor === "rug" ? "#8a3a32" : "#7a6a5a"); poly(ctx, [P(r.x + i + 0.15, r.y + i + 0.15, z), P(r.x + r.w - i - 0.15, r.y + i + 0.15, z), P(r.x + r.w - i - 0.15, r.y + r.d - i - 0.15, z), P(r.x + i + 0.15, r.y + r.d - i - 0.15, z)], null, "rgba(240,210,150,0.5)"); }
      }
      // the foundation edge on the two front sides
      poly(ctx, [P(b.x, b.y + b.d, 0), P(b.x + b.w, b.y + b.d, 0), P(b.x + b.w, b.y + b.d, z), P(b.x, b.y + b.d, z)], "#7a7268");
      poly(ctx, [P(b.x + b.w, b.y, 0), P(b.x + b.w, b.y + b.d, 0), P(b.x + b.w, b.y + b.d, z), P(b.x + b.w, b.y, z)], "#6a6258");
    }
    // wall runs for a cut building, merged so each straight stretch is one item
    function wallRuns(b) {
      if (b._runs) return b._runs;
      const runs = [], BIT = { "x-": 1, "x+": 2, "y-": 4, "y+": 8 };
      const ext = (x, y) => x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.d;
      // edges along x at line y = j (between rows j-1 and j)
      for (let j = b.y; j <= b.y + b.d; j++) {
        let start = null, exterior = null;
        for (let i = b.x; i <= b.x + b.w; i++) {
          let wall = false, isExt = false;
          if (i < b.x + b.w) {
            const inA = !ext(i, j - 1), inB = !ext(i, j);
            if (inB) wall = !!(T.wall[I(i, j)] & BIT["y-"]); else if (inA) wall = !!(T.wall[I(i, j - 1)] & BIT["y+"]);
            isExt = !(inA && inB);
          }
          if (wall && start !== null && isExt !== exterior) { runs.push({ axis: "x", at: j, a: start, b: i, ext: exterior }); start = null; }
          if (wall && start === null) { start = i; exterior = isExt; }
          if (!wall && start !== null) { runs.push({ axis: "x", at: j, a: start, b: i, ext: exterior }); start = null; }
        }
      }
      for (let i = b.x; i <= b.x + b.w; i++) {
        let start = null, exterior = null;
        for (let j = b.y; j <= b.y + b.d; j++) {
          let wall = false, isExt = false;
          if (j < b.y + b.d) {
            const inA = !ext(i - 1, j), inB = !ext(i, j);
            if (inB) wall = !!(T.wall[I(i, j)] & BIT["x-"]); else if (inA) wall = !!(T.wall[I(i - 1, j)] & BIT["x+"]);
            isExt = !(inA && inB);
          }
          if (wall && start !== null && isExt !== exterior) { runs.push({ axis: "y", at: i, a: start, b: j, ext: exterior }); start = null; }
          if (wall && start === null) { start = j; exterior = isExt; }
          if (!wall && start !== null) { runs.push({ axis: "y", at: i, a: start, b: j, ext: exterior }); start = null; }
        }
      }
      return (b._runs = runs);
    }
    function drawWallRun(b, r) {
      const t = 0.08, hgt = r.ext ? STUB : STUB - 1, col = r.ext ? b.wall : "#e8e0cc";
      if (r.axis === "x") box(r.a, r.at - t, 1, r.b - r.a, t * 2, hgt, col, { top: r.ext ? shade(b.wall, 0.6) : "#f8f4ea" });
      else box(r.at - t, r.a, 1, t * 2, r.b - r.a, hgt, col, { top: r.ext ? shade(b.wall, 0.6) : "#f8f4ea" });
    }

    // ---------------------------------------------------------------- furniture
    const SOFA = ["#6a8a7a", "#a85a4a", "#5a6a9a", "#c8a050", "#7a5a7a", "#4a7a8a"];
    function drawFurn(f, m) {
      const { x, y, w, d } = f, k = f.kind, z = 1, b = T.byId[f.b];
      const tint = SOFA[(b ? b.idx : 0) % SOFA.length];
      const fd = DIRS[f.face];
      const inset = (v) => [x + v, y + v, w - v * 2, d - v * 2];
      switch (k) {
        case "bed": case "bed2": case "cot": {
          const [a, c, ww, dd] = inset(0.06);
          box(a, c, z, ww, dd, 3, "#7a5a3a");
          box(a + 0.04, c + 0.04, z + 3, ww - 0.08, dd - 0.08, 1.5, k === "cot" ? "#8a8a7a" : tint, { top: shade(tint, 1.25) });
          // pillow at the head end
          const hx = fd[0] > 0 ? a : fd[0] < 0 ? a + ww - 0.3 : a + 0.08, hy = fd[1] > 0 ? c : fd[1] < 0 ? c + dd - 0.3 : c + 0.08;
          box(hx + (fd[0] ? 0 : 0.04), hy + (fd[1] ? 0 : 0.04), z + 4.5, fd[0] ? 0.3 : ww - 0.16, fd[1] ? 0.3 : dd - 0.16, 1, "#f4f0e8");
          // headboard
          if (fd[1] > 0) box(a, c - 0.02, z, ww, 0.12, 8, "#6a4a2a"); else if (fd[0] > 0) box(a - 0.02, c, z, 0.12, dd, 8, "#6a4a2a");
          else if (fd[1] < 0) box(a, c + dd - 0.1, z, ww, 0.12, 6, "#6a4a2a"); else box(a + ww - 0.1, c, z, 0.12, dd, 6, "#6a4a2a");
          break;
        }
        case "tub": box(x + 0.08, y + 0.08, z, w - 0.16, d - 0.16, 5, "#f4f4f0", { top: "#c8e0f0" }); break;
        case "toilet": box(x + 0.3, y + 0.3, z, 0.4, 0.4, 3, "#f4f4f0"); box(x + 0.3, y + 0.15, z + 3, 0.4, 0.15, 4, "#f4f4f0"); break;
        case "sofa": case "armchair": {
          const c = k === "armchair" ? shade(tint, 0.9) : tint;
          box(x + 0.08, y + 0.08, z, w - 0.16, d - 0.16, 3, c);
          // the back on the side away from `face`
          if (fd[0] < 0) box(x + w - 0.3, y + 0.08, z + 3, 0.22, d - 0.16, 4, shade(c, 0.9)); else if (fd[0] > 0) box(x + 0.08, y + 0.08, z + 3, 0.22, d - 0.16, 4, shade(c, 0.9));
          else if (fd[1] < 0) box(x + 0.08, y + d - 0.3, z + 3, w - 0.16, 0.22, 4, shade(c, 0.9)); else box(x + 0.08, y + 0.08, z + 3, w - 0.16, 0.22, 4, shade(c, 0.9));
          break;
        }
        case "chair": box(x + 0.3, y + 0.3, z, 0.4, 0.4, 3, "#8a6a4a"); break;
        case "stool": case "bchair": {
          ctx.fillStyle = "#b8bcc0"; const [px, py] = P(x + 0.5, y + 0.5, z); ctx.fillRect(Math.round(px), Math.round(py) - 3, 1, 3);
          box(x + 0.3, y + 0.3, z + 3, 0.4, 0.4, 1, k === "bchair" ? "#c0392b" : "#c0392b", { top: k === "bchair" ? "#d84a3a" : "#e05a4a" });
          if (k === "bchair") box(x + 0.3, y + 0.25, z + 4, 0.4, 0.1, 5, "#a03a30");
          break;
        }
        case "tseat": box(x + 0.15, y + 0.15, z, 0.7, 0.55, 3, "#a02a34"); box(x + 0.15, y + 0.7, z, 0.7, 0.15, 6, "#8a2230"); break;
        case "pew": box(x + 0.05, y + 0.25, z, 0.95, 0.4, 3, "#7a5030"); box(x + 0.05, y + 0.7, z, 0.95, 0.12, 6, "#6a4428"); break;
        case "sdesk": box(x + 0.2, y + 0.15, z, 0.6, 0.35, 4, "#b89060", { top: "#c8a070" }); box(x + 0.25, y + 0.6, z, 0.5, 0.3, 2, "#6a6a6a"); break;
        case "table": case "table2": box(x + 0.12, y + 0.12, z, w - 0.24, d - 0.24, 4, "#c8a070", { top: b && b.kind === "shop" ? "#e8d0d0" : "#e0d8c0" }); break;
        case "desk": case "tdesk": box(x + 0.08, y + 0.15, z, w - 0.16, d - 0.3, 5, "#8a6040", { top: "#9a7050" }); break;
        case "counter": box(x, y + 0.1, z, w, d - 0.2, 6, b && b.id === "diner" ? "#d8dce0" : "#9a7a5a", { top: b && b.id === "diner" ? "#e85a4a" : "#c8b8a0" }); if (b && b.id === "market") { const [px, py] = P(x + 0.5, y + 0.5, z + 6); ctx.fillStyle = "#4a4a4a"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 4, 4, 3); } break;
        case "fountain": box(x, y + 0.1, z, w, d - 0.2, 6, "#e8e0d0", { top: "#3a7a6a" }); { const [px, py] = P(x + 0.5, y + 0.5, z + 6); ctx.fillStyle = "#c8ccd0"; ctx.fillRect(Math.round(px), Math.round(py) - 4, 1, 4); } break;
        case "organ": box(x + 0.1, y + 0.1, z, 0.8, 0.8, 9, "#5a3a22"); { const [px, py] = P(x + 0.5, y + 0.9, z + 6); ctx.fillStyle = "#f0ece0"; ctx.fillRect(Math.round(px) - 3, Math.round(py), 6, 1); } break;
        case "stove": box(x + 0.1, y + 0.1, z, 0.8, 0.8, 6, "#f0ece4", { top: "#3a3a3a" }); break;
        case "grill": box(x + 0.05, y + 0.1, z, 0.9, 0.8, 6, "#8a8a8a", { top: "#2a2a2a" }); break;
        case "fridge": box(x + 0.12, y + 0.12, z, 0.76, 0.76, 13, "#f4f2ec", { top: "#e8e4dc" }); break;
        case "sink": box(x + 0.08, y + 0.08, z, 0.84, 0.84, 6, "#e8e4dc", { top: "#c8d4dc" }); break;
        case "shelf": case "bookcase": case "magrack": {
          box(x + 0.15, y + 0.15, z, 0.7, 0.7, k === "magrack" ? 7 : 12, "#8a6a4a");
          for (let s = 3; s < (k === "magrack" ? 7 : 12); s += 3) { const [px, py] = P(x + 0.5, y + 0.85, z + s); for (let q = -3; q < 3; q++) { ctx.fillStyle = ["#c04a3a", "#3a6a9a", "#e8c040", "#4a8a4a", "#e8e0d0", "#9a4a8a"][(q + s + x) % 6 < 0 ? 0 : (q + s + x) % 6]; ctx.fillRect(Math.round(px) + q, Math.round(py) - 2, 1, 2); } }
          break;
        }
        case "freezer": box(x + 0.08, y + 0.15, z, 0.84, 0.7, 5, "#f0f0f0", { top: "#c8e4f0" }); break;
        case "produce": box(x + 0.1, y + 0.1, z, 0.8, 0.8, 4, "#7a5a3a"); { const [px, py] = P(x + 0.5, y + 0.5, z + 4); for (let q = 0; q < 6; q++) { ctx.fillStyle = q % 2 ? "#e88a2a" : "#d84a3a"; ctx.fillRect(Math.round(px) - 3 + q, Math.round(py) - 1 - (q % 2), 1, 1); } } break;
        case "board": box(x + 0.1, y + 0.05, z, 0.8, 0.12, 12, "#2a3a2a"); break;
        case "pulpit": box(x + 0.25, y + 0.25, z, 0.5, 0.5, 8, "#7a5030"); break;
        case "altar": box(x + 0.05, y + 0.2, z, 0.9, 0.6, 6, "#f4f0e4", { top: "#f8f4ec" }); { const [px, py] = P(x + 0.5, y + 0.5, z + 6); ctx.fillStyle = "#e8c860"; ctx.fillRect(Math.round(px), Math.round(py) - 5, 1, 5); } break;
        case "workbench": box(x + 0.08, y + 0.15, z, 0.84, 0.7, 6, "#6a5a4a"); break;
        case "lift": { box(x - 0.4, y + 0.1, z, 1.8, 0.8, 2, "#8a8a8a"); drawCarBody(x - 0.2 + 0.7, y + 0.5, z + 7, [1, 0], "#7a3a6a", "sedan"); break; }
        case "vending": box(x + 0.15, y + 0.15, z, 0.7, 0.7, 12, "#c0392b"); break;
        case "file": box(x + 0.2, y + 0.2, z, 0.6, 0.6, 9, "#8a8e90"); break;
        case "radio": box(x + 0.3, y + 0.3, z, 0.4, 0.4, 5, "#7a5030", { top: "#8a6040" }); break;
        case "tv": {
          box(x + 0.15, y + 0.15, z, 0.7, 0.7, 7, "#6a4a2a");
          const on = b && b.tv > 0, [sx, sy] = fd[0] ? P(x + (fd[0] > 0 ? 0.85 : 0.15), y + 0.5, z + 5) : P(x + 0.5, y + (fd[1] > 0 ? 0.85 : 0.15), z + 5);
          ctx.fillStyle = on ? (Math.floor(now() * 7) % 2 ? "#a8c8f0" : "#88a8d8") : "#3a4048"; ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 2, 4, 3);
          if (on) lights.push({ x: sx, y: sy, r: 22, c: "140,170,255", a: 0.9 });
          break;
        }
        case "jukebox": box(x + 0.2, y + 0.2, z, 0.6, 0.6, 10, "#c8a040", { top: "#e05a8a" }); { const [px, py] = P(x + 0.5, y + 0.8, z + 6); ctx.fillStyle = Math.floor(now() * 3) % 2 ? "#ff8ad8" : "#8affe8"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 2, 3, 3); lights.push({ x: px, y: py, r: 10, c: "255,150,220", a: 0.6 }); } break;
        case "potstove": box(x + 0.25, y + 0.25, z, 0.5, 0.5, 7, "#2a2a2a"); { const [px, py] = P(x + 0.5, y + 0.5, z + 7); ctx.fillStyle = "#3a3a3a"; ctx.fillRect(Math.round(px), Math.round(py) - 8, 1, 8); ctx.fillStyle = "#ff8a3a"; ctx.fillRect(Math.round(px) - 1, Math.round(py) + 2, 2, 1); lights.push({ x: px, y: py + 3, r: 10, c: "255,140,60", a: 0.6 }); } break;
        case "popcorn": box(x + 0.2, y + 0.2, z, 0.6, 0.6, 10, "#c0392b", { top: "#f0d070" }); break;
        case "pobox": box(x + 0.1, y + 0.1, z, 0.8, 0.8, 12, "#b8903a"); break;
        case "sacks": box(x + 0.2, y + 0.2, z, 0.6, 0.6, 5, "#a89070"); break;
        case "globe": { const [px, py] = P(x + 0.5, y + 0.5, z); ctx.fillStyle = "#6a4a2a"; ctx.fillRect(Math.round(px), Math.round(py) - 6, 1, 6); ctx.fillStyle = "#4a7aaa"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 10, 5, 4); ctx.fillStyle = "#6a9a4a"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 9, 2, 1); break; }
        case "dresser": box(x + 0.15, y + 0.15, z, 0.7, 0.7, 7, "#8a6040"); break;
        case "xtree": drawFir(x + 0.5, y + 0.5, z, 0.6, true, m); break;
        case "flag": { const [px, py] = P(x + 0.5, y + 0.5, z); ctx.fillStyle = "#d8c8a0"; ctx.fillRect(Math.round(px), Math.round(py) - 14, 1, 14); drawFlag(px + 1, py - 14); break; }
        case "tires": box(x + 0.2, y + 0.2, z, 0.6, 0.6, 6, "#2a2a2a"); break;
        case "screen": box(x, y + 0.05, z + 4, w, 0.1, 16, "#f4f4f0"); break;
        case "barrel": box(x + 0.25, y + 0.25, z, 0.5, 0.5, 5, "#7a5030"); break;
        default: box(x + 0.2, y + 0.2, z, 0.6, 0.6, 5, "#8a7a6a");
      }
    }
    function drawFlag(x, y) {
      const rx = Math.round(x), ry = Math.round(y);
      for (let r = 0; r < 5; r++) { ctx.fillStyle = r % 2 ? "#f4f4f4" : "#c0392b"; ctx.fillRect(rx, ry + r, 7, 1); }
      ctx.fillStyle = "#2a3a7a"; ctx.fillRect(rx, ry, 3, 3);
    }

    // ---------------------------------------------------------------- props
    function drawFir(x, y, z, s, xmas, m) {
      const [px, py] = P(x, y, z), night = isNight(m);
      const h = 20 * s, wdt = 8 * s;
      ctx.fillStyle = "#5a3a22"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 3, 2, 3);
      for (let k = 0; k < 3; k++) {
        const top = py - 3 - h * (k / 3) - h / 3, bw = wdt * (1 - k * 0.28);
        poly(ctx, [[px - bw, py - 3 - h * (k / 3)], [px + bw, py - 3 - h * (k / 3)], [px, top - 2]], k % 2 ? "#2a5a3a" : "#2e6440");
        if (SNOW > 0.25 && !xmas) { ctx.fillStyle = "#f0f4f8"; ctx.fillRect(Math.round(px - bw * 0.6), Math.round(py - 3 - h * (k / 3)) - 1, Math.round(bw * 0.8), 1); }
      }
      if (xmas) {
        const cols = ["#ff4a3a", "#ffd84a", "#4a8aff", "#4aff6a", "#ff8af0"];
        for (let i = 0; i < 10 * s + 3; i++) {
          const t = hash(i, Math.round(x * 7 + y)), u = hash(Math.round(y * 5 + x), i);
          const ly = py - 4 - t * h * 0.9, half = wdt * (1 - t * 0.9) * 0.8;
          const lx = px + (u - 0.5) * 2 * half;
          const on = night ? Math.floor(now() * 1.2 + i) % 4 !== 0 : true;
          ctx.fillStyle = on ? cols[i % cols.length] : shade(cols[i % cols.length], 0.5);
          ctx.fillRect(Math.round(lx), Math.round(ly), 1, 1);
          if (night && on && i % 2 === 0) lights.push({ x: lx, y: ly, r: 6 + s * 4, c: rgb(cols[i % cols.length]).join(","), a: 0.55 });
        }
        ctx.fillStyle = "#ffe880"; ctx.fillRect(Math.round(px) - 1, Math.round(py - 3 - h - 4), 3, 3);
        if (night) lights.push({ x: px, y: py - h - 6, r: 10 + s * 6, c: "255,240,160", a: 0.8 });
      }
    }
    function drawBareTree(x, y, s) {
      const [px, py] = P(x, y);
      const h = Math.round(22 * s);
      ctx.fillStyle = "#4a3a2a"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - h, 2, h);
      ctx.strokeStyle = "#5a4634"; ctx.lineWidth = 1;
      const seed = Math.round(x * 13 + y * 7);
      for (let k = 0; k < 7; k++) {
        const t = 0.35 + hash(seed, k) * 0.55, side = k % 2 ? 1 : -1, len = (4 + hash(k, seed) * 7) * s;
        const bx = px, by = py - h * t;
        ctx.beginPath(); ctx.moveTo(Math.round(bx), Math.round(by)); ctx.lineTo(Math.round(bx + side * len), Math.round(by - len * 0.9)); ctx.stroke();
        if (SNOW > 0.25 && k % 2 === 0) { ctx.fillStyle = "#f0f4f8"; ctx.fillRect(Math.round(bx + side * len * 0.6), Math.round(by - len * 0.6) - 1, 2, 1); }
      }
      ctx.fillStyle = "rgba(90,70,50,0.35)";
      for (let k = 0; k < 12; k++) ctx.fillRect(Math.round(px + (hash(seed, k + 20) - 0.5) * 18 * s), Math.round(py - h - 4 * s + hash(k + 20, seed) * 10 * s), 1, 1);
    }
    function drawProp(p, m) {
      const { x, y } = p, night = isNight(m);
      const c = [x + 0.5, y + 0.5];
      const [px, py] = P(...c);
      switch (p.kind) {
        case "oak": drawBareTree(...c, 0.9 + hash(x, y) * 0.35); break;
        case "pine": drawFir(...c, 0, 0.8 + hash(x, y) * 0.4, false, m); break;
        case "bigtree": drawFir(...c, 0, 2.1, true, m); break;
        case "hedge": box(x + 0.05, y + 0.2, 0, 0.9, 0.6, 5, "#3a5a32", SNOW > 0.2 ? { top: "#f0f4f8" } : {}); break;
        case "lamp": {
          const house = y > 30;
          ctx.fillStyle = "#2a2a2e"; ctx.fillRect(Math.round(px), Math.round(py) - (house ? 18 : 22), 1, house ? 18 : 22);
          const ly = Math.round(py) - (house ? 20 : 24);
          ctx.fillStyle = night ? "#fff0b0" : "#d8d8c8"; ctx.fillRect(Math.round(px) - 1, ly, 3, 2);
          if (!house && day.date >= "1966-12-01") { ctx.fillStyle = "#2a6a3a"; ctx.fillRect(Math.round(px) - 2, ly + 5, 5, 2); ctx.fillStyle = "#c0392b"; ctx.fillRect(Math.round(px), ly + 7, 1, 1); }
          if (night) lights.push({ x: px, y: ly + 1, r: house ? 26 : 32, c: "255,220,150", a: 1 });
          break;
        }
        case "bench": box(x + 0.15, y + 0.3, 0, 0.7, 0.35, 3, "#6a4a2a", SNOW > 0.4 ? { top: "#eef2f6" } : {}); box(x + 0.15, y + 0.62, 2, 0.7, 0.08, 4, "#5a3a22"); break;
        case "memorial": box(x + 0.25, y + 0.25, 0, 0.5, 0.5, 3, "#9a9a92"); box(x + 0.35, y + 0.35, 3, 0.3, 0.3, 14, "#b8b8b0", SNOW > 0.2 ? { top: "#f4f7fa" } : {}); drawFlag(px + 5, py - 26); ctx.fillStyle = "#d8c8a0"; ctx.fillRect(Math.round(px) + 4, Math.round(py) - 26, 1, 26); break;
        case "bandstand": {
          box(x - 0.2, y - 0.2, 0, 1.4, 1.4, 2, "#e8e4dc");
          for (const [a, b2] of [[-0.15, -0.15], [1.05, -0.15], [1.05, 1.05], [-0.15, 1.05]]) box(x + a, y + b2, 2, 0.1, 0.1, 10, "#f4f0e8");
          const t = P(x + 0.5, y + 0.5, 20);
          poly(ctx, [P(x - 0.3, y + 1.3, 12), P(x + 1.3, y + 1.3, 12), t], SNOW > 0.2 ? "#eef2f6" : "#3a6a5a", OUT);
          poly(ctx, [P(x + 1.3, y - 0.3, 12), P(x + 1.3, y + 1.3, 12), t], SNOW > 0.2 ? "#cdd8e2" : "#2a5a4a", OUT);
          break;
        }
        case "watertower": {
          for (const [a, b2] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const [lx, ly] = P(x + a, y + b2); const [tx, ty] = P(x + 0.5, y + 0.5, 58); ctx.strokeStyle = "#6a6e72"; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lerp(lx, tx, 0.75), ty + 4); ctx.stroke(); }
          const [tx, ty] = P(x + 0.5, y + 0.5, 58);
          ctx.fillStyle = "#c8ccd0"; ctx.fillRect(Math.round(tx) - 18, Math.round(ty) - 22, 36, 22);
          ctx.fillStyle = "#a8acb0"; ctx.fillRect(Math.round(tx) + 6, Math.round(ty) - 22, 12, 22);
          poly(ctx, [[tx - 19, ty - 22], [tx + 19, ty - 22], [tx, ty - 34]], SNOW > 0.2 ? "#eef2f6" : "#8a8e92", OUT);
          pixText(ctx, "MAPLE", Math.round(tx - textWidth("MAPLE") / 2), Math.round(ty) - 18, "#2a4a7a");
          pixText(ctx, "HOLLOW", Math.round(tx - textWidth("HOLLOW") / 2), Math.round(ty) - 11, "#2a4a7a");
          if (night) { ctx.fillStyle = Math.floor(now()) % 2 ? "#ff3a2a" : "#7a2a20"; ctx.fillRect(Math.round(tx), Math.round(ty) - 36, 1, 2); }
          break;
        }
        case "trashcans": box(x + 0.2, y + 0.2, 0, 0.3, 0.3, 5, "#8a8e90"); box(x + 0.55, y + 0.45, 0, 0.3, 0.3, 5, "#7a7e80"); break;
        case "crates": box(x + 0.15, y + 0.15, 0, 0.7, 0.7, 5, "#a8885a"); break;
        case "pump": box(x + 0.3, y + 0.3, 0, 0.4, 0.4, 11, "#c0392b", { top: "#f0f0f0" }); { ctx.fillStyle = "#f0e8c0"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 12, 4, 3); } break;
        case "gassign": {
          ctx.fillStyle = "#3a3a3a"; ctx.fillRect(Math.round(px), Math.round(py) - 30, 1, 30);
          ctx.fillStyle = "#f0f0e8"; ctx.fillRect(Math.round(px) - 12, Math.round(py) - 44, 25, 15);
          ctx.fillStyle = "#c0392b"; ctx.fillRect(Math.round(px) - 12, Math.round(py) - 44, 25, 6);
          pixText(ctx, "GAS", Math.round(px) - 5, Math.round(py) - 44, "#ffffff");
          pixText(ctx, `${(day.prices && day.prices.gas) || 32}¢`, Math.round(px) - 6, Math.round(py) - 36, "#1a1a1a");
          if (night) lights.push({ x: px, y: py - 37, r: 18, c: "255,240,220", a: 0.7 });
          break;
        }
        case "phonebooth": box(x + 0.25, y + 0.25, 0, 0.5, 0.5, 16, "#c8ccd0", { left: "#a8c0d0" }); if (night) lights.push({ x: px, y: py - 10, r: 10, c: "230,240,255", a: 0.6 }); break;
        case "swings": { for (const a of [0.1, 0.9]) { const [lx, ly] = P(x + a, y + 0.5); ctx.fillStyle = "#c0392b"; ctx.fillRect(Math.round(lx), Math.round(ly) - 14, 1, 14); } const [l0] = P(x + 0.1, y + 0.5), [l1] = P(x + 0.9, y + 0.5); ctx.fillRect(Math.round(Math.min(l0, l1)), Math.round(py) - 14, Math.abs(Math.round(l1 - l0)) + 1, 1); ctx.fillStyle = "#3a3a3a"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 5, 1, 1); ctx.fillRect(Math.round(px) + 2, Math.round(py) - 5, 1, 1); break; }
        case "swingset": { ctx.fillStyle = "#3a7aaa"; ctx.fillRect(Math.round(px) - 6, Math.round(py) - 12, 1, 12); ctx.fillRect(Math.round(px) + 6, Math.round(py) - 12, 1, 12); ctx.fillRect(Math.round(px) - 6, Math.round(py) - 12, 13, 1); ctx.fillStyle = "#2a2a2a"; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 4, 3, 1); break; }
        case "slide": { ctx.fillStyle = "#b8bcc0"; ctx.beginPath(); ctx.moveTo(px - 6, py); ctx.lineTo(px + 4, py - 12); ctx.lineTo(px + 6, py - 12); ctx.lineTo(px - 4, py); ctx.fill(); ctx.fillStyle = "#3a3a3a"; ctx.fillRect(Math.round(px) + 5, Math.round(py) - 12, 1, 12); break; }
        case "merrygo": poly(ctx, [P(x + 0.1, y + 0.5, 2), P(x + 0.5, y + 0.1, 2), P(x + 0.9, y + 0.5, 2), P(x + 0.5, y + 0.9, 2)], "#c0392b", OUT); ctx.fillStyle = "#e8c040"; ctx.fillRect(Math.round(px), Math.round(py) - 6, 1, 4); break;
        case "flagpole": ctx.fillStyle = "#d8dcd8"; ctx.fillRect(Math.round(px), Math.round(py) - 34, 1, 34); drawFlag(px + 1, py - 34 + (Math.floor(now() * 2) % 2)); break;
        case "churchsign": ctx.fillStyle = "#3a2a22"; ctx.fillRect(Math.round(px) - 13, Math.round(py) - 3, 1, 3); ctx.fillRect(Math.round(px) + 13, Math.round(py) - 3, 1, 3); ctx.fillStyle = "#f4f0e4"; ctx.fillRect(Math.round(px) - 14, Math.round(py) - 16, 29, 13); pixText(ctx, "SUNDAY", Math.round(px) - 11, Math.round(py) - 15, "#2a3a5a"); pixText(ctx, "11:00", Math.round(px) - 9, Math.round(py) - 9, "#8a2a2a"); break;
        case "nativity": box(x + 0.1, y + 0.2, 0, 0.8, 0.6, 7, "#8a6a4a", { top: SNOW > 0.2 ? "#f0f4f8" : "#6a4a2a" }); { ctx.fillStyle = "#e8d8b0"; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 3, 2, 2); ctx.fillStyle = "#3a5a8a"; ctx.fillRect(Math.round(px) - 4, Math.round(py) - 5, 2, 4); ctx.fillStyle = "#8a5a3a"; ctx.fillRect(Math.round(px) + 3, Math.round(py) - 5, 2, 4); if (night) lights.push({ x: px, y: py - 3, r: 12, c: "255,220,150", a: 0.7 }); } break;
        case "mailbox": box(x + 0.3, y + 0.3, 0, 0.4, 0.4, 7, "#2a4a8a", { top: "#3a5a9a" }); break;
        case "newsbox": box(x + 0.3, y + 0.3, 0, 0.4, 0.35, 6, "#e8c040"); break;
        case "doghouse": box(x + 0.15, y + 0.2, 0, 0.7, 0.6, 5, "#c0392b"); poly(ctx, [P(x + 0.1, y + 0.85, 5), P(x + 0.9, y + 0.85, 5), P(x + 0.5, y + 0.85, 10)], "#7a2a22", OUT); poly(ctx, [P(x + 0.9, y + 0.15, 5), P(x + 0.9, y + 0.85, 5), P(x + 0.5, y + 0.85, 10), P(x + 0.5, y + 0.15, 10)], SNOW > 0.2 ? "#eef2f6" : "#5a2a22", OUT); break;
        case "clothesline": { const [a0, a1] = [P(x - 0.4, y + 0.5), P(x + 1.4, y + 0.5)]; ctx.fillStyle = "#8a8a8a"; ctx.fillRect(Math.round(a0[0]), Math.round(a0[1]) - 12, 1, 12); ctx.fillRect(Math.round(a1[0]), Math.round(a1[1]) - 12, 1, 12); ctx.strokeStyle = "#d8d8d8"; ctx.beginPath(); ctx.moveTo(a0[0], a0[1] - 11); ctx.lineTo(a1[0], a1[1] - 11); ctx.stroke(); break; }
        case "birdbath": box(x + 0.35, y + 0.35, 0, 0.3, 0.3, 5, "#b8b8b0"); box(x + 0.2, y + 0.2, 5, 0.6, 0.6, 1, "#c8c8c0", { top: ICE ? "#d8e8f0" : "#6a8aa8" }); break;
        case "birdfeeder": ctx.fillStyle = "#6a4a2a"; ctx.fillRect(Math.round(px), Math.round(py) - 12, 1, 12); box(x + 0.35, y + 0.35, 12, 0.3, 0.3, 3, "#c8a060"); ctx.fillStyle = "#c0392b"; if (Math.floor(now() * 0.7) % 3) ctx.fillRect(Math.round(px) + 3, Math.round(py) - 16, 2, 2); break;
        case "fence": { ctx.strokeStyle = "#8a7a6a"; const a = P(0, N - 0.15), bb = P(N, N - 0.15); for (const dz of [3, 6]) { ctx.beginPath(); ctx.moveTo(a[0], a[1] - dz); ctx.lineTo(bb[0], bb[1] - dz); ctx.stroke(); } for (let i = 0; i <= N; i += 1) { const [fx, fy] = P(i, N - 0.15); ctx.fillStyle = "#7a6a5a"; ctx.fillRect(Math.round(fx), Math.round(fy) - 7, 1, 7); } break; }
        case "snowman": { const [sx, sy] = [Math.round(px), Math.round(py)]; ctx.fillStyle = "#f4f7fa"; ctx.fillRect(sx - 3, sy - 5, 7, 5); ctx.fillRect(sx - 2, sy - 9, 5, 4); ctx.fillRect(sx - 1, sy - 12, 3, 3); ctx.fillStyle = "#1a1a1a"; ctx.fillRect(sx - 1, sy - 15, 3, 3); ctx.fillStyle = "#e87a2a"; ctx.fillRect(sx + 1, sy - 11, 2, 1); ctx.fillStyle = "#c0392b"; ctx.fillRect(sx - 2, sy - 9, 5, 1); break; }
        default: box(x + 0.25, y + 0.25, 0, 0.5, 0.5, 6, "#8a7a6a");
      }
    }

    // ---------------------------------------------------------------- vehicles
    const CARS = { sedan: [1.5, 0.72, 5, 4], wagon: [1.6, 0.72, 5, 4.5], pickup: [1.5, 0.72, 5, 4], police: [1.5, 0.72, 5, 4], milk: [1.4, 0.8, 11, 0], bus: [2.8, 0.9, 12, 0] };
    function drawCarBody(cx, cy, z, dir, color, kind, v) {
      const [L, Wd, H, C] = CARS[kind] || CARS.sedan;
      const ax = Math.abs(dir[0]) >= Math.abs(dir[1]);
      const w = ax ? L : Wd, d = ax ? Wd : L, x = cx - w / 2, y = cy - d / 2;
      // shadow
      poly(ctx, [P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)], "rgba(0,0,0,0.25)");
      if (kind === "milk" || kind === "bus") {
        box(x, y, z + 1, w, d, H, color);
        if (kind === "bus") { for (let u = 0.3; u < L - 0.4; u += 0.45) { if (ax) faceQuad({ x, y, w, d }, "y", u, z + 7, 0.3, 3, "#2a3a4a"); else faceQuad({ x, y, w, d }, "x", u, z + 7, 0.3, 3, "#2a3a4a"); } const [tx, ty] = P(cx, cy, z + H + 1); pixText(ctx, "SCHOOL BUS", Math.round(tx) - 19, Math.round(ty) - 3, "#1a1a1a"); }
        else { const [tx, ty] = P(cx, cy, z + H + 1); ctx.fillStyle = "#3a6aa8"; ctx.fillRect(Math.round(tx) - 6, Math.round(ty) - 2, 12, 2); }
      } else {
        box(x, y, z + 1, w, d, H - 1, color);
        const cabL = kind === "pickup" ? 0.45 : kind === "wagon" ? 0.95 : 0.75;
        const off = kind === "pickup" ? -0.25 : kind === "wagon" ? -0.15 : 0;
        const cw = ax ? cabL : Wd - 0.12, cd = ax ? Wd - 0.12 : cabL;
        const ccx = cx + (ax ? off * Math.sign(dir[0] || 1) * -1 : 0), ccy = cy + (ax ? 0 : off * Math.sign(dir[1] || 1) * -1);
        box(ccx - cw / 2, ccy - cd / 2, z + H, cw, cd, C, kind === "police" ? "#f0f0f0" : shade(color, 1.1), { left: "#9ab8d0", right: "#7a98b0", top: kind === "police" ? "#f4f4f4" : shade(color, 1.2) });
        if (kind === "police") { const [tx, ty] = P(ccx, ccy, z + H + C + 1); const on = v && v.state === "driving" && Math.floor(now() * 4) % 2; ctx.fillStyle = on ? "#ff2a2a" : "#a02020"; ctx.fillRect(Math.round(tx) - 1, Math.round(ty) - 2, 2, 2); }
        if (kind === "police") { faceQuad({ x, y, w, d }, ax ? "y" : "x", 0.3, z + 2, (ax ? w : d) - 0.6, 2, "#f0f0f0"); }
      }
      // wheels
      ctx.fillStyle = "#1a1a1a";
      for (const t of [0.22, 0.78]) { const [wx, wy] = ax ? P(x + w * t, y + d, z) : P(x + w, y + d * t, z); ctx.fillRect(Math.round(wx) - 1, Math.round(wy) - 2, 2, 2); }
    }
    function drawVehicle(v, m) {
      if (!v.pos || v.state === "away") return;
      const [cx, cy] = v.pos;
      // fade out at the edge of town
      const edge = Math.min(cx + 1, cy + 1, N + 1 - cx, N + 1 - cy);
      if (edge < 0.2) return;
      ctx.globalAlpha = clamp(edge / 1.2, 0, 1);
      drawCarBody(cx, cy, 0, v.dir, v.color, v.kind, v);
      ctx.globalAlpha = 1;
      if (isNight(m) && v.state === "driving") { const [hx, hy] = P(cx + v.dir[0] * 0.9, cy + v.dir[1] * 0.9, 3); lights.push({ x: hx, y: hy, r: 22, c: "255,250,220", a: 0.9 }); }
    }

    // ---------------------------------------------------------------- people
    function drawPerson(p) {
      const [fx, fy] = P(p.x, p.y);
      let x = Math.round(fx), y = Math.round(fy);
      const L = p.look, walking = !!(p.path && p.path.length);
      const ph = walking ? Math.floor(p.step * 2) % 2 : 0;
      const out = !p.inside;
      if (p.kind === "dog" || p.kind === "cat") return drawPet(p, x, y, walking, ph);
      const kid = p.kind === "kid", teen = p.kind === "teen";
      const s = kid ? 0.72 : teen ? 0.9 : 1;
      const pose = walking ? "stand" : p.pose;
      if (pose === "lie" || pose === "bath") {
        // lying down: head on the pillow, blanket over the rest
        const hd = p.slot ? DIRS[p.slot.head || "y-"] : [0, -1];
        const [hx, hy] = P(p.x + hd[0] * 0.55, p.y + hd[1] * 0.55, pose === "bath" ? 5 : 6);
        ctx.fillStyle = L.skin; ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 2, 3, 3);
        ctx.fillStyle = L.hair; ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 3, 3, 1);
        if (pose === "bath") { ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(hx) - 3, Math.round(hy) + 1, 2, 1); ctx.fillRect(Math.round(hx) + 2, Math.round(hy), 2, 1); }
        p.screen = [hx, hy - 2];
        return;
      }
      const sit = pose === "sit";
      const coat = out && L.coat ? L.coat : L.top;
      const bottom = out && L.coat && L.dress ? L.coat : L.bottom;
      const H = Math.round(16 * s), legs = Math.round(4 * s), body = Math.round(7 * s), head = kid ? 4 : 4;
      if (sit) y -= 2;
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(x - 2, y + (sit ? 2 : 0) - 1, 6, 2);
      // legs
      if (sit) {
        ctx.fillStyle = bottom; ctx.fillRect(x - 2, y - 2, 5, 2);
        ctx.fillStyle = L.dress ? L.skin : bottom; ctx.fillRect(x + (p.face > 0 ? 2 : -2), y - 1, 2, 2);
      } else if (L.dress) {
        ctx.fillStyle = L.skin; ctx.fillRect(x - 1, y - legs + (ph ? 1 : 0), 1, legs - (ph ? 1 : 0)); ctx.fillRect(x + 1, y - legs + (ph ? 0 : walking ? 1 : 0), 1, legs);
        ctx.fillStyle = "#2a2220"; ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1);
      } else {
        ctx.fillStyle = bottom;
        ctx.fillRect(x - 2, y - legs - (ph ? 1 : 0), 2, legs);
        ctx.fillRect(x + 1, y - legs - (ph ? 0 : walking ? 1 : 0), 2, legs);
        ctx.fillStyle = "#2a2220"; ctx.fillRect(x - 2, y - 1, 2, 1); ctx.fillRect(x + 1, y - 1, 2, 1);
      }
      const by = sit ? y - 2 : y - legs;
      // body: dress flares, coats are longer, overalls have a bib
      if (L.dress && !sit) { ctx.fillStyle = out && L.coat ? coat : L.bottom; ctx.fillRect(x - 3, by - 3, 7, 3); }
      ctx.fillStyle = coat; ctx.fillRect(x - 2, by - body, 5, body - (L.dress && !sit ? 2 : 0));
      ctx.fillStyle = shade(coat.startsWith("#") ? coat : "#888888", 0.75); ctx.fillRect(x + (p.face > 0 ? 2 : -2), by - body, 1, body - 1);
      if (!out && L.apron) { ctx.fillStyle = "#f4f0e8"; ctx.fillRect(x - 1, by - body + 3, 3, body - 2); }
      if (!out && L.overalls) { ctx.fillStyle = L.bottom; ctx.fillRect(x - 1, by - body + 1, 3, body - 1); }
      if (L.stripes && !out) { ctx.fillStyle = L.stripes; ctx.fillRect(x - 2, by - body + 2, 5, 1); ctx.fillRect(x - 2, by - body + 4, 5, 1); }
      if ((L.suit || L.collar) && !out) { ctx.fillStyle = L.collar ? "#f4f4f4" : "#f0ece4"; ctx.fillRect(x, by - body, 1, 2); if (!L.collar) { ctx.fillStyle = "#8a2a2a"; ctx.fillRect(x, by - body + 2, 1, 2); } }
      if (L.bowtie) { ctx.fillStyle = "#8a2a2a"; ctx.fillRect(x - 1, by - body, 3, 1); }
      if (L.badge) { ctx.fillStyle = "#e8c860"; ctx.fillRect(x - 1, by - body + 2, 1, 1); }
      if (L.coatWhite && !out) { ctx.fillStyle = "#f4f4f4"; ctx.fillRect(x - 2, by - body, 5, body); ctx.fillStyle = "#d8d8d8"; ctx.fillRect(x + (p.face > 0 ? 2 : -2), by - body, 1, body); }
      // arms
      ctx.fillStyle = shade(coat.startsWith("#") ? coat : "#888888", 0.85);
      const sw = walking ? (ph ? 1 : -1) : 0;
      ctx.fillRect(x - 3, by - body + 1 + sw, 1, Math.round(4 * s)); ctx.fillRect(x + 3, by - body + 1 - sw, 1, Math.round(4 * s));
      // head
      const hy = by - body - head;
      ctx.fillStyle = L.skin; ctx.fillRect(x - 2, hy, 5, head);
      ctx.fillStyle = L.hair;
      const hs = L.hs;
      if (hs === "bald") { ctx.fillRect(x - 2, hy + 1, 1, 2); ctx.fillRect(x + 2, hy + 1, 1, 2); }
      else if (hs === "crew") ctx.fillRect(x - 2, hy - 1, 5, 1);
      else if (hs === "bouffant") { ctx.fillRect(x - 3, hy - 2, 7, 3); ctx.fillRect(x - 3, hy + 1, 1, 3); ctx.fillRect(x + 3, hy + 1, 1, 3); }
      else if (hs === "bob" || hs === "flip") { ctx.fillRect(x - 3, hy - 1, 7, 2); ctx.fillRect(x - 3, hy + 1, 1, 3); ctx.fillRect(x + 3, hy + 1, 1, 3); if (hs === "flip") { ctx.fillRect(x - 4, hy + 3, 1, 1); ctx.fillRect(x + 4, hy + 3, 1, 1); } }
      else if (hs === "bun") { ctx.fillRect(x - 2, hy - 1, 5, 2); ctx.fillRect(x - 1, hy - 3, 3, 2); }
      else if (hs === "ponytail") { ctx.fillRect(x - 2, hy - 1, 5, 2); ctx.fillRect(p.face > 0 ? x - 3 : x + 3, hy, 1, 4); }
      else if (hs === "pigtails") { ctx.fillRect(x - 2, hy - 1, 5, 2); ctx.fillRect(x - 3, hy + 1, 1, 3); ctx.fillRect(x + 3, hy + 1, 1, 3); }
      else if (hs === "pomp") { ctx.fillRect(x - 2, hy - 2, 5, 2); ctx.fillRect(p.face > 0 ? x + 1 : x - 2, hy - 3, 2, 1); }
      else { ctx.fillRect(x - 2, hy - 1, 5, 2); ctx.fillRect(p.face > 0 ? x - 2 : x + 2, hy, 1, 2); }
      ctx.fillStyle = "#1a1210"; ctx.fillRect(p.face > 0 ? x + 1 : x - 1, hy + 1, 1, 1);
      if (L.glasses) { ctx.fillStyle = "#3a3a3a"; ctx.fillRect(p.face > 0 ? x : x - 2, hy + 1, 3, 1); }
      if (L.mustache) { ctx.fillStyle = L.hair; ctx.fillRect(p.face > 0 ? x : x - 1, hy + 3, 2, 1); }
      // hats, mostly outdoors
      const hat = L.hat;
      if (out || hat === "paper" || hat === "police" || hat === "station") {
        if (hat === "fedora") { ctx.fillStyle = "#4a4038"; ctx.fillRect(x - 3, hy - 1, 7, 1); ctx.fillRect(x - 2, hy - 3, 5, 2); ctx.fillStyle = "#2a2420"; ctx.fillRect(x - 2, hy - 2, 5, 1); }
        else if (hat === "cap" || hat === "station" || hat === "mailcap" || hat === "milkcap") { ctx.fillStyle = hat === "station" ? "#c0392b" : hat === "mailcap" ? "#4a5a7a" : hat === "milkcap" ? "#f4f4f4" : "#3a3a44"; ctx.fillRect(x - 2, hy - 2, 5, 2); ctx.fillRect(p.face > 0 ? x + 2 : x - 4, hy - 1, 3, 1); }
        else if (hat === "police") { ctx.fillStyle = "#1f2e4a"; ctx.fillRect(x - 3, hy - 3, 7, 3); ctx.fillStyle = "#e8c860"; ctx.fillRect(x, hy - 2, 1, 1); ctx.fillStyle = "#111"; ctx.fillRect(p.face > 0 ? x + 1 : x - 3, hy, 3, 1); }
        else if (hat === "beanie") { ctx.fillStyle = shade(coat.startsWith("#") ? coat : "#888888", 1.25); ctx.fillRect(x - 2, hy - 2, 5, 2); ctx.fillStyle = "#f4f4f4"; ctx.fillRect(x, hy - 3, 1, 1); }
        else if (hat === "scarf") { ctx.fillStyle = "#e8c8d0"; ctx.fillRect(x - 3, hy - 1, 7, 2); ctx.fillRect(x - 3, hy + 1, 1, 3); ctx.fillRect(x + 3, hy + 1, 1, 3); }
        else if (hat === "pillbox") { ctx.fillStyle = shade(coat.startsWith("#") ? coat : "#888888", 1.3); ctx.fillRect(x - 2, hy - 3, 4, 2); }
        else if (hat === "hat") { ctx.fillStyle = "#5a4a5a"; ctx.fillRect(x - 3, hy - 1, 7, 1); ctx.fillRect(x - 2, hy - 3, 4, 2); ctx.fillStyle = "#c0392b"; ctx.fillRect(x + 1, hy - 3, 1, 1); }
        else if (hat === "beret") { ctx.fillStyle = "#8a2a3a"; ctx.fillRect(x - 3, hy - 2, 6, 2); }
        else if (hat === "paper") { ctx.fillStyle = "#f4f4f4"; ctx.fillRect(x - 2, hy - 2, 5, 2); }
      }
      // carried things
      const hx = p.face > 0 ? x + 3 : x - 6, hy2 = by - body + 4;
      const c = p.carry;
      if (c === "paper" || c === "papers") { ctx.fillStyle = "#ece4d0"; ctx.fillRect(hx, hy2, 3, c === "papers" ? 4 : 2); ctx.fillStyle = "#6a6a6a"; ctx.fillRect(hx, hy2 + 1, 3, 1); }
      else if (c === "bag") { ctx.fillStyle = "#c8a070"; ctx.fillRect(hx, hy2 - 2, 4, 5); ctx.fillStyle = "#4a8a3a"; ctx.fillRect(hx + 1, hy2 - 3, 2, 1); }
      else if (c === "books") { ctx.fillStyle = "#8a2a2a"; ctx.fillRect(hx, hy2, 3, 2); ctx.fillStyle = "#2a4a8a"; ctx.fillRect(hx, hy2 + 2, 3, 1); }
      else if (c === "lunchbox") { ctx.fillStyle = "#c0392b"; ctx.fillRect(hx, hy2, 3, 3); }
      else if (c === "briefcase") { ctx.fillStyle = "#5a3a22"; ctx.fillRect(hx, hy2, 4, 3); }
      else if (c === "mailbag") { ctx.fillStyle = "#6a5a3a"; ctx.fillRect(hx - 1, hy2 - 1, 4, 5); }
      else if (c === "milk") { ctx.fillStyle = "#c8c8c0"; ctx.fillRect(hx, hy2, 4, 3); ctx.fillStyle = "#ffffff"; ctx.fillRect(hx, hy2 - 2, 1, 2); ctx.fillRect(hx + 2, hy2 - 2, 1, 2); }
      else if (c === "shovel" || c === "broom" || c === "rake") { ctx.fillStyle = "#8a6a4a"; ctx.fillRect(hx + 1, hy2 - 8, 1, 12); ctx.fillStyle = c === "shovel" ? "#7a8a9a" : "#c8a050"; ctx.fillRect(hx - 1, hy2 + 3, 4, 2); }
      else if (c === "tray") { ctx.fillStyle = "#c8ccd0"; ctx.fillRect(hx - 1, hy2 - 3, 5, 1); ctx.fillStyle = "#f4f4f4"; ctx.fillRect(hx, hy2 - 5, 2, 2); }
      else if (c === "lights") { const cols = ["#ff4a3a", "#4aff6a", "#4a8aff", "#ffd84a"]; for (let k = 0; k < 6; k++) { ctx.fillStyle = cols[k % 4]; ctx.fillRect(hx + (k % 3), hy2 + Math.floor(k / 3) * 2, 1, 1); } }
      else if (c === "present") { ctx.fillStyle = "#c0392b"; ctx.fillRect(hx, hy2 - 1, 4, 4); ctx.fillStyle = "#e8c860"; ctx.fillRect(hx + 1, hy2 - 1, 1, 4); }
      else if (c === "letter") { ctx.fillStyle = "#f4f0e8"; ctx.fillRect(hx, hy2, 3, 2); }
      else if (c === "book" || c === "ledger") { ctx.fillStyle = c === "book" ? "#3a5a3a" : "#5a3a22"; ctx.fillRect(hx, hy2, 3, 3); }
      else if (c === "knitting" || c === "sewing") { ctx.fillStyle = "#c0392b"; ctx.fillRect(hx, hy2 + 1, 3, 2); ctx.fillStyle = "#c8c8c8"; ctx.fillRect(hx - 1, hy2, 1, 1); ctx.fillRect(hx + 3, hy2, 1, 1); }
      else if (c === "wrench" || c === "comb" || c === "chalk" || c === "rag" || c === "knife") { ctx.fillStyle = c === "chalk" || c === "rag" ? "#f4f4f4" : "#9aa0a8"; ctx.fillRect(hx + 1, hy2, 1, 3); }
      else if (c === "phone") { ctx.fillStyle = "#1a1a1a"; ctx.fillRect(p.face > 0 ? x + 2 : x - 3, hy + 1, 1, 3); }
      else if (c === "crate") { ctx.fillStyle = "#a8885a"; ctx.fillRect(hx - 1, hy2 - 2, 5, 4); ctx.fillStyle = "#e88a2a"; ctx.fillRect(hx, hy2 - 3, 3, 1); }
      // a bicycle under the paperboy
      if (p.biking) { ctx.fillStyle = "#1a1a1a"; ctx.fillRect(x - 5, y - 2, 3, 3); ctx.fillRect(x + 3, y - 2, 3, 3); ctx.fillStyle = "#c0392b"; ctx.fillRect(x - 3, y - 3, 7, 1); }
      // music notes while the radio plays
      if ((p.radio || p.tv) && p.arrived && p.radio) { const t = now(), q = (t * 0.7 + p.x) % 1; ctx.fillStyle = `rgba(80,60,40,${(1 - q).toFixed(2)})`; ctx.fillRect(Math.round(x + 4 + Math.sin(q * 6) * 2), Math.round(hy - 4 - q * 8), 2, 2); ctx.fillRect(Math.round(x + 5 + Math.sin(q * 6) * 2), Math.round(hy - 7 - q * 8), 1, 3); }
      p.screen = [x, hy - 2];
    }
    function drawPet(p, x, y, walking, ph) {
      const L = p.look, d = p.face;
      const dog = p.kind === "dog";
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(x - 3, y - 1, 7, 1);
      if (p.pose === "lie" || (!walking && dog && p.inside)) { ctx.fillStyle = L.coat; ctx.fillRect(x - 3, y - 3, 7, 3); ctx.fillRect(d > 0 ? x + 3 : x - 5, y - 4, 3, 3); ctx.fillStyle = L.trim; ctx.fillRect(d > 0 ? x + 4 : x - 5, y - 3, 1, 2); p.screen = [x, y - 4]; return; }
      if (walking || dog) {
        const bh = dog ? 4 : 3;
        ctx.fillStyle = L.trim; ctx.fillRect(x - 3, y - 2 + ph, 1, 2 - ph); ctx.fillRect(x + 2, y - 2 + (1 - ph), 1, 1 + ph);
        ctx.fillStyle = L.coat; ctx.fillRect(x - 3, y - 2 - bh, dog ? 8 : 7, bh);
        ctx.fillRect(d > 0 ? x + 4 : x - 6, y - 4 - bh, 3, 3);
        ctx.fillStyle = L.trim; ctx.fillRect(d > 0 ? x + 4 : x - 4, y - 4 - bh, 1, 3);
        ctx.fillStyle = "#1a1a1a"; ctx.fillRect(d > 0 ? x + 6 : x - 6, y - 3 - bh, 1, 1);
        ctx.fillStyle = L.coat; ctx.fillRect(d > 0 ? x - 4 : x + 4, y - 3 - bh - (dog ? Math.floor(now() * 6) % 2 : 0), 1, 3);
      } else {
        ctx.fillStyle = L.coat; ctx.fillRect(x - 2, y - 6, 5, 6); ctx.fillStyle = L.skin || L.trim; ctx.fillRect(d > 0 ? x + 1 : x - 1, y - 4, 2, 3);
        ctx.fillStyle = L.coat; ctx.fillRect(x - 2, y - 9, 5, 3); ctx.fillRect(x - 2, y - 10, 1, 1); ctx.fillRect(x + 2, y - 10, 1, 1);
        ctx.fillStyle = "#2a2a1a"; ctx.fillRect(x - 1, y - 8, 1, 1); ctx.fillRect(x + 1, y - 8, 1, 1);
      }
      p.screen = [x, y - 6];
    }

    // ---------------------------------------------------------------- outlines (for pointing at buildings)
    function outline(b) {
      if (b.hull) return b.hull;
      const { x, y, w, d, h } = b, top = roofTop(b) + (b.steeple ? 52 : b.cupola ? 20 : b.sign ? 12 : 0);
      const pts = [];
      for (const z of [0, h]) pts.push([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]);
      pts.push([x + w / 2, y + d / 2, top]);
      if (b.roof.type === "flat" || b.sign) pts.push([x, y, h + 4], [x + w, y + d, h + 4], [x, y + d, top], [x + w, y + d, top]);
      else if (b.roof.dir === "x") pts.push([x, y + d / 2, top], [x + w, y + d / 2, top]); else pts.push([x + w / 2, y, top], [x + w / 2, y + d, top]);
      const q = pts.map(([a, c, z]) => P(a, c, z)).sort((a, c) => a[0] - c[0] || a[1] - c[1]);
      const cross = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]);
      const half = (list) => { const out = []; for (const pt of list) { while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], pt) <= 0) out.pop(); out.push(pt); } out.pop(); return out; };
      return (b.hull = [...half(q), ...half(q.slice().reverse())]);
    }
    function inHull(hull, px, py) {
      let inside = false;
      for (let i = 0, j = hull.length - 1; i < hull.length; j = i++) {
        const [xi, yi] = hull[i], [xj, yj] = hull[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }
    R.outline = outline; R.inHull = inHull;
    const hides = (b, px, py) => px < b.x + b.w + 0.5 && py < b.y + b.d + 0.5 && !(px >= b.x && py >= b.y && px < b.x + b.w && py < b.y + b.d) && [6, 13].some((z) => inHull(outline(b), ...P(px, py, z)));
    R.hides = hides;

    // ---------------------------------------------------------------- frame
    const view = { x0: 0, y0: 0, x1: BW, y1: BH };
    R.setView = (x0, y0, x1, y1) => Object.assign(view, { x0, y0, x1, y1 });
    function drawLayered(b, fn) {
      if (b.alpha > 0.98) return fn();
      const hull = outline(b), xs = hull.map((q) => q[0]), ys = hull.map((q) => q[1]);
      const bx = Math.max(0, Math.floor(Math.min(...xs)) - 30), by = Math.max(0, Math.floor(Math.min(...ys)) - 40);
      const bw = Math.min(BW, Math.ceil(Math.max(...xs)) + 30) - bx, bh = Math.min(BH, Math.ceil(Math.max(...ys)) + 8) - by;
      const lc = layer.getContext("2d");
      lc.clearRect(bx, by, bw, bh);
      ctx = lc;
      try { fn(); } finally { ctx = mainCtx; }
      ctx.globalAlpha = b.alpha;
      ctx.drawImage(layer, bx, by, bw, bh, bx, by, bw, bh);
      ctx.globalAlpha = 1;
    }
    R.render = function render(m, cutSet) {
      lights.length = 0;
      ctx.clearRect(0, 0, BW, BH);
      ctx.drawImage(ground, 0, 0);
      for (const b of T.buildings) if (cutSet.has(b.id)) drawFloors(b);
      const items = [];
      const add = (x0, y0, x1, y1, h, draw) => {
        const l = P(x0, y1)[0], r = P(x1, y0)[0], bt = P(x1, y1)[1], top = P(x0, y0, h)[1];
        if (r < view.x0 - 40 || l > view.x1 + 40 || bt < view.y0 - 20 || top > view.y1 + 60) return;
        items.push({ x0, y0, x1, y1, sb: [l, top, r, bt], draw });
      };
      for (const b of T.buildings) {
        if (cutSet.has(b.id)) {
          for (const r of wallRuns(b)) { const t = 0.08; if (r.axis === "x") add(r.a, r.at - t, r.b, r.at + t, STUB, () => drawWallRun(b, r)); else add(r.at - t, r.a, r.at + t, r.b, STUB, () => drawWallRun(b, r)); }
          for (const f of b.furn) add(f.x + 0.05, f.y + 0.05, f.x + f.w - 0.05, f.y + f.d - 0.05, f.kind === "xtree" ? 20 : 14, () => drawFurn(f, m));
        } else {
          const extra = b.steeple ? 80 : b.marquee ? 60 : 40;
          add(b.x, b.y, b.x + b.w, b.y + b.d, b.h + (b.roof.h || 0) + extra, () => drawLayered(b, () => drawBuilding(b, m)));
        }
      }
      for (const p of T.props) {
        if (p.kind === "fence") { add(0, N - 0.3, N, N, 10, () => drawProp(p, m)); continue; }
        const tall = p.kind === "watertower" ? 110 : p.kind === "bigtree" ? 60 : p.kind === "gassign" ? 50 : 30;
        add(p.x + 0.1, p.y + 0.1, p.x + 0.9, p.y + 0.9, tall, () => drawProp(p, m));
      }
      for (const v of T.vehicles) {
        if (!v.pos || v.state === "away") continue;
        const [L, Wd] = CARS[v.kind] || CARS.sedan, ax = Math.abs(v.dir[0]) >= Math.abs(v.dir[1]);
        const w = ax ? L : Wd, d = ax ? Wd : L;
        add(v.pos[0] - w / 2, v.pos[1] - d / 2, v.pos[0] + w / 2, v.pos[1] + d / 2, 20, () => drawVehicle(v, m));
      }
      for (const p of T.people) {
        p.screen = null;
        if (p.inCar || p.inside === "away") continue;
        if (p.inside && !cutSet.has(p.inside)) continue;
        const r = p.pose === "lie" || p.pose === "bath" ? 0.4 : 0.15;
        add(p.x - r, p.y - r, p.x + r, p.y + r, 22, () => drawPerson(p));
      }
      // depth order: draw whatever is behind first
      const behind = (a, b) => {
        if (a.x1 <= b.x0) return true; if (b.x1 <= a.x0) return false;
        if (a.y1 <= b.y0) return true; if (b.y1 <= a.y0) return false;
        return a.x0 + a.y0 < b.x0 + b.y0;
      };
      const n = items.length, deps = items.map(() => []);
      for (let i = 0; i < n; i++) {
        const A = items[i].sb;
        for (let j = i + 1; j < n; j++) {
          const B = items[j].sb;
          if (A[2] < B[0] || B[2] < A[0] || A[3] < B[1] || B[3] < A[1]) continue;
          if (behind(items[i], items[j])) deps[j].push(i); else deps[i].push(j);
        }
      }
      const seen = new Uint8Array(n);
      const visit = (i) => { if (seen[i]) return; seen[i] = 1; for (const k of deps[i]) visit(k); items[i].draw(); };
      items.map((it, i) => [it.x0 + it.y0, i]).sort((a, b) => a[0] - b[0]).forEach(([, i]) => visit(i));
      // inside a cut building at night, every room with someone awake has a lamp on
      if (isNight(m)) for (const b of T.buildings) if (cutSet.has(b.id) && b.awake > 0) {
        const rooms = new Set(T.people.filter((p) => p.inside === b.id && p.pose !== "lie" && !p.inCar).map((p) => T.room[I(Math.floor(p.x), Math.floor(p.y))]).filter(Boolean));
        for (const r of rooms) { const [lx, ly] = P(r.x + r.w / 2, r.y + r.d / 2, 6); lights.push({ x: lx, y: ly, r: 26 + (r.w + r.d) * 7, c: "255,214,140", a: 1 }); }
      }
      // night
      const [alpha, tint] = sample(LIGHT, m);
      if (alpha > 0.01) {
        const dctx = dark.getContext("2d");
        dctx.globalCompositeOperation = "source-over";
        dctx.clearRect(0, 0, BW, BH);
        dctx.fillStyle = tint; dctx.globalAlpha = alpha; dctx.fillRect(0, 0, BW, BH); dctx.globalAlpha = 1;
        dctx.globalCompositeOperation = "destination-out";
        for (const Lt of lights) {
          const g = dctx.createRadialGradient(Lt.x, Lt.y, 0, Lt.x, Lt.y, Lt.r);
          g.addColorStop(0, `rgba(0,0,0,${0.9 * Lt.a})`); g.addColorStop(1, "rgba(0,0,0,0)");
          dctx.fillStyle = g; dctx.fillRect(Lt.x - Lt.r, Lt.y - Lt.r, Lt.r * 2, Lt.r * 2);
        }
        ctx.globalCompositeOperation = "source-atop";
        ctx.drawImage(dark, 0, 0);
        ctx.globalCompositeOperation = "lighter";
        const strength = alpha / 0.72;
        for (const Lt of lights) {
          const g = ctx.createRadialGradient(Lt.x, Lt.y, 0, Lt.x, Lt.y, Lt.r * 0.7);
          g.addColorStop(0, `rgba(${Lt.c},${0.32 * Lt.a * strength})`); g.addColorStop(1, `rgba(${Lt.c},0)`);
          ctx.fillStyle = g; ctx.fillRect(Lt.x - Lt.r, Lt.y - Lt.r, Lt.r * 2, Lt.r * 2);
        }
        ctx.globalCompositeOperation = "source-over";
      }
    };
    return R;
  };
})();
