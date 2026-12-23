import type { MapDef } from '../level.ts';

export const snowplanet: MapDef = {
  name: 'Snow Planet', theme: 'snow', w: 58, h: 43,
  hull: [ // two tiles from every room, so the walls are solid
    [26.2, -1], [31.8, -1], [36, 3.2], [36, 4], [51.8, 4], [56, 8.2], [56, 16.4], [58, 18.4], [58, 26.8], [54.8, 30], [46, 30], [46, 32.8],
    [44.8, 34], [39, 34], [39, 40.8], [35.8, 44], [22.2, 44], [19, 40.8], [19, 34], [13.2, 34], [12, 32.8], [12, 30], [3.2, 30], [0, 26.8], [0, 18.4], [2, 16.4], [2, 8.2], [6.2, 4], [22, 4], [22, 3.2],
  ],
  decor: [
    ['drift', 4, 6, 9, 4], ['drift', 54.2, 6.2, 9, 4], ['drift', 5.8, 30.4, 13, 4], ['drift', 52.2, 30.4, 13, 4], ['drift', 15.8, 35, 9, 4], ['drift', 42.6, 35.2, 9, 4], ['drift', 21.8, 44, 9, 3.4], ['drift', 36.4, 44, 9, 3.4], ['drift', 0.8, 17.4, 7, 3.4], ['drift', 57.4, 17.2, 7, 3.4],
    ['boulder', 11, 0.8, 7, 4], ['boulder', 45.6, 0.6, 6, 3.6], ['boulder', 3.6, 37, 8, 5], ['boulder', 12.4, 40.6, 5, 3.4], ['boulder', 53, 37.4, 8, 5], ['boulder', 45.2, 41, 5, 3.4], ['boulder', -3, 23, 4, 3], ['boulder', 61, 23, 4, 3],
    ['dome', 29, 4, 13.6, 11],
  ],
  floor: [],
  rooms: {
    dropship: { name: 'Dropship', rects: [[24, 1, 33, 8]], cut: [3, 3, 0, 0], doors: [[27, 9, 30, 9]] },
    laboratory: { name: 'Laboratory', rects: [[4, 6, 16, 14]], cut: [3, 0, 0, 0], doors: [[17, 10, 17, 12], [14, 15, 16, 15]] },
    specimen: { name: 'Specimen', rects: [[41, 6, 53, 14]], cut: [0, 3, 0, 0], doors: [[40, 10, 40, 12], [41, 15, 43, 15]] },
    main: { name: 'Main Area', rects: [[18, 14, 39, 26]], cut: [5, 5, 5, 5], doors: [[27, 13, 30, 13], [27, 27, 30, 28], [17, 19, 17, 21], [40, 19, 40, 21]] },
    security: { name: 'Security', rects: [[2, 20, 12, 27]], cut: [0, 0, 0, 2], doors: [[13, 22, 13, 24]] },
    communications: { name: 'Communications', rects: [[45, 20, 55, 27]], cut: [0, 0, 2, 0], doors: [[44, 22, 44, 24]] },
    storage: { name: 'Storage', rects: [[21, 33, 36, 41]], cut: [0, 0, 2, 2], doors: [[27, 32, 30, 32]] },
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
    ['table', 27, 19, 30, 21], ['rock', 22, 17, 23, 17], ['rock', 34, 23, 35, 23],
    ['monitors', 4, 20, 9, 20], ['lockers', 2, 22, 2, 24],
    ['servers', 55, 22, 55, 25], ['dish', 49, 23, 50, 24],
    ['crates', 23, 35, 25, 36], ['crates', 32, 35, 34, 36], ['generator', 28, 37, 29, 39],
  ],
  stations: {
    upload1: [24, 5], align1: [24, 7], fuelB1: [33, 7],
    vitals: [8, 6], filters1: [12, 6], scan1: [12, 12], reactorA: [4, 12], unlock2: [7, 14],
    cables2: [44, 6], oxygenB: [48, 6], wiring3: [53, 13], electrical2: [48, 14],
    wiring1: [24, 14], download1: [34, 14], align2: [33, 26],
    cameras: [6, 21], electrical1: [4, 27], lights: [7, 27], wiring2: [11, 27],
    comms: [50, 20], download2: [53, 27], unlock1: [47, 27], reactorB: [53, 20],
    fuelA: [23, 33], cables1: [34, 33], filters2: [21, 39], oxygenA: [26, 41], fuelB2: [30, 38],
  },
  vents: [
    [[4, 10], [12, 20], [21, 23]],
    [[53, 9], [36, 17], [45, 27]],
    [[33, 5], [33, 41]],
  ],
  table: { x: 29, y: 20.5, rx: 3.4, ry: 2.8 },
};
