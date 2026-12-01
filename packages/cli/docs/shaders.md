# Shaders, materials and post effects

GLSL ES 3.0. Shader parameters (`uniforms`) are component state written by systems, so effects are testable headless; the renderer only reads.

## Using a shader

- 2D sprite: `SpriteShader({ shader: 'flash', uniforms: { amount: 0 } })` (`@vibe-engine/2d`).
- Full-screen pass: `PostEffect({ shader: 'vignette', uniforms, order })` (`@vibe-engine/core`) on any entity; each visible one is a pass, sorted by `order` then id. Works in 2D and 3D. Despawn or hide it to turn it off.
- 3D surface: `MeshShader({ shader, uniforms })` on a `Mesh` or `Model` (`@vibe-engine/3d`). Built-in materials without a custom shader: `Mesh.material` `standard | unlit | toon`, `Model.material` `'' | unlit | toon`.

Animate from a system: `e.write(SpriteShader).uniforms.amount = flash / 12`.

Presets: filters `flash`, `outline`, `dissolve`, `palette`, `crt`, `bloom`, `shockwave` (2D only; center in world px), `vignette`; surface `toon`.

## Writing a shader

`src/**/<name>.shader.ts`, discovered automatically:

```ts
import { defineShader, t } from '@vibe-engine/core';
export default defineShader('water', {
  // kind: 'filter' (default; sprites and post effects) or 'mesh' (3D surfaces, may add `vertex`)
  uniforms: { amount: t.number({ default: 0.5 }), tint: t.color({ default: '#3a6ea5' }) },
  fragment: /* glsl */ `
    void main() {
      vec4 c = texture(uTexture, vUv);
      finalColor = mix(c, tint, amount * (0.5 + 0.5 * sin(time)));
    }
  `,
});
```

- Write only `void main()` and assign `finalColor`; the engine adds the version, precision, inputs and the uniform declarations from `t.*` (`t.number` → float, `t.int` → int, `t.color` → vec4, `t.vec2`, `t.vec3`). `time` (simulation seconds) is always there.
- Filter inputs: `uTexture`, `vUv` (sample coordinate), `vArea` (0..1 over the effect area), `uTexel` (one pixel in `vUv` units), `uScreen` (px), `areaToUv(area)` and, in 2D, `worldToScreen(worldPx)`. Output is premultiplied by alpha in 2D.
- A compile error is reported with the `.shader.ts` file and line.
- `vibe check` reports `shader-missing` (unknown id, with a suggestion) and `shader-invalid` (wrong kind, undeclared or invalid uniform, writing `time`). A shader with a preset id is `duplicate-id`.
