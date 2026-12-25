import {LogLevel} from '../data/CommonData';
import * as JSer from '../jser/JSer';
import {isPlainObject, PreparedRun, RunFileResult, runGeneratedJs, sanitizeIdentifier} from './runCommon';
import {GenerateJsOptions, mergeInputs, RunFileOptions, RunResult, TestOutputsReporterEvent, TestRunSummaryEvent, TestStepReporterEvent} from './runConfig';
import * as testParsePack from '../parse/testParsePack';
import {brunoToTest, brunoToTestStrict, isBrunoFilePath} from '../parse/brunoParsePack';
import {httpToTest, httpToTestStrict, isHttpFilePath} from '../parse/httpParsePack';
import parseYaml from '../parse/markupConvertor';
import {isValidationError} from '../parse/validationError';
import {restoreOmitKeyword} from '../tokens/omitKeyword';
import {resolveInputsMap} from '../tokens/variableReplacer';
import {TestData} from '../data/TestData';

/**
 * True when the buffer is MMT `type: test` YAML rather than native .bru/.http
 * source. The visual test panel sends YAML as rawFile even when the open file
 * is still named .bru / .http.
 */
export function isSerializedMmtTest(rawText: string): boolean {
  const doc = parseYaml(rawText);
  return isPlainObject(doc) && doc.type === 'test';
}

function parseTestForRun(rawText: string, filePath: string, strict: boolean): TestData {
  if (isSerializedMmtTest(rawText)) {
    return strict ? testParsePack.yamlToTestStrict(rawText) : testParsePack.yamlToTest(rawText);
  }
  if (isHttpFilePath(filePath)) {
    return strict ? httpToTestStrict(rawText, filePath) : httpToTest(rawText, filePath);
  }
  if (isBrunoFilePath(filePath)) {
    return strict ? brunoToTestStrict(rawText, filePath) : brunoToTest(rawText, filePath);
  }
  return strict ? testParsePack.yamlToTestStrict(rawText) : testParsePack.yamlToTest(rawText);
}

const createRunId = (): string => {
  return `${Date.now().toString(36)}-${
      Math.random().toString(36).slice(2, 10)}`;
};

export const __testOnlyCreateRunId = createRunId;

export function prepareTestRun(
    rawText: string, manualInputs: Record<string, any>, filePath = ''): Partial<PreparedRun> {
  const testDoc = parseTestForRun(rawText, filePath, false);
  const defaultInputs = isPlainObject(testDoc?.inputs) ?
      testDoc.inputs as Record<string, any>:
      {};
  const inputsUsed = mergeInputs({
    defaultInputs,
    manualInputs,
  });
  return {
    title: testDoc.title,
    inputsUsed,
  };
}

export async function generateTestJs(opts: GenerateJsOptions): Promise<string> {
  const {rawText, name, inputs, envVars, fileLoader, filePath, projectRoot, isExternal} = opts;
  const generationLoader = async (p: string) => {
    try {
      const t = await fileLoader(p);
      return typeof t === 'string' ? t : '';
    } catch {
      return '';
    }
  };
  // Use strict parsing for the root test file to surface YAML/validation errors.
  const sourceFilePath = filePath || '';
  const test = parseTestForRun(rawText, sourceFilePath, true);
  let js = await JSer.rootTestToJsfunc({
    test, name, inputs, envVars, filePath, projectRoot, isExternal,
    fileLoader: generationLoader,
  });
  const anyJSer: any = JSer as any;
  if (anyJSer.variableReplacer &&
      typeof anyJSer.variableReplacer === 'function') {
    js = anyJSer.variableReplacer(js);
  }
  return js;
}

export async function executeTest(
    prepared: PreparedRun, options: RunFileOptions,
    preLogs: {level: LogLevel; message: string}[]): Promise<RunFileResult> {
  const {
    docType,
    baseName,
    rawText,
    title,
    envVarsUsed: envVars,
    inputsUsed,
  } = prepared;
  const displayName = title || baseName;
  const identifier = sanitizeIdentifier(displayName);
  // Always generate a fresh runId per execution unless the caller explicitly
  // provides one (used by suite bundle routing). This ensures step numbering
  // restarts at 1 for each run.
  const runId = typeof (options as any)?.runId === 'string' && (options as any).runId ?
      (options as any).runId :
      createRunId();
  const forwardReporter = options.reporter;
  const stepReporter = forwardReporter ? (event: TestStepReporterEvent) => {
    const payload: TestStepReporterEvent = {
      ...event,
      runId: event.runId || runId,
      id: (event as any).id || (options as any).id,
        };
    forwardReporter(payload);
  } : undefined;

  const setenvReporter = forwardReporter ? (event: Record<string, any>) => {
    if (event && event.scope === 'setenv') {
      forwardReporter({
        ...event,
        runId: event.runId || runId,
        id: (event as any).id || (options as any).id,
        testTitle: title,
      } as any);
      return;
    }
    forwardReporter(event as any);
  } : undefined;
  // Process store supplies e: at runtime; keep raw tokens in generated JS.
  const processEnv = options.envStore?.values ?? envVars;
  const resolvedInputs = resolveInputsMap(inputsUsed, processEnv);
  let js: string;
  try {
    js = await generateTestJs({
      rawText,
      name: identifier,
      inputs: inputsUsed,
      envVars: {},
      fileLoader: options.fileLoader,
      filePath: prepared.filePath,
      projectRoot: options.projectRoot,
      // Use external report settings when running as part of a suite
      isExternal: (options as any).__mmtIsSuiteBundleChildRun === true,
    });
  } catch (e: unknown) {
    if (!isValidationError(e)) {
      throw e;
    }
    const message = e instanceof Error ? e.message : String(e);
    options.logger('error', message);
    const result: RunResult = {
      success: false,
      durationMs: 0,
      errors: [message],
      validationError: true,
      threw: true,
      executionError: message,
    };
    if (preLogs.length) {
      result.logs = preLogs.map((l) => l.message);
    }
    return {
      js: '',
      result,
      identifier,
      displayName,
      docType,
      inputsUsed: resolvedInputs,
      envVarsUsed: processEnv,
      exampleName: prepared.exampleName,
      exampleIndex: prepared.exampleIndex,
    };
  }
  const result = await runGeneratedJs(
      runId, js, displayName, options.logger, options.jsRunner, stepReporter,
      (options as any).id, options.fileLoader, setenvReporter,
      options.abortSignal, true,
      prepared.filePath ? prepared.filePath.split(/[/\\]/).slice(0, -1).join('/') : undefined,
      (options as any).__mmtIsSuiteBundleChildRun === true, undefined, options.checkLogMode, 'Test',
      options.binaryFileLoader, processEnv, options.pauseGate);
  const cancelled = result.cancelled === true || options.abortSignal?.aborted === true;
  if (forwardReporter) {
    // Skip outputs when stopped — UI should not fill after Stop.
    if (!cancelled && result.outputs && typeof result.outputs === 'object' &&
        Object.keys(result.outputs).length > 0) {
      const outputsEvent: TestOutputsReporterEvent = {
        scope: 'test-outputs',
        runId,
        outputs: restoreOmitKeyword(result.outputs),
        id: (options as any).id,
      };
      forwardReporter(outputsEvent);
    }
    const summary: TestRunSummaryEvent = {
      scope: 'test-step-run',
      runId,
      result: cancelled ? 'cancelled' :
          (result.success ? 'passed' : 'failed'),
      id: (options as any).id,
    };
    forwardReporter(summary);
  }
  if (cancelled && !result.cancelled) {
    result.cancelled = true;
    result.success = false;
  }
  if (preLogs.length) {
    result.logs = [...preLogs.map(l => l.message), ...(result.logs ?? [])];
  }
  return {
    js,
    result,
    identifier,
    displayName,
    docType,
    inputsUsed: resolvedInputs,
    envVarsUsed: processEnv,
    exampleName: prepared.exampleName,
    exampleIndex: prepared.exampleIndex,
  };
}