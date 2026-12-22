# Night Shift Sabotage

A social deduction game for 4 to 10 iPads, played in Safari from a link. Workers finish a huge toy order overnight. A few of them are secretly saboteurs, who break machines and wrap workers in packing tape.

## Put it online (free, about 5 minutes)

1. Sign in to [Render](https://dashboard.render.com) with the GitHub account that owns this repository.
2. Optional: open [`render.yaml`](render.yaml) and set `region` to the place nearest to your players. It cannot be changed later.
3. In Render choose **New > Blueprint**, pick this repository and apply. Everything else is in `render.yaml`.
4. When the service is **Live**, open the address shown at the top of its page. That is the link to play.

Good to know about the free plan ([Render's description](https://render.com/docs/free)):

- It sleeps after 15 minutes without players and needs about a minute to wake up, so **open the link a minute before you play**.
- Rooms live in the server's memory. A restart ends the rounds that are running, and so does every push to `main`, because Render deploys it right away.
- It has 0.1 CPU and 512 MB. Held to that size in a test, a full room of 10 used half the CPU and 96 MB, and three full rooms at once still ran smoothly.

Any other host works too if it runs Node 22.18 or newer and allows WebSockets. Run `npm ci && npm run build`, then `npm start`. The port comes from `PORT`.

## Play

- **Start:** one player taps *Create a room*. The others scan the QR code with the iPad's Camera app, or type the 4 letters. The host changes settings and starts.
- **Workers:** do the jobs marked on the map, report wrapped workers, and vote out the saboteurs. They win when all jobs are done or all saboteurs are gone.
- **Saboteurs:** pretend to work, wrap workers who are alone, cut the power, overload the boiler or jam a room's shutters. They win when they equal the remaining workers, or when the boiler blows.
- **Out?** You can watch everyone, finish your jobs from the list, and chat with others who are out.
- **Full screen:** Share > *Add to Home Screen*. Join by typing the code there, because the Camera app always opens Safari.
- **No sound?** Check the volume and the iPad's silent mode. It mutes web games.
- **iPad locked or Wi-Fi lost?** Unlock it and you are back with the same role. The seat is kept for 30 seconds, counted from when the server notices, which takes up to 9 seconds.

iPadOS 16 or newer is needed. Keeping the screen awake needs 16.4, or 18.4 in the Home Screen app.

## Try it alone

Tap *Add a bot* in the lobby until there are at least 4 players. Bots do jobs, fix machines, report, chat, vote, wrap and sabotage. They only know what a player in their seat would see. To see someone voted out, write a bot's name in the meeting chat: the bots that have no suspect of their own will vote for it.

With bots in every seat, workers won about half of 350 rounds. It depends on the number of players, because 7 is where the second saboteur joins:

| Players | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|
| Workers won | 24% | 70% | 92% | 10% | 18% | 68% | 82% |

People play differently. If one side keeps winning, change *Jobs per worker* or *Tape cooldown*.

## Run it on a computer

You need [Node](https://nodejs.org) 22.18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3000. iPads on the same Wi-Fi can use `http://` with the computer's IP address and `:3000`. Keeping the screen awake only works over https, so on the hosted link.

## Tests

```bash
npm test
```

Rules, voting, every way to win, the map, bots and the network, in about 8 seconds. It includes whole rounds over real connections in which every message is searched for roles the player should not know.

```bash
npm run test:e2e
```

Four touch browsers play a full round, start another and finish it, in about a minute. One of them is frozen for 10 seconds on the way, like a locked iPad. It needs a Mac or Linux, and Playwright once: `npm install --no-save playwright && npx playwright install chromium`.

## Check on your four iPads

Tests cannot replace real iPads for these:

- [ ] Play a full round with four iPads, then tap *Play again* and start another.
- [ ] Lock one iPad for 10 seconds during a round. It returns to the same role and place.
- [ ] Walking looks smooth (the target is 60 frames per second).
- [ ] In a meeting the message box stays visible above the keyboard.
- [ ] Pinching, double-tapping, holding a finger down and swiping in from the edge do nothing.
- [ ] Holding the iPad upright asks to turn it.
- [ ] Added to the Home Screen, it opens full screen and has sound.
- [ ] The screen stays on when nobody touches it for a few minutes.

## Rules where there was room to choose

- **Saboteurs** can be set to automatic (1 for 4 to 6 players, 2 for 7 to 10), 1 or 2, but never so many that they would win at the start.
- Living players are not told who is wrapped until the next meeting. A meeting ends any sabotage and clears wrapped workers.
- Cooldowns start full, also at the start of a round. The sabotage cooldown is shared by the saboteurs and starts when the sabotage ends.
- Saboteurs' fake jobs can be played but never move the bar.
- When a worker leaves for good, the others can win without their unfinished jobs. The bar does not move when that happens, because a jump would tell everyone that the player was a worker. So a round can end before the bar is full.
- During a round nobody new can join. A player who was removed by the host can join again with the code.
- Everyone hears the same sounds, and wraps and tunnels are silent, because players sit next to each other.
- There is no bad-word filter in the chat.

## How it is built

TypeScript, Vite, Phaser 3, Node and Colyseus.

- `shared/` holds types, settings and their ranges, the map, and the movement and sight code that server and iPads both run.
- `server/game.ts` has all the rules. Only `viewFor` and `snapFor` in it create what a player is sent, from a fixed list of fields. Anything secret must stay out of those two, and `test/secrecy.test.ts` guards that.
- `server/bots.ts` has the bots, and `server/room.ts` connects a room to its players.
- `client/` has the screens, the Phaser world, the mini-games, and art and sound made in code.
