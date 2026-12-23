import { type ReactNode, useMemo } from 'react';
import { COLORS } from '../../shared/constants.ts';
import { corners, type Level, type Rect } from '../../shared/level.ts';
import type { View } from '../../shared/types.ts';
import { circle } from '../art.ts';
import { needed, reach } from '../control.ts';
import { latest, levelOf } from '../net.ts';
import { useStore, useTicking } from '../store.ts';

const shape = (points: [number, number][]) => `M${points.map((p) => p.join(' ')).join('L')}Z`;
export const tiles = (list: Rect[]) => list.map((rect) => shape(corners(rect))).join('');
const roomShape = ({ rects, cut }: Level['def']['rooms'][string]) => shape(corners(rects[0], cut)) + tiles(rects.slice(1));
export const middle = ([x0, y0, x1, y1]: Rect) => ({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2 });

/** A drawing of the whole map: rooms, hallways and names. Whatever else it should show goes inside. */
export function Plan({ level, names = true, className = '', children }: { level: Level; names?: boolean; className?: string; children?: ReactNode }) {
  const { def } = level;
  const floor = useMemo(() => {
    const rooms = Object.values(def.rooms);
    return { halls: tiles([...def.halls.map((h) => h.rect), ...rooms.flatMap((r) => r.doors)]), rooms: rooms.map(roomShape).join(''), body: shape(def.hull) };
  }, [def]);
  return (
    <svg viewBox={`-1 -1 ${def.w + 2} ${def.h + 2}`} className={`overflow-visible ${className}`} role="img" aria-label={`Map: ${def.name}`}>
      <path d={floor.body} fill="#1a2a66" stroke="#0c1130" strokeWidth="2" strokeLinejoin="round" /><path d={floor.body} fill="none" stroke="#5f7be0" strokeWidth=".7" strokeLinejoin="round" />
      <path d={floor.halls + floor.rooms} fill="none" stroke="#0c1130" strokeWidth="2.2" strokeLinejoin="round" />
      <path d={floor.halls + floor.rooms} fill="none" stroke="#7f9bff" strokeWidth="1.1" strokeLinejoin="round" />
      <path d={floor.halls} fill="#2c448f" /><path d={floor.rooms} fill="#3b5cc0" />
      {names && Object.entries(def.rooms).map(([id, room]) => {
        const { x, y } = middle(room.rects[0]);
        return <text key={id} x={x} y={y} fill="#dfe7ff" fontSize={/\S{13}/.test(room.name) ? 1.4 : 1.7} fontWeight="600" textAnchor="middle" dominantBaseline="central">{room.name.split(' ').map((word, i, all) => <tspan key={i} x={x} dy={i ? 1.8 : (1 - all.length) * 0.9}>{word}</tspan>)}</text>;
      })}
      {children}
    </svg>
  );
}

const Dots = ({ level, ids, r, fill, className }: { level: Level; ids: string[]; r: number; fill: string; className?: string }) => (
  <path d={ids.map((id) => circle(level.stations[id].x, level.stations[id].y, r)).join('')} fill={fill} stroke="#0c1130" strokeWidth=".4" className={className} />);

/** The map with everything this player may know: where they are, their tasks, what is broken, and whom they follow. */
export function MyMap({ v, className }: { v: View; className?: string }) {
  useTicking(500);
  const level = levelOf(v), { spot } = useStore(reach), { tasks, broken } = needed(v), mine = v.players.find((p) => p.id === v.you)!, k = v.hunt ? [] : latest()?.k ?? [], tracked = v.players.find((p) => p.id === v.me.mark);
  return (
    <Plan level={level} className={className}>
      {v.doors && <path d={roomShape(level.def.rooms[v.doors.room])} fill="#ef3e4a" opacity=".55" />}
      <Dots level={level} ids={tasks} r={1} fill="#ffc928" />
      <Dots level={level} ids={broken} r={1.4} fill="#ef3e4a" className="animate-glow" />
      {v.noise && <circle cx={v.noise.x} cy={v.noise.y} r="2" fill="none" stroke="#ff4a55" strokeWidth=".8" className="animate-glow" />}
      {k.length > 1 && tracked && <circle cx={k[0] / 100} cy={k[1] / 100} r="1.2" fill={COLORS[tracked.look.color].hex} stroke="#fff" strokeWidth=".5" />}
      <circle cx={spot.x} cy={spot.y} r="1.2" fill={COLORS[mine.look.color].hex} stroke="#fff" strokeWidth=".5" />
    </Plan>
  );
}
