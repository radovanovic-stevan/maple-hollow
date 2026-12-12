/* Maple Hollow: builds the town for one day from world.js, people.js and the day file, and runs it.
   No drawing in here: see draw.js. */
(() => {
  "use strict";
  const MH = (window.MH = window.MH || {});

  // ------------------------------------------------------------------ helpers
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const fmt = (m) => { m = ((Math.floor(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const DIRS = { "x+": [1, 0], "x-": [-1, 0], "y+": [0, 1], "y-": [0, -1] };
  const OPP = { "x+": "x-", "x-": "x+", "y+": "y-", "y-": "y+" };
  const BIT = { "x-": 1, "x+": 2, "y-": 4, "y+": 8 };
  MH.util = { hash, strHash, hm, fmt, DIRS, OPP };

  // furniture catalogue. size: [across, depth] where depth runs along `face`.
  //  bed: lie on it (slots side by side), reached from any free floor next to it
  //  seat: you sit on the tile itself; the tile stays walkable
  //  table: chairs appear on its free sides; desk: one chair on its face side
  //  counter: staff stand behind it ("counter"), customers in front ("window")
  //  use: stand (or sit) on the tile in front of it; deco: just blocks the tile
  const FURN = {
    bed2: { size: [2, 2], type: "bed", n: 2 }, bed: { size: [1, 2], type: "bed", n: 1 }, cot: { size: [1, 2], type: "bed", n: 1 },
    tub: { size: [1, 1], type: "bed", n: 1, pose: "bath" }, toilet: { size: [1, 1], type: "seat" },
    sofa: { size: [2, 1], type: "seat" }, armchair: { size: [1, 1], type: "seat" }, chair: { size: [1, 1], type: "seat" },
    stool: { size: [1, 1], type: "seat" }, bchair: { size: [1, 1], type: "seat" }, tseat: { size: [1, 1], type: "seat" },
    pew: { size: [1, 1], type: "seat" }, sdesk: { size: [1, 1], type: "seat" }, bench: { size: [1, 1], type: "seat" },
    table: { size: [1, 1], type: "table" }, table2: { size: [2, 1], type: "table" },
    desk: { size: [1, 1], type: "desk" }, tdesk: { size: [1, 1], type: "desk" },
    counter: { size: [1, 1], type: "counter" }, fountain: { size: [1, 1], type: "counter" },
    organ: { size: [1, 1], type: "use", pose: "sit" },
    stove: {}, fridge: {}, sink: {}, grill: {}, shelf: {}, freezer: {}, produce: {}, board: {}, pulpit: {}, altar: {},
    workbench: {}, lift: {}, vending: {}, file: {}, radio: {}, tv: {}, jukebox: {}, potstove: {}, popcorn: {}, magrack: {},
    pobox: {}, sacks: {}, globe: {}, bookcase: {}, dresser: {},
    xtree: { type: "deco" }, flag: { type: "deco" }, tires: { type: "deco" }, screen: { type: "deco" }, barrel: { type: "deco" },
  };
  for (const k in FURN) FURN[k] = Object.assign({ size: [1, 1], type: "use" }, FURN[k]);
  const SEAT_PROPS = new Set(["bench"]);
  MH.FURN = FURN;

  // ------------------------------------------------------------------ build the town for a day
  MH.build = function build(day) {
    const W = MH.WORLD, N = W.N, date = day.date;
    const live = (o) => (!o.from || o.from <= date) && (!o.until || o.until >= date);
    const T = {
      N, day, date, W, buildings: [], byId: {}, props: [], tiles: new Array(N * N).fill("grass"),
      bld: new Int16Array(N * N).fill(-1), room: new Array(N * N).fill(null), wall: new Uint8Array(N * N),
      furnAt: new Array(N * N).fill(null), propAt: new Array(N * N).fill(null), slots: [], problems: [],
    };
    const I = (x, y) => y * N + x;
    const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    T.I = I; T.inMap = inMap;

    // ground
    for (const [type, x0, y0, x1, y1] of W.areas) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inMap(x, y)) T.tiles[I(x, y)] = type;

    // buildings: apply mirror/flip to the plan, then move to the map
    const extraFurn = day.world && day.world.furniture ? day.world.furniture : [];
    for (const src of W.buildings) {
      if (!live(src)) continue;
      const b = Object.assign({}, src);
      const PW = b.w, PD = b.d, fx = !!(b.flip === "x"), my = !!(b.mirror === "y");
      const rect = (x, y, w, d) => [fx ? PW - x - w : x, my ? PD - y - d : y, w, d];
      const tileT = (x, y) => [fx ? PW - 1 - x : x, my ? PD - 1 - y : y];
      const faceT = (f) => ((fx && f[0] === "x") || (my && f[0] === "y") ? OPP[f] : f);
      b.rooms = src.rooms.map((r) => { const [x, y, w, d] = rect(r.x, r.y, r.w, r.d); return Object.assign({}, r, { x: b.x + x, y: b.y + y, w, d, b: b.id }); });
      const roomAt = (x, y) => b.rooms.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.d);
      // the front door
      const ds = src.door.side, da = src.door.at;
      const dt0 = ds[0] === "y" ? [da, ds === "y+" ? PD - 1 : 0] : [ds === "x+" ? PW - 1 : 0, da];
      const [dtx, dty] = tileT(...dt0);
      b.doorSide = faceT(ds);
      b.doorIn = [b.x + dtx, b.y + dty];
      b.doorOut = [b.doorIn[0] + DIRS[b.doorSide][0], b.doorIn[1] + DIRS[b.doorSide][1]];
      // furniture
      b.furn = [];
      const furnList = src.furn.concat(extraFurn.filter((f) => f[0] === b.id).map((f) => f.slice(1)));
      for (const f of furnList) {
        const [kind, x, y, face, extra = {}] = f;
        const K = FURN[kind];
        if (!K) { T.problems.push(`${b.id}: unknown furniture ${kind}`); continue; }
        const from = extra.fromKey ? b[extra.fromKey] : extra.from;
        if (extra.fromKey && !from) continue;
        if (extra.fromKey === "xmas" && b.xmasUntil && b.xmasUntil < date) continue;
        if (from && from > date) continue;
        if (extra.until && extra.until < date) continue;
        const [a, dep] = K.size;
        const w = face[0] === "y" ? a : dep, d = face[0] === "y" ? dep : a;
        const [rx, ry] = rect(x, y, w, d);
        const it = { kind, x: b.x + rx, y: b.y + ry, w, d, face: faceT(face), b: b.id, K, extra };
        it.room = roomAt(it.x, it.y);
        b.furn.push(it);
      }
      // interior doorways between rooms
      b.openEdges = new Set();
      const links = src.links || [];
      const addLink = (ra, rb, tx, ty) => {
        const A = b.rooms.find((r) => r.id === ra), Bm = b.rooms.find((r) => r.id === rb);
        if (!A || !Bm) { T.problems.push(`${b.id}: link between unknown rooms ${ra}/${rb}`); return; }
        let pair = null;
        if (tx !== undefined) {
          const [ax, ay] = tileT(tx, ty).map((v, i) => v + (i ? b.y : b.x));
          for (const dir of Object.values(DIRS)) { const nx = ax + dir[0], ny = ay + dir[1]; if (roomAt(nx, ny) === Bm && roomAt(ax, ay) === A) pair = [[ax, ay], [nx, ny]]; }
        } else {
          const cands = [];
          for (let y = A.y; y < A.y + A.d; y++) for (let x = A.x; x < A.x + A.w; x++) for (const dir of Object.values(DIRS)) { const nx = x + dir[0], ny = y + dir[1]; if (roomAt(nx, ny) === Bm) cands.push([[x, y], [nx, ny]]); }
          pair = cands[Math.floor(cands.length / 2)] || null;
        }
        if (!pair) { T.problems.push(`${b.id}: rooms ${ra} and ${rb} do not touch at the link`); return; }
        b.openEdges.add(edgeKey(pair[0], pair[1]));
      };
      for (const l of links) addLink(...l);
      if (!src.links) for (let i = 0; i < b.rooms.length; i++) for (let j = i + 1; j < b.rooms.length; j++) {
        const A = b.rooms[i], Bm = b.rooms[j];
        const touch = A.x <= Bm.x + Bm.w && Bm.x <= A.x + A.w && A.y <= Bm.y + Bm.d && Bm.y <= A.y + A.d && !((A.x + A.w === Bm.x || Bm.x + Bm.w === A.x) && (A.y + A.d === Bm.y || Bm.y + Bm.d === A.y));
        if (touch) addLink(A.id, Bm.id);
      }
      b.idx = T.buildings.length;
      b.chimneys = (b.chimney ? [b.chimney] : []).map(([u, v]) => ({ x: b.x + u + 0.5, y: b.y + v + 0.5, z: b.h + (b.roof.h || 0) * 0.7 + 4 }));
      b.lit = 0; b.tv = 0; b.radio = 0; b.paper = false; b.milk = false; b.cut = 0; b.alpha = 1;
      b.showXmas = !!(b.xmas && b.xmas <= date && (!b.xmasUntil || b.xmasUntil >= date));
      T.buildings.push(b);
      T.byId[b.id] = b;
    }
    function edgeKey(a, c) { const i1 = I(a[0], a[1]), i2 = I(c[0], c[1]); return i1 < i2 ? `${i1}|${i2}` : `${i2}|${i1}`; }
    T.edgeKey = edgeKey;

    // footprint, rooms and walls
    for (const b of T.buildings) {
      for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) {
        if (!inMap(x, y)) { T.problems.push(`${b.id} is outside the map`); continue; }
        if (T.bld[I(x, y)] !== -1) T.problems.push(`${b.id} overlaps ${T.buildings[T.bld[I(x, y)]].id} at ${x},${y}`);
        if (T.tiles[I(x, y)] === "road") T.problems.push(`${b.id} sits on a road at ${x},${y}`);
        T.bld[I(x, y)] = b.idx;
        const r = b.rooms.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.d);
        if (!r) T.problems.push(`${b.id}: tile ${x - b.x},${y - b.y} is in no room`);
        T.room[I(x, y)] = r || null;
      }
      for (const f of b.furn) {
        for (let y = f.y; y < f.y + f.d; y++) for (let x = f.x; x < f.x + f.w; x++) {
          if (T.bld[I(x, y)] !== b.idx) { T.problems.push(`${b.id}: ${f.kind} at ${x - b.x},${y - b.y} is outside the building`); continue; }
          if (T.furnAt[I(x, y)]) T.problems.push(`${b.id}: ${f.kind} overlaps ${T.furnAt[I(x, y)].kind}`);
          if (T.room[I(x, y)] !== f.room) T.problems.push(`${b.id}: ${f.kind} crosses a wall`);
          T.furnAt[I(x, y)] = f;
        }
      }
    }
    for (const b of T.buildings) {
      for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) {
        for (const [dn, [dx, dy]] of Object.entries(DIRS)) {
          const nx = x + dx, ny = y + dy;
          const inside = nx >= b.x && nx < b.x + b.w && ny >= b.y && ny < b.y + b.d;
          let blocked;
          if (!inside) blocked = !(x === b.doorIn[0] && y === b.doorIn[1] && dn === b.doorSide);
          else blocked = T.room[I(x, y)] !== T.room[I(nx, ny)] && !b.openEdges.has(edgeKey([x, y], [nx, ny]));
          if (blocked) { T.wall[I(x, y)] |= BIT[dn]; if (inMap(nx, ny)) T.wall[I(nx, ny)] |= BIT[OPP[dn]]; }
        }
      }
    }

    // props
    const extraProps = day.world && day.world.props ? day.world.props : [];
    for (const p0 of W.props.concat(extraProps)) {
      const q = Array.isArray(p0) ? Object.assign({ kind: p0[0], x: p0[1], y: p0[2] }, p0[3] || {}) : p0;
      if (!live(q)) continue;
      const p = Object.assign({}, q);
      if (!inMap(p.x, p.y)) { T.problems.push(`${p.kind} at ${p.x},${p.y} is off the map`); continue; }
      const k = I(p.x, p.y);
      if (p.kind === "fence") { T.props.push(p); continue; }
      if (T.bld[k] !== -1) T.problems.push(`${p.kind} at ${p.x},${p.y} is inside ${T.buildings[T.bld[k]].id}`);
      if (T.tiles[k] === "road") T.problems.push(`${p.kind} at ${p.x},${p.y} is on a road`);
      if (T.propAt[k]) T.problems.push(`two props on ${p.x},${p.y}`);
      T.propAt[k] = p;
      T.props.push(p);
    }
    T.lamps = T.props.filter((p) => p.kind === "lamp");

    // walking cost per tile (Infinity = blocked)
    const cost = new Float32Array(N * N);
    const GROUND = { walk: 1, path: 1, drive: 1, lot: 1.2, sand: 1.3, grass: 2.2, road: 3.2, water: 6 };
    for (let k = 0; k < N * N; k++) {
      const f = T.furnAt[k], p = T.propAt[k];
      if (T.bld[k] !== -1) cost[k] = f ? (f.K.type === "seat" ? 5 : Infinity) : 1;
      else if (p) cost[k] = SEAT_PROPS.has(p.kind) ? 5 : Infinity;
      else cost[k] = GROUND[T.tiles[k]] ?? 2;
    }
    T.cost = cost;

    // ---------------------------------------------------------------- pathfinding (Dijkstra, 4-way, walls on edges)
    const dist = new Float32Array(N * N), prev = new Int32Array(N * N), heapK = new Int32Array(N * N * 4), heapD = new Float32Array(N * N * 4);
    T.path = function path(sx, sy, tx, ty, opts = {}) {
      if (!inMap(sx, sy) || !inMap(tx, ty)) return null;
      const s = I(sx, sy), t = I(tx, ty);
      if (s === t) return [];
      dist.fill(Infinity); prev.fill(-1);
      let n = 0;
      const push = (k, d) => { let i = n++; heapK[i] = k; heapD[i] = d; while (i > 0) { const pi = (i - 1) >> 1; if (heapD[pi] <= heapD[i]) break; [heapK[i], heapK[pi]] = [heapK[pi], heapK[i]]; [heapD[i], heapD[pi]] = [heapD[pi], heapD[i]]; i = pi; } };
      const pop = () => { const k = heapK[0], d = heapD[0]; n--; if (n > 0) { heapK[0] = heapK[n]; heapD[0] = heapD[n]; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < n && heapD[l] < heapD[m]) m = l; if (r < n && heapD[r] < heapD[m]) m = r; if (m === i) break; [heapK[i], heapK[m]] = [heapK[m], heapK[i]]; [heapD[i], heapD[m]] = [heapD[m], heapD[i]]; i = m; } } return [k, d]; };
      dist[s] = 0; push(s, 0);
      const order = ["x+", "x-", "y+", "y-"];
      while (n > 0) {
        const [k, d] = pop();
        if (d > dist[k]) continue;
        if (k === t) break;
        const x = k % N, y = (k / N) | 0, wm = T.wall[k];
        for (const dn of order) {
          if (wm & BIT[dn]) continue;
          const nx = x + DIRS[dn][0], ny = y + DIRS[dn][1];
          if (!inMap(nx, ny)) continue;
          const nk = I(nx, ny);
          let c = nk === t ? Math.min(cost[nk], 4) : cost[nk];
          if (!isFinite(c)) continue;
          if (opts.ice === false && T.tiles[nk] === "water" && nk !== t) continue;
          const nd = d + c;
          if (nd < dist[nk]) { dist[nk] = nd; prev[nk] = k; push(nk, nd); }
        }
      }
      if (prev[t] === -1) return null;
      const out = [];
      for (let k = t; k !== s; k = prev[k]) out.push([k % N, (k / N) | 0]);
      return out.reverse();
    };

    // ---------------------------------------------------------------- slots: places to sit, lie, stand and work
    const walkable = (x, y) => inMap(x, y) && isFinite(cost[I(x, y)]);
    const floorFree = (x, y, b) => inMap(x, y) && T.bld[I(x, y)] === b.idx && !T.furnAt[I(x, y)];
    const addSlot = (s) => { s.id = T.slots.length; s.by = null; T.slots.push(s); return s; };
    const faceSign = (dir) => (dir === "x+" || dir === "y-" ? 1 : -1);
    for (const b of T.buildings) {
      for (const f of b.furn) {
        const K = f.K, [fdx, fdy] = DIRS[f.face];
        const base = { b: b.id, room: f.room ? f.room.id : null, kind: f.kind, furn: f, for: f.extra.for || null };
        if (K.type === "bed") {
          const along = f.face[0] === "y" ? "y" : "x";
          for (let i = 0; i < K.n; i++) {
            const cx = along === "y" ? f.x + i + 0.5 : f.x + f.w / 2, cy = along === "y" ? f.y + f.d / 2 : f.y + i + 0.5;
            // approach: the nearest free floor tile next to the bed
            let best = null, bd = 1e9;
            for (let y = f.y - 1; y <= f.y + f.d; y++) for (let x = f.x - 1; x <= f.x + f.w; x++) {
              if (x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.d) continue;
              if ((x < f.x || x >= f.x + f.w) && (y < f.y || y >= f.y + f.d)) continue;
              if (!walkable(x, y) || T.bld[I(x, y)] !== b.idx || T.room[I(x, y)] !== f.room) continue;
              const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
              if (dd < bd) { bd = dd; best = [x, y]; }
            }
            if (!best) { T.problems.push(`${b.id}: nobody can get to the ${f.kind} at ${f.x - b.x},${f.y - b.y}`); continue; }
            addSlot(Object.assign({}, base, { tile: best, pos: [cx, cy], pose: K.pose || "lie", dir: f.face, head: OPP[f.face] }));
          }
        } else if (K.type === "seat") {
          for (let y = f.y; y < f.y + f.d; y++) for (let x = f.x; x < f.x + f.w; x++) addSlot(Object.assign({}, base, { tile: [x, y], pos: [x + 0.5, y + 0.5], pose: "sit", dir: f.face }));
        } else if (K.type === "table") {
          for (let y = f.y - 1; y <= f.y + f.d; y++) for (let x = f.x - 1; x <= f.x + f.w; x++) {
            const side = x < f.x ? "x+" : x >= f.x + f.w ? "x-" : y < f.y ? "y+" : y >= f.y + f.d ? "y-" : null;
            if (!side || ((x < f.x || x >= f.x + f.w) && (y < f.y || y >= f.y + f.d))) continue;
            if (!floorFree(x, y, b) || T.room[I(x, y)] !== f.room) continue;
            addSlot(Object.assign({}, base, { tile: [x, y], pos: [x + 0.5 - DIRS[side][0] * 0.12, y + 0.5 - DIRS[side][1] * 0.12], pose: "sit", dir: side, chair: true }));
          }
        } else if (K.type === "desk") {
          const x = f.x + fdx, y = f.y + fdy;
          if (!floorFree(x, y, b)) { T.problems.push(`${b.id}: the ${f.kind} at ${f.x - b.x},${f.y - b.y} has no room for its chair`); continue; }
          addSlot(Object.assign({}, base, { tile: [x, y], pos: [x + 0.5 - fdx * 0.1, y + 0.5 - fdy * 0.1], pose: "sit", dir: OPP[f.face], chair: true }));
        } else if (K.type === "counter") {
          const bx = f.x - fdx, by = f.y - fdy, cx = f.x + fdx, cy = f.y + fdy;
          if (floorFree(bx, by, b)) addSlot(Object.assign({}, base, { kind: "counter", tile: [bx, by], pos: [bx + 0.5 + fdx * 0.15, by + 0.5 + fdy * 0.15], pose: "stand", dir: f.face, staff: true, alias: f.kind }));
          if (walkable(cx, cy) && T.bld[I(cx, cy)] === b.idx) {
            const fc = T.furnAt[I(cx, cy)];
            if (!fc) addSlot(Object.assign({}, base, { kind: "window", tile: [cx, cy], pos: [cx + 0.5 - fdx * 0.15, cy + 0.5 - fdy * 0.15], pose: "stand", dir: OPP[f.face] }));
          }
        } else if (K.type === "use") {
          const x = f.x + fdx, y = f.y + fdy;
          if (!walkable(x, y) || T.bld[I(x, y)] !== b.idx) { T.problems.push(`${b.id}: nobody can use the ${f.kind} at ${f.x - b.x},${f.y - b.y}`); continue; }
          addSlot(Object.assign({}, base, { tile: [x, y], pos: [x + 0.5 - fdx * 0.15, y + 0.5 - fdy * 0.15], pose: K.pose || "stand", dir: OPP[f.face] }));
        }
      }
    }
    // outdoor seats (benches) and a stand-in slot by each lamp
    for (const p of T.props) if (SEAT_PROPS.has(p.kind)) addSlot({ b: null, room: null, kind: p.kind, prop: p, tile: [p.x, p.y], pos: [p.x + 0.5, p.y + 0.5], pose: "sit", dir: "y+" });
    T.slotsByB = {};
    for (const s of T.slots) (T.slotsByB[s.b || "_out"] = T.slotsByB[s.b || "_out"] || []).push(s);
    T.faceSign = faceSign;

    // free floor tiles per building, for standing about
    for (const b of T.buildings) {
      b.floor = [];
      for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) if (!T.furnAt[I(x, y)]) b.floor.push([x, y]);
    }

    // ---------------------------------------------------------------- places
    T.places = {};
    for (const [id, [x, y, name]] of Object.entries(W.places)) T.places[id] = { x, y, name };

    // ---------------------------------------------------------------- roads and cars
    const roads = W.roads, exits = Object.assign({ southC: { road: "church", at: N + 3, to: "Route 42" } }, W.exits);
    T.roads = roads; T.exits = exits;
    const onRoad = (r, a) => (r.axis === "x" ? [a, r.c] : [r.c, a]);
    const along = (r, pt) => (r.axis === "x" ? pt[0] : pt[1]);
    // intersections
    const xs = Object.entries(roads).filter(([, r]) => r.axis === "x"), ys = Object.entries(roads).filter(([, r]) => r.axis === "y");
    const crossings = [];
    for (const [xi, xr] of xs) for (const [yi, yr] of ys) if (xr.c >= (yr.from ?? -99) && xr.c <= (yr.to ?? 999)) crossings.push({ pt: [yr.c, xr.c], roads: [xi, yi] });
    // nearest road for a parking spot: the road straight in front of it
    T.access = function access(tile, roadId) {
      const r = roads[roadId];
      const cx = tile[0] + 0.5, cy = tile[1] + 0.5;
      return r.axis === "x" ? [cx, r.c] : [r.c, cy];
    };
    T.nearestRoad = function nearestRoad(x, y) {
      let best = null, bd = 1e9;
      for (const [id, r] of Object.entries(roads)) {
        const d = r.axis === "x" ? Math.abs(y + 0.5 - r.c) : Math.abs(x + 0.5 - r.c);
        const a = r.axis === "x" ? x : y;
        if (r.axis === "y" && (y < (r.from ?? -99))) continue;
        if (d < bd) { bd = d; best = id; }
        void a;
      }
      return best;
    };
    // route between two road points. ends: { pt (tile centre, optional), road, at: [x,y] on the centreline }
    T.route = function route(A, B) {
      const nodes = [], key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`, idx = {};
      const add = (pt, rids) => { const k = key(pt); if (idx[k] === undefined) { idx[k] = nodes.length; nodes.push({ pt, roads: new Set(rids) }); } else rids.forEach((r) => nodes[idx[k]].roads.add(r)); return idx[k]; };
      for (const c of crossings) add(c.pt, c.roads);
      for (const e of Object.values(exits)) add(onRoad(roads[e.road], e.at), [e.road]);
      const a = add(A.at, [A.road]), bI = add(B.at, [B.road]);
      const adj = nodes.map(() => []);
      for (const [rid, r] of Object.entries(roads)) {
        const on = nodes.map((n, i) => [n, i]).filter(([n]) => n.roads.has(rid)).sort((p, q) => along(r, p[0].pt) - along(r, q[0].pt));
        for (let i = 1; i < on.length; i++) { const [n1, i1] = on[i - 1], [n2, i2] = on[i]; const d = Math.abs(along(r, n2.pt) - along(r, n1.pt)); adj[i1].push([i2, d]); adj[i2].push([i1, d]); }
      }
      const dd = nodes.map(() => Infinity), pv = nodes.map(() => -1), done = nodes.map(() => false);
      dd[a] = 0;
      for (;;) {
        let u = -1;
        for (let i = 0; i < nodes.length; i++) if (!done[i] && dd[i] < Infinity && (u < 0 || dd[i] < dd[u])) u = i;
        if (u < 0 || u === bI) break;
        done[u] = true;
        for (const [v, w] of adj[u]) if (dd[u] + w < dd[v]) { dd[v] = dd[u] + w; pv[v] = u; }
      }
      if (dd[bI] === Infinity) return null;
      const seq = [];
      for (let u = bI; u !== -1; u = pv[u]) seq.unshift(nodes[u].pt);
      // assemble the polyline: driveway legs stay centred, road legs keep to the right lane
      const pts = [], offs = [];
      const push = (p, o) => {
        if (pts.length && Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) < 1e-6) return;
        if (pts.length) offs.push(o);
        pts.push(p);
      };
      if (A.pt) push(A.pt, 0);
      seq.forEach((p, i) => push(p, i === 0 ? 0 : 0.5));
      if (B.pt) push(B.pt, 0);
      return laneOffset(pts, offs);
    };
    function laneOffset(pts, offs) {
      const right = (d) => [-d[1], d[0]];
      const dirOf = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const v = pts[i];
        const din = i > 0 ? dirOf(pts[i - 1], v) : null, dout = i < pts.length - 1 ? dirOf(v, pts[i + 1]) : null;
        const oin = i > 0 ? offs[i - 1] : 0, oout = i < pts.length - 1 ? offs[i] : 0;
        let x = v[0], y = v[1];
        if (din && dout && Math.abs(din[0] * dout[1] - din[1] * dout[0]) < 1e-6 && din[0] * dout[0] + din[1] * dout[1] > 0) {
          const r = right(din); x += r[0] * Math.max(oin, oout); y += r[1] * Math.max(oin, oout);
        } else {
          if (din) { const r = right(din); x += r[0] * oin; y += r[1] * oin; }
          if (dout) { const r = right(dout); x += r[0] * oout; y += r[1] * oout; }
        }
        out.push([x, y]);
      }
      return out;
    }
    T.exitPoint = (name) => { const e = exits[name] || exits.west; return { road: e.road, at: onRoad(roads[e.road], e.at) }; };
    T.curbFor = function curbFor(bid) {
      const b = T.byId[bid];
      const [x, y] = b.doorOut;
      const rid = T.nearestRoad(x, y), r = roads[rid];
      return { road: rid, at: r.axis === "x" ? [x + 0.5, r.c] : [r.c, y + 0.5] };
    };

    // vehicles
    T.vehicles = [];
    const homeLot = {};
    for (const v0 of W.vehicles) {
      if (!live(v0)) continue;
      const v = Object.assign({ pos: null, dir: [1, 0], state: v0.park ? "parked" : "away", occ: [], route: null, seg: 0, wait: 0 }, v0);
      if (v.park) {
        v.home = { tile: v.park, road: T.nearestRoad(v.park[0], v.park[1]) };
        v.pos = [v.park[0] + 0.5, v.park[1] + 0.5];
        const acc = T.access(v.park, v.home.road);
        v.dir = norm([acc[0] - v.pos[0], acc[1] - v.pos[1]]);
        v.tile = v.park.slice();
        homeLot[`${v.park[0]},${v.park[1]}`] = v.id;
      }
      T.vehicles.push(v);
    }
    T.vById = Object.fromEntries(T.vehicles.map((v) => [v.id, v]));
    T.lots = {};
    for (const [id, l] of Object.entries(W.lots)) T.lots[id] = { road: l.road, tiles: l.tiles.filter(([x, y]) => !homeLot[`${x},${y}`] && !T.propAt[I(x, y)]) };
    function norm(d) { const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; }
    T.norm = norm;

    // ---------------------------------------------------------------- people
    const dow = new Date(date + "T12:00:00Z").getUTCDay();
    const DAYKEY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][dow];
    const kind = day.kind || (dow === 0 ? "sunday" : dow === 6 ? "saturday" : "weekday");
    const schoolDay = day.school !== undefined ? !!day.school : kind === "weekday";
    T.dow = dow; T.dayKey = DAYKEY; T.kind = kind; T.schoolDay = schoolDay;
    const pickSched = (p) => {
      const kid = p.kind === "kid" || p.kind === "teen";
      let keys;
      if (kind === "holiday") keys = ["holiday", "sun", "sat", "week"];
      else if (kind === "sunday") keys = ["sun", "sat", "week"];
      else if (kind === "saturday") keys = ["sat", "week"];
      else if (kid && !schoolDay) keys = ["out", "sat", "week"];
      else keys = [DAYKEY, "week"];
      for (const k of keys) if (p[k]) return p[k];
      return [];
    };
    T.people = [];
    const visitors = (day.visitors || []).map((v) => Object.assign({ visitor: true }, v));
    for (const src of MH.PEOPLE.concat(visitors)) {
      if (!live(src)) continue;
      const p = Object.assign({}, src);
      let sched = pickSched(src).map((e) => Object.assign({}, e));
      const ov = day.today && day.today[p.id];
      if (ov) {
        const list = Array.isArray(ov) ? ov : ov.entries || [];
        if (!Array.isArray(ov) && ov.replace) sched = [];
        for (const e of list) {
          sched = sched.filter((x) => x.at !== e.at);
          if (!e.skip) sched.push(Object.assign({}, e));
        }
      }
      sched.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
      p.sched = sched.map((e) => ({ at: hm(e.at), label: e.do || "", steps: e.steps || [] }));
      // a little day-to-day variety: entries without a fixed partner shift by a few minutes
      const seed = strHash(date + p.id);
      p.sched.forEach((e, i) => {
        const fixed = e.steps.some((s) => s.ride || s.bus || s.with || s.follow) || /television|matinee|church|school|bus|choir|Strand/i.test(e.label);
        if (fixed || i === 0) return;
        const prevAt = p.sched[i - 1].at, nextAt = i + 1 < p.sched.length ? p.sched[i + 1].at : 1440;
        const j = Math.round((hash(seed, i) - 0.5) * 8);
        if (e.at + j > prevAt + 2 && e.at + j < nextAt - 2) e.at += j;
      });
      p.speed = p.kind === "dog" ? 2.6 : p.kind === "cat" ? 2 : p.kind === "kid" ? 1.9 : p.kind === "elder" ? 1.15 : 1.6;
      T.people.push(p);
    }
    T.pById = Object.fromEntries(T.people.map((p) => [p.id, p]));
    // beds: couples share the double bed, children take the single beds in age order
    for (const b of T.buildings) {
      const folk = T.people.filter((p) => p.home === b.id && p.kind !== "dog" && p.kind !== "cat").sort((a, c) => (c.age || 0) - (a.age || 0));
      const beds = (T.slotsByB[b.id] || []).filter((s) => s.kind === "bed2" || s.kind === "bed" || s.kind === "cot");
      const doubles = beds.filter((s) => s.kind === "bed2"), singles = beds.filter((s) => s.kind !== "bed2");
      const free = (list) => list.find((q) => !q.owner);
      const give = (p, s) => { if (s) { s.owner = p.id; p.bed = s.id; } };
      folk.filter((p) => !p.kind).forEach((p, i) => give(p, doubles[i] && !doubles[i].owner ? doubles[i] : free(singles) || free(doubles)));
      folk.filter((p) => p.kind === "elder").forEach((p) => give(p, free(singles) || free(doubles)));
      folk.filter((p) => p.kind === "kid" || p.kind === "teen").forEach((p) => give(p, free(singles) || free(doubles)));
      // a grandparent without a bed gets the sofa
      for (const p of folk) if (p.bed === undefined) { const s = (T.slotsByB[b.id] || []).find((q) => q.kind === "sofa" && !q.owner); if (s) { s.owner = p.id; p.bed = s.id; } }
    }
    return T;
  };
})();
