import * as Phaser from 'phaser';
import { blocksSight, dist, H, HALLS, type Rect, ROOMS, type StationId, W } from '../shared/map.ts';
import { ray, sightOf } from '../shared/move.ts';
import type { PublicPlayer, View } from '../shared/types.ts';
import { box, circle, ICONS, INK, PAPER, type Part, paste, shade, SHOE, STEEL, worker, wrappedWorker, YELLOW } from './art.ts';
import { play } from './audio.ts';
import { popupOpen } from './dom.ts';
import { needed, stick, updateHud, watching } from './hud.ts';
import { FONT, grain, paintMap, stationSpot, TILE, WALL_TOP } from './mapart.ts';
import { me, net, sealed, visible, walk } from './net.ts';

const CHUNK = 20; // tiles per side of one map texture, small enough for every iPad's GPU
const DARK = 0x1a0f1c, DARKNESS = 0.8;
const DOLL = 0.62; // paper dolls are drawn at 2 pixels per unit and shown at this scale
const BIG = 60;

/** One paper doll in the world. */
class Doll {
  box: Phaser.GameObjects.Container;
  feet: Phaser.GameObjects.Image[];
  body: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  x = 0;
  y = 0;
  stride = 0;
  shown = false;

  constructor(scene: World, p: PublicPlayer, mate: boolean) {
    const shadow = scene.add.image(0, 2, 'shadow').setAlpha(0.35);
    this.feet = [-1, 1].map((side) => scene.add.image(side * 13, 0, 'shoe').setScale(DOLL));
    this.body = scene.add.image(0, 4, scene.doll(`doll-${p.color}-${p.hat}`, worker(p.color, p.hat))).setOrigin(0.5, 268 / 292).setScale(DOLL);
    this.label = scene.add.text(0, -168, mate ? `◆ ${p.name}` : p.name, { fontFamily: FONT, fontSize: '26px', fontStyle: '800', color: mate ? '#ff8a75' : PAPER, stroke: INK, strokeThickness: 7 }).setOrigin(0.5);
    this.box = scene.add.container(0, 0, [shadow, ...this.feet, this.body, this.label]).setVisible(false);
  }

  /** Moves to (x, y) in tiles. The legs swing by how far it really went. Returns true when a foot comes down. */
  place(x: number, y: number, dt: number) {
    const strides = Math.floor(this.stride / (Math.PI * 2));
    const moved = this.shown ? Math.hypot(x - this.x, y - this.y) : 0;
    const walking = moved > 0.002 && moved < 1;
    if (walking) {
      this.stride += moved * 4.2;
      if (Math.abs(x - this.x) > 0.004) this.body.setFlipX(x < this.x);
    } else this.stride = 0;
    const swing = Math.sin(this.stride);
    this.feet[0].y = Math.min(0, -swing * 11);
    this.feet[1].y = Math.min(0, swing * 11);
    this.body.y = 4 - Math.abs(swing) * 6;
    this.body.rotation = swing * 0.05;
    this.x = x;
    this.y = y;
    this.shown = true;
    this.box.setPosition(x * TILE, y * TILE + 14).setDepth(100 + y).setVisible(true).setAlpha(Math.min(1, this.box.alpha + dt / 120));
    return Math.floor(this.stride / (Math.PI * 2)) > strides;
  }

  hide() {
    this.shown = false;
    this.box.setVisible(false).setAlpha(0);
  }
}

class World extends Phaser.Scene {
  private dolls = new Map<string, Doll>();
  private bundles = new Map<string, Phaser.GameObjects.Image>();
  private marks: Phaser.GameObjects.Image[] = [];
  private shutters: Phaser.GameObjects.Image[] = [];
  private fog!: Phaser.GameObjects.Graphics;
  private corners: { x: number; y: number }[] = [];
  private cornersFor: unknown = 0;
  private range = BIG;
  private closing = false; // the shutters were down in the last frame
  private outFor = 0; // milliseconds since this player was wrapped or removed
  private cast = '';

  create() {
    this.canvas('card', 128, 128, (ctx) => {
      ctx.fillStyle = WALL_TOP;
      ctx.fillRect(0, 0, 128, 128);
      ctx.drawImage(grain(), 0, 0);
    });
    this.add.tileSprite(-25 * TILE, -20 * TILE, (W + 50) * TILE, (H + 40) * TILE, 'card').setOrigin(0); // card beyond the edge of the map
    for (let cx = 0; cx < W; cx += CHUNK) for (let cy = 0; cy < H; cy += CHUNK) {
      const key = `map-${cx}-${cy}`, size = CHUNK * TILE, texture = this.textures.createCanvas(key, size, size)!;
      paintMap(texture.getContext(), cx * TILE, cy * TILE);
      texture.refresh();
      this.add.image(cx * TILE, cy * TILE, key).setOrigin(0);
    }
    this.canvas('shadow', 80, 36, (ctx) => {
      ctx.scale(1, 0.42);
      const g = ctx.createRadialGradient(40, 43, 0, 40, 43, 40);
      g.addColorStop(0.4, '#1a0f0a');
      g.addColorStop(1, 'rgba(26,15,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 80, 86);
    });
    this.canvas('shoe', 60, 40, (ctx) => {
      ctx.translate(30, 22);
      ctx.scale(2, 2);
      paste(ctx, SHOE, 2.5);
    });
    this.canvas('tape', 88, 88, (ctx) => {
      ctx.translate(44, 40);
      ctx.scale(1.6, 1.6);
      paste(ctx, ICONS.wrap, 2.5);
    });
    this.canvas('mark', 132, 132, (ctx) => {
      ctx.strokeStyle = YELLOW;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.roundRect(18, 26, 88, 88, 20);
      ctx.stroke();
      ctx.translate(106, 26);
      paste(ctx, [[circle(0, 0, 18), YELLOW], ['M-4-12H4L2.500 3H-2.500Z', INK], [circle(0, 8, 3.2), INK]], 3);
    });
    this.canvas('shutter', 160, 160, (ctx) => {
      paste(ctx, [[box(6, 6, 148, 148), STEEL], [box(6, 6, 148, 14) + box(6, 140, 148, 14), YELLOW], ...[34, 60, 86, 112].map((y): Part => [box(14, y, 132, 12), shade(STEEL, 0.3)])], 5);
    });
    this.shutters = [0, 1].map(() => this.add.image(0, 0, 'shutter').setDepth(40).setVisible(false));
    this.fog = this.add.graphics().setDepth(50);
    this.cameras.main.setBackgroundColor(WALL_TOP);
  }

  canvas(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    if (!this.textures.exists(key)) {
      const t = this.textures.createCanvas(key, w, h)!;
      draw(t.getContext());
      t.refresh();
    }
    return key;
  }

  doll(key: string, parts: Part[]) {
    return this.canvas(key, 184, 292, (ctx) => {
      ctx.translate(92, 268);
      ctx.scale(2, 2);
      paste(ctx, parts, 3);
    });
  }

  update(_time: number, delta: number) {
    const v = net.view, dt = Math.min(delta, 100);
    if (!v || v.phase === 'lobby') return;
    // A locked iPad can sleep through the lobby, so a new round is recognised by who is in it and how they look.
    const cast = JSON.stringify([v.players.map((p) => [p.id, p.color, p.hat]), v.me.mates]);
    if (cast !== this.cast) this.clear();
    this.cast = cast;
    walk(dt, stick, v.phase === 'play' && !popupOpen());
    const seen = visible(), { players, bodies } = seen, hall = v.me.watching === null ? null : HALLS[v.me.watching].rect;
    v.players.forEach((p, i) => this.bundle(p, bodies.get(i)));
    // Someone who was just wrapped sees it happen before they start watching the others.
    this.outFor = v.me.out ? this.outFor + dt : 0;
    const eye = v.me.out && this.outFor > 2000 ? this.dolls.get(watching.id) ?? me : me;
    v.players.forEach((p, i) => {
      const at = p.id !== v.you ? players.get(i) : v.me.out || hall ? undefined : me, doll = this.dollFor(p, v);
      if (!at) doll.hide();
      else if (doll.place(at.x, at.y, dt) && !hall) play('step', Math.max(0, 1 - dist(at, eye) / 9) * (at === me ? 0.35 : 0.6));
    });
    updateHud(v, seen);
    this.mark(hall ? [] : Object.values(needed(v)).flat());
    this.shut(dt);
    if (hall) return this.film(hall);
    const alive = v.phase === 'play' && !v.me.out;
    this.look(eye.x, eye.y, v);
    const range = alive ? sightOf(v.me.role, v.settings, v.sabotage) : BIG;
    this.range = Math.abs(range - this.range) > 20 ? range : this.range + (range - this.range) * (1 - Math.exp(-dt / 250));
    this.darken(eye.x, eye.y);
  }

  /** Slides the shutters of a jammed room down, or up again. */
  private shut(dt: number) {
    const room = sealed(), doors = room ? ROOMS[room].doors as Rect[] : [];
    this.shutters.forEach((image, i) => {
      const door = doors[i];
      if (door) image.setPosition((door[0] + 1) * TILE, door[1] * TILE).setOrigin(0.5, 0).setVisible(true);
      const down = Phaser.Math.Clamp(image.scaleY + ((door ? 1 : -1) * dt) / 220, 0, 1);
      image.setScale(1, door && !this.closing ? 0 : down);
      if (!down) image.setVisible(false);
    });
    this.closing = !!room;
  }

  /** Points the camera at a whole corridor, with everything around it blacked out. */
  private film([x0, y0, x1, y1]: Rect) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1, { width, height } = this.scale;
    this.cameras.main.setZoom(Math.min((width * 0.94) / (w * TILE), (height * 0.7) / (h * TILE))).centerOn((x0 + w / 2) * TILE, (y0 + h / 2) * TILE);
    this.fog.clear().fillStyle(DARK, 0.94);
    for (const [x, y, fw, fh] of [[-BIG, -BIG, 3 * BIG, BIG + y0], [-BIG, y1 + 1, 3 * BIG, BIG], [-BIG, y0, BIG + x0, h], [x1 + 1, y0, BIG, h]]) this.fog.fillRect(x * TILE, y * TILE, fw * TILE, fh * TILE);
    this.range = BIG;
  }

  /** Marks the machines where this player still has work. They show in the dark too. */
  private mark(stations: StationId[]) {
    while (this.marks.length < stations.length) this.marks.push(this.add.image(0, 0, 'mark').setOrigin(62 / 132, 70 / 132).setDepth(60));
    this.marks.forEach((image, i) => {
      const at = stations[i] && stationSpot(stations[i]);
      image.setVisible(!!at);
      if (at) image.setPosition(at.x, at.y).setAlpha(0.75 + Math.sin(this.time.now / 300) * 0.25);
    });
  }

  private dollFor(p: PublicPlayer, v: View) {
    let doll = this.dolls.get(p.id);
    if (!doll) this.dolls.set(p.id, (doll = new Doll(this, p, v.me.mates.includes(p.id))));
    return doll;
  }

  /** Shows or hides a player's wrapped-up body, with a roll of tape circling it if we saw it happen. */
  private bundle(p: PublicPlayer, at?: { x: number; y: number }) {
    let image = this.bundles.get(p.id);
    if (!at) return void image?.setVisible(false);
    if (image?.visible) return;
    if (!image) {
      image = this.add.image(0, 0, this.doll(`wrapped-${p.color}-${p.hat}`, wrappedWorker(p.color, p.hat))).setOrigin(0.5, 268 / 292);
      this.bundles.set(p.id, image);
    }
    const x = at.x * TILE, y = at.y * TILE + 16;
    image.setPosition(x, y).setVisible(true).setDepth(99 + at.y).setScale(DOLL).setAngle(7);
    if (!this.dolls.get(p.id)?.shown) return;
    const tape = this.add.image(x, y, 'tape').setDepth(300), turn = { a: 0 };
    this.tweens.add({ targets: image, angle: { from: -14, to: 7 }, scaleX: { from: DOLL * 0.75, to: DOLL }, duration: 700, ease: 'Bounce.Out' });
    this.tweens.add({
      targets: turn, a: Math.PI * 6, duration: 700, onComplete: () => tape.destroy(),
      onUpdate: () => tape.setPosition(x + Math.cos(turn.a) * 62, y - 62 + Math.sin(turn.a) * 16 + turn.a * 2).setDepth(Math.sin(turn.a) > 0 ? 300 : 98),
    });
  }

  /** Forgets the last round's players. */
  private clear() {
    for (const doll of this.dolls.values()) doll.box.destroy();
    for (const image of this.bundles.values()) image.destroy();
    this.dolls.clear();
    this.bundles.clear();
  }

  /** Points the camera. The zoom depends on settings only, so it never hints at anyone's role. */
  private look(x: number, y: number, v: View) {
    const tall = 2 * Math.max(v.settings.workerSight, v.settings.saboteurSight) + 2;
    this.cameras.main.setZoom(this.scale.height / (tall * TILE)).centerOn(x * TILE, (y - 0.4) * TILE);
  }

  /** Covers everything that walls or distance hide from (x, y). */
  private darken(x: number, y: number) {
    const g = this.fog.clear(), range = this.range, door = sealed();
    if (range > 20) return;
    if (this.cornersFor !== door) {
      this.cornersFor = door;
      this.corners = [];
      const wall = (tx: number, ty: number) => blocksSight(tx, ty, door);
      for (let cy = 0; cy <= H; cy++) for (let cx = 0; cx <= W; cx++) {
        const a = wall(cx - 1, cy - 1), b = wall(cx, cy - 1), c = wall(cx - 1, cy), d = wall(cx, cy), n = +a + +b + +c + +d;
        if (n === 1 || n === 3 || (n === 2 && a === d)) this.corners.push({ x: cx, y: cy });
      }
    }
    const angles = Array.from({ length: 96 }, (_, i) => (i / 96) * Math.PI * 2 - Math.PI);
    for (const c of this.corners) {
      if (Math.hypot(c.x - x, c.y - y) > range + 1) continue;
      const a = Math.atan2(c.y - y, c.x - x);
      angles.push(a - 0.0002, a, a + 0.0002);
    }
    angles.sort((a, b) => a - b);
    const rays = angles.map((a) => {
      const cos = Math.cos(a), sin = Math.sin(a);
      return { cos, sin, d: ray(x, y, cos, sin, range, door) };
    });
    const soft = range * 0.72, far = BIG, rim = 0.3; // the rim keeps the face of nearby walls lit
    const px = (r: { cos: number; sin: number }, d: number) => [(x + r.cos * d) * TILE, (y + r.sin * d) * TILE] as const;
    const dim = (d: number) => DARKNESS * Math.max(0, Math.min(1, (d - soft) / (range - soft)));
    rays.forEach((p, i) => {
      const q = rays[(i + 1) % rays.length];
      const [ax, ay] = px(p, p.d + rim), [bx, by] = px(q, q.d + rim), [cx, cy] = px(p, far), [dx, dy] = px(q, far);
      g.fillStyle(DARK, DARKNESS).fillTriangle(ax, ay, cx, cy, dx, dy).fillTriangle(ax, ay, dx, dy, bx, by);
      if (p.d <= soft && q.d <= soft) return;
      const [ex, ey] = px(p, Math.min(soft, p.d)), [fx, fy] = px(q, Math.min(soft, q.d)), pa = dim(p.d), qa = dim(q.d);
      g.fillGradientStyle(DARK, DARK, DARK, DARK, 0, pa, qa, 0).fillTriangle(ex, ey, ax, ay, bx, by);
      g.fillGradientStyle(DARK, DARK, DARK, DARK, 0, qa, 0, 0).fillTriangle(ex, ey, bx, by, fx, fy);
    });
  }
}

/** Starts the game picture behind the menus. */
export function startWorld(parent: HTMLElement) {
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return { dpr, w: Math.round(parent.clientWidth * dpr), h: Math.round(parent.clientHeight * dpr) };
  };
  const { dpr, w, h } = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: w,
    height: h,
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    render: { powerPreference: 'high-performance' },
    banner: false,
    scene: World,
  });
  // Phaser redraws everything once the graphics come back. If they don't, a fresh page gets the seat back, but only while online.
  game.canvas.addEventListener('webglcontextlost', () => {
    const check = setInterval(() => {
      if (!(game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl.isContextLost()) clearInterval(check);
      else if (!net.resuming) location.reload();
    }, 6000);
  });
  new ResizeObserver(() => {
    const { dpr, w, h } = size();
    game.scale.setZoom(1 / dpr);
    game.scale.resize(w, h);
  }).observe(parent);
}
