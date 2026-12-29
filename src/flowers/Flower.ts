import { BufferAttribute, BufferGeometry, Color, Group, Mesh, ShaderMaterial, Vector3, type Texture } from 'three';
import type { Atmosphere } from '../atmosphere/atmosphere.ts';
import { createRng } from '../core/math.ts';
import { GLYPH_COUNT, PARTICLES } from '../glyphs/atlas.ts';
import { GlyphField } from '../glyphs/GlyphField.ts';
import { FLOWER_GLYPHS, SURFACE_FRAGMENT, SURFACE_VERTEX } from './flower.glsl.ts';
import type { FlowerPalette, FlowerShape } from './species.ts';
import { mergePatches, sampleGlyphs, type AttributeSet } from './surface.ts';

/** Everything that animates. All 0..1 except `release`, which is in seconds. */
export interface FlowerState {
  grow: number;
  form: number;
  typeset: number;
  bloom: number;
  release: number;
  presence: number;
}

export interface FlowerOptions {
  shape: FlowerShape;
  palette: FlowerPalette;
  atmosphere: Atmosphere;
  atlas: Texture;
  glyphs: number;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  /** Seconds this flower runs behind the shared clock. */
  phaseOffset?: number;
  seed?: number;
}

const RELEASE_SPREAD = 6.5; // seconds over which rim glyphs let go
const RELEASE_LIFE = 4.5; // seconds a loose glyph stays visible
const RELEASE_SHARE = 0.5; // share of glyphs on the very rim that let go

/** A flower in the scene. Species-agnostic: the shape comes from a generator. */
export class Flower extends Group {
  readonly phaseOffset: number;
  private readonly shape: FlowerShape;
  private readonly seed: number;
  private readonly surface: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly field: GlyphField;
  private readonly uniforms;

  constructor(options: FlowerOptions) {
    super();
    const { shape, palette, atmosphere, atlas, glyphs } = options;
    this.shape = shape;
    this.seed = options.seed ?? 1;
    this.phaseOffset = options.phaseOffset ?? 0;
    this.position.set(...(options.position ?? [0, 0, 0]));
    this.rotation.y = options.rotationY ?? 0;
    this.scale.setScalar(options.scale ?? 1);

    this.uniforms = {
      ...atmosphere.uniforms, // shared by reference, so lighting changes reach every flower
      uTime: { value: 0 },
      uGrow: { value: 0 },
      uForm: { value: 0 },
      uTypeset: { value: 0 },
      uOpen: { value: 0 },
      uRelease: { value: 0 },
      uPresence: { value: 1 },
      uSway: { value: 0.07 },
      uWind: { value: new Vector3(0.12, 0.6, 0.03) },
      uHeadPosition: { value: new Vector3(...shape.head.position) },
      uHeadTilt: { value: new Vector3(...shape.head.tilt) },
      uPetalGlow: { value: new Color() },
      uPetal: { value: new Color() },
      uPetalEdge: { value: new Color() },
      uStem: { value: new Color() },
      uLeaf: { value: new Color() },
      uCells: { value: GLYPH_COUNT },
      uParticles: { value: PARTICLES },
    };
    this.setPalette(palette);

    const { attributes, index } = mergePatches(shape.patches);
    const geometry = new BufferGeometry();
    for (const [name, { array, size }] of Object.entries(attributes))
      geometry.setAttribute(name, new BufferAttribute(array, size));
    geometry.setIndex(new BufferAttribute(index, 1));
    this.surface = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: SURFACE_VERTEX,
        fragmentShader: SURFACE_FRAGMENT,
        uniforms: this.uniforms,
        side: 2,
      }),
    );
    this.surface.frustumCulled = false; // vertices only get their real positions on the GPU

    this.field = new GlyphField({
      atlas,
      uniforms: this.uniforms,
      attributes: this.sample(glyphs),
      program: FLOWER_GLYPHS.replaceAll('RELEASE_SPREAD', RELEASE_SPREAD.toFixed(2))
        .replaceAll('RELEASE_LIFE', RELEASE_LIFE.toFixed(2))
        .replaceAll('RELEASE_SHARE', RELEASE_SHARE.toFixed(2)),
    });
    this.add(this.surface, this.field);
  }

  private sample(count: number): AttributeSet {
    return sampleGlyphs(this.shape.patches, Math.round(count), createRng(this.seed), GLYPH_COUNT, PARTICLES);
  }

  setGlyphCount(count: number) {
    this.field.setGlyphs(this.sample(count));
  }

  setPalette(palette: FlowerPalette) {
    this.uniforms.uPetalGlow.value.copy(palette.petalGlow);
    this.uniforms.uPetal.value.copy(palette.petal);
    this.uniforms.uPetalEdge.value.copy(palette.petalEdge);
    this.uniforms.uStem.value.copy(palette.stem);
    this.uniforms.uLeaf.value.copy(palette.leaf);
  }

  update(time: number, state: FlowerState) {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uGrow.value = state.grow;
    u.uForm.value = state.form;
    u.uTypeset.value = state.typeset;
    u.uOpen.value = state.bloom;
    u.uRelease.value = state.release;
    u.uPresence.value = state.presence;
  }

  dispose() {
    this.surface.geometry.dispose();
    this.surface.material.dispose();
    this.field.dispose();
  }
}
