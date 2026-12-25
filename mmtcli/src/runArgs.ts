import {findNearestEnvFileSync, findProjectRootSync, isProjectRootImport, resolveProjectRootImport} from 'mmt-core/util/fileHelper';
import type {ReportFormat} from 'mmt-core/data/CommonData';
import fs from 'fs';
import os from 'os';
import * as mmtcore from 'mmt-core';
import type {BinaryFileLoader, FileLoader, RunFileOptions, RunReporterMessage} from 'mmt-core/runner/runConfig';
import type {NetworkConfig} from 'mmt-core/data/NetworkData';
import {resolveHostRunEnv} from 'mmt-core/runner/hostRunSetup';
import {resolveHostSuiteParallel} from 'mmt-core/suite/suiteParallel';
import path from 'path';

import {resolveUserPath, resolveUserPathPreferExisting} from './pathNormalize.cjs';
import {isBundledSamplePath, readBundledSample} from 'mmt-core/samples/bundledSamples';

export type {ReportFormat};
const OMIT_SENTINEL =
    ((mmtcore as any).omitKeyword || {}).OMIT_SENTINEL || '__MMT_OMIT__';

const LOG_LEVEL_PRIORITY: Record<string, number> = {
  error: 0,
  warn: 1,
  info: 2,
  log: 2,
  debug: 3,
  trace: 4,
};

/* ── ANSI helpers (no external deps, works in binaries too) ── */
const useColor = process.stdout.isTTY !== false;
const ANSI_RESET  = useColor ? '\x1b[0m' : '';
const ANSI_RED    = useColor ? '\x1b[31m' : '';
const ANSI_GREEN  = useColor ? '\x1b[32m' : '';
const ANSI_YELLOW = useColor ? '\x1b[33m' : '';
const ANSI_DIM    = useColor ? '\x1b[2m' : '';
const ANSI_BOLD   = useColor ? '\x1b[1m' : '';

function colorizeLogLine(level: string, msg: string): string {
  // Check / Assert results (✓ / ✗ markers emitted by check_)
  if (msg.startsWith('\u2713')) {
    return `${ANSI_GREEN}${msg}${ANSI_RESET}`;
  }
  if (msg.startsWith('\u00D7')) {
    return `${ANSI_RED}${ANSI_BOLD}${msg}${ANSI_RESET}`;
  }
  // Level-based coloring
  switch (level) {
    case 'error': return `${ANSI_RED}[${level}] ${msg}${ANSI_RESET}`;
    case 'warn':  return `${ANSI_YELLOW}[${level}] ${msg}${ANSI_RESET}`;
    case 'trace': return `${ANSI_DIM}[${level}] ${msg}${ANSI_RESET}`;
    case 'debug': return `${ANSI_DIM}[${level}] ${msg}${ANSI_RESET}`;
    default:      return `[${level}] ${msg}`;
  }
}

type AnyOpts = Record<string, any>;

function coerceCliValue(v: string): any {
  const t = (v ?? '').trim();
  if (t === 'omit') {
    return OMIT_SENTINEL;
  }
  if (t === 'null') {
    return null;
  }
  if (/^(true|false)$/i.test(t)) {
    return /^true$/i.test(t);
  }
  if (/^[-+]?\d+$/.test(t)) {
    return Number(t);
  }
  if (/^[-+]?\d*\.\d+$/.test(t)) {
    return Number(t);
  }
  if ((t.startsWith('"') && t.endsWith('"')) ||
      (t.startsWith('\'') && t.endsWith('\''))) {
    return t.slice(1, -1);
  }
  return t;
}

function parsePairs(list: string[]|undefined): Record<string, any> {
  const out: Record<string, any> = {};
  const arr = Array.isArray(list) ? list : [];
  for (let i = 0; i < arr.length; i++) {
    const token = arr[i] ?? '';
    const eq = token.indexOf('=');
    if (eq > 0) {
      const k = token.slice(0, eq).trim();
      const v = token.slice(eq + 1);
      if (k) {
        out[k] = coerceCliValue(v);
      }
    } else if (i + 1 < arr.length) {
      const k = token.trim();
      const v = arr[++i];
      if (k) {
        out[k] = coerceCliValue(v);
      }
    }
  }
  return out;
}

function findProjectRootForCli(startPath: string): string | undefined {
  return findProjectRootSync(startPath, fs.existsSync, path.dirname, path.join) ?? undefined;
}

function findNearestEnvFileForCli(startPath: string): string | undefined {
  return findNearestEnvFileSync(
      startPath, fs.existsSync, path.dirname, path.join,
      (candidate) => fs.statSync(candidate).isDirectory());
}

async function readCliText(filePath: string): Promise<string> {
  const sample = readBundledSample(filePath);
  if (sample !== undefined) {
    return sample;
  }
  return fs.readFileSync(filePath, 'utf8');
}

export interface ParsedCliRunArgs {
  runFileOptions: RunFileOptions;
  networkConfig?: NetworkConfig;
  quiet: boolean;
  outFile?: string;
  printJs: boolean;
  reportFormat?: ReportFormat;
  reportFile?: string;
  getReportResults?: () => import('mmt-core/report/reportCollector').CollectedResults;
}

export async function buildCliRunArgs(file: string, opts: AnyOpts): Promise<ParsedCliRunArgs> {
  const sampleText = readBundledSample(file);
  const full = sampleText !== undefined ? String(file).trim() : resolveUserPath(file, process.cwd(), path);
  const dir = sampleText !== undefined ? process.cwd() : path.dirname(full);
  const rawText = sampleText ?? fs.readFileSync(full, 'utf8');

  const manualInputs = parsePairs(opts.input);
  const manualEnvvars = parsePairs(opts.env);

  const exampleOptRaw = typeof (opts as any).example === 'string' ?
      String((opts as any).example) :
      undefined;
  let exampleIndexOpt: number|undefined = undefined;
  let exampleNameOpt: string|undefined = undefined;
  if (exampleOptRaw && exampleOptRaw.trim()) {
    const trimmed = exampleOptRaw.trim();
    const numeric = trimmed.match(/^#?(\d+)$/);
    if (numeric) {
      const parsed = Number(numeric[1]);
      exampleIndexOpt = parsed > 0 ? parsed - 1 : 0;
    } else {
      exampleNameOpt = trimmed;
    }
  }

  const envFileOpt = (opts.environmentFile || opts.envFile) as string | undefined;
  const autoEnvFile = envFileOpt ? undefined : findNearestEnvFileForCli(dir);
  let resolvedEnvFile: string | undefined;
  if (envFileOpt || autoEnvFile) {
    const requested = envFileOpt ? String(envFileOpt) : String(autoEnvFile);
    resolvedEnvFile = resolveUserPathPreferExisting(requested, [process.cwd(), dir], path);
  }
  const projectRoot = findProjectRootForCli(full);
  const hostEnv = await resolveHostRunEnv({
    rawText,
    filePath: full,
    projectRoot,
    envFilePath: resolvedEnvFile,
    envFileRequired: Boolean(envFileOpt),
    preset: opts.preset as string | string[] | undefined,
    manualEnvvars,
    fileLoader: readCliText,
    readBinary: async (resolvedPath: string) => fs.promises.readFile(resolvedPath),
    processEnv: process.env,
    logger: (level, message) => {
      if (level === 'warn' || level === 'error') {
        console.warn(message);
      }
    },
    cliOverridesSuiteEnv: true,
  });
  const envvar = hostEnv.envvar;
  const envvarFilePath = hostEnv.envvarFilePath;
  const networkConfig = hostEnv.networkConfig;
  const resolveCliFilePath = (requested: string): string => {
    if (isBundledSamplePath(requested)) {
      return requested.trim();
    }
    if (isProjectRootImport(requested) && projectRoot) {
      return resolveProjectRootImport(requested, projectRoot);
    }
    return resolveUserPath(requested, dir, path);
  };
  const runFileOptions: RunFileOptions&{
    fileLoader: FileLoader;
    binaryFileLoader?: BinaryFileLoader;
    jsRunner: (
        code: string, title: string,
        logger: (level: any, msg: string) => void) => Promise<void>;
    logger: (level: any, msg: string) => void;
    reporter: (message: RunReporterMessage) => void;
  }
  = {
    file: rawText,
    fileType: 'raw',
    filePath: full,
    exampleIndex: exampleIndexOpt,
    exampleName: exampleNameOpt,
    manualInputs,
    envvar,
    envvarFilePath,
    processEnv: process.env,
    manualEnvvars,
    fileLoader: async (p: string) => {
      const sample = readBundledSample(p);
      if (sample !== undefined) {
        return sample;
      }
      const rel = resolveCliFilePath(p);
      const resolvedSample = readBundledSample(rel);
      if (resolvedSample !== undefined) {
        return resolvedSample;
      }
      if (!fs.existsSync(rel)) {
        return '';
      }
      return fs.readFileSync(rel, 'utf8');
    },
    fileStamp: async (p: string) => {
      const sample = readBundledSample(p) ?? readBundledSample(resolveCliFilePath(p));
      if (sample !== undefined) {
        return `sample:${sample.length}`;
      }
      const rel = resolveCliFilePath(p);
      try {
        const st = fs.statSync(rel);
        return `${st.size}:${st.mtimeMs}`;
      } catch {
        return 'missing';
      }
    },
    binaryFileLoader: async (p: string) => {
      const sample = readBundledSample(p) ?? readBundledSample(resolveCliFilePath(p));
      if (sample !== undefined) {
        return Buffer.from(sample, 'utf8');
      }
      const rel = resolveCliFilePath(p);
      return fs.promises.readFile(rel);
    },
    jsRunner: async () => {},
    logger: (level: any, msg: string) => {
      const maxLevel = LOG_LEVEL_PRIORITY[opts.logLevel ?? 'info'] ?? 2;
      const msgLevel = LOG_LEVEL_PRIORITY[level] ?? 2;
      if (msgLevel <= maxLevel) {
        console.log(colorizeLogLine(level, msg));
      }
    },
    reporter: (_message: RunReporterMessage) => {},
    projectRoot,
    checkLogMode: opts.quiet ? 'none' : 'default',
    suiteParallel: resolveHostSuiteParallel(() => os.cpus().length),
  };

  const onlyTags = Array.isArray(opts.tag) ? opts.tag as string[] : [];
  const skipTags = Array.isArray(opts.skipTag) ? opts.skipTag as string[] : [];
  if (onlyTags.length || skipTags.length) {
    const {tagFilterFromLists} = (mmtcore as any).suiteTagFilter || {};
    if (typeof tagFilterFromLists === 'function') {
      (runFileOptions as any).tagFilter = tagFilterFromLists(onlyTags, skipTags);
    }
  }

  // Wire collecting reporter when --report is requested
  const reportFormat = opts.report as ReportFormat | undefined;
  let getReportResults: (() => any) | undefined;
  if (reportFormat) {
    const {createReportCollector} = (mmtcore as any).reportCollector || {};
    if (typeof createReportCollector === 'function') {
      const collector = createReportCollector();
      runFileOptions.reporter = collector.reporter;
      getReportResults = collector.getResults;
    }
  }

  const defaultReportFiles: Record<ReportFormat, string> = {
    junit: 'test-results.xml',
    mmt: 'test-results.mmt',
    html: 'test-results.html',
    md: 'test-results.md',
    'md-detailed': 'test-results-detailed.md',
  };

  return {
    runFileOptions,
    networkConfig,
    quiet: !!opts.quiet,
    outFile: opts.out ? String(opts.out) : undefined,
    printJs: !!opts.printJs,
    reportFormat,
    reportFile: reportFormat
      ? (opts.reportFile ? String(opts.reportFile) : defaultReportFiles[reportFormat])
      : undefined,
    getReportResults,
  };
}

export {parsePairs, coerceCliValue};
