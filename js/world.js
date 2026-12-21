/* Maple Hollow: the map. Pure data plus a few helpers that build house floor plans.
   Coordinates are tiles: x runs down-right on screen, y runs down-left. A building's rooms and
   furniture use coordinates relative to the building's own corner (0,0).
   See GROWING.md before changing anything here. */
(() => {
  "use strict";
  const MH = (window.MH = window.MH || {});

  // ------------------------------------------------------------------ floor plans
  // Plans are written with the front door on the +y side. A building can mirror a plan
  // (mirror: "y" puts the front on the -y side, flip: "x" swaps left and right).
  // Furniture: [kind, x, y, face, extra]. `face` points from the piece towards where you use it.
  const ranch = () => ({
    w: 6, d: 6, door: { side: "y+", at: 3 },
    rooms: [
      { id: "master", name: "bedroom", x: 0, y: 0, w: 3, d: 3, floor: "carpet" },
      { id: "bath", name: "bathroom", x: 3, y: 0, w: 1, d: 3, floor: "tile" },
      { id: "kids", name: "kids' room", x: 4, y: 0, w: 2, d: 3, floor: "carpet2" },
      { id: "kitchen", name: "kitchen", x: 0, y: 3, w: 3, d: 3, floor: "lino" },
      { id: "living", name: "living room", x: 3, y: 3, w: 3, d: 3, floor: "rug" },
    ],
    links: [["master", "kitchen", 2, 2], ["bath", "living", 3, 2], ["kids", "living", 4, 2], ["kitchen", "living", 2, 3]],
    furn: [
      ["bed2", 0, 0, "y+"], ["dresser", 2, 0, "y+"],
      ["tub", 3, 0, "y+"], ["toilet", 3, 1, "y+"],
      ["bed", 4, 0, "y+"], ["bed", 5, 0, "y+"],
      ["fridge", 0, 3, "x+"], ["stove", 0, 4, "x+"], ["sink", 0, 5, "x+"],
      ["table2", 2, 4, "x-"],
      ["sofa", 5, 3, "x-"], ["tv", 3, 4, "x+"], ["xtree", 5, 5, "x-", { fromKey: "xmas" }],
    ],
  });
  const cottage = () => ({
    w: 5, d: 5, door: { side: "y+", at: 2 },
    rooms: [
      { id: "master", name: "bedroom", x: 0, y: 0, w: 3, d: 2, floor: "carpet" },
      { id: "bath", name: "bathroom", x: 3, y: 0, w: 2, d: 2, floor: "tile" },
      { id: "kitchen", name: "kitchen", x: 0, y: 2, w: 2, d: 3, floor: "lino" },
      { id: "living", name: "parlor", x: 2, y: 2, w: 3, d: 3, floor: "rug" },
    ],
    links: [["master", "kitchen", 1, 1], ["bath", "living", 3, 1], ["kitchen", "living", 1, 3]],
    furn: [
      ["bed", 0, 0, "y+"], ["dresser", 2, 0, "y+"],
      ["tub", 4, 0, "y+"], ["toilet", 3, 0, "y+"],
      ["stove", 0, 2, "x+"], ["fridge", 0, 3, "x+"], ["table", 0, 4, "y-"],
      ["armchair", 4, 2, "y+"], ["tv", 4, 4, "y-"], ["radio", 2, 2, "y+"], ["xtree", 3, 4, "y-", { fromKey: "xmas" }],
    ],
  });

  // ------------------------------------------------------------------ the town
  const W = {
    N: 56,
    name: "Maple Hollow",
    state: "Ohio",
    // ground, painted in order (later wins): [type, x0, y0, x1, y1] inclusive
    areas: [
      ["walk", 0, 11, 55, 11], ["walk", 0, 15, 55, 15],
      ["walk", 15, 16, 15, 55], ["walk", 18, 16, 18, 55], ["walk", 35, 16, 35, 55], ["walk", 38, 16, 38, 55],
      ["walk", 0, 31, 55, 31], ["walk", 0, 34, 55, 34], ["walk", 0, 51, 55, 51], ["walk", 0, 54, 55, 54],
      ["lot", 0, 14, 55, 14],
      // the park
      ["path", 0, 23, 14, 23], ["path", 7, 16, 7, 30], ["path", 9, 17, 13, 21], ["water", 1, 25, 5, 29],
      // gas station forecourt, playground, school walk, church walk and lot
      ["lot", 24, 16, 29, 21], ["sand", 19, 23, 21, 29], ["walk", 28, 28, 28, 30], ["walk", 22, 29, 33, 29],
      ["walk", 43, 27, 44, 30], ["lot", 47, 28, 55, 30], ["walk", 51, 23, 51, 24],
      // back alley behind Main Street
      ["path", 0, 2, 45, 3],
      // driveways: north row (cars face Maple), south row (cars face Oak)
      ["drive", 7, 35, 7, 39], ["drive", 14, 35, 14, 39], ["drive", 25, 35, 25, 39], ["drive", 33, 35, 33, 39],
      ["drive", 7, 46, 7, 50], ["drive", 14, 46, 14, 50], ["drive", 25, 46, 25, 50], ["drive", 33, 46, 33, 50], ["drive", 45, 46, 45, 50],
      // front walks
      ["walk", 4, 35, 4, 35], ["walk", 10, 35, 10, 35], ["walk", 22, 35, 22, 35], ["walk", 29, 35, 29, 35], ["walk", 41, 35, 41, 35], ["walk", 49, 35, 49, 35],
      ["walk", 4, 50, 4, 50], ["walk", 10, 50, 10, 50], ["walk", 22, 50, 22, 50], ["walk", 29, 50, 29, 50], ["walk", 42, 50, 42, 50], ["walk", 49, 50, 49, 50],
      // roads last so they cut through everything
      ["road", 0, 12, 55, 13], ["road", 0, 32, 55, 33], ["road", 0, 52, 55, 53],
      ["road", 16, 14, 17, 55], ["road", 36, 14, 37, 55],
    ],
    // road centrelines for cars (two lanes each, drive on the right)
    roads: {
      main: { name: "Main Street", axis: "x", c: 13 },
      maple: { name: "Maple Street", axis: "x", c: 33 },
      oak: { name: "Oak Street", axis: "x", c: 53 },
      elm: { name: "Elm Avenue", axis: "y", c: 17, from: 13 },
      church: { name: "Church Street", axis: "y", c: 37, from: 13 },
    },
    // where cars leave the map, and the towns that lie that way
    exits: {
      west: { road: "main", at: -3, to: "Mansfield" },
      east: { road: "main", at: 59, to: "Ashland" },
      mapleW: { road: "maple", at: -3, to: "the county road" },
      mapleE: { road: "maple", at: 59, to: "the county road" },
      oakW: { road: "oak", at: -3, to: "the farms" },
      oakE: { road: "oak", at: 59, to: "the farms" },
      south: { road: "elm", at: 59, to: "Route 42" },
    },
    // parking: tiles grouped by the road they pull out onto
    lots: {
      main: { road: "main", tiles: [] },        // the row in front of the park and the school, filled in below
      station: { road: "main", tiles: [[27, 17], [27, 19]] },
      church: { road: "maple", tiles: [[47, 30], [48, 30], [49, 30], [50, 30], [51, 30], [52, 30], [53, 30], [54, 30], [55, 30]] },
    },
    buildings: [
      // ---- Main Street, north side (fronts face the street)
      {
        id: "townhall", name: "Town Hall", kind: "civic", x: 1, y: 4, w: 7, d: 7, h: 26, wall: "#a85a44", trim: "#efe6d2",
        roof: { type: "flat", h: 3, color: "#5a4a44" }, cupola: true, sign: { text: "TOWN HALL", bg: "#efe6d2", fg: "#5a2a20" },
        door: { side: "y+", at: 3 },
        rooms: [
          { id: "mayor", name: "mayor's office", x: 0, y: 0, w: 3, d: 4, floor: "wood" },
          { id: "clerk", name: "clerk's office", x: 0, y: 4, w: 3, d: 3, floor: "wood" },
          { id: "hall", name: "hallway", x: 3, y: 0, w: 1, d: 7, floor: "tile" },
          { id: "cell", name: "the cell", x: 4, y: 0, w: 3, d: 2, floor: "concrete" },
          { id: "police", name: "police office", x: 4, y: 2, w: 3, d: 5, floor: "lino" },
        ],
        links: [["hall", "mayor"], ["hall", "clerk"], ["hall", "police"], ["police", "cell", 5, 2]],
        furn: [
          ["desk", 1, 1, "y+"], ["file", 0, 0, "y+"], ["flag", 2, 0, "y+"],
          ["desk", 0, 5, "x+"], ["file", 0, 6, "x+"],
          ["cot", 5, 0, "y+"],
          ["desk", 5, 3, "y+"], ["file", 6, 2, "x-"], ["radio", 6, 5, "x-"], ["bench", 4, 6, "y-"],
        ],
      },
      {
        id: "post", name: "U.S. Post Office", kind: "shop", x: 9, y: 5, w: 5, d: 6, h: 22, wall: "#b86a4e", trim: "#efe6d2",
        roof: { type: "flat", h: 3, color: "#4a4a4a" }, sign: { text: "U.S. POST OFFICE", bg: "#1f3a5a", fg: "#efe6d2" }, eagle: true,
        door: { side: "y+", at: 2 },
        rooms: [{ id: "post", name: "post office", x: 0, y: 0, w: 5, d: 6, floor: "tile" }],
        furn: [["counter", 1, 2, "y+"], ["counter", 2, 2, "y+"], ["counter", 3, 2, "y+"], ["sacks", 0, 0, "y+"], ["table", 2, 0, "y+"], ["sacks", 4, 0, "y+"], ["pobox", 0, 4, "x+"], ["bench", 4, 4, "x-"]],
      },
      {
        id: "drugs", name: "Feldman's Drugs", kind: "shop", x: 15, y: 5, w: 5, d: 6, h: 22, wall: "#e8dcc4", trim: "#3a7a6a",
        roof: { type: "flat", h: 3, color: "#4a4a4a" }, sign: { text: "DRUGS", bg: "#3a7a6a", fg: "#fff6e0", neon: "#7affd8" }, awning: "#3a7a6a",
        door: { side: "y+", at: 2 },
        rooms: [{ id: "store", name: "drugstore", x: 0, y: 0, w: 5, d: 6, floor: "checker" }],
        furn: [
          ["counter", 0, 1, "y+"], ["counter", 1, 1, "y+"],
          ["fountain", 3, 2, "x-"], ["fountain", 3, 3, "x-"], ["fountain", 3, 4, "x-"],
          ["stool", 2, 2, "x+"], ["stool", 2, 3, "x+"], ["stool", 2, 4, "x+"],
          ["shelf", 0, 3, "x+"], ["shelf", 0, 4, "x+"], ["magrack", 4, 5, "y-"],
        ],
      },
      {
        id: "diner", name: "Rossi's Diner", kind: "shop", x: 21, y: 5, w: 6, d: 6, h: 20, wall: "#d8d8d0", trim: "#c0392b",
        roof: { type: "flat", h: 3, color: "#8a8a8a" }, sign: { text: "ROSSI'S DINER", bg: "#c0392b", fg: "#fff6e0", neon: "#ff6a5a" }, chrome: true,
        door: { side: "y+", at: 3 },
        rooms: [{ id: "diner", name: "diner", x: 0, y: 0, w: 6, d: 6, floor: "checker" }],
        furn: [
          ["fridge", 0, 0, "y+"], ["stove", 1, 0, "y+"], ["grill", 2, 0, "y+"], ["sink", 4, 0, "y+"], ["shelf", 5, 0, "y+"],
          ["counter", 1, 2, "y+"], ["counter", 2, 2, "y+"], ["counter", 3, 2, "y+"], ["counter", 4, 2, "y+"],
          ["stool", 1, 3, "y-"], ["stool", 2, 3, "y-"], ["stool", 3, 3, "y-"], ["stool", 4, 3, "y-"],
          ["table", 0, 5, "y-"], ["table", 5, 5, "y-"], ["jukebox", 5, 3, "x-"],
        ],
      },
      {
        id: "barber", name: "Bud's Barber Shop", kind: "shop", x: 28, y: 6, w: 3, d: 5, h: 18, wall: "#e6e0d4", trim: "#2a4a8a",
        roof: { type: "flat", h: 3, color: "#4a4a4a" }, sign: { text: "BARBER", bg: "#efe6d2", fg: "#2a4a8a" }, pole: true,
        door: { side: "y+", at: 1 },
        rooms: [
          { id: "back", name: "Bud's room", x: 0, y: 0, w: 3, d: 2, floor: "wood" },
          { id: "shop", name: "barber shop", x: 0, y: 2, w: 3, d: 3, floor: "checker" },
        ],
        links: [["back", "shop", 1, 1]],
        furn: [["cot", 0, 0, "x+"], ["stove", 2, 0, "y+"], ["bchair", 0, 2, "y+"], ["bchair", 2, 2, "y+"], ["chair", 0, 4, "x+"], ["chair", 2, 4, "x-"]],
      },
      {
        id: "hardware", name: "Lindqvist Hardware", kind: "shop", x: 32, y: 5, w: 5, d: 6, h: 22, wall: "#7a8a6a", trim: "#efe6d2",
        roof: { type: "flat", h: 3, color: "#4a4a4a" }, sign: { text: "HARDWARE", bg: "#efe6d2", fg: "#3a4a2a" }, awning: "#b84a2a",
        door: { side: "y+", at: 2 },
        rooms: [{ id: "store", name: "hardware store", x: 0, y: 0, w: 5, d: 6, floor: "wood" }],
        furn: [
          ["shelf", 0, 0, "x+"], ["shelf", 0, 1, "x+"], ["shelf", 0, 2, "x+"],
          ["shelf", 4, 0, "x-"], ["shelf", 4, 1, "x-"], ["shelf", 4, 2, "x-"], ["shelf", 2, 0, "y+"],
          ["counter", 3, 4, "y+"], ["potstove", 0, 5, "x+"], ["table", 1, 4, "y+"], ["barrel", 4, 5, "y-"],
        ],
      },
      {
        id: "market", name: "Garner's Market", kind: "shop", x: 38, y: 4, w: 7, d: 7, h: 22, wall: "#e8d29a", trim: "#2a6a3a",
        roof: { type: "flat", h: 3, color: "#4a4a4a" }, sign: { text: "GARNER'S MARKET", bg: "#2a6a3a", fg: "#fff6e0" }, awning: "#2a6a3a",
        door: { side: "y+", at: 3 },
        rooms: [{ id: "store", name: "grocery", x: 0, y: 0, w: 7, d: 7, floor: "lino" }],
        furn: [
          ["shelf", 0, 0, "y+"], ["shelf", 1, 0, "y+"], ["shelf", 2, 0, "y+"], ["freezer", 3, 0, "y+"], ["freezer", 4, 0, "y+"], ["shelf", 5, 0, "y+"], ["shelf", 6, 0, "y+"],
          ["shelf", 2, 2, "x-"], ["shelf", 2, 3, "x-"], ["produce", 4, 2, "x+"], ["produce", 4, 3, "x+"],
          ["counter", 1, 5, "x+"], ["counter", 5, 5, "x-"],
        ],
      },
      {
        id: "strand", name: "The Strand", kind: "theater", x: 46, y: 2, w: 8, d: 9, h: 30, wall: "#8a3a4a", trim: "#f0d070",
        roof: { type: "flat", h: 3, color: "#4a3a3a" }, marquee: true, blade: "STRAND",
        door: { side: "y+", at: 4 },
        rooms: [
          { id: "hall", name: "auditorium", x: 0, y: 0, w: 8, d: 6, floor: "carpetR" },
          { id: "lobby", name: "lobby", x: 0, y: 6, w: 8, d: 3, floor: "carpetR" },
        ],
        links: [["hall", "lobby", 0, 5], ["hall", "lobby", 7, 5]],
        furn: [
          ["screen", 2, 0, "y+"], ["screen", 3, 0, "y+"], ["screen", 4, 0, "y+"], ["screen", 5, 0, "y+"],
          ["tseat", 1, 2, "y-"], ["tseat", 2, 2, "y-"], ["tseat", 3, 2, "y-"], ["tseat", 4, 2, "y-"], ["tseat", 5, 2, "y-"], ["tseat", 6, 2, "y-"],
          ["tseat", 1, 3, "y-"], ["tseat", 2, 3, "y-"], ["tseat", 3, 3, "y-"], ["tseat", 4, 3, "y-"], ["tseat", 5, 3, "y-"], ["tseat", 6, 3, "y-"],
          ["tseat", 1, 4, "y-"], ["tseat", 2, 4, "y-"], ["tseat", 3, 4, "y-"], ["tseat", 4, 4, "y-"], ["tseat", 5, 4, "y-"], ["tseat", 6, 4, "y-"],
          ["counter", 6, 7, "x-"], ["counter", 1, 7, "x+"], ["popcorn", 7, 6, "x-"],
        ],
      },
      // ---- between Main and Maple
      {
        id: "station", name: "Tanner's Service", kind: "station", x: 19, y: 16, w: 5, d: 5, h: 17, wall: "#efeae0", trim: "#c0392b",
        roof: { type: "flat", h: 3, color: "#c0392b" }, sign: { text: "TANNER'S", bg: "#c0392b", fg: "#fff6e0" }, bays: true,
        door: { side: "y+", at: 1 },
        rooms: [
          { id: "back", name: "Lou's room", x: 0, y: 0, w: 2, d: 2, floor: "wood" },
          { id: "office", name: "office", x: 0, y: 2, w: 2, d: 3, floor: "lino" },
          { id: "bay", name: "service bay", x: 2, y: 0, w: 3, d: 5, floor: "concrete" },
        ],
        links: [["back", "office", 1, 1], ["office", "bay", 1, 3]],
        furn: [["cot", 0, 0, "x+"], ["desk", 0, 3, "x+"], ["vending", 0, 4, "x+"], ["lift", 3, 1, "y+"], ["workbench", 4, 3, "x-"], ["tires", 2, 0, "y+"]],
      },
      {
        id: "school", name: "Maple Hollow Elementary", kind: "school", x: 23, y: 22, w: 12, d: 6, h: 18, wall: "#b0603e", trim: "#efe6d2",
        roof: { type: "flat", h: 3, color: "#5a4a44" }, sign: { text: "ELEMENTARY SCHOOL", bg: "#efe6d2", fg: "#5a2a20" }, bell: true,
        door: { side: "y+", at: 5 },
        rooms: [
          { id: "classA", name: "Miss Penn's classroom", x: 0, y: 0, w: 5, d: 6, floor: "wood" },
          { id: "hall", name: "front hall", x: 5, y: 0, w: 2, d: 6, floor: "tile" },
          { id: "classB", name: "Mr. Gaines's classroom", x: 7, y: 0, w: 5, d: 6, floor: "wood" },
        ],
        furn: [
          ["board", 1, 0, "y+"], ["board", 2, 0, "y+"], ["board", 3, 0, "y+"], ["tdesk", 2, 2, "y-"], ["globe", 0, 0, "y+"], ["stove", 4, 0, "y+"],
          ["sdesk", 0, 3, "y-"], ["sdesk", 1, 3, "y-"], ["sdesk", 2, 3, "y-"], ["sdesk", 3, 3, "y-"], ["sdesk", 4, 3, "y-"],
          ["sdesk", 0, 4, "y-"], ["sdesk", 1, 4, "y-"], ["sdesk", 2, 4, "y-"], ["sdesk", 3, 4, "y-"], ["sdesk", 4, 4, "y-"],
          ["desk", 6, 1, "x-"], ["file", 6, 0, "x-"], ["bench", 5, 4, "x+"],
          ["board", 8, 0, "y+"], ["board", 9, 0, "y+"], ["board", 10, 0, "y+"], ["tdesk", 9, 2, "y-"], ["globe", 11, 0, "y+"], ["bookcase", 7, 0, "y+"],
          ["sdesk", 7, 3, "y-"], ["sdesk", 8, 3, "y-"], ["sdesk", 9, 3, "y-"], ["sdesk", 10, 3, "y-"], ["sdesk", 11, 3, "y-"],
          ["sdesk", 7, 4, "y-"], ["sdesk", 8, 4, "y-"], ["sdesk", 9, 4, "y-"], ["sdesk", 10, 4, "y-"], ["sdesk", 11, 4, "y-"],
        ],
      },
      {
        id: "church", name: "First Methodist Church", kind: "church", x: 40, y: 17, w: 8, d: 10, h: 24, wall: "#f0ece2", trim: "#5a6a7a",
        roof: { type: "gable", dir: "y", h: 16, color: "#4a4e58" }, steeple: true,
        door: { side: "y+", at: 4 },
        rooms: [{ id: "nave", name: "sanctuary", x: 0, y: 0, w: 8, d: 10, floor: "wood" }],
        furn: [
          ["altar", 3, 0, "y+"], ["altar", 4, 0, "y+"], ["pulpit", 1, 1, "y+"], ["organ", 7, 2, "x-"], ["xtree", 6, 0, "y+", { from: "1966-12-11" }],
          ["chair", 5, 1, "y+"], ["chair", 6, 1, "y+"],
          ...[4, 5, 6, 7, 8].flatMap((y) => [0, 1, 2, 5, 6, 7].map((x) => ["pew", x, y, "y-"])),
        ],
      },
      {
        id: "pike", name: "The Parsonage", kind: "house", x: 48, y: 17, ...ranch(), h: 14, wall: "#e8e4d8", trim: "#4a5a6a",
        roof: { type: "gable", dir: "x", h: 9, color: "#4a4e58" }, chimney: [1, 1], xmas: "1966-12-10",
      },
      // ---- Maple Street, north row: fronts face Maple, backyards face the viewer
      { id: "garner", name: "The Garner House", kind: "house", x: 1, y: 36, ...ranch(), mirror: "y", h: 14, wall: "#e8d8a8", trim: "#7a5a3a", roof: { type: "gable", dir: "x", h: 9, color: "#6a4a3a" }, chimney: [1, 4] },
      { id: "feldman", name: "The Feldman House", kind: "house", x: 8, y: 36, ...ranch(), mirror: "y", flip: "x", h: 14, wall: "#c8d4dc", trim: "#3a4a5a", roof: { type: "hip", h: 8, color: "#4a5464" }, chimney: [4, 4], menorah: "1966-12-07" },
      { id: "lindqvist", name: "The Lindqvist House", kind: "house", x: 19, y: 36, ...ranch(), mirror: "y", h: 14, wall: "#d8c0a8", trim: "#5a3a2a", roof: { type: "gable", dir: "x", h: 9, color: "#5a3a30" }, chimney: [1, 4], xmas: "1966-12-03", star: true },
      { id: "freeman", name: "The Freeman House", kind: "house", x: 27, y: 36, ...ranch(), mirror: "y", flip: "x", h: 14, wall: "#a8c8b8", trim: "#2a4a3a", roof: { type: "gable", dir: "y", h: 9, color: "#3a4a44" }, chimney: [4, 4], xmas: "1966-12-11" },
      { id: "dobbs", name: "Hank Dobbs's Cottage", kind: "house", x: 39, y: 36, ...cottage(), mirror: "y", h: 13, wall: "#b8b0a0", trim: "#4a4a4a", roof: { type: "gable", dir: "x", h: 8, color: "#4a4a4a" }, chimney: [1, 3], xmas: "1966-12-22" },
      { id: "penn", name: "Miss Penn's Cottage", kind: "house", x: 47, y: 36, ...cottage(), mirror: "y", flip: "x", h: 13, wall: "#e8c0c4", trim: "#ffffff", roof: { type: "gable", dir: "y", h: 8, color: "#5a5a6a" }, chimney: [3, 3], xmas: "1966-12-09" },
      // ---- Oak Street, south row: fronts face the viewer
      { id: "kowalski", name: "The Kowalski House", kind: "house", x: 1, y: 44, ...ranch(), h: 14, wall: "#a8d4c4", trim: "#ffffff", roof: { type: "gable", dir: "x", h: 9, color: "#4a4a50" }, chimney: [1, 1], xmas: "1966-12-10" },
      { id: "whitaker", name: "The Whitaker House", kind: "house", x: 8, y: 44, ...ranch(), flip: "x", h: 14, wall: "#f0dc96", trim: "#ffffff", roof: { type: "hip", h: 8, color: "#6a4a3a" }, chimney: [4, 1], xmas: "1966-12-03", candles: true },
      { id: "brennan", name: "The Brennan House", kind: "house", x: 19, y: 44, ...ranch(), h: 14, wall: "#a8c4e0", trim: "#ffffff", roof: { type: "gable", dir: "x", h: 9, color: "#3a4a64" }, chimney: [1, 1], xmas: "1966-12-11" },
      { id: "rossi", name: "The Rossi House", kind: "house", x: 27, y: 44, ...ranch(), flip: "x", h: 14, wall: "#e8b4a0", trim: "#ffffff", roof: { type: "gable", dir: "y", h: 9, color: "#7a3a30" }, chimney: [4, 1], xmas: "1966-12-08" },
      { id: "pruitt", name: "The Pruitt House", kind: "house", x: 39, y: 44, ...ranch(), h: 14, wall: "#ece6da", trim: "#2a8a8a", roof: { type: "hip", h: 8, color: "#2a6a6a" }, chimney: [1, 1] },
      { id: "albright", name: "Mrs. Albright's Cottage", kind: "house", x: 47, y: 45, ...cottage(), h: 13, wall: "#d8e4c8", trim: "#ffffff", roof: { type: "gable", dir: "x", h: 8, color: "#5a6a4a" }, chimney: [1, 1], xmas: "1966-12-01", wreath: true },
    ],
    props: [],
    places: {},
    vehicles: [
      { id: "kowalski-car", kind: "sedan", color: "#5a7a9a", park: [7, 47], lot: "home", exit: "west" },
      { id: "whitaker-car", kind: "wagon", color: "#8a5a3a", park: [14, 47], lot: "home", exit: "east" },
      { id: "brennan-car", kind: "sedan", color: "#d8d0b0", park: [25, 47], lot: "home", exit: "east" },
      { id: "patrol", kind: "police", color: "#1e1e22", park: [3, 14], lot: "home", exit: "west" },
      { id: "rossi-car", kind: "sedan", color: "#a03a30", park: [33, 47], lot: "home", exit: "east" },
      { id: "pruitt-car", kind: "pickup", color: "#3a6a8a", park: [45, 47], lot: "home", exit: "west" },
      { id: "garner-car", kind: "sedan", color: "#3a5a3a", park: [7, 37], lot: "home", exit: "east" },
      { id: "feldman-car", kind: "sedan", color: "#e8e0d0", park: [14, 37], lot: "home", exit: "east" },
      { id: "lindqvist-truck", kind: "pickup", color: "#7a2a22", park: [25, 37], lot: "home", exit: "west" },
      { id: "freeman-car", kind: "wagon", color: "#2a4a6a", park: [33, 37], lot: "home", exit: "east" },
      { id: "pike-car", kind: "sedan", color: "#4a4a5a", park: [55, 30], lot: "home", exit: "east" },
      { id: "gaines-car", kind: "sedan", color: "#6a6a62", park: null, exit: "west" },
      { id: "novak-car", kind: "sedan", color: "#c8a040", park: null, exit: "east" },
      { id: "milk", kind: "milk", color: "#f2f0e8", park: null, exit: "west" },
      { id: "bus", kind: "bus", color: "#e8b020", park: null, exit: "west",
        bus: { stop: { road: "oak", at: 11 }, school: true, trips: [{ at: "07:18", from: "oakW", to: "oakE" }, { at: "15:42", from: "oakE", to: "oakW" }] } },
    ],
  };

  // ------------------------------------------------------------------ props
  // [kind, x, y, extra]. Every prop blocks its tile unless its kind is a seat (benches).
  const props = [
    // the park: the town Christmas tree, the war memorial, benches and trees around the pond
    ["bigtree", 11, 19, { from: "1966-12-02" }], ["memorial", 7, 28], ["bench", 9, 22], ["bench", 13, 22], ["bench", 6, 24], ["bench", 8, 26],
    ["pine", 1, 17], ["pine", 3, 20], ["pine", 13, 27], ["oak", 5, 17], ["oak", 10, 26], ["oak", 12, 29], ["oak", 1, 22], ["pine", 14, 17],
    ["bandstand", 3, 18],
    // behind Main Street
    ["watertower", 25, 1], ["oak", 8, 1], ["pine", 14, 0], ["oak", 20, 1], ["trashcans", 30, 4], ["trashcans", 13, 4], ["oak", 36, 1], ["pine", 44, 0], ["oak", 54, 3], ["pine", 55, 7],
    ["trashcans", 45, 4], ["crates", 37, 3],
    // gas station
    ["pump", 26, 17], ["pump", 26, 19], ["gassign", 29, 16], ["phonebooth", 24, 20],
    // school yard
    ["swings", 20, 24], ["slide", 20, 27], ["merrygo", 21, 29], ["flagpole", 26, 29], ["oak", 33, 29], ["bench", 19, 26],
    // church
    ["oak", 39, 17], ["pine", 48, 25], ["pine", 39, 26], ["churchsign", 46, 27], ["nativity", 41, 28, { from: "1966-12-11" }],
    // corner mailbox and newspaper box
    ["mailbox", 18, 15], ["newsbox", 15, 15],
    // residential trees, a swing set, a doghouse, clotheslines
    ["oak", 3, 35], ["pine", 12, 35], ["oak", 20, 35], ["oak", 30, 35], ["pine", 44, 35], ["oak", 53, 35],
    ["oak", 2, 50], ["pine", 12, 50], ["oak", 20, 50], ["oak", 31, 50], ["pine", 40, 50], ["oak", 54, 49],
    ["swingset", 3, 43], ["doghouse", 23, 43], ["clothesline", 11, 43], ["clothesline", 29, 43], ["birdbath", 52, 44],
    ["pine", 46, 42], ["birdfeeder", 50, 44],
    ["hedge", 0, 42], ["hedge", 6, 42], ["oak", 9, 42], ["oak", 27, 42], ["pine", 33, 43], ["oak", 42, 43],
    // south edge
    ["fence", 0, 55, { len: 56 }],
  ].filter((p) => p[1] >= 0 && p[1] < 56 && p[2] >= 0 && p[2] < 56);
  // street lamps: Main Street lamps stand in the parking row, house-street lamps on the verges
  const lamps = [[0, 14], [6, 14], [12, 14], [20, 14], [31, 14], [40, 14], [46, 14], [53, 14],
    [5, 35], [19, 35], [39, 35], [26, 35], [46, 35],
    [6, 50], [24, 50], [39, 50], [51, 50], [14, 30], [6, 30], [30, 30]];
  for (const [x, y] of lamps) props.push(["lamp", x, y]);
  W.props = props.map(([kind, x, y, extra]) => Object.assign({ kind, x, y }, extra || {}));

  // Main Street parking: the row in front of the park and the school, minus lamps and the corner
  const lampSet = new Set(lamps.map(([x, y]) => `${x},${y}`));
  for (let x = 0; x < 56; x++) {
    if ((x >= 15 && x <= 18) || (x >= 35 && x <= 38) || lampSet.has(`${x},14`) || x === 3) continue;
    W.lots.main.tiles.push([x, 14]);
  }

  // named outdoor spots. Several people can go to the same spot; they spread out around it.
  W.places = {
    paperbox: [15, 16, "the newspaper box"], mailbox: [18, 16, "the corner mailbox"],
    tree: [11, 21, "the town Christmas tree"], pond: [3, 27, "the pond"], park: [9, 24, "the park"], bandstand: [4, 19, "the bandstand"],
    memorial: [8, 28, "the war memorial"],
    playground: [20, 26, "the playground"], swings: [21, 24, "the swings"], schoolyard: [27, 29, "the schoolyard"], flagpole: [27, 29, "the flagpole"],
    busstop: [11, 51, "the bus stop"], churchsteps: [44, 28, "the church steps"], mainst: [24, 15, "Main Street"],
    corner: [18, 31, "the corner of Elm and Maple"], backyardK: [4, 42, "the Kowalskis' backyard"], backyardB: [22, 42, "the Brennans' backyard"], feeder: [50, 43, "Mrs. Albright's bird feeder"],
    oakwalk: [26, 51, "Oak Street"], maplewalk: [26, 34, "Maple Street"], pumps: [27, 18, "the pumps"],
  };

  MH.WORLD = W;
})();
