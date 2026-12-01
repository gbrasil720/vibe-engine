/** Shaders (#125): definição, uniforms vindos do estado, mapeamento do log da GPU para arquivo e linha. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PostEffect, SHADER_PRESETS, World, compileGlsl, defineComponent, defineScene, defineShader, defineSystem, mapShaderLog, shaderProblems, shaderSourceLine, shadersFromModules, t, uniformValues, type GlslCompiler } from '@vibe-engine/core';

test('defineShader validates id, source and uniform types', () => {
  const ok = defineShader('water', { fragment: 'void main() { finalColor = vec4(1.0); }', uniforms: { time: t.number(), color: t.color(), wave: t.vec2(), steps: t.int() } });
  assert.equal(ok.kind, 'filter');
  assert.throws(() => defineShader('Water', { fragment: 'void main() {}' }), /kebab-case/);
  assert.throws(() => defineShader('w', { fragment: 'finalColor = vec4(1.0);' }), /void main\(\)/);
  assert.throws(() => defineShader('w', { fragment: 'void main() {}', uniforms: { name: t.string() } }), /uniforms.name: expected t.number\(\), t.int\(\), t.color\(\), t.vec2\(\) or t.vec3\(\), got t.string\(\)/);
  assert.throws(() => defineShader('w', { fragment: 'void main() {}', uniforms: { vUv: t.vec2() } }), /names start with a lowercase|reserved/);
  assert.throws(() => defineShader('w', { fragment: 'void main() {}', uniforms: { finalColor: t.color() } }), /reserved by the engine/);
  assert.throws(() => defineShader('w', { fragment: 'void main() {}', uniforms: { time: t.int() } }), /time is a float/);
  assert.throws(() => defineShader('w', { fragment: 'void main() {}', vertex: 'void main() {}' }), /only kind 'mesh'/);
  assert.throws(() => defineShader('w', { fragment: '#version 300 es\nvoid main() {}' }), /do not write #version/);
  assert.equal(defineShader('m', { kind: 'mesh', fragment: 'void main() {}', vertex: 'void main() {}' }).vertex, 'void main() {}');
});

test('presets: the seven filters plus vignette, and toon for meshes', () => {
  for (const id of ['flash', 'outline', 'dissolve', 'palette', 'crt', 'bloom', 'shockwave', 'vignette']) assert.equal(SHADER_PRESETS[id]?.kind, 'filter', id);
  assert.equal(SHADER_PRESETS.toon?.kind, 'mesh');
});

test('uniformValues: defaults from the definition, overrides from the component; colors become vec4', () => {
  const def = defineShader('tint', { fragment: 'void main() {}', uniforms: { time: t.number(), amount: t.number({ default: 0.5 }), color: t.color({ default: '#ff0000' }), at: t.vec2() } });
  assert.deepEqual(uniformValues(def), { amount: 0.5, color: [1, 0, 0, 1], at: [0, 0] });
  assert.deepEqual(uniformValues(def, { amount: 1, color: '#00000080', at: { x: 3, y: 4 } }), { amount: 1, color: [0, 0, 0, 128 / 255], at: [3, 4] });
});

test('uniforms come from state: a system writes PostEffect.uniforms; observe and netState show it; shaderProblems catches bad uses', async () => {
  const Hit = defineComponent('ShaderTestHit', { timer: t.int({ default: 10 }) });
  const scene = defineScene({
    systems: [defineSystem('shader-test.flash', {
      query: [Hit, PostEffect],
      update({ entities }) {
        for (const e of entities) {
          const h = e.write(Hit);
          if (h.timer > 0) h.timer--;
          e.write(PostEffect).uniforms.amount = h.timer / 10;
        }
      },
    })],
    setup: ({ spawn }) => {
      spawn('screen', [Hit(), PostEffect({ shader: 'flash' })]);
      spawn('typo', [PostEffect({ shader: 'flsh' })]);
      spawn('wrong', [PostEffect({ shader: 'vignette', uniforms: { strength: 1 } })]);
      spawn('mesh', [PostEffect({ shader: 'toon' })]);
    },
  });
  const w = new World({ seed: 1, scenes: { s: scene } });
  await w.start('s');
  w.step(4);
  assert.deepEqual(w.observe({ entityIds: ['screen'] }).entities.screen!.PostEffect, { shader: 'flash', uniforms: { amount: 0.6 }, order: 0 });
  const net = w.netState().entities.find(([id]) => id === 'screen')![1];
  assert.deepEqual((net.components.PostEffect as { uniforms: unknown }).uniforms, { amount: 0.6 });
  assert.throws(() => PostEffect({ shader: 'flash', uniforms: { amount: 'x' as never } }), /PostEffect.uniforms.amount: expected a finite number, a color/);
  const problems = shaderProblems(w, SHADER_PRESETS);
  assert.deepEqual(problems.map((p) => [p.entity, p.code]), [['typo', 'shader-missing'], ['wrong', 'shader-invalid'], ['mesh', 'shader-invalid']]);
  assert.match(problems[0]!.message, /typo.PostEffect.shader: unknown shader 'flsh' \(did you mean 'flash'/);
  assert.match(problems[1]!.message, /vignette' has no uniform 'strength' \(has: amount, color, softness\)/);
  assert.match(problems[2]!.message, /'toon' is a mesh shader, expected a filter shader/);
});

test('mapShaderLog turns GPU log lines into file:line, skipping the engine prelude', () => {
  const log = "ERROR: 0:14: 'wave' : undeclared identifier\nERROR: 0:15: '' : compilation terminated\n";
  assert.deepEqual(mapShaderLog(log, { file: 'src/fx/water.shader.ts', line: 6, prelude: 12 }), [
    "src/fx/water.shader.ts:7: 'wave' : undeclared identifier",
    "src/fx/water.shader.ts:8: '' : compilation terminated",
  ]);
  assert.deepEqual(mapShaderLog('ERROR: 0:3: redefinition', { file: 'x.shader.ts', prelude: 12 }), ['x.shader.ts: redefinition (in the engine prelude: a uniform name may clash with the engine)']);
  assert.deepEqual(mapShaderLog('ERROR: 0:20: oops', { file: 'x.shader.ts', prelude: 12 }), ['x.shader.ts: shader line 8: oops']);
});

test('shaderSourceLine finds where the template literal starts; shadersFromModules records file and line', () => {
  const text = "import { defineShader } from '@vibe-engine/core';\n\nexport default defineShader('water', {\n  fragment: `\nvoid main() {\n  finalColor = vec4(wave);\n}`,\n});\n";
  const fragment = '\nvoid main() {\n  finalColor = vec4(wave);\n}';
  assert.equal(shaderSourceLine(text, fragment), 4); // a linha do crase; a linha 1 do código é o resto dela
  const def = defineShader('water', { fragment });
  const { defs, origins } = shadersFromModules({ '/src/fx/water.shader.ts': { default: def } }, { '/src/fx/water.shader.ts': text });
  assert.deepEqual(defs, [def]);
  assert.deepEqual(origins.water, { file: 'src/fx/water.shader.ts', fragmentLine: 4 });
  // 'wave' está na linha 3 do código → linha 6 do arquivo
  assert.deepEqual(mapShaderLog("ERROR: 0:13: 'wave' : undeclared identifier", { file: origins.water!.file, line: origins.water!.fragmentLine!, prelude: 10 }), ["src/fx/water.shader.ts:6: 'wave' : undeclared identifier"]);
  assert.throws(() => shadersFromModules({ '/a.shader.ts': { default: def }, '/b.shader.ts': { other: defineShader('water', { fragment }) } }), /defined twice/);
});

test('compileGlsl reads the compile log and throws with file and line (fake WebGL2 context)', () => {
  let compiled = '';
  const gl: GlslCompiler = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3,
    createShader: () => ({}),
    shaderSource: (_s, src) => { compiled = src; },
    compileShader: () => {},
    getShaderParameter: () => !compiled.includes('wave'),
    getShaderInfoLog: () => {
      const line = compiled.split('\n').findIndex((l) => l.includes('wave')) + 1;
      return `ERROR: 0:${line}: 'wave' : undeclared identifier`;
    },
    deleteShader: () => {},
  };
  const def = defineShader('water', { fragment: '\nvoid main() {\n  finalColor = vec4(wave);\n}' });
  const prelude = 'precision highp float;\nout vec4 finalColor;';
  assert.throws(() => compileGlsl(gl, 'fragment', prelude, def.fragment, def, { file: 'src/fx/water.shader.ts', fragmentLine: 4 }), /shader 'water' \(fragment\) failed to compile:\nsrc\/fx\/water.shader.ts:6: 'wave' : undeclared identifier/);
  assert.match(compiled, /^#version 300 es\n/);
  assert.doesNotThrow(() => compileGlsl(gl, 'fragment', prelude, 'void main() { finalColor = vec4(1.0); }', def, undefined));
});
