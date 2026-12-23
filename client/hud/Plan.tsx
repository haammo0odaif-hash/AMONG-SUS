import { type ReactNode, useMemo } from 'react';
import { COLORS, TASKS } from '../../shared/constants.ts';
import { corners, kindOf, type Level, type Rect, type Spot } from '../../shared/level.ts';
import type { View } from '../../shared/types.ts';
import { box, circle } from '../art.ts';
import { needed, reach } from '../control.ts';
import { latest, levelOf } from '../net.ts';
import { useStore, useTicking } from '../store.ts';

const shape = (points: [number, number][]) => `M${points.map((p) => p.join(' ')).join('L')}Z`;
const tiles = (list: Rect[]) => list.map((rect) => shape(corners(rect))).join('');
const roomShape = ({ rects, cut }: Level['def']['rooms'][string]) => shape(corners(rects[0], cut)) + tiles(rects.slice(1));
export const middle = ([x0, y0, x1, y1]: Rect) => ({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2 });

/** A drawing of the whole map: rooms, the open floor around them, and names. Whatever else it should show goes inside. */
export function Plan({ level, names = true, className = '', children }: { level: Level; names?: boolean; className?: string; children?: ReactNode }) {
  const { def } = level;
  const floor = useMemo(() => {
    const rooms = Object.values(def.rooms);
    return { ...level.draw(), doors: tiles(rooms.flatMap((r) => r.doors)), rooms: rooms.map(roomShape).join(''), body: shape(def.hull) };
  }, [level, def]);
  return (
    <svg viewBox={`-1 -1 ${def.w + 2} ${def.h + 2}`} className={`overflow-visible ${className}`} role="img" aria-label={`Map: ${def.name}`}>
      <path d={floor.body} fill="#16235a" stroke="#0c1130" strokeWidth="2" strokeLinejoin="round" /><path d={floor.body} fill="none" stroke="#5f7be0" strokeWidth=".7" strokeLinejoin="round" />
      <path d={floor.halls + floor.doors} fill="#7f97dc" stroke="#7f97dc" strokeWidth=".06" /><path d={floor.rooms} fill="#2b438f" />
      <path d={floor.edge} fill="none" stroke="#0c1130" strokeWidth=".8" strokeLinecap="round" />
      {names && <Names level={level} />}
      {children}
    </svg>
  );
}
/** Where the name of a room fits: near the middle, without covering a task, a vent, the emergency button or whoever stands behind it at the start. */
function namePlace(level: Level, { name, rects: [rect] }: Level['def']['rooms'][string]) {
  const words = name.split(' '), size = /\S{13}/.test(name) ? 1.4 : 1.7, { x, y } = middle(rect), { table } = level.def;
  const w = Math.max(...words.map((word) => word.length)) * size * 0.27 + 0.2, h = words.length * 0.9 - 0.15; // half of its width and height
  const signs = [...Object.values(level.stations).map((s) => ({ ...s, r: 1.2 })), ...level.vents.map((s) => ({ ...s, r: 1 })), { ...table, r: 1.4 }, { x: table.x, y: table.y - 2.5, r: 1.4 }];
  let best = { x, y, cost: Infinity };
  for (let dx = -8; dx <= 8; dx += 0.25) for (let dy = -6; dy <= 6; dy += 0.25) {
    const out = Math.max(0, Math.abs(dx) + w - (rect[2] - rect[0] + 1) / 2) + Math.max(0, Math.abs(dy) + h - (rect[3] - rect[1] + 1) / 2);
    const covered = signs.reduce((sum, s) => sum + Math.max(0, Math.min(w + s.r - Math.abs(s.x - x - dx), h + s.r - Math.abs(s.y - y - dy))), 0);
    const cost = covered * 20 + out * 12 + Math.hypot(dx, dy);
    if (cost < best.cost) best = { x: x + dx, y: y + dy, cost };
  }
  return { ...best, words, size };
}
const Names = ({ level }: { level: Level }) => useMemo(() => Object.entries(level.def.rooms).map(([id, room]) => {
  const { x, y, words, size } = namePlace(level, room);
  return <text key={id} data-room={id} x={x} y={y} fill="#fff" stroke="#0c1130" strokeWidth=".55" paintOrder="stroke" strokeLinejoin="round" fontSize={size} fontWeight="600" textAnchor="middle" dominantBaseline="central">{words.map((word, i) => <tspan key={i} x={x} dy={i ? 1.8 : (1 - words.length) * 0.9}>{word}</tspan>)}</text>;
}), [level]);

const Dots = ({ level, ids, r, fill, className }: { level: Level; ids: string[]; r: number; fill: string; className?: string }) => (
  <path d={ids.map((id) => circle(level.stations[id].x, level.stations[id].y, r)).join('')} fill={fill} stroke="#0c1130" strokeWidth=".4" className={className} />);

// The signs on the map. The legend below it shows the same ones
export const VentSign = ({ x, y }: Spot) => <g transform={`translate(${x} ${y})`} stroke="#0c1130" strokeWidth=".22"><path d={box(-0.85, -0.7, 1.7, 1.4, 0.25)} fill="#9aa7c9" /><path d="M-.5-.3H.5M-.5 0H.5M-.5.3H.5" stroke="#8f1f33" /></g>;
export const ButtonSign = ({ x, y }: Spot) => <g transform={`translate(${x} ${y})`} stroke="#0c1130" strokeWidth=".25"><circle r="1.25" fill="#ffc928" /><circle r=".72" fill="#ef3e4a" /></g>;
/** A door lies across its wall, so it is drawn along its longer side. */
export const DoorSign = ({ rect: [x0, y0, x1, y1] }: { rect: Rect }) => {
  const w = x1 - x0 + 1, h = y1 - y0 + 1, d = w >= h ? box(x0, y0 + h / 2 - 0.3, w, 0.6, 0.2) : box(x0 + w / 2 - 0.3, y0, 0.6, h, 0.2);
  return <path d={d} fill="#59c8ff" stroke="#0c1130" strokeWidth=".22" />;
};
/** Where a task can be done. A square, so it can't be mistaken for a player. */
export const TaskSign = ({ x, y, mine = false }: Spot & { mine?: boolean }) => <path d={mine ? box(x - 1, y - 1, 2, 2, 0.45) : box(x - 0.5, y - 0.5, 1, 1, 0.25)} fill={mine ? '#ffc928' : '#35c759'} stroke="#0c1130" strokeWidth={mine ? 0.4 : 0.22} />;
const Doors = ({ level }: { level: Level }) => Object.values(level.def.rooms).flatMap((room, i) => room.doors.map((rect, j) => <DoorSign key={`${i} ${j}`} rect={rect} />));

/** The map with everything this player may know: where they are, their tasks, what is broken, and whom they follow. */
export function MyMap({ v, className }: { v: View; className?: string }) {
  useTicking(500);
  const level = levelOf(v), { spot } = useStore(reach), { tasks, broken } = needed(v), mine = v.players.find((p) => p.id === v.you)!, k = v.hunt ? [] : latest()?.k ?? [], tracked = v.players.find((p) => p.id === v.me.mark);
  return (
    <Plan level={level} names={false} className={className}>
      {v.doors && <path d={roomShape(level.def.rooms[v.doors.room])} fill="#ef3e4a" opacity=".55" />}
      <Doors level={level} />
      {level.vents.map((vent, i) => <VentSign key={i} {...vent} />)}
      <ButtonSign x={level.def.table.x} y={level.def.table.y} />
      {Object.keys(level.stations).filter((id) => kindOf(id) in TASKS && !tasks.includes(id)).map((id) => <TaskSign key={id} {...level.stations[id]} />)}
      {tasks.map((id) => <TaskSign key={id} {...level.stations[id]} mine />)}
      <Names level={level} />
      <Dots level={level} ids={broken} r={1.4} fill="#ef3e4a" className="animate-glow" />
      {v.noise && <circle cx={v.noise.x} cy={v.noise.y} r="2" fill="none" stroke="#ff4a55" strokeWidth=".8" className="animate-glow" />}
      {k.length > 1 && tracked && <circle cx={k[0] / 100} cy={k[1] / 100} r="1.2" fill={COLORS[tracked.look.color].hex} stroke="#fff" strokeWidth=".5" />}
      <circle cx={spot.x} cy={spot.y} r="1.2" fill={COLORS[mine.look.color].hex} stroke="#fff" strokeWidth=".5" />
    </Plan>
  );
}
