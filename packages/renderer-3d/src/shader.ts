/**
 * Código GLSL no Babylon (#125, ADR-0010). Puro (sem Babylon). Pós-processamento usa o
 * vertex `postprocess` do Babylon (`vUV`, `textureSampler`); superfície usa o vertex abaixo.
 * A saída é `layout(location = 0) out vec4 finalColor`: com ela o Babylon não declara a dele.
 */
import { uniformDeclarations, type ShaderDef } from '@vibe-engine/core';

export function postPrelude(def: ShaderDef): string {
  return [
    'precision highp float;',
    'layout(location = 0) out vec4 finalColor;',
    'in vec2 vUV;',
    'uniform sampler2D textureSampler;',
    'uniform float time;',
    'uniform vec2 uTexel;',
    'uniform vec2 uScreen;',
    '#define vUv vUV',
    '#define vArea vUV',
    '#define uTexture textureSampler',
    'vec2 areaToUv(vec2 a) { return a; }',
    ...uniformDeclarations(def),
  ].join('\n');
}

/** Uniforms que o renderer põe em todo shader de superfície. */
export const MESH_UNIFORMS = ['world', 'viewProjection', 'time', 'uColor', 'uLightDir', 'uLightColor', 'uAmbient', 'uCameraPos'];

const meshCommon = (def: ShaderDef) => [
  'precision highp float;',
  'uniform mat4 world;',
  'uniform mat4 viewProjection;',
  'uniform float time;',
  'uniform vec4 uColor;',
  'uniform sampler2D uTexture;',
  'uniform vec3 uLightDir;',
  'uniform vec3 uLightColor;',
  'uniform vec3 uAmbient;',
  'uniform vec3 uCameraPos;',
  ...uniformDeclarations(def),
];

export function meshVertexPrelude(def: ShaderDef): string {
  return [...meshCommon(def), '#include<bonesDeclaration>', 'in vec3 position;', 'in vec3 normal;', 'in vec2 uv;', 'out vec2 vUv;', 'out vec3 vNormal;', 'out vec3 vPosition;'].join('\n');
}

/** Vertex padrão. `#include<bonesVertex>` aplica o esqueleto (GLB animado); sem esqueleto vira nada. */
export const MESH_VERTEX = `void main() {
  mat4 finalWorld = world;
#include<bonesVertex>
  vec4 wp = finalWorld * vec4(position, 1.0);
  vPosition = wp.xyz;
  vNormal = normalize(mat3(finalWorld) * normal);
  vUv = uv;
  gl_Position = viewProjection * wp;
}`;

export function meshFragmentPrelude(def: ShaderDef): string {
  return [...meshCommon(def), 'layout(location = 0) out vec4 finalColor;', 'in vec2 vUv;', 'in vec3 vNormal;', 'in vec3 vPosition;'].join('\n');
}
