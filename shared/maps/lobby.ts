import type { MapDef } from '../level.ts';

/** The launch bay, where everyone waits for the round to start. Small enough to fit on one screen. */
export const lobby: MapDef = {
  name: 'Launch Bay', theme: 'ship', w: 24, h: 15, hull: [[2, 0.4], [22, 0.4], [24.4, 2.8], [24.4, 12.6], [22, 15], [2, 15], [-0.4, 12.6], [-0.4, 2.8]], decor: [],
  floor: [],
  rooms: { bay: { name: 'Launch Bay', rects: [[2, 3, 21, 12]], cut: [2, 2, 2, 2], doors: [] } },
  halls: [],
  props: [['crates', 4, 3, 6, 4], ['crates', 17, 3, 19, 4], ['console', 9, 3, 14, 3], ['seat', 2, 7, 2, 7], ['seat', 2, 9, 2, 9], ['seat', 21, 7, 21, 7], ['seat', 21, 9, 21, 9]],
  stations: {},
  vents: [],
  table: { x: 12, y: 8.5, rx: 4.5, ry: 2 },
};
