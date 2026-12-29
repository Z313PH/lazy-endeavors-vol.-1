import './style.css';
import { Atmosphere } from './atmosphere/atmosphere.ts';
import { config, GLYPH_MAX, GLYPH_MIN } from './config.ts';
import { CameraRig } from './core/cameraRig.ts';
import { Engine } from './core/engine.ts';
import { Timeline } from './core/timeline.ts';
import { createGlyphAtlas } from './glyphs/atlas.ts';
import { createPeonyScene } from './scenes/peonyScene.ts';

const stage = document.querySelector<HTMLElement>('#stage')!;

const timeline = new Timeline();
const atmosphere = new Atmosphere();
const rig = new CameraRig(() => {}, stage);
const engine = new Engine(stage, rig.camera, config.maxPixelRatio);
const scene = createPeonyScene({
  scene: engine.scene,
  timeline,
  atmosphere,
  atlas: createGlyphAtlas(),
  glyphs: config.glyphs,
  seed: config.seed,
});
rig.setMove(scene.camera);

let time = config.freezeAt ?? 0;
let paused = config.freezeAt !== null;
let glyphs = config.glyphs;
let previous = performance.now();

function tick(now: number) {
  // Clamped, so returning from a background tab never skips part of the animation.
  const delta = Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (!paused) time = (time + delta) % timeline.duration;
  scene.update(time);
  rig.update(time, timeline.sample(time).progress);
  engine.render(atmosphere);
}

new ResizeObserver(() => rig.resize(engine.resize())).observe(stage);
engine.renderer.setAnimationLoop(tick);

const canvas = engine.renderer.domElement;
canvas.addEventListener('webglcontextlost', () => {
  engine.renderer.setAnimationLoop(null);
  const message = document.createElement('p');
  message.id = 'message';
  message.textContent = 'The graphics driver reset. Reload with ?glyphs=8000&dpr=1 for a lighter version.';
  stage.append(message);
});

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ') {
    e.preventDefault();
    paused = !paused;
  } else if (e.key === 'r') {
    time = 0;
    paused = false;
  } else if (e.key === '[' || e.key === ']') {
    const next = glyphs * (e.key === ']' ? 1.25 : 0.8);
    glyphs = Math.round(Math.min(GLYPH_MAX, Math.max(GLYPH_MIN, next)));
    scene.setGlyphCount(glyphs);
  } else if (Number(e.key) >= 1 && Number(e.key) <= timeline.phases.length) {
    time = timeline.startOf(Number(e.key) - 1);
  }
});
