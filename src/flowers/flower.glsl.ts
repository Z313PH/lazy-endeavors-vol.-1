import { LAYOUT } from './surface.ts';

const TYPES = { 2: 'vec2', 4: 'vec4' } as const;

/** Turns one surface record plus the flower's state into a point in flower space. */
export const FLOWER_SURFACE = /* glsl */ `
${LAYOUT.map(([name, size]) => `attribute ${TYPES[size]} ${name};`).join('\n')}
uniform float uTime, uGrow, uForm, uOpen, uSway;
uniform vec3 uHeadPosition, uHeadTilt;

struct SurfacePoint { vec3 position; vec3 normal; float reveal; };

vec3 tiltHead(vec3 p) {
  vec4 q = vec4(uHeadTilt, sqrt(max(0.0, 1.0 - dot(uHeadTilt, uHeadTilt))));
  return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p);
}

SurfacePoint petalPoint() {
  float layer = aPart.z, seed = aPart.w, len = aShade.w;

  // Petals are born from the heart outwards...
  float born = clamp((uForm * 1.3 - layer) / 0.3, 0.0, 1.0);
  float scale = 1.0 - pow(1.0 - born, 3.0);
  // ...but unfold from the guard petals inwards.
  float open = smoothstep(0.0, 1.0, uOpen * 1.5 - (1.0 - layer) * 0.5);
  float breath = 0.035 * sin(uTime * 1.15 - layer * 2.5 + seed * 1.6);

  float lean  = mix(aBend.x, aBend.z, open) + breath;
  float sweep = min(mix(aBend.y, aBend.w, open) + breath, -0.05);

  // Bend the flat petal along a circular arc: lean -> lean + sweep.
  float k = sweep / len;
  float angle = lean + k * aLocal.y;
  vec2 arc = vec2(cos(lean) - cos(angle), sin(angle) - sin(lean)) / k;

  vec3 radial = vec3(cos(aPart.x), 0.0, sin(aPart.x));
  vec3 across = vec3(-radial.z, 0.0, radial.x);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 along  = radial * sin(angle) + up * cos(angle);
  vec3 normal = radial * cos(angle) - up * sin(angle);

  vec3 p = radial * arc.x + up * arc.y + across * aLocal.x + normal * aLocal.z;
  vec3 seat = radial * aPart.y + up * 0.2 * (1.0 - layer);
  vec3 n = normalize(normal - across * aSlope.x - along * aSlope.y);
  return SurfacePoint(uHeadPosition + tiltHead(seat + p * scale), tiltHead(n), step(0.001, born));
}

SurfacePoint greenPoint() {
  // The stem is revealed ring by ring; a leaf unfurls once the tip has passed its node.
  float age = uGrow * 1.25 - aPart.w;
  float isTrunk = step(dot(aPart.xyz, aPart.xyz), 1e-6);
  float unfurl = mix(smoothstep(0.0, 0.3, age), 1.0, isTrunk);
  vec3 p = mix(aPart.xyz, aLocal.xyz, unfurl);
  p.y += (1.0 - unfurl) * unfurl * 0.35 * aShade.x;
  return SurfacePoint(p, aBend.xyz, step(0.0001, age) * step(0.0001, uGrow));
}

SurfacePoint surfacePoint() {
  float kind = aLocal.w;
  SurfacePoint s;
  if (kind < 0.5 || kind > 2.5) s = petalPoint(); else s = greenPoint();
  float bend = s.position.y * s.position.y / max(0.001, dot(uHeadPosition, uHeadPosition));
  s.position.x += uSway * bend * (sin(uTime * 0.62) + 0.35 * sin(uTime * 1.27 + 1.3));
  s.position.z += uSway * bend * 0.5 * sin(uTime * 0.49 + 0.7);
  return s;
}

uniform vec3 uPetalGlow, uPetal, uPetalEdge, uStem, uLeaf;

vec3 surfaceColor() {
  float kind = aLocal.w, v = aShade.x, rim = aShade.y;
  if (kind > 0.5) {
    vec3 green = kind < 1.5 ? uStem : uLeaf;
    return green * mix(0.75, 1.25, kind < 1.5 ? 0.5 : v);
  }
  float layer = aPart.z;
  vec3 body = mix(uPetalGlow, uPetal, smoothstep(0.1, 1.0, layer * 0.7 + aPart.w * 0.3));
  vec3 color = mix(body, uPetalEdge, smoothstep(0.0, 0.8, rim));
  // Bases sit in the shade of their neighbours, which separates the layers.
  float heart = 1.0 - smoothstep(0.55, 0.85, layer);
  float shade = smoothstep(mix(0.2, 0.38, heart), mix(0.8, 0.9, heart), v);
  color = mix(uPetalEdge * 0.1, color, shade);
  return color * mix(0.95, 1.5, heart);
}

uniform vec3 uKeyDirection, uKeyColor, uAmbient;
uniform float uEmissive;

vec3 litColor(vec3 worldPosition, vec3 worldNormal) {
  vec3 n = faceforward(worldNormal, worldPosition - cameraPosition, worldNormal);
  float diffuse = pow(0.5 + 0.5 * dot(n, uKeyDirection), 1.8);
  return surfaceColor() * (uAmbient + uKeyColor * diffuse) * uEmissive;
}
`;

/** Solid copy of the flower: hides glyphs on the far side and tints the gaps. */
export const SURFACE_VERTEX = /* glsl */ `
${FLOWER_SURFACE}
varying float vReveal;
varying vec3 vColor;
void main() {
  SurfacePoint s = surfacePoint();
  vReveal = s.reveal;
  vColor = litColor((modelMatrix * vec4(s.position, 1.0)).xyz, normalize(mat3(modelMatrix) * s.normal));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(s.position, 1.0);
}`;

export const SURFACE_FRAGMENT = /* glsl */ `
uniform float uSurfaceFill, uPresence;
varying float vReveal;
varying vec3 vColor;
void main() {
  if (vReveal < 0.5) discard;
  gl_FragColor = vec4(vColor * uSurfaceFill * uPresence, 1.0);
}`;

/** Glyph program: rides the surface, gets typeset onto it, and finally lets go. */
export const FLOWER_GLYPHS = /* glsl */ `
${FLOWER_SURFACE}
attribute vec4 aGlyph; // cell, size, random, random
uniform float uTypeset, uRelease, uPresence;
uniform float uCells, uParticles;
uniform vec3 uWind;

void glyphProgram(inout Glyph g) {
  SurfacePoint s = surfacePoint();
  float kind = aLocal.w, r1 = aGlyph.z, r2 = aGlyph.w;
  bool petal = kind < 0.5;

  // Typesetting sweeps up the stem, then from the heart of the flower outwards.
  float order = petal ? 0.3 + 0.45 * aPart.z : (kind > 2.5 ? 0.3 : 0.3 * aPart.w);
  float settle = clamp((uTypeset - order - r1 * 0.12) / 0.13, 0.0, 1.0);
  float lock = settle * settle * (3.0 - 2.0 * settle);
  float flash = settle * (1.0 - settle) * 4.0;

  vec3 scatter = noiseVec(s.position * 3.0 + vec3(0.0, uTime * 0.25, r2 * 9.0)) - 0.5;
  vec3 local = s.position + (s.normal * r2 * 0.1 + scatter * 0.12) * (1.0 - lock);
  g.position = (modelMatrix * vec4(local, 1.0)).xyz;

  vec3 color = litColor(g.position, normalize(mat3(modelMatrix) * s.normal));
  g.color = color * mix(1.1, 1.25, lock) + color * flash * 1.6;
  g.color *= 0.85 + 0.3 * r1;

  // Unset glyphs are loose dots; they flicker through characters as they land.
  float shuffled = uParticles + floor(fract(r2 * 7.0 + floor(uTime * 14.0) * 0.37) * (uCells - uParticles));
  g.cell = settle <= 0.0 ? floor(r1 * uParticles) : (settle < 1.0 ? shuffled : aGlyph.x);
  g.size = aGlyph.y * length(modelMatrix[0].xyz) * mix(0.8, 1.0, lock);
  g.alpha = s.reveal * uPresence;

  // Only rim glyphs may let go, each at its own moment. uRelease is in seconds.
  float age = uRelease - r1 * RELEASE_SPREAD;
  if (petal && aShade.y * RELEASE_SHARE > r2 && age > 0.0) {
    g.position += driftOffset(g.position, age, r1 * 10.0, uWind);
    g.spin = age * (r1 - 0.5) * 1.2;
    g.color *= 1.0 + 1.3 * smoothstep(0.0, 0.5, age) * (1.0 - smoothstep(1.0, RELEASE_LIFE, age));
    g.alpha *= 1.0 - smoothstep(RELEASE_LIFE * 0.4, RELEASE_LIFE, age);
  }
}
`;
