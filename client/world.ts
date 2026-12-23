import * as Phaser from 'phaser';
import { FADED, FX, GHOST, SCANNING, SHIELDED } from '../shared/constants.ts';
import { dist, type Level, type Rect, type Spot } from '../shared/level.ts';
import { ray, sightOf } from '../shared/move.ts';
import type { Look, PublicPlayer, View } from '../shared/types.ts';
import { astronaut, box, circle, emptySuit, GREEN, INK, leg, oval, paint, type Part, PET_ART, RED, SKY, SLIME, WHITE, YELLOW } from './art.ts';
import { play } from './audio.ts';
import { feel, needed, stick } from './control.ts';
import { FONT, paintDoor, paintMap, paintSky, SKY_COLOR, SKY_SIZE, stationSpot, TILE } from './mapart.ts';
import { nav } from './nav.ts';
import { type Actor, type Fallen, happened, latest, levelOf, me, net, serverNow, visible, walk } from './net.ts';

const CHUNK = 12; // tiles per side of one map picture, small enough for every iPad's graphics chip
const MARGIN = 2; // at least this many tiles are painted around a map
const DARK = 0x070b26, DARKNESS = 0.86;
const DOLL = 0.57; // astronauts are drawn at 2 pixels per unit and shown at this scale
const FAR = 90; // tiles; further than any map is wide
const FACE = 66; // how much of a wall's front is seen, in pixels
const EDGE = 1.5; // the soft edge is painted this much further than sight reaches, because wall fronts stick out

const lookKey = ({ color, hat, skin, visor }: Look, alien: boolean) => `${color}.${hat}.${skin}.${visor}.${alien}`;

/** One astronaut in the world, with their name, legs that walk, and a pet that follows. */
class Doll {
  box: Phaser.GameObjects.Container;
  x = 0;
  y = 0;
  shown = false;
  used = 0; // the frame it was last needed in
  private scene: World;
  private figure: Phaser.GameObjects.Container; // turned around when walking to the left
  private legs: Phaser.GameObjects.Image[];
  private body: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private bubble: Phaser.GameObjects.Image;
  private scan: Phaser.GameObjects.Image;
  private pet: Phaser.GameObjects.Image;
  private wearing = '';
  private stride = 0;

  constructor(scene: World) {
    this.scene = scene;
    this.shadow = scene.add.image(0, 0, 'shadow').setAlpha(0.4);
    this.legs = [-1, 1].map((side) => scene.add.image(side * 11, 0, 'shadow').setOrigin(0.5, 36 / 44).setScale(DOLL));
    this.body = scene.add.image(0, 0, 'shadow').setOrigin(0.5, 280 / 296).setScale(DOLL);
    this.figure = scene.add.container(0, 0, [...this.legs, this.body]);
    this.scan = scene.add.image(0, 0, 'scan').setVisible(false);
    this.bubble = scene.add.image(0, -58, 'bubble').setVisible(false);
    this.label = scene.add.text(0, -158, '', { fontFamily: FONT, fontSize: '27px', fontStyle: '700', color: WHITE, stroke: INK, strokeThickness: 7 }).setOrigin(0.5);
    this.box = scene.add.container(0, 0, [this.shadow, this.figure, this.scan, this.bubble, this.label]).setVisible(false);
    this.pet = scene.add.image(0, 0, 'shadow').setOrigin(0.5, 108 / 120).setScale(DOLL * 0.92).setVisible(false);
  }

  /** Puts on somebody's look and name. Cheap when nothing changed. */
  dress({ look, name }: PublicPlayer, alien: boolean, color: string) {
    const key = `${lookKey(look, alien)} ${look.pet} ${name} ${color}`;
    if (key === this.wearing) return;
    this.wearing = key;
    const { scene } = this, foot = scene.art(`leg ${look.color}`, 52, 44, 26, 36, leg(look.color));
    for (const image of this.legs) image.setTexture(foot);
    this.body.setTexture(scene.art(lookKey(look, alien), 192, 296, 96, 280, astronaut(look, alien)));
    this.pet.setTexture(look.pet ? scene.art(`pet ${look.pet}`, 128, 120, 64, 108, PET_ART[look.pet]) : 'shadow').setData('any', !!look.pet);
    this.label.setText(name).setColor(color);
  }

  /** Moves to (x, y) in tiles. The legs swing by how far it really went. Returns true when a foot comes down. */
  place(x: number, y: number, flags: number, dt: number, time: number) {
    const before = Math.floor(this.stride / Math.PI), moved = this.shown ? Math.hypot(x - this.x, y - this.y) : 0, walking = moved > 0.002 && moved < 1, ghost = !!(flags & GHOST);
    if (walking) {
      this.stride += moved * 4;
      if (Math.abs(x - this.x) > 0.004) this.figure.scaleX = x < this.x ? -1 : 1;
    } else this.stride = 0;
    const swing = Math.sin(this.stride), px = x * TILE, py = y * TILE + 16;
    this.legs.forEach((image, i) => {
      const s = i ? swing : -swing;
      image.setPosition((i ? 11 : -11) + s * 5, Math.min(0, -s * 11)).setRotation(-s * 0.35).setVisible(!ghost);
    });
    const breath = Math.sin(time / 420 + this.x) * 0.012;
    this.body.setPosition(0, -Math.abs(swing) * 5 - (ghost ? 14 + Math.sin(time / 380) * 9 : 0)).setRotation(swing * 0.045).setScale(DOLL, DOLL * (walking ? 1 : 1 + breath));
    this.shadow.setVisible(!ghost);
    this.scan.setVisible(!!(flags & SCANNING)).setY(-58 + Math.sin(time / 260) * 56);
    this.bubble.setVisible(!!(flags & SHIELDED)).setAlpha(0.75 + Math.sin(time / 150) * 0.2);
    if (!this.shown) this.pet.setPosition(px, py);
    this.x = x;
    this.y = y;
    this.shown = true;
    const full = ghost ? 0.55 : flags & FADED ? 0.38 : 1;
    this.box.setPosition(px, py).setDepth(100 + y).setVisible(true).setAlpha(Math.min(full, this.box.alpha + dt / 120));

    const pet = this.pet, side = -this.figure.scaleX * 58, ease = 1 - Math.exp(-dt / 170), wasX = pet.x;
    pet.setVisible(!ghost && pet.getData('any')).setAlpha(this.box.alpha);
    pet.x += (px + side - pet.x) * ease;
    pet.y += (py + 4 - pet.y) * ease;
    if (Math.abs(pet.x - wasX) > 0.4) pet.setFlipX(pet.x < wasX);
    else if (!walking) pet.setFlipX(this.figure.scaleX < 0);
    pet.setDepth(100 + (pet.y - 16) / TILE).setScale(DOLL * 0.92, DOLL * 0.92 * (1 + Math.sin(time / 210) * 0.03));
    return walking && !ghost && Math.floor(this.stride / Math.PI) > before;
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.box.setVisible(false).setAlpha(0);
    this.pet.setVisible(false);
  }
  destroy() {
    this.box.destroy();
    this.pet.destroy();
  }
}

class World extends Phaser.Scene {
  private level: Level | null = null;
  private sky!: Phaser.GameObjects.TileSprite;
  private tiles: Phaser.GameObjects.Image[] = [];
  private unpainted: Spot[] = []; // pieces of the map still to be painted
  private dolls = new Map<string, Doll>();
  private suits = new Map<number, Phaser.GameObjects.Container>();
  private marks: Phaser.GameObjects.Image[] = [];
  private doors: Phaser.GameObjects.Image[] = [];
  private doorsOf = '';
  private arrows: Phaser.GameObjects.Image[] = [];
  private lit!: Phaser.GameObjects.Graphics; // the shape of everything in sight, cut out of the fog
  private fog!: Phaser.GameObjects.Graphics;
  private edge!: Phaser.GameObjects.Image; // sight fades out softly towards its limit
  private corners: Spot[] = [];
  private cornersFor = '';
  private range = FAR;
  private outFor = 0; // milliseconds since this player was taken out
  private feltAt = 0;
  private frame = 0;

  create() {
    this.canvas('shadow', 88, 40, (ctx) => {
      ctx.scale(1, 0.42);
      const g = ctx.createRadialGradient(44, 47, 0, 44, 47, 44);
      g.addColorStop(0.35, '#050820');
      g.addColorStop(1, 'rgba(5,8,32,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 88, 96);
    });
    this.sign('scan', 200, 90, oval(0, 0, 44, 15), '#59ff9a', 3, 'rgba(80,255,150,.28)');
    this.sign('bubble', 260, 300, oval(0, 0, 56, 66) + 'M-34-34Q-24-52-6-54', '#8fdcff', 4, 'rgba(90,200,255,.22)');
    this.sign('mark', 120, 120, box(-22, -22, 44, 44, 9), YELLOW, 5);
    this.sign('broken', 120, 120, box(-22, -22, 44, 44, 9), RED, 6);
    this.sign('ring', 260, 260, circle(0, 0, 58), WHITE, 7);
    this.art('arrow', 130, 100, 65, 50, [['M-22-15L20 0L-22 15L-13 0Z', WHITE, null, 4]]);
    this.art('puff', 220, 220, 110, 110, [[[0, 1, 2, 3, 4, 5, 6].map((i) => circle(Math.cos(i * 0.9) * 26, Math.sin(i * 0.9) * 22, 20)).join('') + circle(0, 0, 26), WHITE, null, 0]]);
    this.art('slime', 240, 90, 120, 45, [['M-52 0Q-56-14-30-15Q-10-20 14-15Q50-18 54-2Q56 13 26 15Q-4 20-28 14Q-50 14-52 0Z', SLIME, null, 2.5], [circle(-14, -3, 5) + circle(18, 4, 4), WHITE, null, 0]]);
    this.sky = this.add.tileSprite(0, 0, 64, 64, 'shadow').setDepth(-10);
    this.canvas('edge', 512, 512, (ctx) => {
      const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256 / EDGE), dark = (alpha: number) => `rgba(7,11,38,${alpha})`;
      for (const [at, alpha] of [[0.7, 0], [0.86, 0.5], [1, 1]]) g.addColorStop(at, dark(alpha * DARKNESS));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    });
    this.lit = this.make.graphics({}, false);
    this.fog = this.add.graphics().setDepth(1000).setMask(this.lit.createGeometryMask().setInvertAlpha());
    this.edge = this.add.image(0, 0, 'edge').setDepth(1000).setMask(this.lit.createGeometryMask());
  }

  canvas(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    if (!this.textures.exists(key)) {
      const texture = this.textures.createCanvas(key, w, h)!;
      draw(texture.getContext());
      texture.refresh();
    }
    return key;
  }
  /** Turns a drawing from art.ts into a texture, 2 pixels per unit, with its (0, 0) at (x, y). */
  art(key: string, w: number, h: number, x: number, y: number, parts: readonly Part[]) {
    return this.canvas(key, w, h, (ctx) => {
      ctx.translate(x, y);
      ctx.scale(2, 2);
      paint(ctx, parts, 3, 2.6);
    });
  }
  /** A bright outline around the middle, for things that point at something. */
  private sign(key: string, w: number, h: number, d: string, color: string, width: number, fill = 'transparent') {
    this.canvas(key, w, h, (ctx) => {
      const path = new Path2D(d);
      ctx.translate(w / 2, h / 2);
      ctx.scale(2, 2);
      ctx.fillStyle = fill;
      ctx.fill(path);
      for (const [stroke, extra] of [[INK, 3], [color, 0]] as const) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width + extra;
        ctx.stroke(path);
      }
    });
  }

  update(time: number, delta: number) {
    const v = net.get().view, dt = Math.min(delta, 100), camera = this.cameras.main;
    this.frame++;
    if (!v) return void camera.setVisible(false);
    if (levelOf(v) !== this.level) this.lay(levelOf(v));
    this.paintNext();
    walk(dt, stick, (v.phase === 'play' || v.phase === 'lobby') && !nav.get().popup && v.me.vent === null && !v.over);
    // The reveal, meetings and the ending cover the whole screen, so nothing behind them has to be drawn.
    camera.setVisible((v.phase === 'play' || v.phase === 'lobby') && !v.over);
    if (!camera.visible) {
      for (const doll of this.dolls.values()) doll.hide();
      happened.length = 0;
      return;
    }
    const seen = visible(), hall = v.me.watching === null ? null : this.level!.def.halls[v.me.watching].rect;
    this.outFor = v.me.out ? this.outFor + dt : 0;
    if (time - this.feltAt > 100) {
      this.feltAt = time;
      feel(v, seen.actors, seen.bodies);
    }
    this.people(v, seen.actors, !hall, dt, time);
    this.fallen(v, seen.bodies);
    this.effects(!hall);
    this.shut(v, dt);
    const { tasks, broken } = needed(v);
    this.mark(hall || v.phase !== 'play' ? [] : [...tasks.map((id) => ({ id, key: 'mark' })), ...broken.map((id) => ({ id, key: 'broken' }))], time);
    if (hall) this.film(hall);
    else {
      if (v.phase === 'lobby') this.lobbyView();
      else this.look(me.x, me.y, v);
      const range = v.phase === 'play' && !v.me.out ? sightOf(v.me.role, v.settings, v.sabotage) : FAR;
      this.range = Math.abs(range - this.range) > 20 ? range : this.range + (range - this.range) * (1 - Math.exp(-dt / 250));
      this.darken(me.x, me.y, v);
    }
    this.point(hall ? [] : this.calls(v), time);
    this.drift(time);
  }

  // ---- The map ----

  /** Throws the old map's pictures away and lines up the new one's, nearest first. */
  private lay(level: Level) {
    for (const image of this.tiles) {
      const { key } = image.texture;
      image.destroy();
      this.textures.remove(key);
    }
    this.tiles = [];
    this.level = level;
    this.unpainted = [];
    for (const doll of this.dolls.values()) doll.destroy();
    this.dolls.clear();
    const { w, h, def } = level;
    const [cols, rows] = [w, h].map((n) => Math.ceil((n + 2 * MARGIN) / CHUNK)), left = (w - cols * CHUNK) / 2, top = (h - rows * CHUNK) / 2; // centered on the map, so engines and rocks get what is left over
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) this.unpainted.push({ x: left + i * CHUNK, y: top + j * CHUNK });
    const start = net.get().view!.phase === 'reveal' ? def.table : me;
    this.unpainted.sort((a, b) => dist({ x: b.x + CHUNK / 2, y: b.y + CHUNK / 2 }, start) - dist({ x: a.x + CHUNK / 2, y: a.y + CHUNK / 2 }, start));
    this.sky.setTexture(this.canvas(`sky ${def.theme}`, SKY_SIZE, SKY_SIZE, (ctx) => paintSky(ctx, def.theme)));
    this.cameras.main.setBackgroundColor(SKY_COLOR[def.theme]);
    this.cornersFor = '';
  }

  /** One piece per frame, so the game never stands still. Most of it happens behind the role reveal. */
  private paintNext() {
    const at = this.unpainted.pop();
    if (!at) return;
    const size = CHUNK * TILE + 2, key = `map ${at.x} ${at.y} ${this.frame}`; // 2 pixels more, so that no gap shows between two pieces
    const texture = this.textures.createCanvas(key, size, size)!;
    paintMap(texture.getContext(), this.level!, at.x * TILE, at.y * TILE);
    texture.refresh();
    this.tiles.push(this.add.image(at.x * TILE, at.y * TILE, key).setOrigin(0).setDepth(0));
  }

  /** What lies outside follows the camera: the ground stays put, stars and clouds move slower than the ship. */
  private drift(time: number) {
    const { theme } = this.level!.def, camera = this.cameras.main, w = this.scale.width / camera.zoom + 8, h = this.scale.height / camera.zoom + 8, x = camera.midPoint.x - w / 2, y = camera.midPoint.y - h / 2;
    const flying = theme === 'ship' || theme === 'airship', slow = flying ? 0.35 : 1;
    this.sky.setPosition(camera.midPoint.x, camera.midPoint.y).setSize(w, h).setTilePosition(x * slow + (flying ? time * (theme === 'ship' ? 0.006 : 0.03) : 0), y * slow);
  }

  /** Slides the doors of a locked room shut, or open again. */
  private shut(v: View, dt: number) {
    const room = v.doors?.room ?? '';
    if (room && room !== this.doorsOf) {
      for (const image of this.doors) image.destroy();
      this.doors = this.level!.def.rooms[room].doors.map(([x0, y0, x1, y1]) => {
        const w = (x1 - x0 + 1) * TILE, h = (y1 - y0 + 1) * TILE;
        return this.add.image(x0 * TILE + (w > h ? 0 : w / 2), y0 * TILE + (w > h ? h / 2 : 0), this.canvas(`door ${w} ${h}`, w, h, (ctx) => paintDoor(ctx, w, h))).setOrigin(w > h ? 0 : 0.5, w > h ? 0.5 : 0).setDepth(90).setData('wide', w > h).setData('shut', 0);
      });
      this.doorsOf = room;
    }
    for (const image of this.doors) {
      const shut = Phaser.Math.Clamp(image.getData('shut') + ((room ? 1 : -1) * dt) / 200, 0, 1), wide = image.getData('wide');
      image.setData('shut', shut).setScale(wide ? shut : 1, wide ? 1 : shut).setVisible(shut > 0);
    }
    if (!room && this.doors.every((image) => !image.visible)) this.doorsOf = '';
  }

  // ---- People ----

  private people(v: View, actors: Actor[], here: boolean, dt: number, time: number) {
    const mine = v.players.findIndex((p) => p.id === v.you), flags = (v.me.out ? GHOST : 0) | (v.me.role === 'phantom' && v.me.abilityUntil > serverNow() ? FADED : 0) | (v.me.panel === null && this.scanning(v) ? SCANNING : 0);
    // A Shapeshifter sees the disguise on themselves. While in a vent, or looking through a camera, we don't see ourselves at all.
    const disguise = v.me.role === 'shapeshifter' && v.me.mark ? v.players.findIndex((p) => p.id === v.me.mark) : -1;
    const all: Actor[] = here && v.me.vent === null && mine >= 0 ? [...actors, { id: 'me', index: disguise >= 0 ? disguise : mine, ...me, flags }] : actors;
    for (const a of all) {
      const p = v.players[a.index];
      if (!p) continue; // somebody just left the lobby, and the next message will say so
      let doll = this.dolls.get(a.id);
      if (!doll) this.dolls.set(a.id, (doll = new Doll(this)));
      doll.used = this.frame;
      doll.dress(p, v.hunt?.seeker === p.id, a.id === 'me' ? '#ffe28a' : v.me.mates.includes(p.id) ? '#ff7d86' : WHITE);
      if (doll.place(a.x, a.y, a.flags, dt, time) && here) play('step', Math.max(0, 1 - dist(a, me) / 9) * (a.id === 'me' ? 0.35 : 0.55));
    }
    for (const doll of this.dolls.values()) if (doll.used !== this.frame) doll.hide();
  }
  private scanning(v: View) {
    const { popup } = nav.get();
    return popup?.kind === 'task' && v.me.tasks[popup.index]?.type === 'scan';
  }

  /** Empty suits. A Viper's victims dissolve into a green puddle. */
  private fallen(v: View, bodies: Fallen[]) {
    for (const { index, x, y, melted } of bodies) {
      let suit = this.suits.get(index);
      if (!suit) {
        const { look } = v.players[index];
        suit = this.add.container(0, 0, [this.add.image(0, 4, 'slime').setScale(0.9), this.add.image(0, 0, this.art(`suit ${lookKey(look, false)}`, 300, 200, 150, 160, emptySuit(look))).setOrigin(0.5, 0.8).setScale(DOLL * 0.95)]).setAlpha(0);
        this.suits.set(index, suit);
      }
      const [puddle, body] = suit.list as Phaser.GameObjects.Image[], left = 1 - melted / 100;
      puddle.setVisible(melted > 0).setScale(0.35 + melted / 160).setAlpha(Math.min(1, left * 3));
      body.setScale(DOLL * 0.95, DOLL * 0.95 * (0.25 + left * 0.75)).setAlpha(0.3 + left * 0.7).setTint(melted > 0 ? 0xc8ffb0 : 0xffffff);
      suit.setPosition(x * TILE, y * TILE + 16).setDepth(99 + y).setAlpha(Math.min(1, suit.alpha + 0.12)).setData('at', this.frame);
    }
    for (const [index, suit] of this.suits) if (suit.getData('at') !== this.frame) {
      suit.destroy();
      this.suits.delete(index);
    }
  }

  /** Things that happen in sight and are over at once. */
  private effects(here: boolean) {
    for (const [kind, x, y] of happened.splice(0)) {
      const px = x * TILE, py = y * TILE, near = here ? Math.max(0.15, 1 - dist({ x, y }, me) / 10) : 0.5;
      play(kind === FX.vent ? 'vent' : kind === FX.shift ? 'shift' : kind === FX.vanish ? 'vanish' : kind === FX.shield ? 'shield' : 'kill', near);
      const [key, tint, to] = kind === FX.kill ? ['ring', RED, 1.5] as const : kind === FX.shield ? ['ring', SKY, 1.3] as const : kind === FX.shift ? ['puff', GREEN, 1.1] as const : kind === FX.vanish ? ['puff', '#b58cff', 1.1] as const : ['puff', '#c9d3ea', 0.8] as const;
      const image = this.add.image(px, py - (kind === FX.vent ? 0 : 46), key).setTint(Phaser.Display.Color.HexStringToColor(tint).color).setDepth(400).setScale(0.25);
      this.tweens.add({ targets: image, scale: to, alpha: { from: 0.95, to: 0 }, duration: 480, ease: 'Quad.Out', onComplete: () => image.destroy() });
    }
  }

  // ---- Signs ----

  /** Frames the stations where this player has something to do. They show in the dark too. */
  private mark(list: { id: string; key: string }[], time: number) {
    while (this.marks.length < list.length) this.marks.push(this.add.image(0, 0, 'mark').setDepth(1001));
    this.marks.forEach((image, i) => {
      const it = list[i];
      image.setVisible(!!it);
      if (!it) return;
      const { x, y } = stationSpot(this.level!, it.id);
      image.setTexture(it.key).setPosition(x, y).setAlpha(0.75 + Math.sin(time / 260) * 0.25).setScale(it.id.startsWith('scan') ? 1.45 : 1.06 + Math.sin(time / 260) * 0.05);
    });
  }

  /** Places somebody points at: a Noisemaker's alarm, the person a Tracker follows, hiders in the last seconds. */
  private calls(v: View): (Spot & { tint: number })[] {
    if (v.phase !== 'play') return [];
    const out: (Spot & { tint: number })[] = [], k = latest()?.k ?? [];
    if (v.noise) out.push({ ...v.noise, tint: 0xff4a55 });
    for (let i = 0; i < k.length; i += 2) out.push({ x: k[i] / 100, y: k[i + 1] / 100, tint: v.hunt ? 0xff4a55 : 0x4cc3ff });
    return out;
  }
  /** A ring where it is, or an arrow at the edge of the screen that shows the way. */
  private point(list: (Spot & { tint: number })[], time: number) {
    while (this.arrows.length < list.length) this.arrows.push(this.add.image(0, 0, 'arrow').setDepth(1002));
    const camera = this.cameras.main, view = camera.worldView;
    this.arrows.forEach((image, i) => {
      const at = list[i];
      image.setVisible(!!at);
      if (!at) return;
      const x = at.x * TILE, y = at.y * TILE - 30, dx = x - view.centerX, dy = y - view.centerY, half = { x: view.width / 2 - 150, y: view.height / 2 - 150 };
      const out = Math.max(Math.abs(dx) / half.x, Math.abs(dy) / half.y), pulse = 1 + Math.sin(time / 130) * 0.1;
      image.setTint(at.tint).setTexture(out > 1 ? 'arrow' : 'ring');
      if (out > 1) image.setPosition(view.centerX + dx / out, view.centerY + dy / out).setRotation(Math.atan2(dy, dx)).setScale(pulse * 1.15);
      else image.setPosition(x, y).setRotation(0).setScale(pulse * 0.75);
    });
  }

  // ---- Camera ----

  /** Follows a player. How much fits on the screen depends on the settings only, so it never hints at anyone's role. */
  private look(x: number, y: number, v: View) {
    const tiles = 2 * Math.max(v.settings.crewSight, v.settings.alienSight) + 2;
    this.cameras.main.setZoom(Math.min(this.scale.width, this.scale.height) / (tiles * TILE)).centerOn(x * TILE, (y - 0.5) * TILE);
  }
  /** Fits the whole launch bay into the part of the screen that the lobby leaves free. */
  private lobbyView() {
    const free = document.getElementById('bay')?.getBoundingClientRect(), { w, h } = this.level!, dpr = this.scale.width / (this.game.canvas.parentElement!.clientWidth || 1);
    if (!free?.width) return;
    const zoom = Math.min(free.width / (w - 1), free.height / (h - 1)) * dpr / TILE, camera = this.cameras.main;
    camera.setZoom(zoom).centerOn((w / 2) * TILE - ((free.left + free.width / 2) * dpr - this.scale.width / 2) / zoom, (h / 2) * TILE - ((free.top + free.height / 2) * dpr - this.scale.height / 2) / zoom);
  }
  /** Points the camera at a whole hallway, with everything around it blacked out. */
  private film([x0, y0, x1, y1]: Rect) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1, { width, height } = this.scale;
    this.cameras.main.setZoom(Math.min((width * 0.92) / (w * TILE), (height * 0.66) / (h * TILE))).centerOn((x0 + w / 2) * TILE, (y0 + h / 2 - 0.4) * TILE);
    this.lit.clear().fillStyle(0).fillRect(x0 * TILE, y0 * TILE - FACE, w * TILE, h * TILE + FACE);
    this.cover(x0, y0, 0.95);
    this.edge.setVisible(false);
    this.range = FAR;
  }

  /** Paints everything dark that `lit` leaves out. */
  private cover(x: number, y: number, alpha: number) {
    this.fog.clear().fillStyle(DARK, alpha).fillRect((x - FAR) * TILE, (y - FAR) * TILE, 2 * FAR * TILE, 2 * FAR * TILE);
  }

  /**
   * Covers everything that walls or distance hide from (x, y): a fan of rays goes out, three of them past every corner,
   * and what they reach stays lit. The server never sends who is in the dark.
   */
  private darken(x: number, y: number, v: View) {
    const { range } = this, level = this.level!, locked = level.lock(v.doors?.room), g = this.lit.clear().fillStyle(0);
    this.edge.setVisible(range <= 20).setPosition(x * TILE, y * TILE).setDisplaySize(range * EDGE * 2 * TILE, range * EDGE * 2 * TILE);
    if (range > 20) return void this.fog.clear();
    this.cover(x, y, DARKNESS);
    const key = `${level.def.name} ${locked}`;
    if (this.cornersFor !== key) {
      this.cornersFor = key;
      this.corners = [];
      // A corner is where walls meet at an angle. A slanted tile is half a wall, so both its answers count.
      const meets = (cx: number, cy: number, half: boolean) => {
        const [a, b, c, d] = [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([dx, dy]) => level.blocksSight(cx + dx, cy + dy, locked) && (half || !level.slope(cx + dx, cy + dy))), n = +a + +b + +c + +d;
        return n === 1 || n === 3 || (n === 2 && a === d);
      };
      for (let cy = 0; cy <= level.h; cy++) for (let cx = 0; cx <= level.w; cx++) if (meets(cx, cy, true) || meets(cx, cy, false)) this.corners.push({ x: cx, y: cy });
    }
    const angles = Array.from({ length: 96 }, (_, i) => (i / 96) * Math.PI * 2 - Math.PI);
    for (const c of this.corners) {
      if (Math.hypot(c.x - x, c.y - y) > range + 1) continue;
      const a = Math.atan2(c.y - y, c.x - x);
      angles.push(a - 0.0002, a, a + 0.0002);
    }
    angles.sort((a, b) => a - b);
    const rays = angles.map((a) => {
      const cos = Math.cos(a), sin = Math.sin(a), d = ray(level, x, y, cos, sin, range, locked), hx = x + cos * d, hy = y + sin * d;
      const slant = d < range && level.slope(Math.floor(hx + cos * 1e-6), Math.floor(hy + sin * 1e-6))?.y === -1; // a slanted corner that faces us
      const wall = d < range && sin < 0 && Math.abs(hy - Math.round(hy)) < 1e-6 ? Math.round(hy) : 0; // the row of a wall whose front we see from below
      return { a, x: (x + cos * (d + 0.12)) * TILE, y: (y + sin * (d + 0.12)) * TILE, wall, open: d >= range, slant, hx: hx * TILE, hy: hy * TILE }; // a little further, so the edge of nearby walls stays lit
    });
    const front = (x1: number, x2: number, wall: number) => g.fillRect(Math.min(x1, x2), wall * TILE - FACE, Math.abs(x2 - x1), FACE);
    rays.forEach((p, i) => {
      const q = rays[(i + 1) % rays.length];
      g.fillTriangle(x * TILE, y * TILE, p.x, p.y, q.x, q.y);
      if (p.wall && p.wall === q.wall) return void front(p.x, q.x, p.wall);
      if (p.slant && q.slant && Math.abs(Math.abs(q.hx - p.hx) - Math.abs(q.hy - p.hy)) < 1e-3) { // both on the same slanted wall
        g.fillTriangle(p.hx, p.hy, q.hx, q.hy, q.hx, q.hy - FACE);
        return void g.fillTriangle(p.hx, p.hy, q.hx, q.hy - FACE, p.hx, p.hy - FACE);
      }
      // Along a wall, sight ends somewhere between two rays. Its front goes on up to that point.
      const wall = q.a - p.a < 0.001 ? 0 : p.wall && q.open ? p.wall : q.wall && p.open ? q.wall : 0;
      if (!wall) return;
      const last = p.wall ? p : q, end = (x + (p.wall ? 1 : -1) * Math.sqrt(Math.max(0, range ** 2 - (y - wall) ** 2))) * TILE;
      g.fillTriangle(x * TILE, y * TILE, last.x, last.y, end, wall * TILE);
      front(last.x, end, wall);
    });
  }
}

/** Starts the game picture behind the screens. */
export async function startWorld(parent: HTMLElement) {
  await Promise.race([document.fonts.load(`700 27px ${FONT}`), new Promise((done) => setTimeout(done, 3000))]); // names are drawn once, so their font must be there
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return { dpr, w: Math.max(1, Math.round(parent.clientWidth * dpr)), h: Math.max(1, Math.round(parent.clientHeight * dpr)) };
  };
  const { dpr, w, h } = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, width: w, height: h, scene: World, banner: false,
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    render: { powerPreference: 'high-performance' },
  });
  // Phaser redraws everything once the graphics come back. If they don't, a fresh page gets the seat back, but only while online.
  game.canvas.addEventListener('webglcontextlost', () => {
    const check = setInterval(() => {
      if (!(game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl.isContextLost()) clearInterval(check);
      else if (!net.get().resuming) location.reload();
    }, 6000);
  });
  new ResizeObserver(() => {
    const { dpr, w, h } = size();
    game.scale.setZoom(1 / dpr);
    game.scale.resize(w, h);
  }).observe(parent);
}
