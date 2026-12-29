import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';

/** The first PARTICLES characters are dots, used as "particles" between letters. */
const CHARS = '·•.:+*=<>/{}()[];01234579abcdefhknorstuvxyzAEFHKLMNPRTXYZ&%#$@?!~^';
export const PARTICLES = 4;
export const ATLAS_GRID = 8;
export const GLYPH_COUNT = Math.min(CHARS.length, ATLAS_GRID * ATLAS_GRID);

/** Draws a monospace character sheet once, in white. Colour comes from the shader. */
export function createGlyphAtlas(cell = 96): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_GRID * cell;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${cell * 0.78}px Menlo, ui-monospace, Consolas, monospace`;
  for (let i = 0; i < GLYPH_COUNT; i++) {
    const x = (i % ATLAS_GRID) + 0.5;
    const y = Math.floor(i / ATLAS_GRID) + 0.53;
    ctx.fillText(CHARS[i], x * cell, y * cell);
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}
