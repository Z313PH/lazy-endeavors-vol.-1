import { HalfFloatType, NoToneMapping, Scene, Vector2, WebGLRenderTarget, WebGLRenderer, type Camera } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Atmosphere } from '../atmosphere/atmosphere.ts';

/** Owns the renderer and post-processing. Knows nothing about what is in the scene. */
export class Engine {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly host: HTMLElement;
  private readonly maxPixelRatio: number;

  constructor(host: HTMLElement, camera: Camera, maxPixelRatio: number) {
    this.host = host;
    this.maxPixelRatio = maxPixelRatio;
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NoToneMapping;
    host.append(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType }));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0, 0, 0);
    this.composer.addPass(new RenderPass(this.scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  resize(): number {
    const { clientWidth: w, clientHeight: h } = this.host;
    const ratio = Math.min(devicePixelRatio, this.maxPixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    return w / Math.max(1, h);
  }

  render(atmosphere: Atmosphere) {
    this.scene.background = atmosphere.current.background;
    const { strength, radius, threshold } = atmosphere.current.bloom;
    Object.assign(this.bloom, { strength, radius, threshold });
    this.composer.render();
  }
}
