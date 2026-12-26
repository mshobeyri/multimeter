import {runner, suiteBundle, runFileCache} from 'mmt-core';
import {createRunPauseGate, type FileLoader, type RunPauseGate} from 'mmt-core/runner/runConfig';
import {resolveHostRunEnv} from 'mmt-core/runner/hostRunSetup';
import type {SuiteEnvironment} from 'mmt-core/data/SuiteData';
import {buildApiTesterResponse} from 'mmt-core/runner/apiRunResult';
import {LogLevel} from 'mmt-core/data/CommonData';
import {findProjectRootSync} from 'mmt-core/util/fileHelper';
import {isBundledSamplePath} from 'mmt-core/samples/bundledSamples';
import {generateJunitXml} from 'mmt-core/report/junitXml';
import {generateMmtReport} from 'mmt-core/report/mmtReport';
import {generateReportHtml} from 'mmt-core/report/reportHtml';
import {generateReportMarkdown} from 'mmt-core/report/reportMarkdown';
import {resolveExportParams} from 'mmt-core/report/reportExportParams';
import {runJSCode, setRunnerNetworkConfig} from 'mmt-core/runner/jsRunner';
import {resolveHostSuiteParallel} from 'mmt-core/suite/suiteParallel';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

import {readRelativeFileContent, readRelativeFileBinary} from './file';
import {getCachedSuiteHierarchy, stampFile} from './suiteHierarchyCache';
import {
  acquireSuiteSession,
  awaitSuiteWarmup,
  getSuiteFileStore,
} from './suiteFileStore';
import {getPanelId} from './panelId';
import {startMockServerFromPath} from './mockRunner';
import {prepareNetworkConfigForFile, parseEnvFileForRun, resolveWorkspaceEnvFilePath} from './network';
import {onRunStarted, onRunFinished, setRunPaused} from '../runStatusBar';
import {keepMmtEditor} from '../keepEditor';
import {getOnboarding} from '../onboarding';
import {
  createWebviewRunReporter,
  resolveWebviewReportType,
  type WebviewPanelRef,
} from './webviewReporter';
import {addHistoryFromApiNetworkReport} from './apiHistory';
import {expandCurrentTokensInPath} from 'mmt-core/tokens/Current';
import {installGitCurrentSnapshotProvider} from './gitCommitShort';
import {ensureGitCurrentSnapshot} from 'mmt-core/tokens/Current';
import {resolveWorkspaceEnvMap} from 'mmt-core/env/workspaceEnvVars';
import {
  sendError,
  trackRunApi,
  trackRunSuite,
  trackRunTest,
} from '../telemetry/telemetry';

const logOutputChannel =
    vscode.window.createOutputChannel('Multimeter', {log: true});

function hostSuiteParallel(): number {
  return resolveHostSuiteParallel(() => os.cpus().length);
}

function findWorkspaceProjectRoot(): string|undefined {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return undefined;
  }
  const wsRoot = folders[0].uri.fsPath;
  for (const marker of ['multimeter.mmt', 'env.mmt']) {
    if (fs.existsSync(path.join(wsRoot, marker))) {
      return wsRoot;
    }
  }
  return undefined;
}

/**
 * Find the project root by walking up from startPath looking for multimeter.mmt.
 * Returns the directory containing multimeter.mmt, or undefined if not found.
 */
function findProjectRoot(startPath: string): string | undefined {
  return findProjectRootSync(startPath, fs.existsSync, path.dirname, path.join) ?? findWorkspaceProjectRoot();
}

function workspaceEnvFilePath(projectRoot?: string): string|undefined {
  if (!projectRoot) {
    return undefined;
  }
  const envRel = vscode.workspace.getConfiguration('multimeter')
                     .get<string>('workspaceEnvFile', 'multimeter.mmt') ||
      'multimeter.mmt';
  return path.isAbsolute(envRel) ? envRel : path.join(projectRoot, envRel);
}

type ActiveRunUi = {
  controller: AbortController;
  pauseGate: RunPauseGate;
  panelId: string;
  fileUri: string;
  panelRef: WebviewPanelRef;
  /** Status-bar / tab-decoration run id from onRunStarted. */
  statusBarRunId?: string;
};

let activeSuiteRun:
  (ActiveRunUi & {suiteRunId: string;})|null = null;

/** Per panel, so a run in one editor never supersedes another editor's run. */
const activeTestRuns = new Map<string, ActiveRunUi>();

/** Per-suite-run state so concurrent/re-runs stay isolated. */
const suiteRuns = new Map<string, ActiveRunUi & {
  childIds: Map<string, string>;
}>();

function createSuiteRunId(document: vscode.TextDocument) {
  return `suite:${document.uri.fsPath}:${Date.now()}`;
}

export {getPanelId};

export function logToOutput(level: LogLevel, message: string) {
  switch (level) {
    case 'trace':
      logOutputChannel.trace(message);
      break;
    case 'debug':
      logOutputChannel.debug(message);
      break;
    case 'info':
    case 'log':
      logOutputChannel.info(message);
      break;
    case 'error':
      logOutputChannel.error(message);
      break;
    case 'warn':
      logOutputChannel.warn(message);
      break;
  }
}
export function showLogOutputChannel() {
  const config = vscode.workspace.getConfiguration('multimeter');
  if (config.get<boolean>('showLogOnRun', true)) {
    logOutputChannel.show(true);
  }
}

async function promptViewGeneratedCode(
    webviewPanel: vscode.WebviewPanel,
    filePath: string,
    message: string): Promise<void> {
  const action = await vscode.window.showErrorMessage(message, 'View Code');
  if (action === 'View Code') {
    webviewPanel.webview.postMessage({
      command: 'switchToCodeTab',
      filePath,
    });
  }
}

async function writeRunExports(params: {
  suiteExports: any;
  runFilePath: string;
  projectRoot?: string;
  envVars?: Record<string, any>;
  forwardLog: (level: LogLevel, message: string) => void;
}) {
  const {suiteExports, runFilePath, projectRoot, envVars, forwardLog} = params;
  if (!suiteExports || !Array.isArray(suiteExports.paths) || !suiteExports.collectedResults) {
    return;
  }
  const suiteDir = path.dirname(runFilePath);
  installGitCurrentSnapshotProvider(projectRoot || suiteDir);
  const exportParams = resolveExportParams(suiteExports.exportParams, envVars || {});
  for (const exportPath of suiteExports.paths) {
    try {
      const expandedPath = expandCurrentTokensInPath(String(exportPath ?? ''));
      let resolvedPath: string;
      if (expandedPath.startsWith('+/')) {
        if (projectRoot) {
          resolvedPath = path.resolve(projectRoot, expandedPath.slice(2));
        } else {
          forwardLog('warn', `Cannot resolve +/ path without project root: ${expandedPath}`);
          continue;
        }
      } else {
        resolvedPath = path.resolve(suiteDir, expandedPath);
      }

      const ext = path.extname(resolvedPath).toLowerCase();
      const formatForExt: Record<string, string> = {
        '.xml': 'junit',
        '.html': 'html',
        '.md': 'md',
        '.mmt': 'mmt',
      };
      const format = formatForExt[ext];
      if (!format) {
        forwardLog('warn', `Unknown export format for extension ${ext}: ${expandedPath}`);
        continue;
      }

      const exportSerializers: Record<string, ((r: any, o?: any) => string) | undefined> = {
        junit: generateJunitXml,
        mmt: generateMmtReport,
        html: generateReportHtml,
        md: generateReportMarkdown,
      };
      const serializer = exportSerializers[format];
      if (typeof serializer !== 'function') {
        forwardLog('warn', `Export serializer not available for format: ${format}`);
        continue;
      }

      forwardLog('info', `Exporting results to ${resolvedPath}`);
      const git = ensureGitCurrentSnapshot() || {};
      const content = serializer(suiteExports.collectedResults, {
        projectRoot,
        gitCommit: git.commit,
        gitBranch: git.branch,
        gitTag: git.tag,
        exportParams,
      });

      const parentDir = path.dirname(resolvedPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, {recursive: true});
      }

      fs.writeFileSync(resolvedPath, content, 'utf8');
      forwardLog('info', `Suite export written: ${resolvedPath}`);
    } catch (exportErr: any) {
      forwardLog('error', `Failed to write export ${exportPath}: ${exportErr?.message || String(exportErr)}`);
    }
  }
}

/**
 * Resolve suite environment configuration into merged env vars.
 * Reads the env file (multimeter.mmt or suite's environment.file) and resolves preset.
 */
async function resolveSuiteEnvVars(params: {
  suiteEnv?: SuiteEnvironment;
  suiteFilePath: string;
  projectRoot?: string;
  baseEnvVars: Record<string, any>;
  fileLoader: FileLoader;
}): Promise<Record<string, any>> {
  const {suiteEnv, suiteFilePath, projectRoot, baseEnvVars} = params;

  if (!suiteEnv) {
    return baseEnvVars;
  }
  const resolved = await resolveHostRunEnv({
    rawText: '',
    filePath: suiteFilePath,
    projectRoot,
    baseEnvVars,
    manualEnvvars: {},
    fileLoader: params.fileLoader,
    logger: (level, message) => logToOutput(level as LogLevel, message),
    cliOverridesSuiteEnv: false,
    documentEnv: suiteEnv,
  });
  return resolved.envvar;
}

/** Extract envVars dict from workspace state storage (runtime overlays win). */
function extractEnvVars(mmtProvider: any): Record<string, any> {
  const envStorage = mmtProvider.context.workspaceState.get(
      'multimeter.environment.storage', []);
  return resolveWorkspaceEnvMap(Array.isArray(envStorage) ? envStorage : []);
}

/** Apply network/certificate config for a file. Returns true if applied. */
function applyNetworkConfig(
    filePath: string,
    envVars: Record<string, any>,
    context: vscode.ExtensionContext): boolean {
  try {
    const netConfig = prepareNetworkConfigForFile(filePath, envVars, context);
    setRunnerNetworkConfig(netConfig);
    return true;
  } catch (err: any) {
    logToOutput(
        'warn', `Unable to apply certificate settings: ${err?.message || err}`);
    return false;
  }
}

/** Create a fileLoader scoped to the directory of `basePath`. */
function createFileLoader(basePath: string): (relPath: string) => Promise<string> {
  const cache = new Map<string, Promise<string>>();
  return async (relPath: string) => {
    const key = typeof relPath === 'string' ? relPath : '';
    let pending = cache.get(key);
    if (!pending) {
      pending = (async () => {
        try {
          return await readRelativeFileContent(basePath, relPath);
        } catch {
          return '';
        }
      })();
      cache.set(key, pending);
    }
    return pending;
  };
}

/** Create a binary file loader scoped to the directory of `basePath`. */
function createBinaryFileLoader(basePath: string): (relPath: string) => Promise<Buffer> {
  return async (relPath: string) => {
    return await readRelativeFileBinary(basePath, relPath);
  };
}

export async function handleRunCurrentDocument(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument, mmtProvider: any) {
  const fileName = path.basename(document.uri.fsPath);
  const forwardLog = (level: LogLevel, message: string) => {
    logToOutput(level, message);
  };

  // Keep preview tab open while a run is in progress (file may not be dirty).
  // Await so pin finishes before other run side effects; must not remount webview.
  await keepMmtEditor(document.uri);

  const envVars = extractEnvVars(mmtProvider);
  const projectRoot = findProjectRoot(document.uri.fsPath);
  const envvarFilePath = workspaceEnvFilePath(projectRoot);
  applyNetworkConfig(document.uri.fsPath, envVars, mmtProvider.context);

  const panelId = getPanelId(webviewPanel);
  // A previous Cancel can still be unwinding when the user starts again. Abort
  // that controller and never let its late completion touch this run's UI.
  const previous = activeTestRuns.get(panelId);
  if (previous) {
    previous.controller.abort();
  }

  const controller = new AbortController();
  const pauseGate = createRunPauseGate(controller.signal);
  const panelRef: WebviewPanelRef = {current: webviewPanel};
  activeTestRuns.set(panelId, {
    controller,
    pauseGate,
    panelId,
    fileUri: document.uri.toString(),
    panelRef,
  });
  const isCurrentRun = () => activeTestRuns.get(panelId)?.controller === controller;

  const reportType = resolveWebviewReportType(message);
  const uiReporter = createWebviewRunReporter({
    type: reportType,
    webviewPanel,
    panelRef,
    isAborted: () => controller.signal.aborted || !isCurrentRun(),
  });

  const statusBarRunId = onRunStarted(`Running ${fileName}`, {
    uri: document.uri,
    onStop: () => {
      pauseGate.resume();
      controller.abort();
    },
    // Run in Core: Stop/Open via click menu (never a separate stop badge).
    actionsMenu: reportType === 'lifecycle',
  });
  const trackedTest = activeTestRuns.get(panelId);
  if (trackedTest?.controller === controller) {
    trackedTest.statusBarRunId = statusBarRunId;
  }
  const serverRunner = async (alias: string, filePath: string): Promise<() => void> => {
    // filePath is the resolved absolute path to the mock server file
    forwardLog('info', `Starting mock server from ${alias}`);
    return startMockServerFromPath(filePath, envVars);
  };

  // Prefer right-panel UI YAML when present; glyphs omit rawFile and use the file.
  const rawFile = typeof message?.rawFile === 'string' && message.rawFile.length > 0
      ? message.rawFile
      : document.getText();
  // API Tester Send (and sandbox Run in Core) may pass a request snapshot so
  // wire values match the UI without reminting from YAML.
  const requestOverride =
      message?.resolvedRequest && typeof message.resolvedRequest === 'object' ?
        message.resolvedRequest as Record<string, unknown> :
        null;
  const runStartedAt = Date.now();

  try {
    installGitCurrentSnapshotProvider(
        projectRoot || path.dirname(document.uri.fsPath));
    const fileLoader = createFileLoader(document.uri.fsPath);
    const binaryFileLoader = createBinaryFileLoader(document.uri.fsPath);
    const runOutcome = await runner.runFile({
      file: rawFile,
      fileType: 'raw',
      filePath: document.uri.fsPath,
      exampleIndex: message?.inputs?.exampleIndex,
      manualInputs: message?.inputs?.manualInputs || {},
      envvar: envVars,
      envvarFilePath,
      processEnv: process.env,
      manualEnvvars: {},
      fileStamp: stampFile,
      fileLoader,
      binaryFileLoader,
      jsRunner: (ctx: any) => runJSCode({
        ...ctx,
        fileLoader,
        binaryFileLoader,
        serverRunner,
        // Nested live-env API runs set envValueRun / clear override on ctx;
        // do not re-apply the parent Send snapshot over that.
        requestOverride: ctx.envValueRun ? null : requestOverride,
      }),
      logger: forwardLog,
      abortSignal: controller.signal,
      pauseGate,
      reporter: (msg: any) => {
        // API Tester Send only (`history: true`). Glyph / Run in Core skip History.
        if (message?.history === true) {
          addHistoryFromApiNetworkReport(mmtProvider?.historyManager, msg);
        }
        uiReporter.report({
          ...msg,
          filePath: document.uri.toString(),
        });
      },
      projectRoot,
      serverRunner,
      suiteParallel: hostSuiteParallel(),
    });

    // Superseded by a newer run on this panel — drop all UI side effects.
    if (!isCurrentRun()) {
      return;
    }

    const {docType, displayName, result} = runOutcome;
    const label = docType === 'api' ? 'API' :
        docType === 'test'          ? 'Test' :
        docType === 'suite'         ? 'Suite' :
      docType === 'loadtest'      ? 'Load Test' :
                                      'Document';

    // Prefer live abort over the core result flag: Cancel can arrive after JS
    // finished but before we post to the Response panel.
    const cancelled = !!result.cancelled || controller.signal.aborted;

    // API Send contract: one core round-trip. Post the same response the finish
    // log used so the Response panel / toolbar duration stay in sync.
    if (docType === 'api') {
      postApiRunResult(
          webviewPanel, document.uri.toString(),
          cancelled ? null : buildApiTesterResponse(result.outputs),
          cancelled,
          cancelled ? null : (result.apiTest ?? null));
      if (!cancelled) {
        getOnboarding()?.onApiRun(rawFile);
      }
    }

    if (!cancelled && isCurrentRun()) {
      const durationMs = Date.now() - runStartedAt;
      const success = Boolean(result?.success);
      const manualInputs = message?.inputs?.manualInputs || {};
      if (docType === 'api') {
        trackRunApi({rawFile, success, durationMs, manualInputs});
      } else if (docType === 'test') {
        trackRunTest({rawFile, success, durationMs, manualInputs});
      } else if (docType === 'suite') {
        trackRunSuite({rawFile, success, durationMs, partial: false});
      }
    }

    if (uiReporter.notifyHost && !cancelled) {
      if (result.syntaxError) {
        const errorMsg = result.errors?.[0] || 'Generated code has a syntax error';
        await promptViewGeneratedCode(
            webviewPanel,
            document.uri.toString(),
            `${label} "${displayName}" has error: ${errorMsg}`);
      } else if (result.executionError) {
        await promptViewGeneratedCode(
            webviewPanel,
            document.uri.toString(),
            `${label} "${displayName}" has error: ${result.executionError}`);
      }
    }
    // Runtime errors/failures are already logged via the run logger; avoid
    // duplicating status lines like `API X: API "X" failed`.

    if (cancelled) {
      uiReporter.onCancelled({
        command: 'testRunStopped',
        filePath: document.uri.toString(),
      });
    }
  } catch (err: any) {
    if (!isCurrentRun()) {
      return;
    }
    if (controller.signal.aborted) {
      postApiRunResult(webviewPanel, document.uri.toString(), null, true);
      uiReporter.onCancelled({
        command: 'testRunStopped',
        filePath: document.uri.toString(),
      });
      return;
    }
    const msg = err?.message || String(err);
    sendError('run', 'run_exception');
    logToOutput('error', `Failed to run ${fileName}: ${msg}`);
    postApiRunResult(webviewPanel, document.uri.toString(), null, false);
    uiReporter.onCancelled({
      command: 'testRunStopped',
      filePath: document.uri.toString(),
    });
    if (typeof msg === 'string' && msg.includes('Cannot resolve "+/" import')) {
      vscode.window.showErrorMessage(
          `Failed to run ${fileName}: ${msg}. Add a multimeter.mmt file in your project root (or a parent folder) to enable +/ imports.`);
      return;
    }
    if (uiReporter.notifyHost) {
      vscode.window.showErrorMessage(
          `Failed to run ${fileName}: ${msg}`);
    }
  } finally {
    if (isCurrentRun()) {
      activeTestRuns.delete(panelId);
    }
    onRunFinished(statusBarRunId);
  }
}

/** Post API run result to the webview Response panel (Send / Run in Core). */
function postApiRunResult(
    webviewPanel: vscode.WebviewPanel, uri: string,
    response: ReturnType<typeof buildApiTesterResponse>, cancelled: boolean,
    apiTest?: import('mmt-core/runner/apiTestEval').ApiTestEvalResult | null) {
  webviewPanel.webview.postMessage({
    command: 'multimeter.api.run.result',
    uri,
    response,
    cancelled,
    apiTest: apiTest ?? null,
  });
}

export async function handleRunSuite(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument, mmtProvider: any) {
  const fileName = path.basename(document.uri.fsPath);
  const forwardLog = (level: LogLevel, message: string) => {
    logToOutput(level, message);
  };

  // Keep preview tab open while a suite run is in progress.
  // Await so pin finishes before other run side effects; must not remount webview.
  await keepMmtEditor(document.uri);

  const envVars = extractEnvVars(mmtProvider);
  const projectRoot = findProjectRoot(document.uri.fsPath);
  const netConfigApplied = applyNetworkConfig(
      document.uri.fsPath, envVars, mmtProvider.context);

  const suiteRunId =
      typeof message?.suiteRunId === 'string' && message.suiteRunId ?
      message.suiteRunId :
      createSuiteRunId(document);

  // Do not abort a previous suite run — allow re-running the same suite
  // while an earlier run finishes. Each run keeps its own suiteRunId; the
  // webview ignores superseded run ids so UI reports stay correct.
  const controller = new AbortController();
  const pauseGate = createRunPauseGate(controller.signal);
  const childIds = new Map<string, string>();
  const panelId = getPanelId(webviewPanel);
  const fileUri = document.uri.toString();
  const panelRef: WebviewPanelRef = {current: webviewPanel};
  suiteRuns.set(suiteRunId, {
    controller,
    pauseGate,
    panelId,
    fileUri,
    panelRef,
    childIds,
  });
  activeSuiteRun = {
    suiteRunId,
    controller,
    pauseGate,
    panelId,
    fileUri,
    panelRef,
  };

  const reportType = resolveWebviewReportType(message);
  const uiReporter = createWebviewRunReporter({
    type: reportType,
    webviewPanel,
    panelRef,
    suiteRunId,
    isAborted: () => controller.signal.aborted,
    resolveChildId: (runId) => childIds.get(runId),
    rememberChildId: (runId, id) => {
      childIds.set(runId, id);
    },
  });

  const statusBarRunId = onRunStarted(`Running suite ${fileName}`, {
    uri: document.uri,
    onStop: () => {
      pauseGate.resume();
      controller.abort();
    },
    actionsMenu: reportType === 'lifecycle',
  });
  if (activeSuiteRun?.controller === controller) {
    activeSuiteRun.statusBarRunId = statusBarRunId;
  }
  const trackedSuite = suiteRuns.get(suiteRunId);
  if (trackedSuite) {
    trackedSuite.statusBarRunId = statusBarRunId;
  }
  const startedAt = Date.now();

  uiReporter.onRunStart({
    command: 'suiteRunStart',
    suiteRunId,
    filePath: document.uri.fsPath,
    startedAt,
  });
  forwardLog('debug', `handleRunSuite: started suiteRunId=${suiteRunId} file=${document.uri.fsPath} target=${String(message?.target)} report=${uiReporter.type}`);

  try {
    const target = typeof message?.target === 'string' ? message.target : undefined;
    const rawSuite = document.getText();
    const runFilePath = document.uri.fsPath;
    const isLoadTest = /^\s*type\s*:\s*loadtest\b/m.test(rawSuite);

    if (isLoadTest) {
      const projectRootLoadTest = findProjectRoot(runFilePath);
      installGitCurrentSnapshotProvider(
          projectRootLoadTest || path.dirname(runFilePath));
      const fileLoader = createFileLoader(runFilePath);
      const binaryFileLoader = createBinaryFileLoader(runFilePath);
      const suiteServerRunner = async (alias: string, filePath: string): Promise<() => void> => {
        forwardLog('info', `Starting mock server from ${alias}`);
        return startMockServerFromPath(filePath, envVars);
      };

      const runOutcome = await runner.runFile({
        file: rawSuite,
        fileType: 'raw',
        filePath: runFilePath,
        exampleIndex: message?.inputs?.exampleIndex,
        manualInputs: {},
        envvar: envVars,
        envvarFilePath: workspaceEnvFilePath(projectRootLoadTest),
        processEnv: process.env,
        manualEnvvars: {},
        fileStamp: stampFile,
        fileLoader,
        binaryFileLoader,
        jsRunner: (ctx: any) => runJSCode({
          ...ctx,
          fileLoader: ctx.fileLoader || fileLoader,
          binaryFileLoader: ctx.binaryFileLoader || binaryFileLoader,
          serverRunner: ctx.serverRunner || suiteServerRunner,
        }),
        logger: forwardLog,
        abortSignal: controller.signal,
        pauseGate,
        suiteRunId,
        projectRoot: projectRootLoadTest,
        reporter: uiReporter.report,
        serverRunner: suiteServerRunner,
        suiteParallel: hostSuiteParallel(),
      });

      await writeRunExports({
        suiteExports: (runOutcome as any)?.suiteExports,
        runFilePath,
        projectRoot: projectRootLoadTest,
        envVars: (runOutcome as any)?.envVarsUsed,
        forwardLog,
      });

      const loadSuccess = Boolean((runOutcome as any)?.result?.success);
      if (!controller.signal.aborted) {
        trackRunSuite({
          rawFile: rawSuite,
          success: loadSuccess,
          durationMs: Date.now() - startedAt,
          partial: false,
        });
      }

      uiReporter.onRunEnd({
        command: 'suiteRunEnd',
        suiteRunId,
        filePath: document.uri.fsPath,
        netConfigApplied,
        cancelled: controller.signal.aborted,
        success: loadSuccess,
        load: (runOutcome as any)?.loadResult,
      });
      return;
    }

    const bundleTarget = typeof target === 'string' && target ? target : undefined;
    const fileCache = runFileCache.getRunFileCache();
    await fileCache.beginRun(stampFile);
    const panelIdForStore = getPanelId(webviewPanel);
    acquireSuiteSession({
      suitePath: runFilePath,
      panelId: panelIdForStore,
      rootText: rawSuite,
      projectRoot: findProjectRoot(runFilePath),
    });
    const hierarchyStartedAt = Date.now();
    const warm = await awaitSuiteWarmup(runFilePath);
    if (warm) {
      forwardLog(
          'debug',
          `handleRunSuite: warmup join ${warm.durationMs}ms files=${warm.fileCount} fromCache=${warm.fromCache}`);
    }
    const suiteStore = getSuiteFileStore(runFilePath);
    const baseLoader = suiteStore ? suiteStore.asLoader() : createFileLoader(runFilePath);
    const fileLoader = fileCache.wrap(baseLoader);
    const binaryFileLoader = createBinaryFileLoader(runFilePath);
    const projectRootSuite = findProjectRoot(runFilePath);
    installGitCurrentSnapshotProvider(
        projectRootSuite || path.dirname(runFilePath));
    const {tree: hierarchyTree, fromCache} = await getCachedSuiteHierarchy({
      suiteFilePath: runFilePath,
      projectRoot: projectRootSuite,
      loadRootText: async () => rawSuite,
      fileLoader: async (requestedPath: string) => {
        try {
          // Hierarchy resolves to absolute paths; FileStore / createFileLoader are relative-aware.
          return await fileLoader(requestedPath);
        } catch {
          return '';
        }
      },
    });
    if (hierarchyTree.kind !== 'suite') {
      throw new Error(`Expected suite hierarchy for ${runFilePath}`);
    }
    const tree = hierarchyTree;
    forwardLog(
        'debug',
        `handleRunSuite: ${fromCache ? 'reused cached' : 'built'} hierarchy for ${runFilePath} ` +
            `(${Date.now() - hierarchyStartedAt}ms after warmup join)`);
    const bundle = suiteBundle.createSuiteBundle({
      rootSuitePath: runFilePath,
      hierarchy: tree,
      servers: tree.servers,
      environment: tree.environment,
      export: tree.export,
      params: tree.params,
      target: bundleTarget,
    });
    forwardLog('debug', `handleRunSuite: created bundle root=${runFilePath} target=${String(bundleTarget)}`);

    // Merge suite environment with VS Code local storage env vars
    const mergedEnvVars = await resolveSuiteEnvVars({
      suiteEnv: bundle.environment,
      suiteFilePath: runFilePath,
      projectRoot: projectRootSuite,
      baseEnvVars: envVars,
      fileLoader,
    });

    // Create serverRunner to start mock servers from suite server nodes and test `run` steps.
    const suiteServerRunner = async (alias: string, filePath: string): Promise<() => void> => {
      // filePath is the resolved absolute path to the mock server file
      forwardLog('info', `Starting mock server from ${alias}`);
      return startMockServerFromPath(filePath, mergedEnvVars);
    };

    const suiteEnvFile = typeof bundle.environment?.file === 'string' ?
        bundle.environment.file.trim() :
        '';
    const suiteEnvvarFilePath = suiteEnvFile ?
        (isBundledSamplePath(suiteEnvFile) ?
             suiteEnvFile :
             path.isAbsolute(suiteEnvFile) ?
             suiteEnvFile :
             path.resolve(path.dirname(runFilePath), suiteEnvFile)) :
        workspaceEnvFilePath(projectRootSuite);

    const runOutcome = await runner.runFile({
      file: rawSuite,
      fileType: 'raw',
      filePath: runFilePath,
      exampleIndex: message?.inputs?.exampleIndex,
      manualInputs: {},
      envvar: mergedEnvVars,
      envvarFilePath: suiteEnvvarFilePath,
      processEnv: process.env,
      manualEnvvars: {},
      fileStamp: stampFile,
      fileLoader,
      binaryFileLoader,
      jsRunner: (ctx: any) => runJSCode({
        ...ctx,
        // Prefer the child-specific fileLoader from the suite bundle runner
        // (which resolves relative to each child test's directory) over the
        // suite-level fileLoader.  Only fall back to suite-level if ctx has
        // no fileLoader at all.
        fileLoader: ctx.fileLoader || fileLoader,
        binaryFileLoader: ctx.binaryFileLoader || binaryFileLoader,
        serverRunner: ctx.serverRunner || suiteServerRunner,
      }),
      logger: forwardLog,
      abortSignal: controller.signal,
      pauseGate,
      suiteBundle: bundle,
      suiteRunId: suiteRunId,
      projectRoot: projectRootSuite,
      reporter: uiReporter.report,
      serverRunner: suiteServerRunner,
      suiteParallel: hostSuiteParallel(),
    });

    await writeRunExports({
      suiteExports: (runOutcome as any)?.suiteExports,
      runFilePath,
      projectRoot: projectRootSuite,
      envVars: (runOutcome as any)?.envVarsUsed,
      forwardLog,
    });

    if (!controller.signal.aborted) {
      trackRunSuite({
        rawFile: rawSuite,
        success: Boolean((runOutcome as any)?.result?.success),
        durationMs: Date.now() - startedAt,
        partial: Boolean(bundleTarget),
      });
    }

    uiReporter.onRunEnd({
      command: 'suiteRunEnd',
      suiteRunId,
      filePath: document.uri.fsPath,
      netConfigApplied,
      cancelled: controller.signal.aborted,
    });
  } catch (err: any) {
    if (!controller.signal.aborted) {
      sendError('run', 'suite_exception');
    }
    uiReporter.onRunEnd({
      command: 'suiteRunEnd',
      suiteRunId,
      filePath: document.uri.fsPath,
      netConfigApplied,
      cancelled: controller.signal.aborted,
      error: err?.message || String(err),
    });
    if (uiReporter.notifyHost) {
      vscode.window.showErrorMessage(
          `Failed to run ${fileName}: ${err?.message || String(err)}`);
    } else {
      forwardLog('error', `Failed to run ${fileName}: ${err?.message || String(err)}`);
    }
  } finally {
    // Drop converted JS after the run; FileStore keeps text while the suite stays open.
    try {
      runFileCache.getRunFileCache().clearImportJs();
    } catch {
      // ignore
    }
    suiteRuns.delete(suiteRunId);
    if (activeSuiteRun && activeSuiteRun.suiteRunId === suiteRunId) {
      activeSuiteRun = null;
    }
    onRunFinished(statusBarRunId);
  }
}

export function handleStopSuiteRun(
    message: any, webviewPanel: vscode.WebviewPanel,
    _document: vscode.TextDocument, _mmtProvider: any) {
  const suiteRunId =
      typeof message?.suiteRunId === 'string' ? message.suiteRunId : '';
  const panelId = getPanelId(webviewPanel);

  if (suiteRunId) {
    const tracked = suiteRuns.get(suiteRunId);
    if (!tracked || tracked.panelId !== panelId) {
      return;
    }
    tracked.pauseGate.resume();
    tracked.controller.abort();
    webviewPanel.webview.postMessage({
      command: 'suiteRunStopped',
      suiteRunId,
    });
    return;
  }

  const current = activeSuiteRun;
  if (!current || current.panelId !== panelId) {
    return;
  }
  current.pauseGate.resume();
  current.controller.abort();
  webviewPanel.webview.postMessage({
    command: 'suiteRunStopped',
    suiteRunId: current.suiteRunId,
  });
}

export function handleStopTestRun(
    _message: any, webviewPanel: vscode.WebviewPanel,
    _document: vscode.TextDocument, _mmtProvider: any) {
  const current = activeTestRuns.get(getPanelId(webviewPanel));
  if (!current) {
    return;
  }
  current.pauseGate.resume();
  current.controller.abort();
  webviewPanel.webview.postMessage({
    command: 'testRunStopped',
    filePath: _document.uri.toString(),
  });
}

export function panelHasActiveRun(webviewPanel: vscode.WebviewPanel): boolean {
  const panelId = getPanelId(webviewPanel);
  if (activeTestRuns.has(panelId)) {
    return true;
  }
  if (activeSuiteRun?.panelId === panelId) {
    return true;
  }
  for (const tracked of suiteRuns.values()) {
    if (tracked.panelId === panelId) {
      return true;
    }
  }
  return false;
}

function abortRunHandles(
    handles: Array<{controller: AbortController; pauseGate: RunPauseGate}>):
    void {
  for (const handle of handles) {
    handle.pauseGate.resume();
    handle.controller.abort();
  }
}

/** Abort any in-flight test/suite run owned by this panel. */
export function abortRunsForPanel(webviewPanel: vscode.WebviewPanel): void {
  const panelId = getPanelId(webviewPanel);
  const handles: Array<{controller: AbortController; pauseGate: RunPauseGate}> =
      [];
  const testRun = activeTestRuns.get(panelId);
  if (testRun) {
    handles.push(testRun);
  }
  if (activeSuiteRun && activeSuiteRun.panelId === panelId) {
    handles.push(activeSuiteRun);
  }
  for (const tracked of suiteRuns.values()) {
    if (tracked.panelId === panelId) {
      handles.push(tracked);
    }
  }
  abortRunHandles(handles);
}

function activeRunUiForPanel(
    webviewPanel: vscode.WebviewPanel): ActiveRunUi|undefined {
  const panelId = getPanelId(webviewPanel);
  const testRun = activeTestRuns.get(panelId);
  if (testRun) {
    return testRun;
  }
  if (activeSuiteRun && activeSuiteRun.panelId === panelId) {
    return activeSuiteRun;
  }
  return undefined;
}

export function handlePauseTestRun(
    _message: any, webviewPanel: vscode.WebviewPanel,
    _document: vscode.TextDocument, _mmtProvider: any) {
  const tracked = activeRunUiForPanel(webviewPanel);
  const gate = tracked?.pauseGate;
  if (!gate || gate.paused) {
    return;
  }
  gate.pause();
  if (tracked?.statusBarRunId) {
    setRunPaused(tracked.statusBarRunId, true);
  }
  webviewPanel.webview.postMessage({
    command: 'testRunPaused',
    filePath: _document.uri.toString(),
  });
}

export function handleResumeTestRun(
    _message: any, webviewPanel: vscode.WebviewPanel,
    _document: vscode.TextDocument, _mmtProvider: any) {
  const tracked = activeRunUiForPanel(webviewPanel);
  const gate = tracked?.pauseGate;
  if (!gate || !gate.paused) {
    return;
  }
  gate.resume();
  if (tracked?.statusBarRunId) {
    setRunPaused(tracked.statusBarRunId, false);
  }
  webviewPanel.webview.postMessage({
    command: 'testRunResumed',
    filePath: _document.uri.toString(),
  });
}

export async function handleRunJSCode(
    message: any,
    webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  showLogOutputChannel();
  const fileLoader = typeof message?.fileLoader === 'function' ? message.fileLoader : undefined;
  const title = typeof message?.title === 'string' && message.title ? message.title : 'Test';
  try {
    await runJSCode({
      js: message.code,
      title: message.title,
      logger: logToOutput,
      runId: message.runId ?? 'vscode-js-run',
      reporter: message.reporter ?? (() => {}),
      fileLoader,
    });
  } catch (e: any) {
    if (e?.name === 'TestAbortError') {
      return;
    }
    const executionError = e?.message || String(e);
    logToOutput('error', `Error running test: ${executionError}`);
    await promptViewGeneratedCode(
        webviewPanel,
        document.uri.toString(),
        `${title}: Error running test: ${executionError}`);
  }
};