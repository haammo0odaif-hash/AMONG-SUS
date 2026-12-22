import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import { NightShift } from './room.ts';

const port = Number(process.env.PORT) || 3000;
const dist = new URL('../dist', import.meta.url).pathname;
const vite = process.argv.includes('--dev')
  ? await (await import('vite')).createServer({ server: { middlewareMode: true } })
  : null;

const server = new Server({
  greet: false,
  transport: new WebSocketTransport({ pingInterval: 3000, pingMaxRetries: 2 }), // notices a locked iPad within 9s
  express: (app) => {
    if (vite) return void app.use(vite.middlewares);
    app.use('/assets', express.static(`${dist}/assets`, { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist));
  },
});
server.define('night', NightShift);
matchMaker.controller.exposedMethods = ['create', 'joinById']; // the others let a stranger into any open room
await server.listen(port, '0.0.0.0');
console.log(`Night Shift Sabotage is running on http://localhost:${port}`);
