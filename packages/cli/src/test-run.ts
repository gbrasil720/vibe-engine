/**
 * `vibe test [filtro]`: roda `tests/**\/*.test.ts` do projeto pelo `node:test`
 * (um processo por arquivo, headless) e devolve cada teste com status e erro.
 */
import { globSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { run as runTests } from 'node:test';
import { CliError, defineCommand } from './registry.ts';
import { PROJECT_ERRORS, loadProject } from './project.ts';
import { writeRun } from './artifacts.ts';
import { LIMIT_ERRORS, limitFlags, resolveLimits, startBudget } from './limits.ts';

export interface TestResult {
  file: string;
  name: string;
  status: 'pass' | 'fail' | 'skip';
  ms: number;
  error?: string;
}

export interface TestOutput {
  runId: string;
  files: string[];
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  tests: TestResult[];
  artifacts: string;
}

export const testCmd = defineCommand<TestOutput>({
  name: 'test',
  capability: 'test',
  summary: 'Run the project tests headless (tests/**/*.test.ts) and report each one',
  positionals: [{ name: 'filter', doc: 'only test files whose path contains this text (e.g. `player`)' }],
  flags: {
    name: { type: 'string', doc: 'only tests whose name matches this regular expression' },
    ...limitFlags('test'),
  },
  output: {
    runId: 'id of this run',
    files: 'test files that ran, relative to the project',
    passed: 'tests that passed',
    failed: 'tests that failed (non-zero exit with tests-failed)',
    skipped: 'tests skipped or todo',
    durationMs: 'wall time of the run',
    tests: 'every test: file, name, status, ms and the error message on failure',
    artifacts: 'run folder with run.json and assertions.json (.vibe/runs/<runId>)',
  },
  errors: {
    ...PROJECT_ERRORS,
    'no-tests': 'no test file matched (tests/**/*.test.ts and the filter)',
    'tests-failed': 'at least one test failed; detail has the full report',
    ...LIMIT_ERRORS,
  },

  async run({ flags, positionals, io }) {
    const project = await loadProject(io.cwd);
    const filter = positionals[0];
    const files = globSync('tests/**/*.test.ts', { cwd: project.root }).sort().filter((f) => !filter || f.includes(filter));
    if (!files.length) throw new CliError('no-tests', filter ? `no test file matches '${filter}'` : 'the project has no tests', { expected: 'tests/**/*.test.ts', hint: 'write tests/<name>.test.ts with gameTest from @vibe-engine/cli/test' });

    const t0 = performance.now();
    // Estourou o tempo: os processos de teste são mortos (signal) e os arquivos que faltam não começam.
    const limits = resolveLimits('test', flags, project.config, io.agent);
    const budget = startBudget(limits, project.root, 'test');
    const stop = new AbortController();
    const timer = limits.timeout ? setTimeout(() => stop.abort(), limits.timeout * 1000) : undefined;
    // Um run por arquivo: o `file` dos eventos é onde `test()` foi chamado (dentro de gameTest, não o arquivo de teste).
    const pattern = flags.name ? { testNamePatterns: [String(flags.name)] } : {};
    const runFile = async (file: string) => {
      const results: TestResult[] = [];
      for await (const ev of runTests({ files: [resolve(project.root, file)], cwd: project.root, signal: stop.signal, ...pattern })) {
        if (ev.type !== 'test:pass' && ev.type !== 'test:fail') continue;
        const d = ev.data;
        if (d.details.type === 'suite') continue;
        const status = ev.type === 'test:fail' ? 'fail' : d.skip !== undefined || d.todo !== undefined ? 'skip' : 'pass';
        const r: TestResult = { file, name: d.name, status, ms: Math.round(d.details.duration_ms * 10) / 10 };
        if (ev.type === 'test:fail') r.error = errorText(ev.data.details.error);
        results.push(r);
      }
      return results;
    };
    // No máximo availableParallelism() arquivos ao mesmo tempo; a ordem do relatório segue a dos arquivos.
    const perFile: TestResult[][] = [];
    let next = 0;
    const worker = async () => {
      while (next < files.length && !stop.signal.aborted) {
        const i = next++;
        perFile[i] = await runFile(files[i]!);
      }
    };
    let limit: CliError | null = null;
    try {
      await Promise.all(Array.from({ length: Math.min(availableParallelism(), files.length) }, worker));
      if (stop.signal.aborted) budget.check();
    } catch (err) {
      if (!(err instanceof CliError) || err.code !== 'limit-exceeded') throw err;
      limit = err;
    } finally {
      clearTimeout(timer);
      budget.stop();
    }
    const tests = perFile.flat();
    const runId = `r_${randomUUID().slice(0, 8)}`;
    const failed = tests.some((t) => t.status === 'fail');
    const out: TestOutput = {
      runId,
      files,
      passed: tests.filter((t) => t.status === 'pass').length,
      failed: tests.filter((t) => t.status === 'fail').length,
      skipped: tests.filter((t) => t.status === 'skip').length,
      durationMs: Math.round(performance.now() - t0),
      tests,
      artifacts: writeRun(project.root, { runId, kind: 'test', project: project.config.name ?? '', status: limit ? 'error' : failed ? 'failed' : 'passed', ...(limit && { error: { message: limit.message } }) }, { assertions: tests }),
    };
    if (limit) throw new CliError(limit.code, `${limit.message} (run ${runId}; tests not finished count as failed)`, { ...limit.fields, detail: { ...(limit.fields.detail as object), ...out } });
    if (out.failed) {
      const list = tests.filter((t) => t.status === 'fail').map((t) => `✖ ${t.file} › ${t.name}\n    ${t.error?.replaceAll('\n', '\n    ')}`).join('\n');
      throw new CliError('tests-failed', `${out.failed} of ${tests.length} failed (run ${out.runId})\n${list}`, { detail: out, hint: 'fix the code or the test, then run vibe test again' });
    }
    return out;
  },

  human(out) {
    const lines = out.tests.map((t) => `${t.status === 'pass' ? '✔' : '-'} ${t.file} › ${t.name} (${t.ms} ms)`);
    return [...lines, '', `${out.passed}/${out.tests.length} passing${out.skipped ? `, ${out.skipped} skipped` : ''} · ${out.durationMs} ms · run ${out.runId}`].join('\n');
  },
});

/** Erro de um teste: o `node:test` embrulha a falha do código em `cause`. */
function errorText(err: unknown): string {
  const e = err as { message?: string; cause?: unknown; failureType?: string };
  const inner = e?.failureType === 'testCodeFailure' && e.cause ? (e.cause as { message?: string }) : e;
  return inner?.message ?? String(err);
}
