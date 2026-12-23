import type { MapDef } from '../level.ts';

export const facility: MapDef = {
  name: 'Research Facility', theme: 'lab', w: 58, h: 45,
  hull: [[5, 0], [53, 0], [58.2, 5.2], [58.2, 40.4], [53.6, 45.4], [4.4, 45.4], [-0.2, 40.4], [-0.2, 5.2]],
  decor: [
    ['vat', 0.4, 1.4, 4, 5.4], ['vat', 57.6, 1.4, 4, 5.4], ['shards', -2.6, 18, 6, 6], ['shards', 60.6, 13, 6, 6], ['shards', 1, 43.6, 7, 6], ['vat', 59.4, 27, 4, 5.4], ['shards', 57.4, 44, 6, 6], ['vat', -1.6, 30, 4, 5.4],
  ],
  floor: [[[20, 4, 37, 13]], [[8, 13, 49, 15]], [[16, 13, 41, 42]]],
  rooms: {
    labA: { name: 'Laboratory A', rects: [[5, 3, 18, 11]], cut: [3, 0, 0, 0], doors: [[19, 6, 19, 8], [15, 12, 17, 12]] },
    labB: { name: 'Laboratory B', rects: [[39, 3, 52, 11]], cut: [0, 3, 0, 0], doors: [[38, 6, 38, 8], [40, 12, 42, 12]] },
    control: { name: 'Control Room', rects: [[24, 14, 33, 27], [20, 17, 37, 24]], cut: [2, 2, 2, 2], doors: [[27, 13, 30, 13], [27, 28, 30, 28], [19, 19, 19, 22], [38, 19, 38, 22]] },
    storage: { name: 'Storage', rects: [[3, 17, 14, 25]], cut: [0, 0, 0, 3], doors: [[15, 20, 15, 22], [10, 16, 12, 16]] },
    chamber: { name: 'Test Chamber', rects: [[43, 17, 54, 27]], cut: [0, 0, 3, 0], doors: [[42, 20, 42, 22], [45, 16, 47, 16]] },
    emergency: { name: 'Emergency', rects: [[20, 33, 37, 42]], cut: [2, 2, 0, 0], doors: [[27, 32, 30, 32], [19, 36, 19, 38], [38, 36, 38, 38]] },
  },
  halls: [
    { name: 'North Corridor', rect: [20, 4, 37, 12] },
    { name: 'West Corridor', rect: [16, 13, 18, 28] },
    { name: 'East Corridor', rect: [39, 13, 41, 28] },
    { name: 'South Corridor', rect: [16, 29, 41, 31] },
    { name: 'Emergency West', rect: [16, 32, 18, 42] },
    { name: 'Emergency East', rect: [39, 32, 41, 42] },
  ],
  props: [
    ['labtable', 9, 6, 12, 7], ['tanks', 5, 6, 5, 9],
    ['crystal', 44, 6, 46, 8], ['tanks', 52, 6, 52, 9],
    ['garden', 20, 4, 26, 4], ['garden', 31, 4, 37, 4], ['garden', 8, 13, 8, 15], ['garden', 49, 13, 49, 15], ['garden', 16, 42, 18, 42], ['garden', 39, 42, 41, 42],
    ['table', 27, 19, 30, 21], ['console', 20, 17, 22, 17], ['console', 35, 17, 37, 17], ['console', 20, 24, 22, 24], ['console', 35, 24, 37, 24],
    ['crates', 6, 20, 8, 21], ['tanks', 3, 19, 3, 21], ['lockers', 14, 24, 14, 25],
    ['reactor', 49, 20, 52, 23],
    ['capsule', 22, 40, 23, 42], ['capsule', 26, 40, 27, 42], ['capsule', 30, 40, 31, 42], ['capsule', 34, 40, 35, 42], ['bed', 25, 36, 25, 37], ['bed', 32, 36, 32, 37],
  ],
  stations: {
    scan1: [15, 9], filters1: [8, 3], wiring2: [13, 3], oxygenA: [8, 11],
    unlock1: [42, 3], electrical2: [48, 3], oxygenB: [50, 11], align2: [47, 7],
    upload1: [26, 14], radar: [31, 14], cameras: [26, 27], wiring1: [31, 27],
    fuelA: [5, 17], cables1: [8, 17], lights: [10, 25], electrical1: [7, 25],
    reactorA: [50, 17], reactorB: [48, 27], fuelB1: [54, 19], align1: [54, 23], download2: [44, 27],
    comms: [22, 33], download1: [34, 33], cables2: [20, 40], filters2: [37, 40], unlock2: [24, 33], wiring3: [37, 35],
  },
  vents: [
    [[18, 3], [3, 17], [20, 35]],
    [[52, 11], [43, 17], [33, 39]],
    [[24, 25], [33, 16]],
  ],
  table: { x: 29, y: 20.5, rx: 3.4, ry: 2.6 },
};
