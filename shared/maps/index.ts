import { Level } from '../level.ts';
import { airship } from './airship.ts';
import { facility } from './facility.ts';
import { headquarters } from './headquarters.ts';
import { lobby } from './lobby.ts';
import { snowplanet } from './snowplanet.ts';
import { spaceship } from './spaceship.ts';

/** In the order of the "Map" setting. */
export const LEVELS = [spaceship, headquarters, snowplanet, airship, facility].map((def) => new Level(def));
export const LOBBY = new Level(lobby);
