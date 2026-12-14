# 星尘绘图师 · Stardust Cartographer

**▶ [Play online](https://cczprisidemt.github.io/stardust-cartographer/game/)** — runs in your browser, no install.

A dependency-free HTML5 space-exploration game. You are a cartographer charting an unmapped sector: hop between procedurally generated star systems, spend fuel and days wisely, survive random events, recover **3 star fragments**, and reach the beacon before your resources run out.

![Star map](screenshots/2-map.jpg)
![In orbit](screenshots/3-orbit.jpg)

## Play

Open `game/index.html` in any modern browser — no build step, no dependencies, works offline. Click the canvas to start; `M` toggles sound, `H` shows help.

## Highlights

- **Procedural sector**: seeded world generation (star systems, routes, planet types) — same seed, same sector.
- **Resource pressure**: every jump costs fuel and days; route planning is the game.
- **Events & discoveries**: choice-driven encounters while surveying planets.
- **Synthesized audio**: all sound effects generated in code, no audio assets.
- **Pure Canvas rendering**: hand-drawn star map, orbit views, and UI in vanilla JS modules (`game/src/`).

## Also on TapTap

A Lua/UrhoX port for TapTap Maker is in device testing, with upgraded procedural star rendering and synthesized BGM.

## License

MIT
