import type { Color } from 'three';
import type { Patch } from './surface.ts';

export interface FlowerPalette {
  petalGlow: Color; // heart of the flower
  petal: Color;
  petalEdge: Color;
  stem: Color;
  leaf: Color;
}

/** What a flower generator returns. A second species only has to produce this. */
export interface FlowerShape {
  patches: Patch[];
  /** Where the flower head sits on the stem, in flower space. */
  head: { position: [number, number, number]; tilt: [number, number, number] };
}
