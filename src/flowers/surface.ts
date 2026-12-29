/**
 * Everything a flower is made of (petals, stem, leaves) is a grid patch with the
 * same per-vertex record. Merged patches give the solid mesh; sampling the same
 * records gives the glyphs, so the two always deform together on the GPU.
 */
export const LAYOUT = [
  ['aLocal', 4], //  petals: across, along, out-of-surface; others: xyz. w = kind
  ['aPart', 4], //   petals: azimuth, attach radius, layer, seed; others: anchor xyz, birth
  ['aBend', 4], //   petals: closed angle + sweep, open angle + sweep; others: normal xyz
  ['aSlope', 2], //  petals: d(out)/d(across), d(out)/d(along)
  ['aShade', 4], //  v along the part, closeness to the rim, curvature, part length
] as const;

export const KIND = { petal: 0, stem: 1, leaf: 2, sepal: 3 } as const;

const ATTRIBUTE_FLOATS = LAYOUT.reduce((n, [, size]) => n + size, 0);
/** One extra float that stays on the CPU: how much a spot deserves glyphs. */
const WEIGHT = ATTRIBUTE_FLOATS;
export const STRIDE = ATTRIBUTE_FLOATS + 1;
const CURVATURE = ATTRIBUTE_FLOATS - 2;

export type Vec4 = [number, number, number, number];
export interface SurfaceVertex {
  local: Vec4;
  part: Vec4;
  bend: Vec4;
  slope: [number, number];
  shade: Vec4;
  weight: number;
}

export interface Patch {
  columns: number;
  rows: number;
  data: Float32Array;
}

/** Evaluates `at(u, v)` on a grid; u and v run 0..1 across and along the part. */
export function createPatch(columns: number, rows: number, at: (u: number, v: number) => SurfaceVertex): Patch {
  const data = new Float32Array((columns + 1) * (rows + 1) * STRIDE);
  let o = 0;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++) {
      const p = at(c / columns, r / rows);
      data.set([...p.local, ...p.part, ...p.bend, ...p.slope, ...p.shade, p.weight], o);
      o += STRIDE;
    }
  }
  return { columns, rows, data };
}

export type AttributeSet = Record<string, { array: Float32Array; size: number }>;

function splitAttributes(records: Float32Array): AttributeSet {
  const count = records.length / STRIDE;
  const out: AttributeSet = {};
  let offset = 0;
  for (const [name, size] of LAYOUT) {
    const array = new Float32Array(count * size);
    for (let i = 0; i < count; i++)
      for (let k = 0; k < size; k++) array[i * size + k] = records[i * STRIDE + offset + k];
    out[name] = { array, size };
    offset += size;
  }
  return out;
}

export function mergePatches(patches: Patch[]): { attributes: AttributeSet; index: Uint32Array } {
  const records = new Float32Array(patches.reduce((n, p) => n + p.data.length, 0));
  const index: number[] = [];
  let base = 0;
  for (const { columns, rows, data } of patches) {
    records.set(data, base * STRIDE);
    const w = columns + 1;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const a = base + r * w + c;
        index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    base += data.length / STRIDE;
  }
  return { attributes: splitAttributes(records), index: new Uint32Array(index) };
}

/** Tight folds attract more glyphs, and each of those glyphs is set smaller. */
const density = (curvature: number) => 0.35 + 2.4 * curvature * curvature;
const glyphSize = (curvature: number) => 2.25 - 1.25 * curvature;

export function sampleGlyphs(patches: Patch[], count: number, rng: () => number, cells: number, particles: number) {
  const { cumulative, owners } = weighCells(patches, density);
  const total = cumulative[cumulative.length - 1];
  const spacing = Math.sqrt(total / count);
  const records = new Float32Array(count * STRIDE);
  const glyphs = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    // Stratified pick: even coverage, no clumps.
    const cell = lowerBound(cumulative, ((i + rng()) / count) * total);
    interpolate(patches, owners, cell, rng(), rng(), records, i * STRIDE);
    const isParticle = rng() < 0.14;
    const character = isParticle ? rng() * particles : particles + rng() * (cells - particles);
    const curvature = records[i * STRIDE + CURVATURE];
    glyphs.set([Math.floor(character), spacing * glyphSize(curvature), rng(), rng()], i * 4);
  }
  return { ...splitAttributes(records), aGlyph: { array: glyphs, size: 4 } } as AttributeSet;
}

function weighCells(patches: Patch[], densityOf: (curvature: number) => number) {
  const cumulative: number[] = [];
  const owners: number[] = []; // patch, column, row triples
  let sum = 0;
  patches.forEach(({ columns, rows, data }, p) => {
    const w = columns + 1;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const a = (r * w + c) * STRIDE;
        const b = a + STRIDE;
        const d = a + w * STRIDE;
        const e = d + STRIDE;
        const [ux, uy, uz] = [data[e] - data[a], data[e + 1] - data[a + 1], data[e + 2] - data[a + 2]];
        const [vx, vy, vz] = [data[d] - data[b], data[d + 1] - data[b + 1], data[d + 2] - data[b + 2]];
        const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        const curvature = (data[a + CURVATURE] + data[e + CURVATURE]) / 2;
        const weight = (data[a + WEIGHT] + data[e + WEIGHT]) / 2;
        sum += area * weight * densityOf(curvature);
        cumulative.push(sum);
        owners.push(p, c, r);
      }
  });
  return { cumulative, owners };
}

function lowerBound(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function interpolate(
  patches: Patch[], owners: number[], cell: number,
  s: number, t: number, out: Float32Array, offset: number,
) {
  const { columns, data } = patches[owners[cell * 3]];
  const w = (columns + 1) * STRIDE;
  const a = owners[cell * 3 + 2] * w + owners[cell * 3 + 1] * STRIDE;
  for (let k = 0; k < STRIDE; k++) {
    const near = data[a + k] * (1 - s) + data[a + STRIDE + k] * s;
    const far = data[a + w + k] * (1 - s) + data[a + w + STRIDE + k] * s;
    out[offset + k] = near * (1 - t) + far * t;
  }
}
