import type { MapDef } from '../level.ts';

export const snowplanet: MapDef = {
  name: 'Snow Planet', theme: 'snow', w: 58, h: 43,
  rooms: {
    dropship: { name: 'Dropship', rects: [[24, 1, 33, 8]], doors: [[27, 9, 30, 9]] },
    laboratory: { name: 'Laboratory', rects: [[4, 6, 16, 14]], doors: [[17, 10, 17, 12], [14, 15, 16, 15]] },
    specimen: { name: 'Specimen', rects: [[41, 6, 53, 14]], doors: [[40, 10, 40, 12], [41, 15, 43, 15]] },
    main: { name: 'Main Area', rects: [[18, 14, 39, 26]], doors: [[27, 13, 30, 13], [27, 27, 30, 28], [17, 19, 17, 21], [40, 19, 40, 21]] },
    security: { name: 'Security', rects: [[2, 20, 12, 27]], doors: [[13, 22, 13, 24]] },
    communications: { name: 'Communications', rects: [[45, 20, 55, 27]], doors: [[44, 22, 44, 24]] },
    storage: { name: 'Storage', rects: [[21, 33, 36, 41]], doors: [[27, 32, 30, 32]] },
  },
  halls: [
    { name: 'North Path', rect: [18, 10, 39, 12] },
    { name: 'West Path', rect: [14, 16, 16, 31] },
    { name: 'East Path', rect: [41, 16, 43, 31] },
    { name: 'South Path', rect: [17, 29, 40, 31] },
  ],
  props: [
    ['console', 27, 1, 30, 1], ['seat', 25, 3, 25, 3], ['seat', 25, 5, 25, 5], ['seat', 32, 3, 32, 3], ['seat', 32, 5, 32, 5],
    ['labtable', 7, 9, 10, 10],
    ['specimen', 46, 8, 47, 11], ['specimen', 50, 8, 51, 11],
    ['table', 27, 19, 30, 21], ['tree', 21, 16, 22, 17], ['tree', 35, 23, 36, 24], ['rock', 34, 16, 35, 16], ['rock', 22, 24, 23, 24],
    ['monitors', 4, 20, 9, 20], ['lockers', 2, 22, 2, 24],
    ['servers', 55, 22, 55, 25], ['dish', 49, 23, 50, 24],
    ['crates', 23, 35, 25, 36], ['crates', 32, 35, 34, 36], ['generator', 28, 37, 29, 39],
  ],
  stations: {
    upload1: [25, 1], align1: [24, 7], fuelB1: [33, 7],
    vitals: [8, 6], filters1: [12, 6], scan1: [12, 12], reactorA: [4, 12], unlock2: [7, 14],
    cables2: [44, 6], oxygenB: [48, 6], wiring3: [53, 13], electrical2: [48, 14],
    wiring1: [24, 14], download1: [34, 14], align2: [38, 26],
    cameras: [6, 21], electrical1: [2, 26], lights: [7, 27], wiring2: [11, 27],
    comms: [50, 20], download2: [53, 27], unlock1: [47, 27], reactorB: [53, 20],
    fuelA: [23, 33], cables1: [34, 33], filters2: [21, 39], oxygenA: [26, 41], fuelB2: [30, 38],
  },
  vents: [
    [[4, 6], [12, 20], [18, 26]],
    [[53, 6], [39, 14], [45, 27]],
    [[33, 1], [36, 41]],
  ],
  table: { x: 29, y: 20.5, rx: 3.4, ry: 2.8 },
};
