import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluateCoverage } from '../../../scripts/check-coverage.mjs';

const CORE_FILES = [
  'shared/jm/crypto.ts',
  'app/lib/input/parseJmInput.ts',
  'app/lib/image/scramble.ts',
  'app/lib/history/storage.ts',
  'app/lib/jm/adapter.ts',
  'app/lib/jm/normalize.ts',
];

const tempDirs: string[] = [];
const scriptPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../scripts/check-coverage.mjs',
);

function metric(pct: number) {
  return {
    total: 100,
    covered: pct,
    skipped: 0,
    pct,
  };
}

function summaryWith(globalPct: number, corePct: number, overrides: Record<string, number> = {}) {
  const summary: Record<string, unknown> = {
    total: {
      statements: metric(globalPct),
      lines: metric(globalPct),
      functions: metric(globalPct),
      branches: metric(globalPct),
    },
  };
  for (const file of CORE_FILES) {
    const pct = overrides[file] ?? corePct;
    summary[`D:/repo/${file}`] = {
      statements: metric(pct),
      lines: metric(pct),
      functions: metric(pct),
      branches: metric(pct),
    };
  }
  return summary;
}

function runScript(summary: unknown) {
  const dir = mkdtempSync(path.join(tmpdir(), 'jm-coverage-'));
  tempDirs.push(dir);
  mkdirSync(path.join(dir, 'coverage'), { recursive: true });
  writeFileSync(
    path.join(dir, 'coverage', 'coverage-summary.json'),
    typeof summary === 'string'
      ? summary
      : JSON.stringify(summary),
  );
  return spawnSync(process.execPath, [scriptPath], {
    cwd: dir,
    encoding: 'utf8',
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('check-coverage script', () => {
  it('passes when global and core thresholds are met', () => {
    const result = runScript(summaryWith(80, 90));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('覆盖率门禁通过');
  });

  it('fails when global coverage is below 80', () => {
    const result = runScript(summaryWith(79.9, 95));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('全局 statements: 79.9% < 80%');
  });

  it('fails when any core file branch coverage is below 90', () => {
    const result = runScript(summaryWith(95, 95, { 'app/lib/jm/adapter.ts': 89.5 }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('app/lib/jm/adapter.ts branches: 89.5% < 90%');
  });

  it('fails when a core file is missing or summary is invalid', () => {
    const summary = summaryWith(95, 95);
    delete summary['D:/repo/app/lib/jm/normalize.ts'];
    const missing = runScript(summary);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('核心文件缺失: app/lib/jm/normalize.ts');

    const invalid = runScript('{not-json');
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toContain('覆盖率汇总不是合法 JSON');
  });

  it('evaluates relative paths and reports missing categories', () => {
    const summary = summaryWith(95, 95);
    delete summary['D:/repo/app/lib/jm/adapter.ts'];
    summary['app/lib/jm/adapter.ts'] = {
      statements: metric(95),
      lines: metric(95),
      functions: metric(95),
    };
    const result = evaluateCoverage(summary);
    expect(result.ok).toBe(false);
    expect(result.errors).toContain('核心文件 app/lib/jm/adapter.ts branches: 缺少覆盖率数据');
    expect(evaluateCoverage(null).ok).toBe(false);
  });
});
