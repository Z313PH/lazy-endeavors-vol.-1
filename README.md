# Lazy Endeavors, vol. 1: Peony

A procedural peony drawn entirely in monospace characters. Three.js, TypeScript and Vite; no models or image files.

```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run build
```

## Controls

| Input | Effect |
| --- | --- |
| Space / R | Pause / restart |
| 1 to 5 | Jump to a phase |
| [ and ] | Fewer / more glyphs |
| Drag, scroll, double-click | Orbit, zoom, reset the camera |

URL options: `?glyphs=24000` (6,000 to 120,000), `?dpr=1.5` (render sharpness; 2 for recording), `?seed=3` (another flower), `?t=25` (freeze at a second).

## Publishing

Every push to `main` builds the site and publishes it to https://z313ph.github.io/lazy-endeavors-vol.-1/ (`.github/workflows/deploy.yml`).

## Layout

| Path | Responsibility |
| --- | --- |
| `src/core/timeline.ts` | Pure time to phase values. Phase lengths and easing live here. |
| `src/core/cameraRig.ts` | Runs a `CameraMove`; the current orbit is one, a fly-through is another. |
| `src/core/engine.ts` | Renderer, bloom, resize. |
| `src/atmosphere/atmosphere.ts` | Lighting config, shared with every material; `blend` moves between two configs. |
| `src/flowers/peony.ts` | The peony generator and its palette. |
| `src/flowers/surface.ts` | Shared vertex format and curvature-weighted glyph sampling. |
| `src/flowers/flower.glsl.ts` | Growth, opening, breathing and glyph behaviour, on the GPU. |
| `src/flowers/Flower.ts` | Reusable flower: position, scale, rotation, state, palette, phase offset. |
| `src/glyphs/` | Character atlas, generic `GlyphField`, reusable drift motion. |
| `src/scenes/peonyScene.ts` | Connects the timeline to the flower and camera. |

## Extending

- **Another flower:** write a generator that returns a `FlowerShape` and pass it to `Flower`.
- **A field:** create many `Flower`s from one shape with a lower `glyphs` count each. For hundreds, share the geometry buffers between them first.
- **Pollen, fireflies, text:** give `GlyphField` a new `glyphProgram`; for text, move each glyph from its position to a target attribute.
- **Day, sunset, night:** add `AtmosphereConfig`s and call `atmosphere.blend(from, to, t)`.
