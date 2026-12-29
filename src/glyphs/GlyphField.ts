import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type IUniform,
  type Texture,
} from 'three';
import { ATLAS_GRID } from './atlas.ts';
import { GLYPH_MOTION } from './motion.glsl.ts';

export type GlyphAttributes = Record<string, { array: Float32Array; size: number }>;

export interface GlyphFieldOptions {
  atlas: Texture;
  /**
   * GLSL that declares its own attributes and uniforms and defines
   * `void glyphProgram(inout Glyph g)`. This is the only part that knows what the
   * glyphs are: a flower's surface, pollen, fireflies, or letters seeking a target.
   */
  program: string;
  uniforms: Record<string, IUniform>;
  attributes: GlyphAttributes;
}

const VERTEX = (program: string) => /* glsl */ `
struct Glyph {
  vec3 position; // world space
  vec3 color;    // linear, may exceed 1 to feed the bloom
  float alpha;
  float size;    // world units
  float cell;    // atlas index
  float spin;    // radians
};
${GLYPH_MOTION}
${program}
varying vec2 vUv;
varying vec4 vColor;

void main() {
  Glyph g = Glyph(vec3(0.0), vec3(1.0), 1.0, 0.05, 0.0, 0.0);
  glyphProgram(g);
  vColor = vec4(g.color, g.alpha);

  float cell = floor(g.cell + 0.5);
  vec2 grid = vec2(mod(cell, ${ATLAS_GRID}.0), ${ATLAS_GRID - 1}.0 - floor(cell / ${ATLAS_GRID}.0));
  vUv = (grid + uv) / ${ATLAS_GRID}.0;

  float c = cos(g.spin), s = sin(g.spin);
  float visible = step(0.004, g.alpha);
  vec4 view = viewMatrix * vec4(g.position, 1.0);
  view.xy += mat2(c, s, -s, c) * position.xy * g.size * visible;
  gl_Position = projectionMatrix * view;
  // Test depth slightly nearer the camera so the surface underneath never cuts a letter in half.
  vec4 nearer = projectionMatrix * (view + vec4(0.0, 0.0, g.size * 0.6, 0.0));
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float a = texture2D(uAtlas, vUv).a * vColor.a;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}`;

/** Draws any number of camera-facing characters in a single draw call. */
export class GlyphField extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  constructor({ atlas, program, uniforms, attributes }: GlyphFieldOptions) {
    super(
      new InstancedBufferGeometry(),
      new ShaderMaterial({
        vertexShader: VERTEX(program),
        fragmentShader: FRAGMENT,
        uniforms: { ...uniforms, uAtlas: { value: atlas } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = 1;
    this.setGlyphs(attributes);
  }

  setGlyphs(attributes: GlyphAttributes) {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('uv', quad.attributes.uv);
    for (const [name, { array, size }] of Object.entries(attributes)) {
      geometry.setAttribute(name, new InstancedBufferAttribute(array, size));
      geometry.instanceCount = array.length / size;
    }
    this.geometry.dispose();
    this.geometry = geometry;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
