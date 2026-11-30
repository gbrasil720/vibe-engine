import { relative } from 'node:path';

/**
 * `arquivo:linha` do jogo que causou o erro: o `(at ...)` da mensagem, ou o
 * primeiro frame da pilha (da causa mais interna) fora dos pacotes da engine.
 */
export function withSource(err: Error, cwd: string): { source?: string } {
  const at = /\(at ([^()]+:\d+)\)/.exec(err.message);
  if (at) return { source: at[1]! };
  let inner: Error = err;
  while (inner.cause instanceof Error) inner = inner.cause;
  for (const line of (inner.stack ?? '').split('\n').slice(1)) {
    const m = /(?:\(|at )((?:file:\/\/)?[^()\s]+?):(\d+):\d+\)?$/.exec(line.trim());
    if (!m || m[1]!.startsWith('node:') || /\/packages\/[^/]+\/src\//.test(m[1]!) || m[1]!.includes('/node_modules/')) continue;
    return { source: `${relative(cwd, m[1]!.replace(/^file:\/\//, ''))}:${m[2]}` };
  }
  return {};
}
