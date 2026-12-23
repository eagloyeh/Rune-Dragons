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

## Hosting

`wrangler.jsonc` deploys the `public/` folder and the leaderboard server as one Cloudflare Worker.

## Fonts

Andika and Atkinson Hyperlegible Mono, under the licenses in `licenses/`.
