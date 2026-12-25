# Rune Dragons

A 2D typing practice game in a retro monster-battle style.
The creatures, pixel art, story, music and sound effects are original to this project.

## Play

Download `public/index.html` and open it in Chrome or Edge. It works offline.

- Arrows or WASD walk, Enter talks, Esc pauses.
- Progress is saved in the browser. Use Parent corner > Backup to move it to another computer.

## Change it

Source is in `src/`. To rebuild `public/index.html`:

    npm install
    python3 build.py

## Friends leaderboard

Players join a group with a secret code and a picked nickname (never typed). The server in `server/` stores only
nicknames, a dragon picture and daily star counts. Each group is one Durable Object.
Stars are measured against each player's own typing level. Weeks start on Monday in the time zone of whoever made the group.

To try it locally, run `npx wrangler dev --port 8799`, then `node --test test/friends.test.mjs`.

## Boss raids

From the friends leaderboard, 2 to 6 members of a group can fight one boss together, live. Everyone types at their own level.
The rules live in `server/raid.mjs` and the server keeps the score. The game asks it for news every 1.5 seconds.
The boss charges every 20 to 30 seconds, and at least two players must type a shield spell in time.
At half health it puts on armour that only such a team shield can break, so nobody can win alone.

## Duels

Two members of a group can duel with one dragon each, live. The rules live in `server/duel.mjs`.
To keep it fair, power depends on the kind of spell and never on level, every dragon must catch its breath after a spell (so typing faster does not mean hitting more often),
and the dragon that is behind hits harder. A mega spell can be shielded. Pausing stops the clock, for 30 seconds in all.

Spell effects are in `src/spells.js`, each one a drawing of time.

Tests: `node --test test/raid.test.mjs` and `node --test test/duel.test.mjs`, with the same local server. Wait a minute between test files, because joining is limited.

## Hosting

`wrangler.jsonc` deploys the `public/` folder and the leaderboard server as one Cloudflare Worker.

## Fonts

Andika and Atkinson Hyperlegible Mono, under the licenses in `licenses/`.
