import {APIData} from '../data/APIData';
import {CheckLogMode, LogLevel, Type} from '../data/CommonData';
import type {BinaryFileLoader, FileLoader} from '../jser/JSerFileLoader';
import {isProjectRootImport, resolveProjectRootImport} from '../util/fileHelper';
import {isBundledSamplePath} from '../samples/bundledSamples';
import * as JSer from '../jser/JSer';
import {RunJSCodeContext} from './jsRunner';
import type {RunKind} from './runLog';
import type {CollectedResults, LoadReportData} from '../report/reportCollector';
import {RunResult, TestStepReporterEvent} from './runConfig';
import type {SuiteEnvironment} from '../data/SuiteData';
import {isValidationError} from '../parse/validationError';
import {isAssertionFailedError, isTestAbortError} from './testHelper';

export interface SuiteExportSpec {
  /** Export file paths from the suite file's `export` field. */
  paths: string[];
  /** Collected results from the suite run for generating reports. */
  collectedResults: CollectedResults;
  /** Unresolved suite `params` (root-only); resolve with env at write time. */
  exportParams?: Record<string, string | number | boolean>;
}

export interface LoadTestPreparedConfig {
  title?: string;
  test: string;
  threads?: number;
  repeat?: string | number;
  rampup?: string;
  environment?: SuiteEnvironment;
  export?: string[];
}

export interface RunFileResult {
  js: string;
  result: RunResult;
  identifier: string;
  displayName: string;
  docType: Type|null;
  inputsUsed: Record<string, any>;
  envVarsUsed: Record<string, any>;
  exampleName?: string;
  exampleIndex?: number;
  /** Export specifications for suite runs (only set when `bundle.export` is defined). */
  suiteExports?: SuiteExportSpec;
  /** Root suite `params` (unresolved); available even without `export:` paths. */
  suiteExportParams?: Record<string, string | number | boolean>;
  /** Aggregated load-test metrics for UI/report consumers. */
  loadResult?: LoadReportData;
}

export interface PreparedRun {
  rawText: string;
  filePath: string;
  baseName: string;
  docType: Type|null;
  envVarsUsed: Record<string, any>;
  inputsUsed: Record<string, any>;
  apiDoc?: APIData;
  title?: string;
  exampleName?: string;
  exampleIndex?: number;
  exampleOutputs?: Record<string, any>;
  /** expect/require from the selected example (API runs). */
  exampleTest?: import('../data/APIData').ApiTestBlock;
  loadtestConfig?: LoadTestPreparedConfig;
}

/**
 * Attempt to parse a generated JS string to detect syntax errors early.
 * Returns an error message if the code is invalid, or `undefined` if it is OK.
 *
 * We wrap the code with the same parameter names that `runJSCode` uses so
 * that the identifier references don't trigger false positives.  Only the
 * *parse* phase of `new Function()` runs — nothing is executed.
 */
export function validateJsSyntax(js: string): string | undefined {
  try {
    // Wrap in an async function so `await` is valid (the generated code runs
    // inside an async context in `runJSCode`).
    // eslint-disable-next-line no-new-func
    new Function(
      'mmtHelper', 'console', 'send_', 'extractOutputs_', 'Random',
      '__reporter', '__runId', '__id', 'mmtRandom_', 'mmtCurrent_',
      'mmtAccess_',
      `return (async () => {\n${js}\n})();`,
    );
    return undefined;
  } catch (e: any) {
    if (e instanceof SyntaxError) {
      return `Syntax Error: ${e.message}.`;
    }
    // Non-syntax error during construction is unexpected; still report it.
    return `Unexpected error validating generated code: ${e?.message || String(e)}`;
  }
}

export async function runGeneratedJs(
    runId: string, js: string, name: string,
    logger: (level: LogLevel, msg: string) => void,
    jsRunner: (context: RunJSCodeContext) => Promise<any>,
    stepReporter?: (event: TestStepReporterEvent) => void,
  id?: string,
  fileLoader?: FileLoader,
  reporter?: (event: Record<string, any>) => void,
  abortSignal?: AbortSignal,
  traceSend?: boolean,
  basePath?: string,
  skipSyntaxValidation?: boolean,
  workerEligible?: boolean,
  checkLogMode?: CheckLogMode,
  runKind: RunKind = 'Test',
  binaryFileLoader?: BinaryFileLoader,
  envValues?: Record<string, any>,
  pauseGate?: import('./runPause').RunPauseGate): Promise<RunResult> {
  const start = Date.now();
  const errors: string[] = [];
  const logs: string[] = [];
  const recordReportedFailure = (event: Record<string, any>) => {
    if (!event || typeof event !== 'object') {
      return;
    }
    const hasFailedStatus = event.status === 'failed' || event.result === 'failed';
    const hasFailedExpect = Array.isArray((event as any).expects) &&
      (event as any).expects.some((item: any) => item && item.status === 'failed');
    if (!hasFailedStatus && !hasFailedExpect) {
      return;
    }
    const title = typeof event.title === 'string' ? event.title.trim() : '';
    const kind = String(event.stepType || event.scope || 'step');
    const message = title ? `${title} failed` : `${kind} failed`;
    if (!errors.includes(message)) {
      errors.push(message);
    }
  };
  const forward = (level: LogLevel, msg: string) => {
    if (level === 'error') {
      errors.push(msg);
    }
    logs.push(String(msg));
    logger(level, msg);
  };
  try {
    if (!js || !js.trim()) {
      errors.push('Empty JS input');
      return {success: false, durationMs: Date.now() - start, errors, logs};
    }
    // Syntax-check the generated JS before execution so malformed .mmt
    // files surface a clear error instead of silently failing.
    if (!skipSyntaxValidation) {
      const syntaxError = validateJsSyntax(js);
      if (syntaxError) {
        errors.push(syntaxError);
        forward('error', syntaxError);
        return {success: false, durationMs: Date.now() - start, errors, logs, syntaxError: true};
      }
    }
    const effectiveReporter = reporter ?? stepReporter;
    const wrappedReporter = typeof effectiveReporter === 'function'
      ? (event: Record<string, any>) => {
          recordReportedFailure(event);
          return (effectiveReporter as any)(event);
        }
      : undefined;
    const returnValue = await jsRunner({
      runId,
      js,
      title: name,
      logger: forward,
      fileLoader,
      binaryFileLoader,
      reporter: wrappedReporter,
      id,
      abortSignal,
      pauseGate,
      traceSend,
      basePath,
      workerEligible,
      checkLogMode,
      runKind,
      envValues,
    });

    const outputs = returnValue && typeof returnValue === 'object' ? returnValue : undefined;
    const cancelled = abortSignal?.aborted === true;
    return {
      success: !cancelled && errors.length === 0,
      durationMs: Date.now() - start,
      errors,
      logs,
      outputs,
      cancelled: cancelled ? true : undefined,
    };
  } catch (e: any) {
    const isCancelled = isTestAbortError(e);
    const isAssertion = isAssertionFailedError(e);
    const message = isCancelled || isAssertion ? undefined : (e?.message || String(e));
    // Assert throws to abort remaining steps; treat as a normal failure,
    // not an unexpected runtime error (no popup / "has error" path).
    if (message) {
      const kindLabel = runKind === 'API' ? 'API' :
          runKind === 'Suite' ? 'suite' :
          runKind === 'Load Test' ? 'load test' :
          'test';
      forward('error', `Error running ${kindLabel}: ${message}`);
    }
    const isValidation = isValidationError(e);
    return {
      success: false,
      durationMs: Date.now() - start,
      errors,
      logs,
      outputs: e?.mmtApiOutputs,
      threw: !isCancelled && !isAssertion,
      cancelled: isCancelled,
      validationError: isValidation ? true : undefined,
      executionError: message,
    };
  }
}

export function resolveRelativeTo(
    targetPath: string, baseFilePath: string, projectRoot?: string): string {
  if (!targetPath) {
    return targetPath;
  }
  if (isBundledSamplePath(targetPath)) {
    return targetPath.trim();
  }
  // +/ is project-root, not a relative segment. Do not join it onto baseFilePath.
  if (isProjectRootImport(targetPath)) {
    if (projectRoot) {
      return resolveProjectRootImport(targetPath, projectRoot);
    }
    return targetPath;
  }
  if (targetPath.startsWith('/') || /^[A-Za-z]:[\\/]/.test(targetPath)) {
    return targetPath;
  }
  const base = baseFilePath || '';
  const parts = base.split(/[/\\]/);
  parts.pop();
  const baseDir = parts.join('/');
  const combined = (baseDir ? baseDir + '/' : '') + targetPath;
  const outParts: string[] = [];
  for (const p of combined.split('/')) {
    if (!p || p === '.') {
      continue;
    }
    if (p === '..') {
      outParts.pop();
      continue;
    }
    outParts.push(p);
  }
  return (baseDir.startsWith('/') ? '/' : '') + outParts.join('/');
}

export function basename(filePath: string): string {
  if (!filePath) {
    return '';
  }
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}

export function sanitizeIdentifier(value: string): string {
  if (!value) {
    return '_mmt';
  }
  const replaced = value.replace(/[^a-zA-Z0-9_]/g, '_');
  return /^[A-Za-z_$]/.test(replaced) ? replaced : `_${replaced}`;
}

export function detectDocType(filePath: string, rawText: string): Type|null {
  try {
    return JSer.fileType(filePath, rawText);
  } catch {
    return null;
  }
}

export function isPlainObject(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}