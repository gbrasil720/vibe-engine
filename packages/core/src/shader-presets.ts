/**
 * Shaders prontos (#125). Filtros (sprite 2D e pós-processamento): `flash`,
 * `outline`, `dissolve`, `palette`, `crt`, `bloom`, `shockwave` (só 2D) e `vignette`.
 * Superfície 3D: `toon`. Cores padrão sóbrias (design monocromático).
 *
 * Entradas dos filtros: `uTexture`, `vUv` (coordenada de amostragem), `vArea`
 * (0..1 na área do efeito), `uTexel` (um pixel em unidades de `vUv`), `uScreen`
 * (px), `time`, `areaToUv(area)` e, no 2D, `worldToScreen(px do mundo)` → 0..1 da tela.
 * Saída: `finalColor` (cor pré-multiplicada pelo alfa no 2D).
 */
import { t } from './schema.ts';
import { defineShader, type ShaderDef } from './shader.ts';

const hash = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }';

export const SHADER_PRESETS: Readonly<Record<string, ShaderDef>> = Object.fromEntries([
  defineShader('flash', {
    uniforms: { amount: t.number({ min: 0, max: 1 }), color: t.color({ default: '#ffffff' }) },
    fragment: `
void main() {
  vec4 c = texture(uTexture, vUv);
  finalColor = vec4(mix(c.rgb, color.rgb * c.a, amount * color.a), c.a);
}`,
  }),
  defineShader('outline', {
    padding: 2,
    uniforms: { color: t.color({ default: '#1a1a1a' }), width: t.number({ default: 1, min: 0 }) },
    fragment: `
void main() {
  vec4 c = texture(uTexture, vUv);
  float a = 0.0;
  for (int i = 0; i < 8; i++) {
    float ang = float(i) * 0.7853982;
    a = max(a, texture(uTexture, vUv + vec2(cos(ang), sin(ang)) * uTexel * width).a);
  }
  vec4 o = vec4(color.rgb, 1.0) * color.a * a;
  finalColor = c + o * (1.0 - c.a);
}`,
  }),
  defineShader('dissolve', {
    uniforms: { progress: t.number({ min: 0, max: 1 }), edge: t.color({ default: '#f4f4f2' }), edgeWidth: t.number({ default: 0.08, min: 0 }), grain: t.number({ default: 2, min: 1 }) },
    fragment: `
${hash}
void main() {
  vec4 c = texture(uTexture, vUv);
  float n = hash(floor(vUv / uTexel / grain));
  if (n < progress) { finalColor = vec4(0.0); return; }
  float e = step(n, progress + edgeWidth) * step(0.0001, progress);
  finalColor = vec4(mix(c.rgb, edge.rgb * c.a, e), c.a);
}`,
  }),
  defineShader('palette', {
    uniforms: { dark: t.color({ default: '#1a1a1a' }), light: t.color({ default: '#f4f4f2' }), levels: t.number({ default: 4, min: 2 }), amount: t.number({ default: 1, min: 0, max: 1 }) },
    fragment: `
void main() {
  vec4 c = texture(uTexture, vUv);
  vec3 rgb = c.a > 0.0 ? c.rgb / c.a : c.rgb;
  float l = dot(rgb, vec3(0.299, 0.587, 0.114));
  float q = floor(l * (levels - 1.0) + 0.5) / (levels - 1.0);
  vec3 p = mix(dark.rgb, light.rgb, q);
  finalColor = vec4(mix(rgb, p, amount) * c.a, c.a);
}`,
  }),
  defineShader('crt', {
    uniforms: { scanlines: t.number({ default: 0.18, min: 0, max: 1 }), curvature: t.number({ default: 0.06, min: 0 }), vignette: t.number({ default: 0.25, min: 0, max: 1 }) },
    fragment: `
void main() {
  vec2 a = vArea * 2.0 - 1.0;
  a *= 1.0 + curvature * dot(a.yx, a.yx);
  vec2 area = a * 0.5 + 0.5;
  if (area.x < 0.0 || area.y < 0.0 || area.x > 1.0 || area.y > 1.0) { finalColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec4 c = texture(uTexture, areaToUv(area));
  float line = 1.0 - scanlines * (0.5 + 0.5 * sin(area.y * uScreen.y * 3.14159));
  float v = 1.0 - vignette * dot(a, a) * 0.5;
  finalColor = vec4(c.rgb * line * v, c.a);
}`,
  }),
  defineShader('bloom', {
    uniforms: { threshold: t.number({ default: 0.75, min: 0, max: 1 }), intensity: t.number({ default: 0.5, min: 0 }), radius: t.number({ default: 4, min: 0 }) },
    fragment: `
void main() {
  vec4 c = texture(uTexture, vUv);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float ang = float(i) * 0.5235988;
    for (int r = 1; r <= 2; r++) {
      vec3 s = texture(uTexture, vUv + vec2(cos(ang), sin(ang)) * uTexel * radius * float(r) * 0.5).rgb;
      sum += max(s - threshold, 0.0);
    }
  }
  finalColor = vec4(c.rgb + sum / 24.0 * intensity * 4.0, c.a);
}`,
  }),
  defineShader('shockwave', {
    uniforms: { center: t.vec2(), progress: t.number({ min: 0, max: 1 }), radius: t.number({ default: 96, min: 0 }), width: t.number({ default: 18, min: 1 }), strength: t.number({ default: 8 }) },
    fragment: `
void main() {
  vec2 p = vArea * uScreen;
  vec2 c = worldToScreen(center) * uScreen;
  float r = progress * radius * worldScale();
  float d = distance(p, c);
  float ring = 1.0 - smoothstep(0.0, width * worldScale(), abs(d - r));
  vec2 dir = d > 0.0 ? (p - c) / d : vec2(0.0);
  vec2 q = p - dir * ring * strength * worldScale() * (1.0 - progress);
  finalColor = texture(uTexture, areaToUv(q / uScreen));
}`,
  }),
  defineShader('vignette', {
    uniforms: { amount: t.number({ default: 0.25, min: 0, max: 1 }), color: t.color({ default: '#1a1a1a' }), softness: t.number({ default: 0.6, min: 0.01 }) },
    fragment: `
void main() {
  vec4 c = texture(uTexture, vUv);
  float d = distance(vArea, vec2(0.5)) * 1.4142;
  float v = smoothstep(1.0 - softness, 1.0, d) * amount;
  finalColor = vec4(mix(c.rgb, color.rgb * c.a, v), c.a);
}`,
  }),
  defineShader('toon', {
    kind: 'mesh',
    uniforms: { steps: t.number({ default: 3, min: 1 }), shade: t.number({ default: 0.55, min: 0, max: 1 }), rim: t.number({ default: 0.15, min: 0, max: 1 }) },
    fragment: `
void main() {
  vec4 base = uColor * texture(uTexture, vUv);
  vec3 n = normalize(vNormal);
  float d = max(dot(n, uLightDir), 0.0);
  float s = floor(d * steps + 0.5) / steps;
  vec3 light = uAmbient + uLightColor * mix(shade, 1.0, s);
  float r = pow(1.0 - max(dot(n, normalize(uCameraPos - vPosition)), 0.0), 3.0) * rim;
  finalColor = vec4(base.rgb * light + r, base.a);
}`,
  }),
].map((d) => [d.id, d]));
