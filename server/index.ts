import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { rooms, serveRooms } from './rooms.ts';

const port = Number(process.env.PORT) || 3000;
/** The addresses of the web page that may talk to this server, separated by commas. A page served by this server itself always may. */
const clients = (process.env.CLIENT_URL ?? '').split(',').map((url) => url.trim().replace(/\/$/, '')).filter(Boolean);

const app = express().disable('x-powered-by');
const http = createServer(app);

// Render asks this address whether the server is well, and the game uses it to wake a sleeping server.
app.get('/health', (_req, res) => {
  res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }).json({ ok: true, rooms: rooms.size, players: io.engine.clientsCount });
});

const dist = new URL('../dist', import.meta.url).pathname;
if (process.argv.includes('--dev')) {
  app.use((await (await import('vite')).createServer({ server: { middlewareMode: true } })).middlewares);
} else if (existsSync(dist)) { // one program can serve everything, for example on a school computer
  app.use('/assets', express.static(`${dist}/assets`, { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist));
} else if (clients[0]) app.get('/', (_req, res) => res.redirect(clients[0]));

const io = new Server(http, {
  cors: { origin: clients },
  // Browsers say which page is asking. CORS does not cover WebSockets, so strangers' pages are refused here.
  allowRequest: ({ headers: { origin, host } }, answer) => {
    const known = !origin || clients.includes(origin) || URL.parse(origin)?.host === host;
    answer(known ? null : 'Unknown page', known && io.engine.clientsCount < 500);
  },
  pingInterval: 4000, pingTimeout: 5000, // notices a locked iPad within 9 seconds
  maxHttpBufferSize: 10_000, // the longest honest message is a chat line
  serveClient: false,
});
const closeRooms = serveRooms(io);

http.listen(port, '0.0.0.0', () => console.log(`Space Suspects is running on ${process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`}`)); // Render tells every service its own address

// Render sends SIGTERM before it replaces the server, for example after a new version was pushed.
process.on('SIGTERM', () => {
  closeRooms('The server is restarting. Open a new room in a minute.');
  setTimeout(() => process.exit(0), 500);
});
