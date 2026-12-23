import type { MapDef } from '../level.ts';

export const airship: MapDef = {
  name: 'Airship', theme: 'airship', w: 65, h: 37,
  rooms: {
    cockpit: { name: 'Cockpit', rects: [[2, 4, 11, 12]], doors: [[12, 7, 12, 9], [7, 13, 9, 13]] },
    main: { name: 'Main Hall', rects: [[20, 3, 43, 12]], doors: [[19, 7, 19, 9], [44, 7, 44, 9], [30, 13, 33, 13]] },
    vault: { name: 'Vault', rects: [[52, 3, 62, 11]], doors: [[51, 7, 51, 9], [56, 12, 58, 12]] },
    medical: { name: 'Medical', rects: [[3, 17, 13, 24]], doors: [[7, 16, 9, 16], [14, 19, 14, 21], [10, 25, 12, 26]] },
    kitchen: { name: 'Kitchen', rects: [[51, 17, 61, 24]], doors: [[50, 19, 50, 21], [56, 16, 58, 16], [54, 25, 56, 26]] },
    cargo: { name: 'Cargo Bay', rects: [[8, 27, 28, 34]], doors: [[10, 25, 12, 26], [22, 26, 24, 26], [29, 30, 29, 32]] },
    engine: { name: 'Engine Room', rects: [[37, 27, 57, 34]], doors: [[40, 26, 42, 26], [54, 25, 56, 26], [36, 30, 36, 32]] },
  },
  halls: [
    { name: 'Promenade', rect: [15, 19, 49, 21] },
    { name: 'Bridge Walk', rect: [13, 7, 18, 9] },
    { name: 'Gallery', rect: [45, 7, 50, 9] },
    { name: 'Lower Deck', rect: [30, 30, 35, 32] },
    { name: 'Center Stairs', rect: [30, 14, 33, 18] },
    { name: 'Bow Stairs', rect: [7, 14, 9, 15] },
    { name: 'Stern Stairs', rect: [56, 13, 58, 15] },
    { name: 'Cargo Stairs', rect: [22, 22, 24, 25] },
    { name: 'Engine Stairs', rect: [40, 22, 42, 25] },
  ],
  props: [
    ['console', 2, 5, 2, 11], ['seat', 4, 6, 4, 6], ['seat', 4, 10, 4, 10],
    ['table', 30, 7, 33, 8], ['sofa', 22, 12, 24, 12], ['sofa', 39, 12, 41, 12], ['tree', 26, 3, 27, 4], ['tree', 36, 3, 37, 4],
    ['safe', 56, 5, 58, 6], ['monitors', 59, 11, 62, 11],
    ['bed', 3, 19, 4, 19], ['bed', 3, 21, 4, 21], ['bed', 3, 23, 4, 23],
    ['counter', 54, 20, 57, 21], ['stove', 61, 18, 61, 21],
    ['crates', 13, 29, 15, 30], ['crates', 18, 31, 20, 32], ['crates', 25, 28, 27, 29],
    ['engine', 44, 29, 46, 31], ['engine', 50, 29, 52, 31],
  ],
  stations: {
    align1: [3, 8], comms: [4, 12], download1: [5, 4], unlock1: [9, 4],
    wiring1: [23, 3], upload1: [32, 3], electrical2: [41, 3],
    unlock2: [54, 3], download2: [60, 3], cameras: [60, 10],
    scan1: [11, 22], vitals: [12, 17], wiring2: [4, 17], oxygenB: [8, 24],
    filters1: [53, 17], oxygenA: [60, 24], filters2: [52, 24],
    fuelA: [8, 32], cables1: [17, 27], electrical1: [12, 34], wiring3: [24, 34],
    lights: [47, 27], fuelB1: [43, 30], align2: [49, 30], fuelB2: [53, 30], reactorA: [39, 34], reactorB: [56, 34], cables2: [47, 34],
  },
  vents: [
    [[11, 4], [21, 4], [6, 24]],
    [[52, 10], [43, 11], [61, 17]],
    [[28, 34], [37, 28], [14, 27]],
  ],
  table: { x: 32, y: 8, rx: 3.4, ry: 2.4 },
};
