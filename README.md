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

## Hosting

`wrangler.jsonc` serves the `public/` folder as a Cloudflare Worker with static assets.

## Fonts

Pixelify Sans and Atkinson Hyperlegible Mono, under the licenses in `licenses/`.
