/** Quality knobs. Each can be overridden in the URL, e.g. ?glyphs=40000&dpr=2 */
const query = new URLSearchParams(location.search);
const num = (key: string, fallback: number, min: number, max: number) => {
  const raw = query.get(key);
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

export const GLYPH_MIN = 6_000;
export const GLYPH_MAX = 120_000;

export const config = {
  /** Total glyphs on the flower. Deliberately modest by default. */
  glyphs: num('glyphs', 24_000, GLYPH_MIN, GLYPH_MAX),
  /** Upper limit on render pixel ratio. Raise to 2 for recording. */
  maxPixelRatio: num('dpr', 1.5, 0.5, 3),
  /** Shape seed: another number gives another peony. */
  seed: num('seed', 3, 0, 1e9),
  /** Freeze the timeline at this many seconds (stills, debugging). */
  freezeAt: query.has('t') ? num('t', 0, 0, 1e6) : null,
};
