/**
 * Typecheck do projeto para o `vibe check` (#42): roda o `tsc` do próprio
 * projeto e devolve cada erro com arquivo, linha e coluna. Sem `tsconfig.json`,
 * usa um gerado em `.vibe/` com as regras da engine (as mesmas que o Node
 * aceita ao rodar `.ts` direto). Sem `typescript` instalado, não roda e diz por quê.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

export interface TsError {
  file: string;
  line: number;
  column: number;
  code: string;
  message: string;
}

export type TypecheckResult = { ran: true; errors: TsError[] } | { ran: false; reason: string };

export async function typecheck(root: string): Promise<TypecheckResult> {
  const req = createRequire(join(root, 'package.json'));
  let tsc: string;
  try {
    tsc = join(dirname(req.resolve('typescript/package.json')), 'bin', 'tsc');
  } catch {
    return { ran: false, reason: 'typescript is not installed in this project (add typescript and @types/node to devDependencies)' };
  }
  const project = existsSync(join(root, 'tsconfig.json')) ? join(root, 'tsconfig.json') : generated(root, req);
  const out = await new Promise<string>((ok) => {
    execFile(process.execPath, [tsc, '--noEmit', '--pretty', 'false', '-p', project], { cwd: root, timeout: 120_000, maxBuffer: 16 << 20 }, (_err, stdout) => ok(String(stdout)));
  });
  const cfgDir = dirname(project);
  const errors: TsError[] = [];
  for (const line of out.split('\n')) {
    const global = /^error (TS\d+): (.*)$/.exec(line.trim()); // erro sem posição (tsconfig inválido, opção desconhecida)
    if (global) errors.push({ file: relative(root, project), line: 1, column: 1, code: global[1]!, message: global[2]! });
    const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line.trim());
    if (!m) continue;
    const abs = isAbsolute(m[1]!) ? m[1]! : resolve(root, m[1]!);
    const file = relative(root, existsSync(abs) ? abs : resolve(cfgDir, m[1]!));
    if (file.startsWith('..') || file.includes('node_modules')) continue; // só o código do jogo: a engine (link no monorepo) tem o próprio typecheck
    errors.push({ file, line: Number(m[2]), column: Number(m[3]), code: m[4]!, message: m[5]! });
  }
  return { ran: true, errors };
}

function generated(root: string, req: NodeJS.Require): string {
  const dir = join(root, '.vibe');
  mkdirSync(dir, { recursive: true });
  let node = true;
  try {
    req.resolve('@types/node/package.json');
  } catch {
    node = false;
  }
  const file = join(dir, 'tsconfig.check.json');
  writeFileSync(file, JSON.stringify({
    compilerOptions: {
      target: 'es2024',
      module: 'nodenext',
      moduleResolution: 'nodenext',
      strict: true,
      verbatimModuleSyntax: true,
      erasableSyntaxOnly: true, // o Node roda .ts só apagando tipos: enum/namespace quebrariam lá
      allowImportingTsExtensions: true,
      noEmit: true,
      skipLibCheck: true,
      types: node ? ['node'] : [],
    },
    include: ['../src', '../tests', '../*.ts'],
  }, null, 2));
  return file;
}
