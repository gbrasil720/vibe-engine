/**
 * Demo gate da Fase 2 (#44): o loop "altera → testa → falha → inspeciona →
 * corrige → reexecuta" num template real, só pela CLI (`--json`), sem UI.
 *
 * É um agente roteirizado (este script), não um LLM: prova que o toolchain dá
 * a um agente tudo o que ele precisa para achar e corrigir uma regressão de gameplay.
 *
 *   node scripts/demo-gate.ts                       # imprime cada passo
 *   node scripts/demo-gate.ts --evidence <pasta>    # e grava a evidência (run.json, assertions.json, inputs.json, events.ndjson, transcript.json, output.txt)
 *
 * O teste `packages/cli/test/demo-gate.test.ts` roda o mesmo loop no `pnpm check`.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const template = join(repo, 'templates/platformer-2d');
const bin = join(repo, 'packages/cli/src/bin.ts');
const CONTROLLER = 'src/systems/player-controller.system.ts';
const GOOD = "if (input.released('jump') && body.velocity.y < 0)";
const BAD = "if (input.released('jump') && body.velocity.y > 0)";

export interface Step {
  step: string;
  command: string;
  exitCode: number;
  json: Record<string, any>;
}

export interface DemoResult {
  steps: Step[];
  baselineRunId: string;
  failingTestRunId: string;
  passingTestRunId: string;
}

/** Roda o loop numa cópia descartável do template e devolve cada comando com a saída JSON. */
export function runDemoGate(opts: { log?: (line: string) => void; evidence?: string } = {}): DemoResult {
  const lines: string[] = [];
  const log = (line: string) => { lines.push(line); opts.log?.(line); };
  // Dentro do repo para @vibe-engine/* resolverem (node_modules do template por symlink).
  const root = mkdtempSync(join(repo, '.demo-gate-'));
  const steps: Step[] = [];
  const vibe = (step: string, ...args: string[]): Step => {
    const r = spawnSync(process.execPath, [bin, ...args, '--json'], { cwd: root, encoding: 'utf8', timeout: 180_000, env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); // node:test não roda run() aninhado
    const s: Step = { step, command: `vibe ${args.join(' ')} --json`, exitCode: r.status ?? -1, json: JSON.parse(r.stdout || '{}') };
    steps.push(s);
    log(`\n$ ${s.command}   # exit ${s.exitCode}`);
    return s;
  };
  const show = (label: string, value: unknown) => log(`  ${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  const edit = (from: string, to: string) => {
    const file = join(root, CONTROLLER);
    const src = readFileSync(file, 'utf8');
    if (!src.includes(from)) throw new Error(`demo-gate: '${from}' not found in ${CONTROLLER} (the template changed; update the demo)`);
    writeFileSync(file, src.replace(from, to));
    log(`\n# edit ${CONTROLLER}\n  - ${from}\n  + ${to}`);
  };
  const expect = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`demo-gate: expected ${what}\n${JSON.stringify(steps.at(-1), null, 2)}`);
  };

  try {
    cpSync(template, root, { recursive: true, filter: (src) => !/[\\/](node_modules|\.vibe)$/.test(src) });
    symlinkSync(join(template, 'node_modules'), join(root, 'node_modules'), 'dir');
    // Toque curto no pulo: aperta no tick 40 (o player já está no chão), solta no 43.
    writeFileSync(join(root, 'jump-tap.json'), JSON.stringify([{ frame: 40, action: 'jump', value: true }, { frame: 43, action: 'jump', value: false }]));
    log(`# projeto: cópia de templates/platformer-2d em ${relative(repo, root)}/`);

    log('\n## 0. Antes de mexer: grava um run de referência (toque curto no pulo)');
    const base = vibe('baseline', 'run', '--headless', '--scene', 'level-1', '--frames', '90', '--inputs', 'jump-tap.json', '--entities', 'player', '--components', 'RigidBody2D');
    expect(base.exitCode === 0 && typeof base.json.runId === 'string', 'the baseline run to pass');
    show('runId', base.json.runId);
    show('hash', base.json.hash);
    show('events', base.json.events);

    log('\n## 1. Agente altera o código (regressão: o corte do pulo variável passa a valer só caindo)');
    edit(GOOD, BAD);

    log('\n## 2. Testa: vibe test falha com tick, inputs e eventos');
    const red = vibe('test-fails', 'test', 'jump');
    const failed = (red.json.error?.detail?.tests ?? []).filter((t: { status: string }) => t.status === 'fail');
    expect(red.exitCode === 1 && red.json.error?.code === 'tests-failed', 'vibe test to fail with tests-failed');
    expect(failed.length === 1 && failed[0].name === 'tapping jump cuts it short (variable jump)', 'exactly the variable-jump test to fail');
    expect(/at tick \d+ \(scene level-1, seed 1\)/.test(failed[0].error) && /last inputs: .*jump=/.test(failed[0].error), 'the failure to carry tick, inputs and events');
    show('error.code', red.json.error.code);
    show('runId', red.json.error.detail.runId);
    show('failed test', failed[0].name);
    show('error', failed[0].error);

    log('\n## 3. Inspeciona: replay do run de referência com o código novo');
    const diverged = vibe('replay-diverges', 'replay', base.json.runId);
    expect(diverged.json.error?.code === 'replay-diverged', 'the replay to diverge');
    const d = diverged.json.error.detail;
    show('message', diverged.json.error.message);
    show('firstDivergentFrame', d.firstDivergentFrame);
    show('comparedAt', d.comparedAt);
    show('diff[0..2]', d.diff.slice(0, 3));

    log('\n## 3b. Inspeciona: sessão viva, tick a tick');
    const start = vibe('session-start', 'session', 'start', '--scene', 'level-1');
    expect(start.exitCode === 0, 'the session to start');
    try {
      vibe('session-step', 'session', 'step', '40');
      vibe('session-input', 'session', 'input', 'jump', 'true', '--frames', '3');
      vibe('session-step', 'session', 'step', '4');
      const ins = vibe('session-inspect', 'session', 'inspect', 'player', '--components', 'RigidBody2D,Player');
      expect(ins.exitCode === 0, 'inspect to work');
      const vy = ins.json.components.RigidBody2D.velocity.y;
      const p = ins.json.components.Player;
      show('tick', ins.json.frame);
      show('RigidBody2D.velocity.y', vy);
      show('expected after the cut', `≈ -${p.jump} × ${p.jumpCut} = ${(-p.jump * p.jumpCut).toFixed(1)} (minus gravity); not cut → the release did nothing`);
      expect(vy < -p.jump * p.jumpCut - 20, 'the bug to be visible in the session (velocity not cut)');
      const ev = vibe('session-events', 'session', 'events', '--filter', 'player.jumped');
      show('player.jumped', ev.json.events);
    } finally {
      vibe('session-stop', 'session', 'stop');
    }

    log('\n## 4. Corrige');
    edit(BAD, GOOD);

    log('\n## 5. Reexecuta: vibe check, vibe test e o replay de referência');
    const check = vibe('check-passes', 'check');
    expect(check.exitCode === 0 && check.json.ok === true && check.json.typecheck === 'ok', 'vibe check to pass with the typecheck');
    show('ok', check.json.ok);
    show('typecheck', check.json.typecheck);
    const green = vibe('test-passes', 'test', 'jump');
    expect(green.exitCode === 0 && green.json.failed === 0 && green.json.passed === 2, 'vibe test to pass');
    show('passed', `${green.json.passed}/${green.json.tests.length}`);
    show('runId', green.json.runId);
    show('artifacts', green.json.artifacts);
    const same = vibe('replay-same', 'replay', base.json.runId);
    expect(same.exitCode === 0 && same.json.same === true, 'the replay to match the baseline again');
    show('same', same.json.same);
    show('hash', `${same.json.hash} (baseline ${base.json.hash})`);

    const result: DemoResult = { steps, baselineRunId: base.json.runId, failingTestRunId: red.json.error.detail.runId, passingTestRunId: green.json.runId };
    log('\n# demo gate ok: falhou com a regressão, passou depois da correção');
    if (opts.evidence) saveEvidence(root, opts.evidence, result, lines);
    return result;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** Evidência pequena para versionar: arquivos dos runs (sem trace/logs), a saída do script e o JSON de cada comando. */
function saveEvidence(root: string, out: string, r: DemoResult, lines: string[]) {
  rmSync(out, { recursive: true, force: true });
  for (const id of [r.baselineRunId, r.failingTestRunId, r.passingTestRunId]) {
    mkdirSync(join(out, id), { recursive: true });
    for (const f of ['run.json', 'assertions.json', 'inputs.json', 'events.ndjson']) {
      try {
        cpSync(join(root, '.vibe/runs', id, f), join(out, id, f));
      } catch {} // `vibe run` não tem assertions.json; `vibe test` não tem inputs/events
    }
  }
  writeFileSync(join(out, 'transcript.json'), JSON.stringify(r.steps, null, 2) + '\n');
  writeFileSync(join(out, 'output.txt'), lines.join('\n') + '\n');
}

if (import.meta.main) {
  const i = process.argv.indexOf('--evidence');
  runDemoGate({ log: (l) => console.log(l), ...(i > 0 && { evidence: process.argv[i + 1]! }) });
}
