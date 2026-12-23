# Space Suspects

A multiplayer game of trust and lies in space, for 4 to 15 players. Everyone is an astronaut with tasks to do, but some are aliens who only pretend to be one. It runs in the browser on iPads, laptops and desktops. There is no download, no account and no password.

**Play it: [space-suspects-75wq.onrender.com](https://space-suspects-75wq.onrender.com)**

![The five maps: Spaceship, Headquarters, Snow Planet, Airship and Research Facility](docs/maps.jpg)

- [Show it to your teacher](#show-it-to-your-teacher)
- [How to play](#how-to-play)
- [How it is built](#how-it-is-built)
- [How multiplayer works](#how-multiplayer-works)
- [Security](#security)
- [Run it on a computer](#run-it-on-a-computer)
- [Tests](#tests)
- [Put it online](#put-it-online)
- [Check on a real iPad](#check-on-a-real-ipad)

## Show it to your teacher

One person and one computer are enough. Every browser tab is a player of its own, and a round needs four.

1. **Open the link a few minutes early.** The free server sleeps when nobody plays and needs about a minute to wake up. The menu shows when it is ready: *Game server online*.
2. Open the link in four tabs, or better in four windows side by side.
3. **Window 1:** type a nickname, pick a color and tap **Create Game**. The room code appears at the top.
4. **Windows 2 to 4:** tap **Enter Room Code**, choose a nickname if you are asked for one, and type that code. Each new astronaut shows up in every window at once. Players with the same nickname get a number: Nova, Nova 2, Nova 3.
5. **Window 1:** tap **Game settings** (the gear at the top right). For a quick demo choose *Impostors > Kill cooldown* 10s, *Crew > Tasks per player* 2 and *Meetings > Discussion time* 15s.
6. Tap **Ready** in windows 2 to 4, then **Start Game** in window 1. Each window now shows its own secret role.
7. Do a task as a crewmate. Then break the lights and take someone out as the alien. Report the body, chat and vote.
8. Everyone returns to the same lobby. Choose *Game > Mode* *Hide and Seek* for a second round.

With iPads, tap **Invite** in the lobby. The others scan the QR code with the Camera app.

Things worth pointing out:

- Walk in one window and watch another. Players in the dark are not just hidden: the server doesn't send them at all.
- Reload a window in the middle of a round. It gets its seat, role and place back.
- No round uses fake players. `npm test` and `npm run test:e2e` are the only places where a program plays.

## How to play

| Who wins | When |
|---|---|
| **The crew** | all tasks are done, or every alien was thrown out |
| **The aliens** | the crew no longer outnumbers them, or a broken reactor or oxygen system isn't repaired in 45 seconds |

- **Crew:** walk to the yellow markers and do your tasks. Tap **Report** when you find a body. Press the emergency button at the big table if something is strange.
- **Aliens:** your tasks are fake, so look busy. Take out astronauts who are alone, break things, lock doors and travel through the vents.
- **Meetings:** first everyone talks, then everyone votes. Whoever gets the most votes is thrown out of the airlock. If it is a tie, or most people skip, nobody has to leave.
- **Out?** You are a ghost: fly through walls, finish your tasks and chat with the other ghosts.

| | iPad | Keyboard |
|---|---|---|
| Walk | drag at the bottom left | arrows or WASD |
| Use, Report | round buttons at the bottom right | E, R |
| Map | button at the top right | M |
| Kill, Sabotage, Vent, own ability | round buttons at the bottom right | Q, F, V, C |

### Roles

The host sets how many of each special role there can be, and how likely each one is.

| Role | Side | Ability |
|---|---|---|
| Crewmate | crew | none, but every task and every vote counts |
| Engineer | crew | can use the vents |
| Scientist | crew | sees from anywhere who is still alive, on a battery that tasks recharge |
| Guardian Angel | crew | already out, but can shield the living for 8 seconds |
| Tracker | crew | sees one player on the map for 20 seconds |
| Noisemaker | crew | sets off an alarm when taken out |
| Detective | crew | reads from a body how long ago it happened and who was near |
| Impostor | alien | kill, sabotage and vents, like every alien |
| Shapeshifter | alien | looks like another player for 20 seconds |
| Phantom | alien | turns invisible for 8 seconds |
| Viper | alien | the bodies dissolve after 15 seconds |

### Maps, tasks and sabotage

| Map | Rooms | Security |
|---|---|---|
| Spaceship | 10 | cameras, room counter |
| Headquarters | 7 | cameras, room counter |
| Snow Planet | 7 | cameras, vitals |
| Airship | 7 | cameras, vitals |
| Research Facility | 6 | cameras, room counter |

- **Ten tasks**, each a small touch game: fix wiring, download data, upload data, fuel engines, clean filters, align engines, body scan, repair electrical, unlock system, connect cables.
- **Lights:** the crew can barely see until someone flips the switches back.
- **Reactor:** two players must hold two pads at the same time, within 45 seconds.
- **Oxygen:** a code must be typed at two places, within 45 seconds.
- **Communications:** hides tasks, cameras and vitals until the radio is tuned again.
- **Doors:** one room is locked for 10 seconds.

### Hide and Seek

One alien is the seeker, and everyone knows who. It counts with closed eyes while the others hide. Then it has 3 minutes to find them all. Hiders see how close the danger is, can slip into a vent twice, and shorten the clock with every task. In the last 30 seconds the seeker gets faster and sees where the hiders are. The hiders win if at least one of them is never found.

## How it is built

```mermaid
flowchart LR
  P["<b>iPad or computer</b><br/>the page: React and Phaser 3"]
  S["<b>Static site</b> on Render<br/>only hands out files"]
  G["<b>Game server</b> on Render<br/>Node, Express and Socket.IO"]
  M["Rooms in memory,<br/>no database"]
  S -- "1. loads the page" --> P
  P <-- "2. plays over a WebSocket" --> G
  G --- M
```

There is no database, because nothing has to be remembered. A room lives in the server's memory as long as its players are there. Nickname, looks and volume are saved only on the player's own device.

| Folder | What is in it |
|---|---|
| `client/` | The page. React and Tailwind CSS draw menus and buttons, Phaser 3 draws the world behind them |
| `server/` | The referee: rooms, roles and every rule |
| `shared/` | What both sides need: maps, walking and sight, settings, message types |
| `public/` | App icons and the web manifest for the Home Screen |
| `test/` | Automatic tests |
| `docs/` | The picture above |

Good places to start reading:

| File | What it does |
|---|---|
| `server/game.ts` | One room and all its rules. `handle` receives what players do. `viewFor` and `snapFor` decide what each player gets to know |
| `server/roles.ts` | Deals the roles, and runs their abilities |
| `server/rooms.ts` | Opens and closes rooms, connects players to them, stops spam |
| `shared/constants.ts` | Every number in the game: speeds, distances, cooldowns, settings and their ranges |
| `shared/move.ts` | Walking against walls, and who can see whom |
| `shared/maps/` | Each map is a list of rooms, open floor, doors, vents and task places, not a picture |
| `client/net.ts` | The connection: smooth walking, reconnecting, waking the server |
| `client/world.ts`, `client/mapart.ts` | Draw the world, the darkness and the maps |
| `client/tasks/games.ts` | The ten mini-games |

All characters, maps, icons, sounds and music are original and made in code. Only the app icons are stored as pictures.

## How multiplayer works

**The server is the referee.** A player's device never says "I am here" or "Luna is out". It says "I push the stick to the left" or "I press Kill". The server checks whether that is allowed, and works out what happens, 30 times a second.

What happens when an alien presses Kill:

1. The iPad sends `kill` and the name of the closest player.
2. The server checks everything itself. Is a round running? Is this player an alien, alive, and is the cooldown over? Is the other one a living crewmate, close enough, in sight and not shielded?
3. If any answer is no, nothing happens. If all are yes, the server takes the player out and leaves a body.
4. Each player gets only what they may know. Someone in the same room sees it. Someone in another room gets no message about it.

**Two kinds of messages come back.** `view` holds what changes slowly, such as the phase, your tasks and the player list. It is sent only when something in it changed. `snap` holds positions and is sent 15 times a second. Together that is about 4 KB per second for each player in a full room.

**Walking feels instant.** Your own astronaut moves at once, with the same code the server uses, and is corrected when the server's answer arrives. The others are drawn 0.14 seconds in the past, so they glide smoothly even when a message is late.

**Losing the connection is fine.** Every tab holds a random secret ticket. After a locked iPad, a Wi-Fi gap or a reload, it brings back the same seat for 30 seconds. After that the player is out. If it was the host, the next player becomes host.

**Rooms clean up after themselves.** A room that nobody is connected to closes after 20 seconds.

## Security

- **Roles stay secret.** The server never sends a role to someone who may not know it. `test/secrecy.test.ts` plays whole rounds and searches every message for secrets.
- **Players out of sight are not sent**, so looking at the network traffic doesn't help either.
- **Every action is checked** on the server: phase, role, distance, line of sight, cooldown. Votes count once and can't be changed.
- **Tasks** only count for a player who stands at the right place, in the right order, and not faster than a person could be. The mini-game itself runs on the player's device, so the server can't check that the wires were really connected.
- **Spam is limited:** 40 messages a second for each player, one chat line a second with 120 characters, 20 open rooms per network, 60 in total.
- **Only the game's own page may connect.** The server refuses other websites.
- **No personal data.** There are no accounts, and the server forgets nickname and chat as soon as the room closes.

There is no filter for bad words in the chat.

## Run it on a computer

You need [Node.js](https://nodejs.org) 22.18 or newer. Download this repository, open a terminal in its folder, and install the libraries once:

```bash
npm install
```

Start the game:

```bash
npm run dev
```

Then open http://localhost:3000. Devices on the same Wi-Fi can use the computer's IP address instead of `localhost`. The page reloads by itself when you change the code.

This is also the plan B when a school blocks the internet: one computer runs everything.

## Tests

```bash
npm test
```

128 tests in about 15 seconds: every rule, every role, every way to win, all five maps, the network, and whole rounds over real connections.

```bash
npm run test:e2e
```

Four browsers with touch screens play three rounds in about 90 seconds. On the way one is locked for 10 seconds, one reloads the page and one starts without internet. This needs a Mac or Linux, and Playwright once: `npm install --no-save playwright && npx playwright install chromium`.

## Put it online

The game needs two services on [Render](https://render.com), and both are free. [`render.yaml`](render.yaml) describes them.

1. Sign in to the [Render Dashboard](https://dashboard.render.com) with GitHub.
2. Choose **New > Blueprint**, pick this repository and apply. Render reads `render.yaml` and creates both services.
3. Wait until both say **Live** or **Deployed**. The first time takes a few minutes.
4. Open the address of `space-suspects`. That is the link to share.

<details>
<summary><b>If Render asks for a payment card:</b> create the two services by hand, which needs none</summary>

1. **New > Web Service**, pick the repository, and fill in:

   | Field | Value |
   |---|---|
   | Name | `space-suspects-server` |
   | Region | the one nearest to your players |
   | Build Command | `npm ci --omit=dev` |
   | Start Command | `node server/index.ts` |
   | Instance Type | Free |
   | Health Check Path (under Advanced) | `/health` |

2. **New > Static Site**, pick the repository again, and fill in:

   | Field | Value |
   |---|---|
   | Name | `space-suspects` |
   | Build Command | `npm ci --include=dev && npm run build` |
   | Publish Directory | `dist` |
   | Environment variable `VITE_SERVER_URL` | the address of the web service, such as `https://space-suspects-server.onrender.com` |

3. Go back to the web service, open **Environment**, and add `CLIENT_URL` with the address of the static site.

</details>

| Environment variable | Where | Meaning |
|---|---|---|
| `VITE_SERVER_URL` | static site, while it is built | where the game server is |
| `CLIENT_URL` | game server | which page may connect. Separate several with commas |
| `PORT` | game server | set by Render |

**After a change:** if your GitHub account is connected to Render, every push to `main` goes online by itself. If not, open each service and choose **Manual Deploy > Deploy latest commit**.

Good to know about the [free plan](https://render.com/docs/free):

- The server sleeps after 15 minutes without players and needs about a minute to wake up. The menu says so and connects by itself.
- Rooms live in memory, so a new deploy ends the rounds that are running.
- It is big enough for a class. In a test held to the same size (a tenth of a processor, 512 MB), a full room of 15 used 20 to 40% of the processor time, depending on the computer, and about 105 MB.

## Check on a real iPad

Tests can't replace an iPad for these. The game needs iPadOS 16.4 or newer, in Safari or Chrome.

- [ ] Walking looks smooth. The goal is 60 frames per second.
- [ ] You can walk and tap buttons at the same time.
- [ ] In a meeting, the text field stays visible above the keyboard.
- [ ] Pinching, double-tapping and swiping from the edge do nothing.
- [ ] Lock the iPad for 10 seconds during a round. You return to the same role and place.
- [ ] **Share > Add to Home Screen** gives the game an icon, and it opens in full screen.
- [ ] There is sound. If not, check the volume and silent mode.
