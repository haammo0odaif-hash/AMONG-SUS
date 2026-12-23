import type { MapDef } from '../level.ts';

export const facility: MapDef = {
  name: 'Research Facility', theme: 'lab', w: 58, h: 42,
  hull: [[5, 0], [53, 0], [58.2, 5.2], [58.2, 37.4], [53.6, 42.4], [4.4, 42.4], [-0.2, 37.4], [-0.2, 5.2]],
  decor: [
    ['vat', 0.4, 1.4, 4, 5.4], ['vat', 57.6, 1.4, 4, 5.4], ['shards', -2.6, 18, 6, 6], ['shards', 60.6, 13, 6, 6], ['shards', 1, 40.6, 7, 6], ['vat', 59.4, 27, 4, 5.4], ['shards', 57.4, 41, 6, 6], ['vat', -1.6, 30, 4, 5.4],
  ],
  floor: [],
  rooms: {
    labA: { name: 'Laboratory A', rects: [[5, 3, 18, 11]], cut: [3, 0, 0, 0], doors: [[19, 6, 19, 8], [16, 12, 18, 12]] },
    labB: { name: 'Laboratory B', rects: [[39, 3, 52, 11]], cut: [0, 3, 0, 0], doors: [[38, 6, 38, 8], [39, 12, 41, 12]] },
    control: { name: 'Control Room', rects: [[23, 12, 34, 25], [20, 15, 37, 22]], cut: [2, 2, 2, 2], doors: [[27, 11, 30, 11], [27, 26, 30, 26], [19, 18, 19, 20], [38, 18, 38, 20]] },
    storage: { name: 'Storage', rects: [[3, 16, 14, 24]], cut: [0, 0, 0, 3], doors: [[15, 18, 15, 20]] },
    chamber: { name: 'Test Chamber', rects: [[43, 15, 54, 25]], cut: [0, 0, 3, 0], doors: [[42, 18, 42, 20]] },
    emergency: { name: 'Emergency', rects: [[20, 30, 37, 39]], cut: [2, 2, 0, 0], doors: [[27, 29, 30, 29], [19, 33, 19, 35], [38, 33, 38, 35]] },
  },
  halls: [
    { name: 'North Corridor', rect: [20, 6, 37, 8] },
    { name: 'West Corridor', rect: [16, 13, 18, 35] },
    { name: 'East Corridor', rect: [39, 13, 41, 35] },
    { name: 'Upper Lock', rect: [27, 9, 30, 10] },
    { name: 'Lower Lock', rect: [27, 27, 30, 28] },
  ],
  props: [
    ['labtable', 9, 6, 12, 7], ['tanks', 5, 6, 5, 9],
    ['crystal', 44, 6, 46, 8], ['tanks', 52, 6, 52, 9],
    ['table', 27, 17, 30, 19], ['console', 21, 16, 21, 21], ['console', 36, 16, 36, 21],
    ['crates', 6, 19, 8, 20], ['tanks', 3, 18, 3, 21], ['lockers', 14, 22, 14, 23],
    ['reactor', 47, 18, 50, 21],
    ['capsule', 22, 37, 23, 39], ['capsule', 26, 37, 27, 39], ['capsule', 30, 37, 31, 39], ['capsule', 34, 37, 35, 39], ['bed', 25, 33, 25, 34], ['bed', 32, 33, 32, 34],
  ],
  stations: {
    scan1: [15, 9], filters1: [8, 3], wiring2: [13, 3], oxygenA: [8, 11],
    unlock1: [42, 3], electrical2: [48, 3], oxygenB: [50, 11], align2: [47, 7],
    upload1: [25, 12], radar: [32, 12], cameras: [25, 25], wiring1: [32, 25],
    fuelA: [5, 16], cables1: [12, 16], lights: [10, 24], electrical1: [7, 24],
    reactorA: [48, 15], reactorB: [48, 25], fuelB1: [54, 17], align1: [54, 21], download2: [44, 25],
    comms: [22, 30], download1: [34, 30], cables2: [20, 37], filters2: [37, 37], unlock2: [24, 30], wiring3: [37, 32],
  },
  vents: [
    [[18, 3], [3, 16], [20, 32]],
    [[52, 11], [43, 15], [33, 36]],
    [[20, 22], [37, 15]],
  ],
  table: { x: 29, y: 18.5, rx: 3.4, ry: 2.6 },
};
