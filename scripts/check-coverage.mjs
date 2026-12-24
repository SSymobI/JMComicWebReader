import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CATEGORIES = [
  'statements',
  'lines',
  'functions',
  'branches',
];
const GLOBAL_THRESHOLD = 80;
const CORE_THRESHOLD = 90;
const CORE_FILES = [
  'shared/jm/crypto.ts',
  'app/lib/input/parseJmInput.ts',
  'app/lib/image/scramble.ts',
  'app/lib/history/storage.ts',
  'app/lib/jm/adapter.ts',
  'app/lib/jm/normalize.ts',
];

function normalizePath(value) {
  return String(value).replace(/\\/g, '/');
}

function formatGap(label, category, pct, threshold) {
  return `${label} ${category}: ${pct}% < ${threshold}%`;
}

function readPct(entry, category) {
  const value = entry?.[category]?.pct;
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : null;
}

export function evaluateCoverage(summary) {
  const errors = [];
  const lines = [];
  if (!summary || typeof summary !== 'object' || !summary.total) {
    return {
      ok: false,
      errors: ['coverage-summary.json 缺少 total 汇总'],
      lines: [],
    };
  }

  for (const category of CATEGORIES) {
    const pct = readPct(summary.total, category);
    if (pct === null) {
      errors.push(`全局 ${category}: 缺少覆盖率数据`);
      continue;
    }
    lines.push(`全局 ${category}: ${pct}% (阈值 ${GLOBAL_THRESHOLD}%)`);
    if (pct < GLOBAL_THRESHOLD) {
      errors.push(formatGap('全局', category, pct, GLOBAL_THRESHOLD));
    }
  }

  const entries = Object.entries(summary).filter(([key]) => key !== 'total');
  for (const coreFile of CORE_FILES) {
    const match = entries.find(([key]) => {
      const normalized = normalizePath(key);
      return normalized === coreFile || normalized.endsWith(`/${coreFile}`);
    });
    if (!match) {
      errors.push(`核心文件缺失: ${coreFile}`);
      continue;
    }
    const [, entry] = match;
    for (const category of CATEGORIES) {
      const pct = readPct(entry, category);
      if (pct === null) {
        errors.push(`核心文件 ${coreFile} ${category}: 缺少覆盖率数据`);
        continue;
      }
      if (pct < CORE_THRESHOLD) {
        errors.push(formatGap(coreFile, category, pct, CORE_THRESHOLD));
      }
    }
    const summaryText = CATEGORIES
      .map(category => `${category} ${readPct(entry, category) ?? 'N/A'}%`)
      .join(', ');
    lines.push(`${coreFile}: ${summaryText} (阈值 ${CORE_THRESHOLD}%)`);
  }

  return { ok: errors.length === 0, errors, lines };
}

export async function checkCoverageFile(filePath) {
  let raw;
  try {
    raw = await readFile(filePath, 'utf8');
  }
  catch {
    return {
      ok: false,
      errors: [`无法读取覆盖率汇总: ${filePath}`],
      lines: [],
    };
  }
  let summary;
  try {
    summary = JSON.parse(raw);
  }
  catch {
    return {
      ok: false,
      errors: [`覆盖率汇总不是合法 JSON: ${filePath}`],
      lines: [],
    };
  }
  return evaluateCoverage(summary);
}

async function main() {
  const summaryPath = path.resolve(process.cwd(), 'coverage', 'coverage-summary.json');
  const result = await checkCoverageFile(summaryPath);
  if (!result.ok) {
    for (const error of result.errors) {
      console.error(error);
    }
    process.exitCode = 1;
    return;
  }
  for (const line of result.lines) {
    console.log(line);
  }
  console.log('覆盖率门禁通过');
}

const isEntry = process.argv[1]
  && pathToFileURL(path.resolve(process.argv[1])).href === pathToFileURL(fileURLToPath(import.meta.url)).href;

if (isEntry) {
  await main();
}
