import * as vscode from 'vscode';

import * as fs from 'fs';
import * as path from 'path';

import * as file from './file';
import {installGitCurrentSnapshotProvider} from './gitCommitShort';
import {handleNetworkMessage, prepareNetworkConfigForFile} from './network';
import * as run from './run';
import * as mockRunner from './mockRunner';
import MockServerPanel from '../panels/MockServerPanel';
import {keepMmtEditorSoon} from '../keepEditor';
import {loadWorkspaceEnvFile, refreshWorkspaceCertificatesFromEnvFile} from '../workspaceEnvLoader';
import {buildThemeTokenMessage} from '../themeTokenColors';
import {
  JSer,
  testParsePack,
  mockParsePack,
  apiParsePack,
  resolveApiRequest,
} from 'mmt-core';
import {isBundledSamplePath} from 'mmt-core/samples/bundledSamples';
import {
  getCachedSuiteHierarchy,
  getCachedTestHierarchyNode,
  peekFreshCachedHierarchy,
} from './suiteHierarchyCache';
import {
  acquireSuiteSession,
  getSuiteFileStore,
} from './suiteFileStore';
import {getPanelId} from './panelId';
import {
  buildCurlCommand as buildCurlCommandForShell,
  buildCurlCommandSet,
  buildCurlUrl,
  formatCurlCommandSet,
  type CurlCertificateOptions,
  type CurlShellKind,
} from 'mmt-core/convert/curlGenerator';
import {findMatchingClientCertificate, NetworkConfig, Request} from 'mmt-core/data/NetworkData';
import {applyEnvVarLastUpdates, asEnvVarList} from 'mmt-core/env/envVarLastUpdate';
import {buildSmartEnvCliFlags, shellQuoteIfNeeded} from 'mmt-core/env/envCliFlags';
import {resolveWorkspaceEnvMap} from 'mmt-core/env/workspaceEnvVars';
import type {EnvPresets, EnvVariable} from 'mmt-core/data/EnvData';
import {findProjectRootSync} from 'mmt-core/util/fileHelper';

let curlTerminal: vscode.Terminal|null = null;
let testlightTerminal: vscode.Terminal|null = null;

function curlTextForShell(
    set: ReturnType<typeof buildCurlCommandSet>,
    shell: unknown): string {
  if (shell === 'powershell') {
    return set.powershell;
  }
  if (shell === 'cmd') {
    return set.cmd;
  }
  return set.posix;
}

async function handleCopyCurlCommand(
    message: any, document: vscode.TextDocument, mmtProvider: any) {
  try {
    const built = buildCurlArtifacts(message, document, mmtProvider);
    if (!built) {
      vscode.window.showWarningMessage('No curl command to copy.');
      return;
    }
    const text = curlTextForShell(built.set, message?.shell);
    await vscode.env.clipboard.writeText(text);
    const label = message?.shell === 'powershell' ?
        'PowerShell' :
        (message?.shell === 'cmd' ? 'CMD' : 'curl');
    vscode.window.showInformationMessage(`${label} command copied.`);
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to copy curl command: ${err}`);
  }
}

async function handleRunCurlCommand(
    message: any, document: vscode.TextDocument, mmtProvider: any) {
  try {
    const built = buildCurlArtifacts(message, document, mmtProvider);
    if (!built) {
      vscode.window.showWarningMessage('No curl command to run.');
      return;
    }

    await vscode.env.clipboard.writeText(formatCurlCommandSet(built.set));
    const cmd = built.runCommand;
    const exists =
        !!curlTerminal && vscode.window.terminals.some(t => t === curlTerminal);
    if (!exists) {
      curlTerminal = vscode.window.createTerminal({name: 'Multimeter Curl'});
      const term = curlTerminal;
      term.show(true);
      const delay = (ms: number) =>
          new Promise<void>(resolve => setTimeout(resolve, ms));
      await delay(1500);
      term.sendText(cmd, true);
      term.show(true);
    } else {
      const term = curlTerminal!;
      term.show(true);
      term.sendText(cmd, true);
      term.show(true);
    }
    vscode.window.showInformationMessage(
        'Curl command copied (Bash, PowerShell, and CMD variants). Running in terminal.');
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to open terminal: ${err}`);
  }
}

interface BuiltCurlArtifacts {
  runCommand: string;
  set: ReturnType<typeof buildCurlCommandSet>;
}

function buildCurlArtifacts(
    message: any, document: vscode.TextDocument, mmtProvider: any): BuiltCurlArtifacts | undefined {
  if (typeof message.curl === 'string' && message.curl.trim()) {
    const cmd = message.curl.trim();
    return {
      runCommand: cmd,
      set: {posix: cmd, powershell: cmd, cmd},
    };
  }
  const request = getCurlRequest(message, document, mmtProvider);
  if (!request) {
    return undefined;
  }

  const shellKind = detectCurlShellKind();
  const envVars = extractEnvVarsForCurl(mmtProvider);
  const networkConfig = prepareNetworkConfigForFile(
      document.uri.fsPath, envVars, mmtProvider.context);
  const url = buildCurlUrl(request.url || '', request.query || {});
  if (!url) {
    return undefined;
  }
  const certificates = buildCurlCertificateOptions(url, networkConfig);
  const input = {
    method: request.method,
    url: request.url || '',
    query: request.query,
    headers: request.headers,
    cookies: request.cookies,
    body: request.body,
    format: request.format,
  };
  const set = buildCurlCommandSet(input, certificates);
  return {
    runCommand: buildCurlCommandForShell(input, shellKind, certificates),
    set,
  };
}

async function handleUpdateWorkspaceState(message: any, mmtProvider: any) {
  let value = message.value;
  if (message.name === 'multimeter.environment.storage' && Array.isArray(value)) {
    const previous = mmtProvider.context.workspaceState.get(message.name);
    value = applyEnvVarLastUpdates(value, asEnvVarList(previous));
  }
  await mmtProvider.context.workspaceState.update(message.name, value);
  await vscode.commands.executeCommand('multimeter.environment.refresh');
}

function handleLoadWorkspaceState(
    message: any, webviewPanel: vscode.WebviewPanel, mmtProvider: any) {
  const fallback = message.name === 'multimeter.environment.storage' ? [] : {};
  const stored = mmtProvider.context.workspaceState.get(message.name, fallback);
  const value = message.name === 'multimeter.environment.storage' && !Array.isArray(stored) ?
      [] :
      stored;
  webviewPanel.webview.postMessage({
    command: 'loadWorkspaceState',
    name: message.name,
    value,
  });
}

function resolveCliProjectRoot(documentPath?: string): string|undefined {
  if (documentPath) {
    const fromFile = findProjectRootSync(
        documentPath, fs.existsSync, path.dirname, path.join);
    if (fromFile) {
      return fromFile;
    }
  }
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

function resolveEnvFileFlagForCli(projectRoot?: string): string|undefined {
  if (!projectRoot) {
    return undefined;
  }
  const envRel = vscode.workspace.getConfiguration('multimeter')
                     .get<string>('workspaceEnvFile', 'multimeter.mmt') ||
      'multimeter.mmt';
  const full = path.isAbsolute(envRel) ? envRel : path.join(projectRoot, envRel);
  if (!fs.existsSync(full)) {
    return undefined;
  }
  if (path.isAbsolute(envRel)) {
    const rel = path.relative(projectRoot, envRel);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      return rel.replace(/\\/g, '/');
    }
    return envRel;
  }
  return envRel.replace(/\\/g, '/');
}

function workspaceEnvVarsForCli(mmtProvider: any): EnvVariable[] {
  const stored = mmtProvider.context.workspaceState.get(
      'multimeter.environment.storage', []);
  return asEnvVarList(stored).map((raw: any) => {
    const source =
        raw?.source === 'file' || raw?.source === 'manual' ||
            raw?.source === 'runtime' ?
        raw.source :
        undefined;
    return {
      name: typeof raw?.name === 'string' ? raw.name : String(raw?.name ?? ''),
      label:
          typeof raw?.label === 'string' ? raw.label : String(raw?.label ?? ''),
      value: raw?.value,
      options: Array.isArray(raw?.options) ? raw.options : [],
      ...(source ? {source} : {}),
    };
  });
}

function toCliRelativePath(absolutePath: string, root: string): string {
  const rel = path.relative(root, absolutePath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return absolutePath.replace(/\\/g, '/');
  }
  return rel.replace(/\\/g, '/');
}

function buildTestlightRunCommand(
    document: vscode.TextDocument, mmtProvider: any):
    {command: string; cwd: string}|undefined {
  const cwd = resolveCliProjectRoot(document.uri.fsPath) ||
      path.dirname(document.uri.fsPath);
  const fileArg = shellQuoteIfNeeded(
      toCliRelativePath(document.uri.fsPath, cwd));
  const variables = workspaceEnvVarsForCli(mmtProvider);
  const presets = (mmtProvider.context.workspaceState.get(
                      'multimeter.environment.presets', {}) ||
                  {}) as EnvPresets;
  const envFile = resolveEnvFileFlagForCli(cwd);
  const flags = buildSmartEnvCliFlags({envFile, variables, presets});
  const command = flags ? `testlight run ${fileArg} ${flags}` :
                          `testlight run ${fileArg}`;
  return {command, cwd};
}

async function handleRunTestlightCommand(
    document: vscode.TextDocument, mmtProvider: any) {
  try {
    const built = buildTestlightRunCommand(document, mmtProvider);
    if (!built) {
      vscode.window.showWarningMessage('No testlight command to run.');
      return;
    }
    const {command: cmd, cwd} = built;
    await vscode.env.clipboard.writeText(cmd);
    const exists = !!testlightTerminal &&
        vscode.window.terminals.some(t => t === testlightTerminal);
    if (!exists) {
      testlightTerminal = vscode.window.createTerminal({
        name: 'Multimeter Testlight',
        cwd,
      });
      const term = testlightTerminal;
      term.show(true);
      const delay = (ms: number) =>
          new Promise<void>(resolve => setTimeout(resolve, ms));
      await delay(1500);
      term.sendText(cmd, true);
      term.show(true);
    } else {
      const term = testlightTerminal!;
      term.show(true);
      term.sendText(cmd, true);
      term.show(true);
    }
    vscode.window.showInformationMessage(
        'Testlight command copied. Running in terminal.');
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to run testlight: ${err}`);
  }
}


function handleShowPopupMessage(message: any) {
  switch (message.level) {
    case 'error':
      vscode.window.showErrorMessage(message.message);
      break;
    case 'warning':
      vscode.window.showWarningMessage(message.message);
      break;
    case 'info':
      vscode.window.showInformationMessage(message.message);
      break;
  }
}

async function handleShowModalDialog(
    message: any, webviewPanel: vscode.WebviewPanel) {
  const requestId = message?.requestId;
  const text = typeof message?.message === 'string' ? message.message : '';
  const detail = typeof message?.detail === 'string' ? message.detail : undefined;
  const buttons = Array.isArray(message?.buttons) ?
      message.buttons.filter((b: unknown) => typeof b === 'string' && b) as string[] :
      [];
  const options: vscode.MessageOptions = {modal: true};
  if (detail) {
    options.detail = detail;
  }

  let choice: string|undefined;
  switch (message?.level) {
    case 'error':
      choice = await vscode.window.showErrorMessage(text, options, ...buttons);
      break;
    case 'info':
      choice =
          await vscode.window.showInformationMessage(text, options, ...buttons);
      break;
    case 'warning':
    default:
      choice =
          await vscode.window.showWarningMessage(text, options, ...buttons);
      break;
  }

  webviewPanel.webview.postMessage({
    command: 'modalDialogResult',
    requestId,
    choice: choice || undefined,
    cancelled: !choice,
  });
}

function handleUpdateDocumentProblems(
    message: any, document: vscode.TextDocument, mmtProvider: any) {
  const problems = Array.isArray(message?.problems) ? message.problems : [];
  const diagnostics = problems.map((problem: any) => {
    const line = typeof problem?.line === 'number' ? problem.line : 1;
    const column = typeof problem?.column === 'number' ? problem.column : 1;
    const endColumn = typeof problem?.endColumn === 'number' ? problem.endColumn : column + 1;
    const zeroLine = Math.max(0, line - 1);
    const zeroColumn = Math.max(0, column - 1);
    const zeroEndColumn = Math.max(zeroColumn + 1, endColumn - 1);
    const range = new vscode.Range(
        new vscode.Position(zeroLine, zeroColumn),
        new vscode.Position(zeroLine, zeroEndColumn));
    const severity = problem?.severity === 'error' ?
        vscode.DiagnosticSeverity.Error :
        vscode.DiagnosticSeverity.Warning;
    const diagnostic =
        new vscode.Diagnostic(range, String(problem?.message || ''), severity);
    diagnostic.source = problem?.category === 'compatibility' ? 'multimeter (compatibility)' : 'multimeter';
    if (problem?.category === 'compatibility') {
      diagnostic.tags = [vscode.DiagnosticTag.Deprecated];
    }
    return diagnostic;
  });
  mmtProvider.diagnostics.set(document.uri, diagnostics);
}

function handleAddHistory(message: any, mmtProvider: any) {
  mmtProvider.historyManager.add(message.item);
}

async function handleUpdateConfig(message: any, mmtProvider: any) {
  try {
    const {section, key, fullKey, value} = message as {
      section?: string;
      key?: string;
      fullKey?: string;
      value: any
    };
    let targetSection = section;
    let targetKey = key;
    if (fullKey && (!section || !key)) {
      // split first segment as section, rest as key path
      const parts = String(fullKey).split('.');
      targetSection = parts.shift();
      targetKey = parts.join('.');
    }
    if (!targetSection || !targetKey) {
      return;
    }
    await vscode.workspace.getConfiguration(targetSection)
        .update(targetKey, value, vscode.ConfigurationTarget.Global);
    // Broadcast updated config to all panels
    mmtProvider.broadcastConfig();
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to update configuration: ${err}`);
  }
}

function getCurlRequest(
    message: any,
    document: vscode.TextDocument,
    mmtProvider: any): Request | undefined {
  if (message.request && typeof message.request === 'object' && message.request.url) {
    return message.request as Request;
  }

  const rawText = typeof message.rawFile === 'string' ?
      message.rawFile :
      document.getText();
  if (JSer.fileType(document.uri.fsPath, rawText) !== 'api') {
    return undefined;
  }

  try {
    const api = apiParsePack.yamlToAPIStrict(rawText);
    const inputs = resolveCurlInputs(api, message?.inputs);
    const envVars = extractEnvVarsForCurl(mmtProvider);
    installGitCurrentSnapshotProvider(path.dirname(document.uri.fsPath));
    return resolveApiRequest(api, inputs, envVars);
  } catch {
    return undefined;
  }
}

function resolveCurlInputs(api: any, inputsMessage: any): Record<string, any> {
  const defaults =
      api.inputs && typeof api.inputs === 'object' && !Array.isArray(api.inputs) ?
      api.inputs :
      {};
  const manualInputs =
      inputsMessage?.manualInputs &&
      typeof inputsMessage.manualInputs === 'object' &&
      !Array.isArray(inputsMessage.manualInputs) ?
      inputsMessage.manualInputs :
      {};
  const examples = Array.isArray(api.examples) ? api.examples : [];
  const exampleIndex =
      typeof inputsMessage?.exampleIndex === 'number' &&
      Number.isInteger(inputsMessage.exampleIndex) &&
      inputsMessage.exampleIndex >= 0 ?
      inputsMessage.exampleIndex :
      undefined;
  const exampleInputs =
      exampleIndex !== undefined && examples[exampleIndex]?.inputs &&
      typeof examples[exampleIndex].inputs === 'object' &&
      !Array.isArray(examples[exampleIndex].inputs) ?
      examples[exampleIndex].inputs :
      {};
  return {...defaults, ...exampleInputs, ...manualInputs};
}

function extractEnvVarsForCurl(mmtProvider: any): Record<string, any> {
  const envStorage = mmtProvider.context.workspaceState.get(
      'multimeter.environment.storage', []);
  return resolveWorkspaceEnvMap(Array.isArray(envStorage) ? envStorage : []);
}

function buildCurlCertificateOptions(
    url: string, networkConfig: NetworkConfig): CurlCertificateOptions | undefined {
  const options: CurlCertificateOptions = {};
  if (!networkConfig.sslValidation || networkConfig.allowSelfSigned) {
    options.insecure = true;
  }

  const caPath = networkConfig.ca.enabled ? networkConfig.ca.certPath : undefined;
  if (caPath) {
    options.caPath = caPath;
  }

  const parsed = parseCurlUrl(url);
  if (!parsed) {
    return Object.keys(options).length > 0 ? options : undefined;
  }
  const client = findMatchingClientCertificate(
      networkConfig.clients,
      parsed.hostname,
      parsed.port,
      parsed.protocol) as any;
  if (!client || !client.enabled) {
    return Object.keys(options).length > 0 ? options : undefined;
  }

  if (client.pfxPath) {
    options.certType = 'P12';
    options.cert = client.passphrase_plain ?
      `${client.pfxPath}:${client.passphrase_plain}` :
      client.pfxPath;
    return options;
  }

  if (client.certPath && client.keyPath) {
    options.cert = client.certPath;
    options.key = client.keyPath;
    if (client.passphrase_plain) {
      options.pass = client.passphrase_plain;
    }
  }
  return Object.keys(options).length > 0 ? options : undefined;
}

function detectCurlShellKind(): CurlShellKind {
  const platformKey = process.platform === 'win32' ?
      'windows' :
      process.platform === 'darwin' ? 'osx' : 'linux';
  const terminalConfig = vscode.workspace.getConfiguration('terminal.integrated');
  const defaultProfile = terminalConfig.get<string>(`defaultProfile.${platformKey}`) || '';
  const profiles = terminalConfig.get<Record<string, any>>(`profiles.${platformKey}`) || {};
  const profile = defaultProfile ? profiles[defaultProfile] : undefined;
  const profilePath = Array.isArray(profile?.path) ?
      profile.path.join(' ') :
      typeof profile?.path === 'string' ? profile.path : '';
  const configuredShell = `${defaultProfile} ${profilePath} ${(vscode.env as any).shell || ''}`.toLowerCase();

  if (configuredShell.includes('powershell') || configuredShell.includes('pwsh')) {
    return 'powershell';
  }
  if (configuredShell.includes('cmd.exe') || configuredShell.endsWith(' cmd')) {
    return 'cmd';
  }
  if (configuredShell.includes('bash') || configuredShell.includes('zsh') ||
      configuredShell.includes('fish') || configuredShell.includes('/sh')) {
    return 'posix';
  }
  if (process.platform === 'win32') {
    return 'powershell';
  }
  return 'posix';
}

function parseCurlUrl(url: string): {hostname: string; port: string; protocol: string} | undefined {
  try {
    const parsed = new URL(url);
    return {
      hostname: parsed.hostname,
      port: parsed.port,
      protocol: parsed.protocol,
    };
  } catch {
    return undefined;
  }
}

export const messageReceived = async (
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument, mmtProvider: any) => {
  switch (message.command) {
    case 'loadDocumentContent':
      await file.handleLoadDocumentContent(webviewPanel, document, mmtProvider);
      break;

    case 'requestGitSnapshot':
      file.handleRequestGitSnapshot(message, webviewPanel, document);
      break;

    case 'requestThemeTokens':
      webviewPanel.webview.postMessage(
          buildThemeTokenMessage(
              typeof message.themeId === 'string' ? message.themeId : undefined,
              typeof message.themeName === 'string' ? message.themeName :
                                                     undefined));
      break;

    case 'updateDocumentContent':
      file.handleUpdateDocumentContent(message, document, mmtProvider);
      break;

    case 'saveContentAsMmt':
      await file.handleSaveContentAsMmt(message, document);
      break;

    case 'updateWorkspaceState':
      await handleUpdateWorkspaceState(message, mmtProvider);
      break;

    case 'loadWorkspaceState':
      handleLoadWorkspaceState(message, webviewPanel, mmtProvider);
      break;

    case 'reloadWorkspaceEnv':
      await loadWorkspaceEnvFile(mmtProvider.context, true);
      await refreshWorkspaceCertificatesFromEnvFile(mmtProvider.context);
      await vscode.commands.executeCommand('multimeter.environment.refresh');
      break;

    case 'getFileContent':
      await file.handleGetFileContent(
          message, webviewPanel, document, mmtProvider);
      break;

    case 'getFileAsDataUrl':
      await file.handleGetFileAsDataUrl(message, webviewPanel, document);
      break;

    case 'validateImports':
      await file.handleValidateImports(message, webviewPanel, document);
      break;

    case 'validateFilesExist':
      file.handleValidateFilesExist(message, webviewPanel, document);
      break;

    case 'getSuiteImportTree':
      await file.handleGetSuiteImportTree(message, webviewPanel, document);
      break;

    case 'getSuiteHierarchy': {
      const filename = typeof message?.filename === 'string' ? message.filename : '';
      const leafPrefix = typeof message?.leafPrefix === 'string' && message.leafPrefix ? message.leafPrefix : undefined;
      const maxDepth = typeof message?.maxDepth === 'number' && Number.isFinite(message.maxDepth) ?
          message.maxDepth :
          undefined;
      if (!filename) {
        webviewPanel.webview.postMessage({
          command: 'suiteHierarchyResult',
          requestId: message?.requestId,
          error: 'Missing filename',
        });
        break;
      }
      try {
        // Make it absolute for proper relative resolution.
        const filePath = isBundledSamplePath(filename) ?
            filename.trim() :
            path.resolve(path.dirname(document.uri.fsPath), filename);

        // Prefer the open suite's FileStore (shared with Start warmup).
        const openSuitePath = document.uri.fsPath;
        if (JSer.fileType(openSuitePath, document.getText()) === 'suite') {
          acquireSuiteSession({
            suitePath: openSuitePath,
            panelId: getPanelId(webviewPanel),
            rootText: document.getText(),
          });
        }
        const suiteStore = getSuiteFileStore(openSuitePath);

        // Fast path: re-stat nested deps only; skip reads/parsing when unchanged.
        const cachedTree = await peekFreshCachedHierarchy(filePath, leafPrefix, maxDepth);
        if (cachedTree) {
          webviewPanel.webview.postMessage({
            command: 'suiteHierarchyResult',
            requestId: message?.requestId,
            filename,
            suiteFilePath: filePath,
            tree: cachedTree,
          });
          break;
        }

        const loadRootText = async () => {
          if (suiteStore) {
            return suiteStore.get(filePath);
          }
          return file.readRelativeFileContent(document.uri.fsPath, filename);
        };
        const fileLoader = async (requestedPath: string) => {
          try {
            if (suiteStore) {
              return await suiteStore.get(requestedPath);
            }
            return await file.readFileContent(requestedPath);
          } catch {
            return '';
          }
        };

        const rawText = await loadRootText();
        const docType = JSer.fileType(filePath, rawText);

        if (docType === 'test' || docType === 'server') {
          let title: string|undefined;
          try {
            if (docType === 'test') {
              const testDoc = testParsePack.yamlToTest(rawText);
              if (typeof testDoc?.title === 'string' && testDoc.title.trim()) {
                title = testDoc.title.trim();
              }
            } else {
              const mockDoc = mockParsePack.yamlToMock(rawText);
              if (typeof mockDoc?.title === 'string' && mockDoc.title.trim()) {
                title = mockDoc.title.trim();
              }
            }
          } catch {
            // Ignore parsing errors
          }
          const {tree} = await getCachedTestHierarchyNode({
            filePath,
            leafPrefix,
            title,
            kind: docType,
          });
          webviewPanel.webview.postMessage({
            command: 'suiteHierarchyResult',
            requestId: message?.requestId,
            filename,
            suiteFilePath: filePath,
            tree,
          });
          break;
        }

        const {tree} = await getCachedSuiteHierarchy({
          suiteFilePath: filePath,
          leafPrefix,
          maxDepth,
          loadRootText: async () => rawText,
          fileLoader,
        });

        webviewPanel.webview.postMessage({
          command: 'suiteHierarchyResult',
          requestId: message?.requestId,
          filename,
          suiteFilePath: filePath,
          tree,
        });
      } catch (err: any) {
        webviewPanel.webview.postMessage({
          command: 'suiteHierarchyResult',
          requestId: message?.requestId,
          filename,
          error: err?.message || String(err),
        });
      }
      break;
    }

    case 'openRelativeFile':
      await file.handleOpenRelativeFile(message, document);
      break;
    case 'openUntitledMmt':
      await file.handleOpenUntitledMmt(message);
      break;
    case 'openExternalUrl':
      await file.handleOpenExternalUrl(message);
      break;
    case 'openOsFilePicker':
      await file.handleOpenOsFilePicker(message, webviewPanel, document);
      break;

    case 'runCurrentDocument':
      await run.handleRunCurrentDocument(
          message, webviewPanel, document, mmtProvider);
      break;

    case 'runSuite':
      await run.handleRunSuite(message, webviewPanel, document, mmtProvider);
      break;

    case 'stopSuiteRun':
      run.handleStopSuiteRun(message, webviewPanel, document, mmtProvider);
      break;

    case 'stopTestRun':
      run.handleStopTestRun(message, webviewPanel, document, mmtProvider);
      break;

    case 'pauseTestRun':
      run.handlePauseTestRun(message, webviewPanel, document, mmtProvider);
      break;

    case 'resumeTestRun':
      run.handleResumeTestRun(message, webviewPanel, document, mmtProvider);
      break;

    case 'showLogOutputChannel':
      run.showLogOutputChannel();
      break;

    case 'listFiles':
      file.handleListFiles(message, webviewPanel, document);
      break;

    case 'showPopupMessage':
      handleShowPopupMessage(message);
      break;

    case 'showModalDialog':
      await handleShowModalDialog(message, webviewPanel);
      break;


    case 'updateDocumentProblems':
      handleUpdateDocumentProblems(message, document, mmtProvider);
      break;

    case 'logToOutput':
      run.logToOutput(message.level, message.message);
      break;

    case 'runJSCode':
      await run.handleRunJSCode(message, webviewPanel, document);
      break;

    case 'network':
      handleNetworkMessage(message, webviewPanel, mmtProvider.context, undefined, document?.uri?.fsPath);
      break;

    case 'addHistory':
      handleAddHistory(message, mmtProvider);
      break;

    case 'openHistoryPanel':
      await vscode.commands.executeCommand('multimeter.history.show', {
        openLatest: !!message.openLatest,
      });
      break;

    case 'openEnvironmentPanel': {
      const variable =
          typeof message.variable === 'string' ? message.variable.trim() : '';
      if (variable) {
        await vscode.commands.executeCommand(
            'multimeter.environment.focusVariable', variable);
      } else {
        await vscode.commands.executeCommand('multimeter.environment.focus');
      }
      break;
    }

    case 'updateConfig':
      await handleUpdateConfig(message, mmtProvider);
      break;

    // Panels ask for the config when they mount, so a `config` message that was
    // posted before their listeners were attached is not lost.
    case 'requestConfig':
      try {
        webviewPanel.webview.postMessage(mmtProvider.getEditorConfigMessage());
      } catch {
      }
      break;

    case 'exportHtml':
      await file.handleExportHtml(message);
      break;

    case 'exportMarkdown':
      await file.handleExportMarkdown(message);
      break;

    case 'exportReport':
      await file.handleExportReport(
          message, document, extractEnvVarsForCurl(mmtProvider));
      break;

    case 'openMarkdownPreview':
      await file.handleOpenMarkdownPreview(message, mmtProvider);
      break;

    case 'copyCurlCommand':
      await handleCopyCurlCommand(message, document, mmtProvider);
      break;

    case 'runCurlCommand':
      await handleRunCurlCommand(message, document, mmtProvider);
      break;

    case 'runTestlightCommand':
      await handleRunTestlightCommand(document, mmtProvider);
      break;

    case 'startMock':
      try {
        await mockRunner.startMockServer(document, webviewPanel, mmtProvider);
      } catch (err: any) {
        // Error already shown to user in mockRunner
      }
      break;

    case 'startMockInPanel': {
      const panel = MockServerPanel.getInstance();
      if (!panel) {
        vscode.window.showErrorMessage('Mock Server panel is not available.');
        break;
      }
      try {
        await panel.startMmtFile(document.uri.fsPath);
      } catch (err: any) {
        vscode.window.showErrorMessage(
            `Could not start mock in panel: ${err?.message || err}`);
      }
      break;
    }

    case 'stopMock':
      mockRunner.stopMockServer(document.uri.toString());
      break;

    case 'mockStatus':
      webviewPanel.webview.postMessage({
        command: 'mockServerStatus',
        running: mockRunner.isRunning(document.uri.toString()),
      });
      break;

    case 'keepEditor':
      // Webview asks to pin a preview tab (e.g. unsaved UI input edits).
      keepMmtEditorSoon(document.uri);
      break;
  }
};
