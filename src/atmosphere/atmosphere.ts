import { Color, Vector3 } from 'three';
import { mix } from '../core/math.ts';

export interface AtmosphereConfig {
  background: Color;
  /** Direction towards the key light. */
  keyDirection: Vector3;
  keyColor: Color;
  ambient: Color;
  /** Self-illumination of every glyph. Raise at night, lower in daylight. */
  emissive: number;
  /** How much of the solid surface shows behind the glyphs (0 = pure black). */
  surfaceFill: number;
  bloom: { strength: number; radius: number; threshold: number };
}

export const VOID: AtmosphereConfig = {
  background: new Color(0x000000),
  keyDirection: new Vector3(-0.45, 0.8, 0.6).normalize(),
  keyColor: new Color(1.0, 0.95, 0.96),
  ambient: new Color(0.26, 0.17, 0.22),
  emissive: 1,
  surfaceFill: 0.13,
  bloom: { strength: 0.32, radius: 0.55, threshold: 0.45 },
};

const clone = (c: AtmosphereConfig): AtmosphereConfig => ({
  ...c,
  background: c.background.clone(),
  keyDirection: c.keyDirection.clone(),
  keyColor: c.keyColor.clone(),
  ambient: c.ambient.clone(),
  bloom: { ...c.bloom },
});

/**
 * Live lighting state, shared by reference with every material. Day, sunset and
 * night become more AtmosphereConfigs plus calls to `blend`; geometry is untouched.
 */
export class Atmosphere {
  readonly current: AtmosphereConfig;
  readonly uniforms;

  constructor(initial: AtmosphereConfig = VOID) {
    this.current = clone(initial);
    this.uniforms = {
      uKeyDirection: { value: this.current.keyDirection },
      uKeyColor: { value: this.current.keyColor },
      uAmbient: { value: this.current.ambient },
      uEmissive: { value: this.current.emissive },
      uSurfaceFill: { value: this.current.surfaceFill },
    };
  }

  blend(from: AtmosphereConfig, to: AtmosphereConfig, t: number) {
    const c = this.current;
    c.background.lerpColors(from.background, to.background, t);
    c.keyDirection.lerpVectors(from.keyDirection, to.keyDirection, t).normalize();
    c.keyColor.lerpColors(from.keyColor, to.keyColor, t);
    c.ambient.lerpColors(from.ambient, to.ambient, t);
    c.bloom.strength = mix(from.bloom.strength, to.bloom.strength, t);
    c.bloom.radius = mix(from.bloom.radius, to.bloom.radius, t);
    c.bloom.threshold = mix(from.bloom.threshold, to.bloom.threshold, t);
    this.uniforms.uEmissive.value = c.emissive = mix(from.emissive, to.emissive, t);
    this.uniforms.uSurfaceFill.value = c.surfaceFill = mix(from.surfaceFill, to.surfaceFill, t);
  }
}
