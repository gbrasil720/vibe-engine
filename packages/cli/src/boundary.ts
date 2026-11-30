/**
 * Fronteira client/server/shared (ADR-0003, #16). O papel do arquivo vem do
 * caminho: `client/` ou `*.client.ts` → client; `server/` ou `*.server.ts` →
 * server; o resto (cenas, systems, componentes) é shared e roda nos dois lados.
 * Regras, checadas em cada import direto (o que basta para pegar os transitivos):
 * - shared não importa client nem server, nem pacotes de browser ou de Node;
 * - client não importa server nem módulos do Node;
 * - server não importa client nem pacotes de browser.
 * shared também não usa globais do browser (`document`, `window`...).
 */
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

export type Role = 'client' | 'server' | 'shared';

export interface BoundaryProblem {
  file: string;
  line: number;
  role: Role;
  /** O import (ou global) proibido. */
  target: string;
  rule: string;
}

const BROWSER_PACKAGES = [/^@vibe-engine\/(web|renderer-2d|renderer-3d)(\/|$)/, /^pixi\.js(\/|$)/, /^@babylonjs\//];
const NODE_MODULES = [/^node:/, /^@vibe-engine\/cli(\/|$)/, /^@vibe-engine\/net\/node$/, /^ws$/];
const BROWSER_GLOBALS = /(?<![\w.$'"`])(document|window|localStorage|sessionStorage|requestAnimationFrame|navigator|HTMLElement)\s*[.(]/;

export function roleOf(file: string): Role {
  const parts = file.split(/[\\/]/);
  if (parts.includes('client') || file.endsWith('.client.ts')) return 'client';
  if (parts.includes('server') || file.endsWith('.server.ts')) return 'server';
  return 'shared';
}

/** `files`: caminhos absolutos dos `.ts` do jogo (sem testes). */
export function checkBoundaries(root: string, files: string[]): BoundaryProblem[] {
  const problems: BoundaryProblem[] = [];
  for (const file of files) {
    const role = roleOf(relative(root, file));
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');
    const at = (index: number) => text.slice(0, index).split('\n').length;
    const push = (index: number, target: string, rule: string) => problems.push({ file: relative(root, file), line: at(index), role, target, rule });
    for (const m of text.matchAll(/(?:^|[\s;])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm)) {
      const spec = (m[1] ?? m[2] ?? m[3])!;
      if (/^import\s+type\s/.test(m[0].trim())) continue; // tipos somem no build
      const index = m.index! + m[0].indexOf(spec);
      if (spec.startsWith('.')) {
        const targetRole = roleOf(relative(root, resolve(dirname(file), spec)));
        if (role === 'shared' && targetRole !== 'shared') push(index, spec, `shared code cannot import ${targetRole} code (it also runs on the ${targetRole === 'client' ? 'server' : 'client'})`);
        else if (role !== 'shared' && targetRole !== 'shared' && targetRole !== role) push(index, spec, `${role} code cannot import ${targetRole} code`);
        continue;
      }
      const browser = BROWSER_PACKAGES.some((r) => r.test(spec));
      const nodeOnly = NODE_MODULES.some((r) => r.test(spec));
      if (browser && role !== 'client') push(index, spec, `${role} code cannot import a browser package (move it to client/ or a *.client.ts)`);
      if (nodeOnly && role !== 'server') push(index, spec, `${role} code cannot import a Node module (move it to server/ or a *.server.ts)`);
    }
    if (role === 'shared') {
      lines.forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '').replace(/(['"`]).*?\1/g, '""');
        const g = BROWSER_GLOBALS.exec(code);
        if (g && !/^\s*\*/.test(line)) problems.push({ file: relative(root, file), line: i + 1, role, target: g[1]!, rule: `shared code cannot use the browser global '${g[1]}' (it also runs headless and on the server)` });
      });
    }
  }
  return problems;
}
