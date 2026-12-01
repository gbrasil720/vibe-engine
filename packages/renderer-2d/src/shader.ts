/**
 * Código GLSL dos filtros no Pixi (#125, ADR-0010). Puro (sem Pixi): o prelúdio
 * declara as entradas do contrato de filtro e os uniforms do shader; o vertex é o
 * padrão de filtro do Pixi 8 com `vArea` (0..1 na área filtrada) a mais.
 */
import { uniformDeclarations, type ShaderDef } from '@vibe-engine/core';

export const FILTER_VERTEX = `in vec2 aPosition;
out vec2 vUv;
out vec2 vArea;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vUv = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vArea = aPosition;
}`;

/** Prelúdio do fragment de um filtro 2D. `uCamera` = (deslocamento x, y da cena na tela, zoom, 0). */
export function filterPrelude(def: ShaderDef): string {
  return [
    'precision highp float;',
    'in vec2 vUv;',
    'in vec2 vArea;',
    'out vec4 finalColor;',
    'uniform sampler2D uTexture;',
    'uniform vec4 uInputSize;',
    'uniform vec4 uOutputFrame;',
    'uniform float time;',
    'uniform vec4 uCamera;',
    'uniform vec2 uScreen;',
    '#define uTexel uInputSize.zw',
    'vec2 areaToUv(vec2 a) { return a * uOutputFrame.zw * uInputSize.zw; }',
    'vec2 worldToScreen(vec2 p) { return (p * uCamera.z + uCamera.xy) / uScreen; }',
    'float worldScale() { return uCamera.z; }',
    ...uniformDeclarations(def),
  ].join('\n');
}
