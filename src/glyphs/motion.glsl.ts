/** Reusable motion for free glyphs: petals now; pollen, fireflies and text later. */
export const GLYPH_MOTION = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 noiseVec(vec3 p) {
  return vec3(noise3(p), noise3(p + 19.7), noise3(p + 47.3));
}
// Divergence-free flow: glyphs swirl without bunching up.
vec3 curlNoise(vec3 p) {
  const float e = 0.12;
  vec3 dx = noiseVec(p + vec3(e,0,0)) - noiseVec(p - vec3(e,0,0));
  vec3 dy = noiseVec(p + vec3(0,e,0)) - noiseVec(p - vec3(0,e,0));
  vec3 dz = noiseVec(p + vec3(0,0,e)) - noiseVec(p - vec3(0,0,e));
  return vec3(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x) / (2.0 * e);
}

vec3 driftOffset(vec3 origin, float age, float seed, vec3 wind) {
  vec3 flow = curlNoise(origin * 1.1 + vec3(0.0, -age * 0.22, seed * 0.6));
  return wind * (age * 0.55 + age * age * 0.09) + flow * age * 0.17;
}
`;
