/* Maple Hollow: the simulation. People follow their schedules, walk, sit, drive and ride the bus. */
(() => {
  "use strict";
  const MH = (window.MH = window.MH || {});
  const { hash, strHash, DIRS, OPP } = MH.util;

  MH.Sim = function Sim(T) {
    const N = T.N, I = T.I, day = T.day;
    const S = { min: 0, T, events: [], log: [] };
    const CAR_SPEED = 6, BIKE = 3.4;

    // ---------------------------------------------------------------- text
    const tvFor = (b, m) => {
      const list = (day.tv || []).filter((e) => MH.util.hm(e.at) <= m && m < MH.util.hm(e.end || e.at) + (e.end ? 0 : 30));
      if (!list.length) return null;
      const pref = (b && b.tvPref) || ["CBS", "NBC", "ABC"].sort((a, c) => hash(strHash((b ? b.id : "") + a), 3) - hash(strHash((b ? b.id : "") + c), 3));
      for (const net of pref) { const e = list.find((q) => q.net === net); if (e) return e; }
      return list[0];
    };
    S.tvFor = tvFor;
    const fill = (text, p) => text.replace(/\{(\w+)\}/g, (_, k) => {
      if (k === "headline") return (day.paper && day.paper.headline) || "Nothing in the paper today";
      if (k === "song") return (day.radio && day.radio.song) || "a song";
      if (k === "artist") return (day.radio && day.radio.artist) || "somebody";
      if (k === "movie") return (day.movie && day.movie.title) || "a picture";
      if (k === "temp") return day.weather && day.weather.high !== undefined ? `${day.weather.high} degrees` : "cold";
      if (k === "show") { const e = tvFor(T.byId[p.inside], S.min % 1440); return e ? e.show : "the television"; }
      return k;
    });
    const say = (p, text, dur = 3600) => { if (text) p.bubble = { text: fill(text, p), t: performance.now(), dur }; };
    S.say = say;

    // ---------------------------------------------------------------- reservations
    const resv = new Map(); // tile index -> person id
    const release = (p) => {
      if (p.slot) { if (p.slot.by === p.id) p.slot.by = null; p.slot = null; }
      if (p.resTile !== undefined) { if (resv.get(p.resTile) === p.id) resv.delete(p.resTile); p.resTile = undefined; }
    };
    const reserveTile = (p, x, y) => { const k = I(x, y); resv.set(k, p.id); p.resTile = k; };
    const tileBusy = (x, y, p) => { const o = resv.get(I(x, y)); return o && o !== p.id; };

    // ---------------------------------------------------------------- where is "x"?
    function bidOf(p, name) { return name === "home" ? p.home : name === "work" ? p.work : name; }
    function resolve(p, addr) {
      if (Array.isArray(addr)) return { tile: addr, pos: [addr[0] + 0.5, addr[1] + 0.5], pose: "stand", name: "the street" };
      if (addr.startsWith("door:")) { const b = T.byId[bidOf(p, addr.slice(5))]; if (!b) return null; return { tile: b.doorOut, pos: [b.doorOut[0] + 0.5, b.doorOut[1] + 0.5], pose: "stand", name: b.name, dir: OPP[b.doorSide] }; }
      if (T.places[addr]) return placeTarget(p, T.places[addr]);
      let [head, kind] = addr.split(":");
      let [bname, room] = head.split("@");
      const b = T.byId[bidOf(p, bname)];
      if (!b) return null;
      if (kind) {
        let list = (T.slotsByB[b.id] || []).filter((s) => (!room || s.room === room));
        if (kind === "bed") {
          const own = p.bed !== undefined ? T.slots[p.bed] : null;
          if (own && own.b === b.id && (!own.by || own.by === p.id)) return slotTarget(own, b);
          list = list.filter((s) => s.kind === "bed" || s.kind === "bed2" || s.kind === "cot");
        } else list = list.filter((s) => s.kind === kind || s.alias === kind);
        const mine = list.find((s) => s.by === p.id);
        if (mine) return slotTarget(mine, b);
        const free = list.filter((s) => !s.by && !tileBusy(s.tile[0], s.tile[1], p));
        if (free.length) {
          const pref = free.filter((s) => s.owner === p.id || (s.for && s.for.includes(p.id)));
          const pool = pref.length ? pref : free.filter((s) => !s.owner || s.owner === p.id).length ? free.filter((s) => !s.owner || s.owner === p.id) : free;
          const pick = pool[Math.floor(hash(strHash(p.id), strHash(b.id + kind)) * pool.length)];
          return slotTarget(pick, b);
        }
        // everything taken: stand somewhere near the first one
        if (list.length) return floorTarget(p, b, list[0].room);
        return floorTarget(p, b, room);
      }
      return floorTarget(p, b, room || (bname === "home" ? "living" : null));
    }
    function slotTarget(s, b) { return { tile: s.tile, pos: s.pos, pose: s.pose, slot: s, dir: s.dir, name: b ? b.name : "the bench", b }; }
    function floorTarget(p, b, room) {
      let tiles = b.floor.filter(([x, y]) => !room || (T.room[I(x, y)] && T.room[I(x, y)].id === room));
      if (!tiles.length) tiles = b.floor;
      const occupied = new Set(T.slots.filter((s) => s.by && s.by !== p.id && s.b === b.id).map((s) => I(...s.tile)));
      const free = tiles.filter(([x, y]) => !tileBusy(x, y, p) && !occupied.has(I(x, y)) && !(T.furnAt[I(x, y)]));
      const pool = free.length ? free : tiles;
      const seed = strHash(p.id + b.id + (room || ""));
      const t = pool.slice().sort((a, c) => hash(seed, I(...a)) - hash(seed, I(...c)))[0];
      const rm = T.room[I(...t)];
      return { tile: t, pos: [t[0] + 0.5, t[1] + 0.5], pose: "stand", name: rm && room ? `${b.name}, ${rm.name}` : b.name, b, floor: true, room: rm ? rm.id : null };
    }
    function placeTarget(p, pl) {
      const seed = strHash(p.id + pl.name);
      let best = null, bd = 1e9;
      for (let r = 0; r <= 3 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = pl.x + dx, y = pl.y + dy;
        if (!T.inMap(x, y) || T.bld[I(x, y)] !== -1 || T.propAt[I(x, y)] || !isFinite(T.cost[I(x, y)]) || T.tiles[I(x, y)] === "road") continue;
        if (tileBusy(x, y, p)) continue;
        const d = Math.hypot(dx, dy) + hash(seed, I(x, y)) * 0.9;
        if (d < bd) { bd = d; best = [x, y]; }
      }
      if (!best) best = [pl.x, pl.y];
      return { tile: best, pos: [best[0] + 0.5, best[1] + 0.5], pose: "stand", name: pl.name, outdoor: true, place: pl };
    }
    S.resolve = resolve;

    // ---------------------------------------------------------------- plans
    function expand(steps, p) {
      const out = [];
      for (const s of steps) {
        if (s.paper) {
          s.paper.forEach((bid, i) => out.push({ go: `door:${bid}`, bike: true, carry: i === 0 ? "papers" : undefined, act: "paper", say: i % 3 === 0 ? "Paper!" : undefined, stay: 0.4 }));
        } else if (s.mail) {
          s.mail.forEach((bid, i) => out.push({ go: `door:${bid}`, carry: i === 0 ? "mailbag" : undefined, act: "mail", say: i % 2 === 0 ? "Mail!" : undefined, stay: 1 }));
        } else if (s.milk) {
          s.milk.forEach((bid) => { out.push({ drive: `curb:${bid}`, car: "milk" }); out.push({ go: `door:${bid}`, carry: "milk", act: "milk", stay: 1, say: hash(strHash(bid), 7) < 0.4 ? "Milkman!" : undefined }); });
          out.push({ walkback: true });
        } else out.push(s);
      }
      return out;
    }
    function entryIndex(p, m) {
      // out-of-towners are simply away until their first entry of the day
      if (p.home === "away" && (!p.sched.length || m < p.sched[0].at)) return -1;
      let idx = p.sched.length - 1;
      for (let i = 0; i < p.sched.length; i++) if (p.sched[i].at <= m) idx = i;
      return idx;
    }
    function startEntry(p, idx) {
      p.entry = idx;
      const e = p.sched[idx];
      if (!e) { p.plan = []; p.si = 0; p.doing = p.home === "away" ? "Out of town" : "At home"; return; }
      p.plan = expand(e.steps, p);
      p.si = 0; p.tgt = null; p.path = null; p.wait = 0; p.hold = false; p.drv = null; p.rd = null; p.bs = null; p.fol = null; p.stepDone = false;
      p.doing = e.label;
      p.tv = p.radio = p.chat = false;
    }

    // ---------------------------------------------------------------- people: movement
    const curTile = (p) => [Math.floor(p.x), Math.floor(p.y)];
    function setInside(p) {
      const [x, y] = curTile(p);
      const k = T.inMap(x, y) ? T.bld[I(x, y)] : -1;
      p.inside = k >= 0 ? T.buildings[k].id : null;
    }
    function walk(p, budget) {
      const sp = (p.biking ? BIKE : p.speed) * (T.tiles[I(...curTile(p))] === "water" ? 0.8 : 1);
      while (budget > 0 && p.path && p.path.length) {
        const [tx, ty] = p.path[0];
        const dx = tx + 0.5 - p.x, dy = ty + 0.5 - p.y, dist = Math.hypot(dx, dy);
        const can = budget * sp;
        if (dx > 0.01 || dy < -0.01) p.face = 1; if (dx < -0.01 || dy > 0.01) p.face = -1;
        p.moveDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "x+" : "x-") : dy > 0 ? "y+" : "y-";
        if (dist <= can) {
          p.x = tx + 0.5; p.y = ty + 0.5; budget -= dist / sp; p.path.shift(); p.step += 1;
          setInside(p);
          doorstep(p, tx, ty);
        } else { p.x += (dx / dist) * can; p.y += (dy / dist) * can; p.step += can; budget = 0; }
      }
      return budget;
    }
    function doorstep(p, x, y) {
      const b = T.byId[p.home];
      if (!b || p.kind === "dog" || p.kind === "cat") return;
      const onStep = (x === b.doorOut[0] && y === b.doorOut[1]) || (x === b.doorIn[0] && y === b.doorIn[1]);
      if (!onStep) return;
      if (b.paper && S.min % 1440 > 360) { b.paper = false; if (!p.carry) p.carry = "paper"; say(p, "Paper's here"); }
      if (b.milk && S.min % 1440 > 330) { b.milk = false; if (!p.carry) p.carry = "milk"; }
    }
    function headTo(p, tgt) {
      const from = curTile(p);
      p.path = T.path(from[0], from[1], tgt.tile[0], tgt.tile[1]);
      if (!p.path) { S.problem(`${p.id} cannot walk from ${from} to ${tgt.tile} (${tgt.name})`); p.path = []; p.x = tgt.tile[0] + 0.5; p.y = tgt.tile[1] + 0.5; setInside(p); S.stuck = (S.stuck || 0) + 1; }
      p.pose = "stand";
    }
    function leaveSeat(p) {
      // step off a bed, a sofa or a stool back onto the tile we came from
      const [x, y] = curTile(p);
      if ((p.pose !== "stand" || !T.inMap(x, y) || !isFinite(T.cost[I(x, y)])) && p.standTile) { p.x = p.standTile[0] + 0.5; p.y = p.standTile[1] + 0.5; }
      p.pose = "stand";
    }
    function arrive(p, s, tgt) {
      p.standTile = tgt.tile;
      p.x = tgt.pos[0]; p.y = tgt.pos[1];
      p.pose = tgt.pose;
      if (tgt.dir) { p.face = T.faceSign(tgt.dir); p.lookDir = tgt.dir; }
      if (s.act) act(p, s, tgt);
      if (s.say) say(p, s.say);
      p.tv = !!s.tv; p.radio = !!s.radio; p.chat = !!s.chat;
      p.nextChat = S.min + 4 + hash(strHash(p.id), Math.floor(S.min)) * 8;
      p.wander = s.wander !== undefined ? s.wander : (tgt.floor || (tgt.outdoor && (p.kind === "kid" || p.kind === "dog"))) && !tgt.slot;
      p.wanderNext = S.min + 3 + hash(strHash(p.id), 11) * 5;
      p.anchor = tgt;
    }
    function act(p, s, tgt) {
      const bid = typeof s.go === "string" && s.go.startsWith("door:") ? s.go.slice(5) : tgt.b ? tgt.b.id : null;
      const b = bid ? T.byId[bid] : null;
      if (s.act === "paper" && b) b.paper = true;
      if (s.act === "milk" && b) b.milk = true;
      if (s.act === "mail" && b) b.mail = (b.mail || 0) + 1;
      if (s.act === "bell") S.events.push({ kind: "bell", t: performance.now() });
    }

    // ---------------------------------------------------------------- people: the step machine
    const occupants = (v) => T.people.filter((q) => q.inCar === v.id);
    function getOut(p, v) {
      p.inCar = null;
      const [cx, cy] = v.pos;
      let best = null, bd = 1e9;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
        if (!T.inMap(x, y) || !isFinite(T.cost[I(x, y)]) || T.bld[I(x, y)] !== -1) continue;
        const road = T.tiles[I(x, y)] === "road" ? 3 : 0;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + road + hash(strHash(p.id), I(x, y)) * 0.6;
        if (d < bd) { bd = d; best = [x, y]; }
      }
      const t = best || [Math.floor(cx), Math.floor(cy)];
      p.x = t[0] + 0.5; p.y = t[1] + 0.5; p.inside = null; p.pose = "stand";
    }
    function lotPick(lotId, near) {
      const lot = T.lots[lotId];
      if (!lot) return null;
      const taken = new Set(T.vehicles.filter((v) => v.tile && v.state !== "away").map((v) => `${v.tile[0]},${v.tile[1]}`).concat(T.vehicles.filter((v) => v.dest && v.dest.tile).map((v) => `${v.dest.tile[0]},${v.dest.tile[1]}`)));
      const nb = near && T.byId[near] ? T.byId[near].doorOut : lot.tiles[0];
      const free = lot.tiles.filter(([x, y]) => !taken.has(`${x},${y}`)).sort((a, c) => Math.hypot(a[0] - nb[0], a[1] - nb[1]) - Math.hypot(c[0] - nb[0], c[1] - nb[1]));
      return free[0] ? { tile: free[0], road: lot.road } : null;
    }
    function carEnd(v) {
      if (v.state === "away") return T.exitPoint(v.exit);
      if (v.tile) { const road = v.tileRoad || T.nearestRoad(v.tile[0], v.tile[1]); return { pt: [v.tile[0] + 0.5, v.tile[1] + 0.5], road, at: T.access(v.tile, road) }; }
      const road = v.curbRoad; const r = T.roads[road];
      return { road, at: r.axis === "x" ? [v.pos[0], r.c] : [r.c, v.pos[1]] };
    }
    function destFor(v, spec, near) {
      if (spec === "away" || (spec === "home" && !v.home)) return { type: "away", end: T.exitPoint(v.exit) };
      if (spec === "home") return { type: "park", tile: v.home.tile, road: v.home.road, end: { pt: [v.home.tile[0] + 0.5, v.home.tile[1] + 0.5], road: v.home.road, at: T.access(v.home.tile, v.home.road) } };
      if (spec.startsWith("lot:")) {
        const l = lotPick(spec.slice(4), near);
        if (!l) return { type: "curb", end: T.curbFor(near || "townhall"), road: T.curbFor(near || "townhall").road };
        return { type: "park", tile: l.tile, road: l.road, end: { pt: [l.tile[0] + 0.5, l.tile[1] + 0.5], road: l.road, at: T.access(l.tile, l.road) } };
      }
      if (spec.startsWith("curb:")) { const c = T.curbFor(spec.slice(5)); return { type: "curb", end: c, road: c.road }; }
      return null;
    }
    function depart(v, dest, driver) {
      const route = T.route(carEnd(v), dest.end);
      if (!route) return false;
      if (v.state === "away") { v.pos = route[0].slice(); }
      v.route = route; v.seg = 0; v.state = "driving"; v.dest = dest; v.driver = driver ? driver.id : null; v.tile = null; v.blockT = 0;
      return true;
    }
    S.depart = depart;
    function carArrive(v) {
      const d = v.dest;
      v.route = null;
      const occ = occupants(v);
      if (d.type === "away") {
        v.state = "away"; v.pos = null; v.tile = null;
        for (const q of occ) { q.inCar = null; q.inside = "away"; q.awayIn = v.id; release(q); finishRide(q, v); }
      } else {
        v.state = "parked";
        if (d.type === "park") { v.tile = d.tile.slice(); v.tileRoad = d.road; v.pos = [d.tile[0] + 0.5, d.tile[1] + 0.5]; }
        else { v.tile = null; v.curbRoad = d.road; }
        for (const q of occ) { getOut(q, v); finishRide(q, v); }
      }
      v.dest = null;
    }
    function finishRide(q, v) {
      const s = q.plan && q.plan[q.si];
      if (s && (s.drive || s.ride || s.bus)) q.stepDone = true;
    }

    function updatePerson(p, dt) {
      const m = S.min % 1440;
      const idx = entryIndex(p, m);
      if (idx !== p.entry) {
        const v = p.inCar ? T.vById[p.inCar] : null;
        // someone in a moving car finishes the ride first
        if (!(v && (v.state === "driving" || v.state === "stopped"))) {
          if (v) getOut(p, v);
          release(p); leaveSeat(p); startEntry(p, idx);
        }
      }
      let budget = dt;
      for (let guard = 0; guard < 12 && budget > 0; guard++) {
        const s = p.plan[p.si];
        if (!s) { idle(p, budget); return; }
        if (p.stepDone) { p.stepDone = false; endStep(p); continue; }
        if (s.loop) { p.si = 0; continue; }
        if (s.wait) { if (p.wait <= 0 && !p.waiting) { p.wait = s.wait; p.waiting = true; } const u = Math.min(p.wait, budget); p.wait -= u; budget -= u; if (p.wait > 0) return; p.waiting = false; endStep(p); continue; }
        if (s.walkback) { endStep(p); continue; }
        if (s.go !== undefined) { budget = doGo(p, s, budget); if (budget < 0) return; continue; }
        if (s.drive) { budget = doDrive(p, s, budget); if (budget < 0) return; continue; }
        if (s.ride) { budget = doRide(p, s, budget); if (budget < 0) return; continue; }
        if (s.bus) { budget = doBus(p, s, budget); if (budget < 0) return; continue; }
        if (s.follow) { budget = doFollow(p, s, budget); if (budget < 0) return; continue; }
        if (s.act) { act(p, s, {}); endStep(p); continue; }
        endStep(p);
      }
    }
    function endStep(p) { p.si++; p.tgt = null; p.path = null; p.wait = 0; p.drv = null; p.rd = null; p.bs = null; p.fol = null; p.biking = false; p.waiting = false; p.hold = false; p.tv = p.radio = p.chat = false; }
    function idle(p, budget) {
      // standing about: wander a little, chat, the telly
      if (p.wander && p.anchor && !p.inCar && p.inside !== "away") {
        if (p.path && p.path.length) { walk(p, budget); if (!p.path.length) { p.pose = "stand"; } return; }
        if (S.min >= p.wanderNext) {
          p.wanderNext = S.min + 4 + hash(strHash(p.id), Math.floor(S.min)) * 6;
          const a = p.anchor;
          let opts;
          if (a.floor && a.b) opts = a.b.floor.filter(([x, y]) => (!a.room || (T.room[I(x, y)] && T.room[I(x, y)].id === a.room)) && !tileBusy(x, y, p) && !T.slots.some((q) => q.by && q.by !== p.id && q.tile[0] === x && q.tile[1] === y));
          else if (a.outdoor) { opts = []; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = a.place.x + dx, y = a.place.y + dy; if (T.inMap(x, y) && T.bld[I(x, y)] === -1 && !T.propAt[I(x, y)] && isFinite(T.cost[I(x, y)]) && T.tiles[I(x, y)] !== "road" && !tileBusy(x, y, p)) opts.push([x, y]); } }
          if (opts && opts.length) {
            const t = opts[Math.floor(hash(strHash(p.id), Math.floor(S.min * 7)) * opts.length)];
            if (p.resTile !== undefined && resv.get(p.resTile) === p.id) resv.delete(p.resTile);
            reserveTile(p, t[0], t[1]);
            const from = curTile(p);
            p.path = T.path(from[0], from[1], t[0], t[1]) || [];
          }
        }
      }
      if (p.chat && S.min >= p.nextChat) {
        p.nextChat = S.min + 5 + hash(strHash(p.id), Math.floor(S.min * 3)) * 9;
        const own = (day.talk && day.talk[p.id]) || [], all = (day.talk && day.talk["*"]) || [];
        const pool = own.concat(own, all);
        if (pool.length && !(p.bubble && performance.now() - p.bubble.t < p.bubble.dur)) say(p, pool[Math.floor(hash(strHash(p.id + day.date), Math.floor(S.min)) * pool.length)], 4200);
      }
    }
    function doGo(p, s, budget) {
      if (!p.tgt) {
        if (p.inside === "away") {
          const v = p.car ? T.vById[p.car] : null;
          if (v && v.state === "away" && p.home !== "away") { p.plan.splice(p.si, 0, { drive: "home" }); return budget; }
          if (p.home === "away" && !v) { endStep(p); return budget; }
          // walk in from the edge of town
          const e = T.exitPoint(p.exit || "west");
          const x = Math.max(0, Math.min(N - 1, Math.floor(e.at[0]))), y = Math.max(0, Math.min(N - 1, Math.floor(e.at[1]) + 2));
          p.x = x + 0.5; p.y = y + 0.5; p.inside = null;
        }
        if (p.inCar) { const v = T.vById[p.inCar]; if (v.state === "driving") return -1; getOut(p, v); }
        const tgt = resolve(p, s.go);
        if (!tgt) { S.problem(`${p.id}: unknown place ${s.go}`); endStep(p); return budget; }
        release(p); leaveSeat(p);
        if (tgt.slot) { tgt.slot.by = p.id; p.slot = tgt.slot; }
        reserveTile(p, tgt.tile[0], tgt.tile[1]);
        p.tgt = tgt; p.going = tgt.name;
        if (s.carry !== undefined) p.carry = s.carry;
        p.biking = !!s.bike;
        headTo(p, tgt);
        p.arrived = false;
      }
      if (!p.arrived) {
        budget = walk(p, budget);
        if (p.path && p.path.length) return -1;
        p.arrived = true;
        p.biking = false;
        arrive(p, s, p.tgt);
        const last = p.si === p.plan.length - 1;
        p.wait = s.stay !== undefined ? s.stay : last ? Infinity : 0;
      }
      // staying
      if (p.wait > 0) {
        const u = Math.min(p.wait, budget);
        p.wait -= u; budget -= u;
        idle(p, u);
        if (p.wait > 0) return -1;
      }
      if (p.path && p.path.length) { budget = walk(p, budget); if (p.path.length) return -1; }
      endStep(p);
      return budget;
    }
    function doDrive(p, s, budget) {
      const v = T.vById[s.car || p.car];
      if (!v) { endStep(p); return budget; }
      if (!p.drv) {
        if (p.inside === "away") {
          if (s.drive === "away") { endStep(p); return budget; }
          if (v.state === "away") {
            const dest = destFor(v, s.drive, s.near);
            if (!dest) { endStep(p); return budget; }
            for (const q of T.people) if (q.inside === "away" && q.awayIn === v.id && q !== p) q.inCar = v.id;
            p.inCar = v.id; p.inside = null; p.awayIn = null;
            for (const q of occupants(v)) { q.inside = null; q.awayIn = null; }
            if (!depart(v, dest, p)) { carArrive(Object.assign(v, { dest: { type: "away" } })); endStep(p); return budget; }
            p.drv = { phase: "driving" };
            return -1;
          }
          // the car is in town but the driver is not: they walk in from the edge
          p.inside = null; p.x = v.pos[0]; p.y = v.pos[1];
        }
        if (v.state === "driving" || v.state === "away") { endStep(p); return budget; }
        if (s.drive === "home" && v.tile && v.home && v.tile[0] === v.home.tile[0] && v.tile[1] === v.home.tile[1] && !p.inCar) { endStep(p); return budget; }
        release(p); leaveSeat(p);
        if (p.inCar === v.id) p.drv = { phase: "boarded", t0: S.min };
        else {
          const t = v.tile || [Math.floor(v.pos[0]), Math.floor(v.pos[1])];
          p.drv = { phase: "walk" };
          p.tgt = { tile: t, pos: [t[0] + 0.5, t[1] + 0.5], pose: "stand", name: "the car" }; p.going = "the car";
          if (s.carry !== undefined) p.carry = s.carry;
          headTo(p, p.tgt);
        }
      }
      if (p.drv.phase === "walk") {
        budget = walk(p, budget);
        if (p.path && p.path.length) return -1;
        if (v.state !== "parked") { endStep(p); return budget; }
        p.inCar = v.id; p.drv = { phase: "boarded", t0: S.min };
      }
      if (p.drv.phase === "boarded") {
        const want = (s.with || []).map((id) => T.pById[id]).filter((q) => q && q.inside !== "away");
        const ready = want.every((q) => q.inCar === v.id) || S.min - p.drv.t0 > 15;
        if (!ready) return -1;
        const dest = destFor(v, s.drive, s.near);
        if (!dest || !depart(v, dest, p)) { getOut(p, v); endStep(p); return budget; }
        p.drv.phase = "driving";
        return -1;
      }
      return -1; // driving: the car's arrival finishes the step
    }
    function doRide(p, s, budget) {
      const d = T.pById[s.ride];
      if (!d) { endStep(p); return budget; }
      const ds = d.plan && d.plan[d.si];
      const v = T.vById[(ds && ds.drive && ds.car) || d.car];
      if (!v) { endStep(p); return budget; }
      if (!p.rd) {
        if (p.inCar === v.id) { p.rd = { phase: "in", t0: S.min }; return -1; }
        if (p.inside === "away") { if (p.awayIn === v.id) { p.rd = { phase: "away" }; return -1; } endStep(p); return budget; }
        if (v.state !== "parked") { endStep(p); return budget; }
        release(p); leaveSeat(p);
        const t = v.tile || [Math.floor(v.pos[0]), Math.floor(v.pos[1])];
        p.rd = { phase: "walk" };
        p.tgt = { tile: t, pos: [t[0] + 0.5, t[1] + 0.5], pose: "stand", name: "the car" }; p.going = `${d.name.split(" ")[0]}'s car`;
        headTo(p, p.tgt);
      }
      if (p.rd.phase === "walk") {
        budget = walk(p, budget);
        if (p.path && p.path.length) return -1;
        if (v.state !== "parked") { endStep(p); return budget; }
        p.inCar = v.id; p.rd = { phase: "in", t0: S.min };
      }
      if (p.rd.phase === "in" && v.state === "parked" && S.min - p.rd.t0 > 45) { getOut(p, v); endStep(p); return budget; }
      return -1;
    }
    function doBus(p, s, budget) {
      const bus = T.vById.bus;
      if (!bus) { endStep(p); return budget; }
      if (!p.bs) {
        if (p.inside === "away") { if (p.awayIn === "bus") { p.bs = { phase: "away" }; return -1; } endStep(p); return budget; }
        p.bs = { phase: "wait", t0: S.min };
      }
      if (p.bs.phase === "wait") {
        if (bus.state === "stopped" && bus.stopPt && Math.hypot(p.x - bus.stopPt[0], p.y - bus.stopPt[1]) < 5) { release(p); p.inCar = "bus"; p.bs.phase = "in"; }
        else if (bus.state === "away" && S.min - p.bs.t0 > 6 && p.bs.seen) {
          // missed it: somebody gives them a lift, which we don't get to see
          say(p, "Missed the bus! Getting a ride", 3000);
          release(p); leaveSeat(p);
          p.inside = "away"; p.awayIn = "bus"; p.bs.phase = "away"; p.x = 0; p.y = 0;
        }
        else if (S.min - p.bs.t0 > 90) { endStep(p); return budget; }
        if (bus.state !== "away") p.bs.seen = true;
      }
      return -1;
    }
    function doFollow(p, s, budget) {
      const t = T.pById[s.follow];
      if (!p.fol) { release(p); leaveSeat(p); p.fol = { t0: S.min, next: 0 }; }
      if (!t || S.min - p.fol.t0 > (s.mins || 60) || t.inCar || t.inside === "away") { endStep(p); return budget; }
      if (S.min >= p.fol.next) {
        p.fol.next = S.min + 0.7;
        const [tx, ty] = curTile(t), [fx, fy] = curTile(p);
        if (Math.abs(tx - fx) + Math.abs(ty - fy) > 1) { const path = T.path(fx, fy, tx, ty); p.path = path ? path.slice(0, -1) : []; } else p.path = [];
      }
      budget = walk(p, budget);
      if (!p.path || !p.path.length) { if (Math.random() < 0.002 && p.kind === "dog") say(p, "Woof!", 1500); }
      return -1;
    }

    // ---------------------------------------------------------------- vehicles
    function updateVehicle(v, dt) {
      if (v.bus && v.state !== "driving" && v.state !== "stopped") busTrips(v);
      if (v.state === "stopped") {
        v.stopWait -= dt;
        if (v.stopWait <= 0) {
          const end = T.exitPoint(v.trip.to);
          v.route = T.route({ road: v.bus.stop.road, at: v.stopAt }, end);
          v.seg = 0; v.state = "driving"; v.dest = { type: "away", end }; v.pos = v.route[0].slice();
        }
        return;
      }
      if (v.state !== "driving") return;
      // keep a gap to the car ahead
      const ahead = T.vehicles.some((o) => {
        if (o === v || !o.pos || o.state === "away" || (o.state === "parked" && o.tile)) return false;
        const rx = o.pos[0] - v.pos[0], ry = o.pos[1] - v.pos[1];
        const fwd = rx * v.dir[0] + ry * v.dir[1], side = Math.abs(rx * v.dir[1] - ry * v.dir[0]);
        return fwd > 0.2 && fwd < (v.bus || o.bus ? 2.6 : 1.8) && side < 0.35;
      });
      if (ahead && (v.blockT = (v.blockT || 0) + dt) < 3) return;
      if (!ahead) v.blockT = 0;
      let budget = dt * CAR_SPEED;
      const r = v.route;
      while (budget > 0 && v.seg < r.length - 1) {
        const b = r[v.seg + 1];
        const dx = b[0] - v.pos[0], dy = b[1] - v.pos[1], d = Math.hypot(dx, dy);
        const left = remaining(v);
        const sp = left < 2.5 ? 0.45 : 1;
        if (d > 1e-6) v.dir = [dx / d, dy / d];
        if (d <= budget * sp) { v.pos = b.slice(); budget -= d / sp; v.seg++; }
        else { v.pos[0] += (dx / d) * budget * sp; v.pos[1] += (dy / d) * budget * sp; budget = 0; }
      }
      for (const q of occupants(v)) { q.x = v.pos[0]; q.y = v.pos[1]; }
      if (v.seg >= r.length - 1) {
        if (v.dest && v.dest.type === "stop") { busStop(v); return; }
        carArrive(v);
      }
    }
    function remaining(v) { let s = 0, p = v.pos; for (let i = v.seg + 1; i < v.route.length; i++) { s += Math.hypot(v.route[i][0] - p[0], v.route[i][1] - p[1]); p = v.route[i]; } return s; }
    function busTrips(v) {
      if (v.bus.school && !T.schoolDay) return;
      const m = S.min % 1440;
      for (const trip of v.bus.trips) {
        const at = MH.util.hm(trip.at);
        if (trip.done || m < at || m > at + 30) continue;
        trip.done = true;
        const r = T.roads[v.bus.stop.road];
        v.stopAt = r.axis === "x" ? [v.bus.stop.at + 0.5, r.c] : [r.c, v.bus.stop.at + 0.5];
        v.route = T.route(T.exitPoint(trip.from), { road: v.bus.stop.road, at: v.stopAt });
        v.seg = 0; v.pos = v.route[0].slice(); v.state = "driving"; v.trip = trip; v.dest = { type: "stop" };
        for (const q of T.people) if (q.inside === "away" && q.awayIn === "bus" && q.plan[q.si] && q.plan[q.si].bus) { q.inCar = "bus"; q.inside = null; q.awayIn = null; }
        return;
      }
    }
    function busStop(v) {
      v.state = "stopped"; v.stopWait = 3; v.stopPt = v.pos.slice();
      for (const q of occupants(v)) { getOut(q, v); finishRide(q, v); }
    }
    S.resetBus = () => { for (const v of T.vehicles) if (v.bus) { v.bus.trips.forEach((t) => (t.done = false)); if (v.state !== "away") { v.state = "away"; v.pos = null; v.route = null; } } };

    // ---------------------------------------------------------------- tick
    S.update = function update(dt) {
      S.min += dt;
      for (const p of T.people) updatePerson(p, dt);
      for (const v of T.vehicles) updateVehicle(v, dt);
      // building state for drawing: lights, the telly, the radio
      for (const b of T.buildings) { b.occ = 0; b.awake = 0; b.tv = 0; b.radio = 0; }
      for (const p of T.people) {
        if (!p.inside || p.inside === "away" || p.inCar) continue;
        const b = T.byId[p.inside];
        if (!b) continue;
        if (p.kind !== "dog" && p.kind !== "cat") { b.occ++; if (p.pose !== "lie" || (p.slot && p.slot.kind === "tub")) b.awake++; }
        if (p.tv && p.arrived) b.tv++;
        if (p.radio && p.arrived) b.radio++;
      }
    };
    S.problems = [];
    S.problem = (msg) => { if (!S.problems.includes(msg)) S.problems.push(msg); };

    // put everyone in bed (or away) at a quiet hour, then run the day up to `min`
    S.start = function start(min) {
      resv.clear();
      for (const s of T.slots) s.by = null;
      for (const b of T.buildings) { b.paper = false; b.milk = false; b.mail = 0; }
      for (const v of T.vehicles) {
        v.route = null; v.dest = null;
        if (v.park) { v.state = "parked"; v.tile = v.park.slice(); v.tileRoad = v.home.road; v.pos = [v.park[0] + 0.5, v.park[1] + 0.5]; }
        else { v.state = "away"; v.pos = null; v.tile = null; }
      }
      S.resetBus();
      for (const p of T.people) {
        Object.assign(p, { inCar: null, awayIn: null, path: null, tgt: null, slot: null, resTile: undefined, carry: null, bubble: null, face: 1, step: 0, pose: "stand", entry: -1, plan: [], si: 0, pendingEntry: undefined, tv: false, radio: false, chat: false, wander: false });
        if (p.home === "away") { p.inside = "away"; p.awayIn = p.car || null; p.x = 0; p.y = 0; continue; }
        const bed = p.bed !== undefined ? T.slots[p.bed] : null;
        if (bed) { p.x = bed.pos[0]; p.y = bed.pos[1]; p.pose = bed.pose; bed.by = p.id; p.slot = bed; p.standTile = bed.tile; }
        else { const t = floorTarget(p, T.byId[p.home], "living"); p.x = t.pos[0]; p.y = t.pos[1]; p.standTile = t.tile; reserveTile(p, ...t.tile); }
        setInside(p);
      }
      const from = Math.min(3 * 60, Math.max(0, min));
      S.min = from;
      // warm up in one-minute steps without timestamps that matter
      while (S.min < min) S.update(Math.min(1, min - S.min));
    };
    return S;
  };
})();
