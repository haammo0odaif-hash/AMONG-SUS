import type { MapDef } from '../level.ts';

export const airship: MapDef = {
  name: 'Airship', theme: 'airship', w: 54, h: 47,
  hull: [[16, -1], [38, -1], [48, 3], [53.6, 10], [55, 20], [55, 30], [52, 39], [46, 45], [37, 48], [17, 48], [8, 45], [2, 39], [-1, 30], [-1, 20], [0.4, 10], [6, 3]],
  decor: [
    ['cabin', 27, 0, 14, 4],
    ['pod', 0, 13.6, 6, 4.4], ['pod', 54, 13.6, 6, 4.4], ['pod', -0.4, 25, 6, 5], ['pod', 54.4, 25, 6, 5], ['goldpod', 2.4, 39.6, 9, 6], ['goldpod', 51.6, 39.6, 9, 6],
  ],
  floor: [[[14, 4, 39, 19]], [[5, 17, 48, 19]], [[19, 15, 34, 33]], [[9, 31, 44, 33]], [[25, 33, 28, 44]]],
  rooms: {
    cockpit: { name: 'Cockpit', rects: [[3, 7, 12, 15]], cut: [4, 0, 0, 0], doors: [[13, 9, 13, 11], [7, 16, 9, 16]] },
    main: { name: 'Main Hall', rects: [[18, 3, 35, 13]], cut: [3, 3, 0, 0], doors: [[17, 8, 17, 10], [36, 8, 36, 10], [24, 14, 29, 14]] },
    vault: { name: 'Vault', rects: [[41, 7, 50, 15]], cut: [0, 4, 0, 0], doors: [[40, 9, 40, 11], [44, 16, 46, 16]] },
    medical: { name: 'Medical', rects: [[3, 21, 17, 29]], doors: [[8, 20, 10, 20], [18, 24, 18, 26], [12, 30, 14, 30]] },
    kitchen: { name: 'Kitchen', rects: [[36, 21, 50, 29]], doors: [[43, 20, 45, 20], [35, 24, 35, 26], [39, 30, 41, 30]] },
    cargo: { name: 'Cargo Bay', rects: [[8, 35, 23, 43]], cut: [0, 0, 0, 4], doors: [[13, 34, 15, 34], [24, 38, 24, 40]] },
    engine: { name: 'Engine Room', rects: [[30, 35, 45, 43]], cut: [0, 0, 4, 0], doors: [[38, 34, 40, 34], [29, 38, 29, 40]] },
  },
  halls: [
    { name: 'Bridge Walk', rect: [14, 4, 16, 19] },
    { name: 'Gallery', rect: [37, 4, 39, 19] },
    { name: 'Bow Deck', rect: [5, 17, 16, 19] },
    { name: 'Vault Deck', rect: [37, 17, 48, 19] },
    { name: 'Promenade', rect: [19, 15, 34, 30] },
    { name: 'Lower Deck', rect: [9, 31, 44, 33] },
    { name: 'Stern', rect: [25, 34, 28, 44] },
  ],
  props: [
    ['console', 3, 11, 3, 14], ['helm', 5, 10, 6, 11],
    ['table', 25, 6, 28, 8], ['sofa', 21, 6, 21, 8], ['sofa', 32, 6, 32, 8], ['sofa', 26, 3, 27, 3], ['sofa', 20, 13, 22, 13], ['sofa', 31, 13, 33, 13], ['tree', 18, 12, 19, 13], ['tree', 34, 12, 35, 13],
    ['garden', 19, 21, 19, 23], ['garden', 19, 27, 19, 29], ['garden', 34, 21, 34, 23], ['garden', 34, 27, 34, 29], ['garden', 19, 15, 22, 15], ['garden', 31, 15, 34, 15],
    ['safe', 44, 9, 46, 10], ['monitors', 47, 15, 50, 15],
    ['bed', 3, 23, 4, 23], ['bed', 3, 25, 4, 25], ['bed', 3, 27, 4, 27],
    ['counter', 41, 24, 44, 25], ['stove', 50, 22, 50, 25],
    ['crates', 11, 37, 13, 38], ['crates', 20, 41, 22, 42], ['crates', 20, 35, 22, 36],
    ['engine', 34, 37, 36, 39], ['engine', 40, 37, 42, 39],
  ],
  stations: {
    align1: [4, 12], comms: [4, 15], download1: [7, 7], unlock1: [10, 7],
    wiring1: [22, 3], upload1: [29, 3], electrical2: [32, 3],
    unlock2: [43, 7], download2: [46, 7], cameras: [48, 14],
    scan1: [14, 27], vitals: [14, 21], wiring2: [5, 21], oxygenB: [8, 29],
    filters1: [38, 21], oxygenA: [48, 29], filters2: [37, 29],
    fuelA: [8, 37], cables1: [18, 35], electrical1: [13, 43], wiring3: [18, 43],
    lights: [34, 35], fuelB1: [33, 38], align2: [39, 38], fuelB2: [43, 38], reactorA: [32, 43], reactorB: [41, 43], cables2: [45, 36],
  },
  vents: [
    [[12, 14], [20, 4], [3, 29]],
    [[41, 14], [34, 5], [48, 21]],
    [[23, 43], [30, 36], [10, 35]],
  ],
  table: { x: 27, y: 7.5, rx: 3.4, ry: 2.5 },
};
