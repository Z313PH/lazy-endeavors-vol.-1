import { CatmullRomCurve3, Color, Quaternion, Vector3 } from 'three';
import { createRng, mix, smoothstep } from '../core/math.ts';
import { createPatch, KIND, type Patch, type Vec4 } from './surface.ts';
import type { FlowerPalette, FlowerShape } from './species.ts';

export interface PeonyParams {
  seed: number;
  petals: number;
  /** Overall ruffle depth. 0 gives smooth petals. */
  ruffle: number;
  stemHeight: number;
  leaves: number;
}

export const PEONY: PeonyParams = { seed: 3, petals: 108, ruffle: 1, stemHeight: 2.7, leaves: 4 };

export const BLUSH: FlowerPalette = {
  petalGlow: new Color('#ffb4c9'),
  petal: new Color('#ff6b9f'),
  petalEdge: new Color('#a8045c'),
  stem: new Color('#2f8f57'),
  leaf: new Color('#138a52'),
};

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * layer 0..HEART: a dome of narrow, frilled petals whose tips cover a half sphere.
 * layer HEART..1: broad guard petals that hold the dome like a bowl.
 * Nested cups would read as a rose, so heart petals also twist and vary in length.
 */
const HEART = 0.8;

function petalProfile(layer: number, rng: () => number) {
  const loose = (amount: number) => (rng() - 0.5) * 2 * amount;
  if (layer < HEART) {
    const h = layer / HEART;
    const aim = 1.38 * Math.sqrt(h) + loose(0.16); // direction of the tip, from vertical
    const cup = mix(0.55, 0.4, h) + loose(0.15);
    return {
      length: mix(0.92, 1.04, h) + loose(0.07),
      halfWidth: mix(0.29, 0.36, h) + loose(0.05),
      open: [aim + cup, aim - cup],
      closed: [aim * 0.55 + 0.55, aim * 0.3 - 0.75],
      twist: loose(0.6), ruffle: 0.09, waves: 5, cup: 0.25,
    };
  }
  const g = (layer - HEART) / (1 - HEART);
  return {
    length: mix(1.22, 1.5, g) + loose(0.08),
    halfWidth: mix(0.52, 0.72, g) + loose(0.06),
    open: [mix(1.62, 1.85, g), mix(0.6, 1.2, g) + loose(0.12)],
    closed: [1.15, mix(-0.5, -0.7, g)],
    twist: loose(0.15), ruffle: 0.075, waves: 4.8, cup: 0.4,
  };
}

function petalRing(count: number, rng: () => number) {
  return Array.from({ length: count }, (_, i) => {
    const layer = i / (count - 1);
    return { layer, azimuth: i * GOLDEN_ANGLE + (rng() - 0.5) * 0.35, seed: rng() };
  });
}

function petalPatch(
  { layer, azimuth, seed }: { layer: number; azimuth: number; seed: number },
  ruffleScale: number, rng: () => number, kind: number = KIND.petal,
): Patch {
  const p = petalProfile(layer, rng);
  const { length, halfWidth } = p;
  const [a, b, c] = [rng() * 6.28, rng() * 6.28, rng() * 6.28];
  const ruffle = p.ruffle * ruffleScale;

  const width = (v: number) => halfWidth * (0.22 + 0.78 * smoothstep(0, 0.68, v)) * (1 - 0.2 * smoothstep(0.75, 1, v));
  // Rounded tip with scallops: the rim sits lower at the sides and dips at each notch.
  const along = (u: number, v: number) =>
    length * v * (1 - v * v * (0.34 * Math.abs(u) ** 2.6 + 0.028 * (1 + Math.sin(u * p.waves * 1.5 + c))));
  // Height off the flat petal: a cup across the width, plus ruffles that grow towards the rim.
  const out = (u: number, v: number) => {
    const rim = Math.max(0, v) ** 2.6 * (0.45 + 0.55 * Math.abs(u));
    const wave = Math.sin(u * p.waves + a + v * 1.5) + 0.35 * Math.sin(u * p.waves * 2.1 + b - v * 3);
    return -p.cup * halfWidth * u * u * smoothstep(0, 0.5, v) + ruffle * rim * wave;
  };

  // Twist the petal about its own midrib.
  const [cos, sin] = [Math.cos(p.twist), Math.sin(p.twist)];
  const x = (u: number, v: number) => u * width(v) * cos - out(u, v) * sin;
  const z = (u: number, v: number) => u * width(v) * sin + out(u, v) * cos;

  const e = 0.02;
  return createPatch(18, 12, (u01, v) => {
    const u = u01 * 2 - 1;
    const w = width(v);
    const du = (z(u + e, v) - z(u - e, v)) / Math.max(1e-4, x(u + e, v) - x(u - e, v));
    const dv = (z(u, v + e) - z(u, v - e)) / (2 * e * length);
    const bendU = (out(u + e, v) - 2 * out(u, v) + out(u - e, v)) / (e * w) ** 2;
    const bendV = (out(u, v + e) - 2 * out(u, v) + out(u, v - e)) / (e * length) ** 2;
    const k = Math.abs(bendU) + Math.abs(bendV);
    const curvature = k / (k + 14);
    const edge = smoothstep(0.74, 1, Math.max(v, Math.abs(u) * smoothstep(0.1, 0.6, v)));
    return {
      local: [x(u, v), along(u, v), z(u, v), kind],
      part: [azimuth, mix(0.03, 0.14, layer), layer, seed],
      bend: [
        p.closed[0], p.closed[1] - p.closed[0],
        p.open[0], p.open[1] - p.open[0],
      ],
      slope: [du, dv],
      shade: [v, edge, curvature, length],
      // Petal bases are buried inside the flower; spend the glyphs where they show.
      weight: smoothstep(0.1, 0.75, v) * mix(0.8, 1, layer) + 0.02,
    };
  });
}

function stemCurve(height: number): CatmullRomCurve3 {
  return new CatmullRomCurve3([
    new Vector3(0.3, 0, -0.1),
    new Vector3(0.1, height * 0.3, 0.02),
    new Vector3(-0.1, height * 0.68, -0.04),
    new Vector3(0, height, 0),
  ]);
}

/** Sweeps a circle along a curve; `birth` tells the shader when each ring appears. */
function tube(curve: CatmullRomCurve3, radius: (v: number) => number, rows: number,
  anchor: Vector3, birth: (v: number) => number, kind: number): Patch {
  const frames = curve.computeFrenetFrames(rows);
  return createPatch(8, rows, (u, v) => {
    const i = Math.round(v * rows);
    const normal = frames.normals[i].clone().multiplyScalar(Math.cos(u * 2 * Math.PI))
      .addScaledVector(frames.binormals[i], Math.sin(u * 2 * Math.PI));
    const p = curve.getPointAt(v).addScaledVector(normal, radius(v));
    return solid(p, normal, anchor, birth(v), kind, v, 0.55);
  });
}

function solid(p: Vector3, n: Vector3, anchor: Vector3, birth: number, kind: number,
  v: number, curvature: number, edge = 0) {
  return {
    local: [p.x, p.y, p.z, kind] as Vec4,
    part: [anchor.x, anchor.y, anchor.z, birth] as Vec4,
    bend: [n.x, n.y, n.z, 0] as Vec4,
    slope: [0, 0] as [number, number],
    shade: [v, edge, curvature, 1] as Vec4,
    weight: 0.85,
  };
}

/** One leaflet: pointed oval, folded along the midrib, arching down at the tip. */
function leafletPatch(base: Vector3, direction: Vector3, length: number, halfWidth: number,
  anchor: Vector3, birth: number, rng: () => number): Patch {
  const side = new Vector3().crossVectors(direction, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(side, direction).normalize();
  const phase = rng() * 6.28;
  const point = (u: number, v: number) => {
    const w = halfWidth * Math.sin(Math.PI * Math.min(1, v) ** 0.8) ** 0.9;
    const lift = 0.3 * Math.abs(u) * w - 0.32 * length * v * v + 0.018 * Math.sin(v * 13 + phase) * Math.abs(u);
    return base.clone().addScaledVector(direction, length * v)
      .addScaledVector(side, u * w).addScaledVector(up, lift);
  };
  return createPatch(6, 12, (u01, v) => {
    const u = u01 * 2 - 1;
    const p = point(u, v);
    const vv = Math.min(0.97, Math.max(0.03, v));
    const du = point(u + 0.02, vv).sub(point(u - 0.02, vv));
    const dv = point(u, vv + 0.02).sub(point(u, vv - 0.02));
    const n = du.cross(dv).normalize();
    if (n.dot(up) < 0) n.negate();
    const rib = 1 - smoothstep(0, 0.35, Math.abs(u));
    return solid(p, n, anchor, birth, KIND.leaf, v, 0.35 + 0.35 * rib, Math.abs(u));
  });
}

/** Peony leaves are compound: one stalk, three branches, three leaflets on each. */
function compoundLeaf(anchor: Vector3, azimuth: number, size: number, birth: number, rng: () => number): Patch[] {
  const outward = new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth));
  const up = new Vector3(0, 1, 0);
  const at = (along: number, rise: number) =>
    anchor.clone().addScaledVector(outward, along * size).addScaledVector(up, rise * size);
  const stalk = new CatmullRomCurve3([at(0, 0), at(0.22, 0.2), at(0.5, 0.3)]);
  const patches = [tube(stalk, () => 0.016, 8, anchor, () => birth, KIND.stem)];
  const tip = at(0.5, 0.3);
  for (const branch of [-1, 0, 1]) {
    const branchDir = outward.clone().applyAxisAngle(up, branch * 0.85).addScaledVector(up, 0.12).normalize();
    const reach = (branch === 0 ? 0.24 : 0.17) * size;
    const node = tip.clone().addScaledVector(branchDir, reach);
    const twig = new CatmullRomCurve3([tip, tip.clone().lerp(node, 0.5), node]);
    patches.push(tube(twig, () => 0.011, 4, anchor, () => birth, KIND.stem));
    for (const leaflet of [-1, 0, 1]) {
      const dir = branchDir.clone().applyAxisAngle(up, leaflet * 0.62);
      const length = size * (leaflet === 0 ? 0.62 : 0.46) * mix(0.9, 1.1, rng());
      patches.push(leafletPatch(node, dir, length, length * 0.21, anchor, birth, rng));
    }
  }
  return patches;
}

export function buildPeony(params: PeonyParams = PEONY): FlowerShape {
  const rng = createRng(params.seed);
  const patches = petalRing(params.petals, rng).map((petal) => petalPatch(petal, params.ruffle, rng));

  // Calyx: a few green sepals hugging the underside, built like small guard petals.
  for (let i = 0; i < 5; i++)
    patches.push(sepalPatch((i / 5) * Math.PI * 2, rng));

  const stem = stemCurve(params.stemHeight);
  const origin = new Vector3();
  patches.push(tube(stem, (v) => mix(0.05, 0.036, v) + 0.03 * smoothstep(0.94, 1, v), 48, origin, (v) => v, KIND.stem));
  for (let i = 0; i < params.leaves; i++) {
    const v = mix(0.26, 0.74, i / Math.max(1, params.leaves - 1));
    // Alternate sides, turned slightly towards the viewer.
    const azimuth = (i % 2 ? 1 : -1) * mix(1.15, 1.5, rng());
    patches.push(...compoundLeaf(stem.getPointAt(v), azimuth, mix(1.05, 0.72, v), v, rng));
  }

  const top = stem.getPointAt(1);
  // Lean the face of the flower towards the viewer.
  const tilt = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-0.08, 1, 0.42).normalize());
  const axis = new Vector3(tilt.x, tilt.y, tilt.z);
  return { patches, head: { position: [top.x, top.y, top.z], tilt: [axis.x, axis.y, axis.z] } };
}

function sepalPatch(azimuth: number, rng: () => number): Patch {
  const patch = petalPatch({ layer: 1, azimuth, seed: rng() }, 0.15, rng, KIND.sepal);
  const STRIDE = patch.data.length / ((patch.columns + 1) * (patch.rows + 1));
  for (let o = 0; o < patch.data.length; o += STRIDE) {
    for (const k of [0, 1, 2]) patch.data[o + k] *= 0.4;
    patch.data[o + 17] *= 0.4; // part length
    patch.data[o + 8] += 0.35; // sit just below the guard petals
    patch.data[o + 10] += 0.4;
  }
  return patch;
}
