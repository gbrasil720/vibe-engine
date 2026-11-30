// Gera um GLB mínimo (cubo unitário com normais e material) sem dependências,
// para testar o loader de GLB sem baixar assets de terceiros.
import { writeFileSync } from 'node:fs';

const faces = [
  { n: [1, 0, 0], v: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
  { n: [-1, 0, 0], v: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]] },
  { n: [0, 1, 0], v: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
  { n: [0, -1, 0], v: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
  { n: [0, 0, 1], v: [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]] },
  { n: [0, 0, -1], v: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]] },
];
const pos: number[] = [], nor: number[] = [], idx: number[] = [];
faces.forEach((f, i) => {
  for (const v of f.v) { pos.push(...v.map((c) => c * 0.5)); nor.push(...f.n); }
  const b = i * 4;
  // glTF: frente = sentido anti-horário. Escolhe a ordem para o triângulo apontar para a normal.
  const [a, c, d] = [f.v[0]!, f.v[1]!, f.v[2]!];
  const e1 = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!], e2 = [d[0]! - a[0]!, d[1]! - a[1]!, d[2]! - a[2]!];
  const cross = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
  const ccw = cross[0]! * f.n[0]! + cross[1]! * f.n[1]! + cross[2]! * f.n[2]! > 0;
  idx.push(...(ccw ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 2, b + 1, b, b + 3, b + 2]));
});
const P = Buffer.from(new Float32Array(pos).buffer);
const N = Buffer.from(new Float32Array(nor).buffer);
const I = Buffer.from(new Uint16Array(idx).buffer);
const bin = Buffer.concat([P, N, I, Buffer.alloc((4 - ((P.length + N.length + I.length) % 4)) % 4)]);

const gltf = {
  asset: { version: '2.0', generator: 'vibe-engine spike' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'crate' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
  materials: [{ name: 'crate', pbrMetallicRoughness: { baseColorFactor: [0.55, 0.55, 0.53, 1], metallicFactor: 0, roughnessFactor: 0.9 } }],
  buffers: [{ byteLength: bin.length }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: P.length, target: 34962 },
    { buffer: 0, byteOffset: P.length, byteLength: N.length, target: 34962 },
    { buffer: 0, byteOffset: P.length + N.length, byteLength: I.length, target: 34963 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
    { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
    { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' },
  ],
};
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const chunk = (type: number, data: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
const body = Buffer.concat([chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + body.length, 8);
writeFileSync(process.argv[2] ?? 'crate.glb', Buffer.concat([header, body]));
console.log(`wrote ${process.argv[2]} (${12 + body.length} bytes)`);
