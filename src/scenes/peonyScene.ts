import { Vector3, type Scene, type Texture } from 'three';
import type { Atmosphere } from '../atmosphere/atmosphere.ts';
import type { CameraMove } from '../core/cameraRig.ts';
import { mix, smoothstep } from '../core/math.ts';
import type { Timeline } from '../core/timeline.ts';
import { Flower, type FlowerState } from '../flowers/Flower.ts';
import { BLUSH, buildPeony, PEONY } from '../flowers/peony.ts';

/** What the app needs from a scene. A garden scene implements the same members. */
export interface StageScene {
  camera: CameraMove;
  update(time: number): void;
  setGlyphCount(count: number): void;
}

interface PeonySceneOptions {
  scene: Scene;
  timeline: Timeline;
  atmosphere: Atmosphere;
  atlas: Texture;
  glyphs: number;
  seed: number;
}

export function createPeonyScene(options: PeonySceneOptions): StageScene {
  const { scene, timeline, atmosphere, atlas, glyphs, seed } = options;
  // Several flowers can share one shape; vary position, scale, rotationY and phaseOffset.
  const shape = buildPeony({ ...PEONY, seed });
  const flowers = [new Flower({ shape, palette: BLUSH, atmosphere, atlas, glyphs, seed })];
  scene.add(...flowers);

  const releaseStart = timeline.startOf(timeline.phases.findIndex((p) => p.id === 'release'));
  const stateAt = (time: number): FlowerState => {
    const { values } = timeline.sample(time);
    return {
      grow: values.stem,
      form: values.petals,
      typeset: values.typeset,
      bloom: mix(0.12, 1, values.bloom), // petals form as a full bud, already loosening
      release: Math.max(0, time - releaseStart),
      presence: 1 - smoothstep(timeline.duration - 1.4, timeline.duration - 0.1, time),
    };
  };

  const from = new Vector3();
  const to = new Vector3();
  return {
    camera(time, _progress, pose) {
      const { values } = timeline.sample(time);
      const near = values.petals;
      const angle = -0.32 + time * 0.017;
      pose.target.copy(from.set(0, 1.55, 0)).lerp(to.set(0, 2.5 + 0.35 * values.release, 0.1), near);
      const radius = mix(7.4, 6.7, near) - 0.3 * values.bloom + 1.3 * values.release;
      pose.position.set(
        pose.target.x + Math.sin(angle) * radius,
        pose.target.y + mix(0.6, 1.7, near),
        pose.target.z + Math.cos(angle) * radius,
      );
      pose.fov = 32;
    },
    update(time) {
      for (const flower of flowers) flower.update(time, stateAt(time - flower.phaseOffset));
    },
    setGlyphCount: (count) => flowers.forEach((f) => f.setGlyphCount(count / flowers.length)),
  };
}
