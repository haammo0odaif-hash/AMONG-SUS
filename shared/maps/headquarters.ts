import type { MapDef } from '../level.ts';

export const headquarters: MapDef = {
  name: 'Headquarters', theme: 'base', w: 58, h: 39,
  hull: [[1.4, -1], [56.6, -1], [58.4, 0.8], [58.4, 37.8], [56.6, 39.6], [1.4, 39.6], [-0.4, 37.8], [-0.4, 0.8]],
  decor: [['dome', 46, 5.2, 17, 13.4], ['vat', 3.4, 28, 3, 5], ['vat', 54.6, 34, 3, 5]],
  floor: [],
  rooms: {
    laboratory: { name: 'Laboratory', rects: [[5, 3, 18, 10]], cut: [2, 0, 0, 0], doors: [[19, 5, 19, 7], [16, 11, 18, 11]] },
    greenhouse: { name: 'Greenhouse', rects: [[39, 2, 52, 10]], cut: [3, 3, 0, 0], doors: [[38, 5, 38, 7], [39, 11, 41, 11]] },
    main: { name: 'Main Hall', rects: [[24, 13, 33, 24], [20, 15, 37, 21]], cut: [2, 2, 2, 2], doors: [[27, 12, 30, 12], [27, 25, 30, 25], [19, 17, 19, 19], [38, 17, 38, 19]] },
    security: { name: 'Security', rects: [[4, 15, 14, 22]], doors: [[15, 17, 15, 19]] },
    communications: { name: 'Communications', rects: [[43, 15, 53, 22]], doors: [[42, 17, 42, 19]] },
    office: { name: 'Office', rects: [[9, 28, 24, 36]], cut: [0, 0, 0, 2], doors: [[16, 27, 18, 27], [25, 31, 25, 33]] },
    administration: { name: 'Administration', rects: [[33, 28, 48, 36]], cut: [0, 0, 2, 0], doors: [[39, 27, 41, 27], [32, 31, 32, 33]] },
  },
  halls: [
    { name: 'North Hall', rect: [20, 5, 37, 7] },
    { name: 'West Hall', rect: [16, 12, 18, 26] },
    { name: 'East Hall', rect: [39, 12, 41, 26] },
    { name: 'South Hall', rect: [26, 31, 31, 33] },
    { name: 'Upper Passage', rect: [27, 8, 30, 11] },
    { name: 'Lower Passage', rect: [27, 26, 30, 30] },
  ],
  props: [
    ['labtable', 9, 6, 12, 7], ['tanks', 5, 5, 5, 8],
    ['planter', 43, 5, 44, 8], ['planter', 47, 5, 48, 8], ['tree', 50, 5, 51, 6],
    ['table', 27, 17, 30, 19],
    ['monitors', 6, 15, 11, 15], ['lockers', 4, 17, 4, 19],
    ['servers', 53, 17, 53, 20], ['dish', 47, 18, 48, 19],
    ['desk', 12, 31, 14, 32], ['desk', 19, 31, 21, 32], ['sofa', 13, 36, 15, 36],
    ['holotable', 37, 31, 40, 32], ['engine', 45, 32, 47, 34],
  ],
  stations: {
    scan1: [15, 9], filters1: [8, 3], reactorA: [13, 3], unlock2: [7, 10],
    oxygenA: [45, 2], filters2: [52, 9], wiring2: [52, 6],
    wiring1: [21, 15], download1: [35, 15], electrical2: [22, 21],
    cameras: [8, 16], unlock1: [6, 22], electrical1: [11, 22],
    comms: [48, 15], reactorB: [51, 22], cables1: [45, 22],
    upload1: [11, 28], wiring3: [22, 28], lights: [9, 34], fuelA: [21, 36],
    radar: [38, 33], oxygenB: [35, 28], download2: [45, 28], fuelB1: [44, 33], align1: [46, 35], align2: [9, 30], cables2: [35, 36],
  },
  vents: [
    [[5, 10], [14, 22], [24, 36]],
    [[42, 10], [53, 15], [48, 28]],
    [[20, 21], [37, 15]],
  ],
  table: { x: 29, y: 18.5, rx: 3.4, ry: 2.6 },
};
