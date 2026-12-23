import type { MapDef } from '../level.ts';

/** The launch bay, where everyone waits for the round to start. Small enough to fit on one screen. */
export const lobby: MapDef = {
  name: 'Launch Bay', theme: 'ship', w: 24, h: 15,
  rooms: { bay: { name: 'Launch Bay', rects: [[2, 3, 21, 12]], doors: [] } },
  halls: [],
  props: [['crates', 2, 3, 4, 4], ['crates', 19, 3, 21, 4], ['console', 9, 3, 14, 3], ['seat', 2, 7, 2, 7], ['seat', 2, 9, 2, 9], ['seat', 21, 7, 21, 7], ['seat', 21, 9, 21, 9]],
  stations: {},
  vents: [],
  table: { x: 12, y: 8.5, rx: 4.5, ry: 2 },
};
