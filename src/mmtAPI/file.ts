import {dataImportProcessor, markupConvertor, outputExtractor} from 'mmt-core';
const {parseYaml} = markupConvertor;
import type {ReportFormat} from 'mmt-core/data/CommonData';
import {findProjectRootSync, isProjectRootImport} from 'mmt-core/util/fileHelper';
import {splitNormalizedLines} from 'mmt-core/util/textLines';
import {brunoToTest, isBrunoFilePath} from 'mmt-core/parse/brunoParsePack';
import {httpToTest, isHttpFilePath} from 'mmt-core/parse/httpParsePack';
import {generateJunitXml} from 'mmt-core/report/junitXml';
import {generateMmtReport} from 'mmt-core/report/mmtReport';
import {generateReportHtml} from 'mmt-core/report/reportHtml';
import {generateReportMarkdown, generateReportMarkdownDetailed} from 'mmt-core/report/reportMarkdown';
import {resolveExportParams} from 'mmt-core/report/reportExportParams';
import type {CollectedResults, TestStepResult, TestRunResult} from 'mmt-core/report/reportCollector';
import type {TestStepStatus} from 'mmt-core/runner/runConfig';
import {yamlToSuite} from 'mmt-core/parse/suiteParsePack';
import * as path from 'path';
import * as vscode from 'vscode';
import * as fs from 'fs';

import {openUntitledMmtWithContent} from '../untitledGalleryMmt';
import {isBundledSamplePath, readBundledSample} from 'mmt-core/samples/bundledSamples';
import {sampleUri} from '../samples/sampleDocuments';
import {resolveWorkspaceEnvFilePath} from './network';
import {buildThemeTokenMessage} from '../themeTokenColors';
import {resolveSourceFormat} from '../mmtSourceFormat';
import {brunoWebviewExtras} from '../brunoCollection';
import {resolveGitCurrentSnapshot} from './gitCommitShort';
import {textMayNeedGitCurrentSnapshot} from 'mmt-core/tokens/Current';
import {JSer} from 'mmt-core';
import {acquireSuiteSession} from './suiteFileStore';
import {getPanelId} from './panelId';

const DEFAULT_OUTPUT_KEYS = Array.isArray(outputExtractor.DEFAULT_OUTPUT_KEYS) ?
  outputExtractor.DEFAULT_OUTPUT_KEYS : ['body', 'headers', 'cookies', 'status', 'duration'];

async function showExportedNotification(message: string, uri: vscode.Uri): Promise<void> {
  const ext = path.extname(uri.fsPath).toLowerCase();
  const action = await vscode.window.showInformationMessage(message, 'Open');
  if (action === 'Open') {
    if (ext === '.html' || ext === '.htm') {
      await vscode.env.openExternal(uri);
    } else {
      await vscode.commands.executeCommand('vscode.open', uri);
    }
  }
}

function findConfiguredProjectRoot(baseFilePath?: string): string|undefined {
  const envFile = resolveWorkspaceEnvFilePath(baseFilePath);
  if (envFile) {
    return path.dirname(envFile);
  }
  return undefined;
}

function findWorkspaceProjectRoot(): string|undefined {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return undefined;
  }
  // Prefer the first workspace folder; multi-root support could be added later.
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
  return findProjectRootSync(startPath, fs.existsSync, path.dirname, path.join)
      ?? findConfiguredProjectRoot(startPath)
      ?? findWorkspaceProjectRoot();
}

/**
 * Env file that anchors +/ imports for startPath.
 * Walks up for multimeter.mmt, then uses the same configured / workspace
 * fallback that +/ import resolution uses.
 */
export function resolveProjectRootEnvFilePath(startPath: string): string | undefined {
  if (!startPath) {
    return undefined;
  }
  const walkedRoot =
      findProjectRootSync(startPath, fs.existsSync, path.dirname, path.join);
  if (walkedRoot) {
    const multimeterFile = path.join(walkedRoot, 'multimeter.mmt');
    if (fs.existsSync(multimeterFile)) {
      return multimeterFile;
    }
    const envFile = path.join(walkedRoot, 'env.mmt');
    if (fs.existsSync(envFile)) {
      return envFile;
    }
  }
  const configuredFile = resolveWorkspaceEnvFilePath(startPath);
  if (configuredFile && fs.existsSync(configuredFile)) {
    return configuredFile;
  }
  const workspaceRoot = findWorkspaceProjectRoot();
  if (workspaceRoot) {
    const multimeterFile = path.join(workspaceRoot, 'multimeter.mmt');
    if (fs.existsSync(multimeterFile)) {
      return multimeterFile;
    }
    const envFile = path.join(workspaceRoot, 'env.mmt');
    if (fs.existsSync(envFile)) {
      return envFile;
    }
  }
  return undefined;
}

export async function openProjectRootEnvFile(startPath?: string): Promise<void> {
  if (!startPath) {
    vscode.window.showWarningMessage(
        'Open a Multimeter file to locate its project environment file.');
    return;
  }
  const envFile = resolveProjectRootEnvFilePath(startPath);
  if (!envFile || !fs.existsSync(envFile)) {
    vscode.window.showWarningMessage(
        'No project environment file found. Add multimeter.mmt at the project root so +/ imports can resolve.');
    return;
  }
  const uri = vscode.Uri.file(envFile);
  try {
    await vscode.commands.executeCommand(
        'vscode.openWith', uri, 'mmt.editor', {preview: false});
  } catch (err) {
    try {
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, {preview: false});
    } catch {
      vscode.window.showErrorMessage(
          `Failed to open project environment file ${envFile}: ${err}`);
    }
  }
}

/**
 * Resolve an import path that may be relative or use +/ project root prefix.
 * @param basePath The path of the file containing the import
 * @param importPath The import path (e.g., "./foo.mmt" or "+/apis/bar.mmt")
 * @param projectRoot Optional project root for +/ imports (will be auto-detected if not provided)
 * @returns Absolute path to the imported file
 */
function resolveImportPath(basePath: string, importPath: string, projectRoot?: string): string {
  const trimmed = (importPath || '').trim();
  if (isBundledSamplePath(trimmed)) {
    return trimmed;
  }

  // Handle +/ project root imports
  if (trimmed.startsWith('+/')) {
    const root = projectRoot ?? findProjectRoot(basePath);
    if (!root) {
      throw new Error(
          `Cannot resolve "+/" import (${trimmed}): multimeter.mmt not found while walking up from ${basePath}`);
    }
    const relativePart = trimmed.slice(2); // Remove '+/'
    return path.join(root, relativePart);
  }
  
  // Regular relative path
  return path.resolve(path.dirname(basePath), trimmed);
}

function normalizeWebviewPath(inputPath: string): string {
  const raw = (inputPath || '').trim();
  if (!raw) {
    return raw;
  }

  // Webview can send percent-encoded Windows drive paths like `/c%3A/foo/bar.mmt`.
  // Decode (best-effort) before other handling.
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
  }

  // Allow file URIs coming from webview links.
  // `vscode.Uri.parse(...).fsPath` is the most reliable way to get a platform path.
  if (/^file:/i.test(decoded)) {
    try {
      return vscode.Uri.parse(decoded).fsPath;
    } catch {
      return decoded;
    }
  }

  // Treat `/C:/...` (or `/c:/...`) as `C:/...` on Windows.
  if (process.platform === 'win32') {
    const m = decoded.match(/^\/([a-zA-Z]):[\\/]/);
    if (m) {
      return decoded.slice(1);
    }
  }

  return decoded;
}

export function handleUpdateDocumentContent(
    message: any, document: vscode.TextDocument, mmtProvider: any) {
  mmtProvider.updateTextDocument(document, message.text);
}

export async function handleSaveContentAsMmt(
    message: any, document: vscode.TextDocument) {
  const text = typeof message?.text === 'string' ? message.text : '';
  if (!text.trim()) {
    vscode.window.showWarningMessage('No MMT content to save.');
    return;
  }
  const parsed = path.parse(document.uri.fsPath);
  const defaultUri = vscode.Uri.file(path.join(parsed.dir, `${parsed.name}.mmt`));
  const target = await vscode.window.showSaveDialog({
    defaultUri,
    filters: {MMT: ['mmt']},
    saveLabel: 'Save as MMT',
  });
  if (!target) {
    return;
  }
  await vscode.workspace.fs.writeFile(target, Buffer.from(text, 'utf8'));
  await vscode.commands.executeCommand(
      'vscode.openWith', target, 'mmt.editor', {preview: false});
}

export async function readFileContent(filename: string): Promise<string> {
  const sample = readBundledSample(filename);
  if (sample !== undefined) {
    return sample;
  }
  try {
    // filename should be a filesystem path here
    const document =
        await vscode.workspace.openTextDocument(vscode.Uri.file(filename));
    return document.getText();
  } catch (err) {
    // Error will be handled by caller
    throw err;
  }
}

export async function readRelativeFileContent(
    openFilePath: string, relativePath: string): Promise<string> {
  // Some webview callers can accidentally send null/undefined here. Fall back
  // to the current document path to avoid path.resolve(...) throwing.
  const safeRelativePath =
      typeof relativePath === 'string' ? relativePath : openFilePath;
  const normalized = normalizeWebviewPath(safeRelativePath);
  const absolutePath = resolveImportPath(openFilePath, normalized);
  return await readFileContent(absolutePath);
}

/** Read a relative path as raw bytes (for format: binary request bodies). */
export async function readRelativeFileBinary(
    openFilePath: string, relativePath: string): Promise<Buffer> {
  const safeRelativePath =
      typeof relativePath === 'string' ? relativePath : openFilePath;
  const normalized = normalizeWebviewPath(safeRelativePath);
  const absolutePath = resolveImportPath(openFilePath, normalized);
  const sample = readBundledSample(absolutePath);
  if (sample !== undefined) {
    return Buffer.from(sample, 'utf8');
  }
  return await fs.promises.readFile(absolutePath);
}


export async function handleLoadDocumentContent(
    webviewPanel: vscode.WebviewPanel, document: vscode.TextDocument,
    mmtProvider: any) {
  // Resolve project root for +/ imports (same logic used by run)
  const projectRoot = findProjectRoot(document.uri.fsPath);
  const content = document.getText();
  const sourceFormat = resolveSourceFormat(content, document.uri.fsPath);
  // Inject only when the file references git current tokens (skip costly git on open).
  const gitSnapshot = textMayNeedGitCurrentSnapshot(content) ?
      resolveGitCurrentSnapshot(projectRoot || path.dirname(document.uri.fsPath)) :
      undefined;

  // Send document data to the current panel
  webviewPanel.webview.postMessage({
    command: 'viewDocumentContent',
    uri: document.uri.toString(),
    content,
    projectRoot,
    gitSnapshot,
    ...brunoWebviewExtras(sourceFormat, document.uri.fsPath),
  });

  // Suite open: show file first (above), then warm FileStore + full hierarchy in
  // background. Start joins the same pipeline; closing the panel clears RAM.
  try {
    if (JSer.fileType(document.uri.fsPath, content) === 'suite') {
      acquireSuiteSession({
        suitePath: document.uri.fsPath,
        panelId: getPanelId(webviewPanel),
        rootText: content,
        projectRoot,
      });
    }
  } catch {
    // ignore warmup kick failures — open must stay instant
  }

  // Send theme token colors with document load (avoids race with early theme post).
  try {
    webviewPanel.webview.postMessage(buildThemeTokenMessage());
  } catch {
  }

  // Send initial configuration values (e.g., body auto format)
  try {
    webviewPanel.webview.postMessage(mmtProvider.getEditorConfigMessage());
  } catch {
  }
}

/** Live git snapshot so the API Tester can mint git `c:` tokens with other r:/c: tokens. */
export function handleRequestGitSnapshot(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  const projectRoot = findProjectRoot(document.uri.fsPath);
  const snapshot =
      resolveGitCurrentSnapshot(projectRoot || path.dirname(document.uri.fsPath));
  webviewPanel.webview.postMessage({
    command: 'gitSnapshotResult',
    requestId: message?.requestId,
    snapshot,
  });
}

export async function handleGetFileContent(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument, mmtProvider: any) {
  // Cancel previous error timer
  const prevTimeout = mmtProvider.fileReadTimeouts.get(webviewPanel);
  if (prevTimeout) {
    clearTimeout(prevTimeout);
  }

  try {
    const content =
        await readRelativeFileContent(document.uri.fsPath, message.filename);
    webviewPanel.webview.postMessage(
      {command: 'fileContent', requestId: message.requestId, content, filename: message.filename});
  } catch (err) {
    // Always send error back so the webview promise can reject
    webviewPanel.webview.postMessage(
      {command: 'fileContent', requestId: message.requestId, error: String((err as any)?.message || err), filename: message.filename});

    // Skip popup for silent reads (e.g. ref description resolution)
    if (message.silent) { return; }

    // Delay only the error
    const timeout = setTimeout(() => {
      const rawMsg = (err as any)?.message || String(err);
      if (typeof message?.filename === 'string' && message.filename.trim().startsWith('+/')) {
        vscode.window.showErrorMessage(
            `Failed to read file ${message.filename}: multimeter.mmt not found. Add multimeter.mmt in your project root (or a parent folder) to enable +/ imports.`);
      } else if (typeof rawMsg === 'string' && rawMsg.includes('Cannot resolve "+/" import')) {
        vscode.window.showErrorMessage(
            `Failed to read file ${message.filename}: ${rawMsg}`);
      } else {
        vscode.window.showErrorMessage(`Failed to read file ${message.filename}`);
      }
      mmtProvider.fileReadTimeouts.delete(webviewPanel);
    }, 1000);

    mmtProvider.fileReadTimeouts.set(webviewPanel, timeout);
  }
}


export async function handleGetFileAsDataUrl(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  try {
    const absolutePath = resolveImportPath(document.uri.fsPath, message.filename);
    const data =
        await vscode.workspace.fs.readFile(vscode.Uri.file(absolutePath));
    // naive mime detection by extension
    const ext = (path.extname(absolutePath) || '').toLowerCase();
    const mime = ext === '.png'           ? 'image/png' :
        ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' :
        ext === '.svg'                    ? 'image/svg+xml' :
        ext === '.gif'                    ? 'image/gif' :
                                            'application/octet-stream';
    const base64 = Buffer.from(data).toString('base64');
    const dataUrl = `data:${mime};base64,${base64}`;
    webviewPanel.webview.postMessage({
      command: 'fileDataUrl',
      filename: message.filename,
      dataUrl,
    });
  } catch (err) {
    webviewPanel.webview.postMessage({
      command: 'fileDataUrl',
      filename: message.filename,
      error: String(err)
    });
  }
}


export async function handleValidateImports(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  const imports = message?.imports;
  const importEntries = imports && typeof imports === 'object' ? imports : {};
  const missing: Array<{alias: string; path: string}> = [];
  const apiInputsByAlias: Record<string, string[]> = {};
  const apiOutputsByAlias: Record<string, string[]> = {};
  const includeInputs = !!message?.includeInputs;
  const projectRoot = findProjectRoot(document.uri.fsPath);
  for (const [alias, relativePath] of Object.entries(importEntries)) {
    if (typeof alias !== 'string') {
      continue;
    }
    if (typeof relativePath !== 'string' || !relativePath.trim()) {
      continue;
    }
    const absolutePath = resolveImportPath(document.uri.fsPath, relativePath, projectRoot);
    const sampleText = readBundledSample(absolutePath);
    if (sampleText === undefined && !fs.existsSync(absolutePath)) {
      missing.push({alias, path: relativePath});
      continue;
    }

    if (includeInputs) {
      try {
        const text = sampleText ?? Buffer.from(
            await vscode.workspace.fs.readFile(vscode.Uri.file(absolutePath))).toString('utf8');
        const js: any = isHttpFilePath(absolutePath) ? httpToTest(text, absolutePath) :
          isBrunoFilePath(absolutePath) ? brunoToTest(text, absolutePath) : parseYaml(text);
        const inputsObj = js && js.inputs;
        if (inputsObj && typeof inputsObj === 'object' &&
            !Array.isArray(inputsObj)) {
          apiInputsByAlias[alias] = Object.keys(inputsObj);
        } else {
          apiInputsByAlias[alias] = [];
        }
        const outputsObj = js && js.outputs;
        const userOutputKeys = outputsObj && typeof outputsObj === 'object' &&
            !Array.isArray(outputsObj) ? Object.keys(outputsObj) : [];
        if (js?.type === 'api') {
          apiOutputsByAlias[alias] = [...new Set([...DEFAULT_OUTPUT_KEYS, ...userOutputKeys])];
        } else if (userOutputKeys.length > 0) {
          apiOutputsByAlias[alias] = userOutputKeys;
        } else {
          apiOutputsByAlias[alias] = [];
        }
      } catch {
        apiInputsByAlias[alias] = [];
      }
    }
  }
  webviewPanel.webview.postMessage({
    command: 'importValidationResult',
    requestId: message?.requestId,
    missing,
    apiInputsByAlias: includeInputs ? apiInputsByAlias : undefined,
    apiOutputsByAlias: includeInputs ? apiOutputsByAlias : undefined,
  });
}

type SuiteTreeNodeInfo = {
  path: string;
  absPath?: string;
  docType: 'suite' | 'test' | 'api' | 'env' | 'doc' | 'unknown' | 'missing';
  items?: string[];
  mode?: string;
  cycle?: boolean;
  error?: string;
};

export async function handleGetSuiteImportTree(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  const entries = Array.isArray(message?.entries) ? message.entries : [];
  const maxDepth = typeof message?.maxDepth === 'number' ? message.maxDepth : 10;
  const rootAbs = document.uri.fsPath;
  const projectRoot = findProjectRoot(rootAbs);

  const visited = new Set<string>();

  const resolveAbs = (rel: string): string => {
    return resolveImportPath(rootAbs, rel, projectRoot);
  };

  const detectType = (text: string, filePath = ''): SuiteTreeNodeInfo['docType'] => {
    if (isHttpFilePath(filePath) || isBrunoFilePath(filePath)) {
      return 'test';
    }
    try {
      const js: any = parseYaml(text);
      const t = js?.type;
      if (t === 'suite' || t === 'test' || t === 'api' || t === 'env' || t === 'doc') {
        return t;
      }
      return 'unknown';
    } catch {
      return 'unknown';
    }
  };

  const readAndExtract = async (relPath: string, depth: number): Promise<SuiteTreeNodeInfo> => {
    const abs = resolveAbs(relPath);
    if (!fs.existsSync(abs)) {
      return { path: relPath, absPath: abs, docType: 'missing' };
    }
    if (visited.has(abs)) {
      return { path: relPath, absPath: abs, docType: 'unknown', cycle: true };
    }
    if (depth > maxDepth) {
      return { path: relPath, absPath: abs, docType: 'unknown', error: 'maxDepth' };
    }
    visited.add(abs);
    try {
      const raw = await vscode.workspace.fs.readFile(vscode.Uri.file(abs));
      const text = Buffer.from(raw).toString('utf8');
      const docType = detectType(text, abs);
      if (docType === 'suite') {
        const js: any = parseYaml(text);
        const items: any[] = Array.isArray(js?.items)
          ? js.items
          : (Array.isArray(js?.tests) ? js.tests : []);
        const strings = items.filter(t => typeof t === 'string').map(t => String(t));
        const mode = js?.mode === 'sequential' || js?.mode === 'parallel' ? js.mode : undefined;
        return { path: relPath, absPath: abs, docType, items: strings, mode };
      }
      return { path: relPath, absPath: abs, docType };
    } catch (err: any) {
      return { path: relPath, absPath: abs, docType: 'unknown', error: err?.message || String(err) };
    }
  };

  const results: Record<string, SuiteTreeNodeInfo> = {};
  for (const rel of entries) {
    if (typeof rel !== 'string' || !rel.trim()) {
      continue;
    }
    results[rel] = await readAndExtract(rel, 0);
  }

  webviewPanel.webview.postMessage({
    command: 'suiteImportTreeResult',
    requestId: message?.requestId,
    results,
  });
}

/** `type: server` lookups, keyed by absolute path, stamped with size+mtime. */
const serverDocTypeCache = new Map<string, {stamp: string; isServer: boolean}>();

/** Cheap `type: server` check for a referenced file; re-reads only on change. */
function isServerDocument(absolutePath: string): boolean {
  if (!absolutePath.toLowerCase().endsWith('.mmt')) {
    return false;
  }
  let stamp: string;
  try {
    const stat = fs.statSync(absolutePath);
    stamp = `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return false;
  }
  const cached = serverDocTypeCache.get(absolutePath);
  if (cached && cached.stamp === stamp) {
    return cached.isServer;
  }
  let isServer = false;
  try {
    isServer = /^\s*type\s*:\s*server\b/m.test(fs.readFileSync(absolutePath, 'utf8'));
  } catch {
    isServer = false;
  }
  serverDocTypeCache.set(absolutePath, {stamp, isServer});
  return isServer;
}

export function handleValidateFilesExist(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  const files = Array.isArray(message?.files) ? message.files : [];
  const existing: string[] = [];
  const missing: string[] = [];
  const servers: string[] = [];
  const projectRoot = findProjectRoot(document.uri.fsPath);
  for (const relativePath of files) {
    if (typeof relativePath !== 'string' || !relativePath.trim()) {
      continue;
    }
    const absolutePath = resolveImportPath(document.uri.fsPath, relativePath, projectRoot);
    const sampleText = readBundledSample(absolutePath);
    if (sampleText !== undefined || fs.existsSync(absolutePath)) {
      existing.push(relativePath);
      if (sampleText !== undefined ?
          /^\s*type\s*:\s*server\b/m.test(sampleText) :
          isServerDocument(absolutePath)) {
        servers.push(relativePath);
      }
    } else {
      missing.push(relativePath);
    }
  }
  webviewPanel.webview.postMessage({
    command: 'validateFilesExistResult',
    requestId: message?.requestId,
    existing,
    missing,
    servers,
  });
}

export async function handleOpenRelativeFile(
    message: any, document: vscode.TextDocument) {
  const projectRoot = findProjectRoot(document.uri.fsPath);
  const filename = normalizeWebviewPath(typeof message.filename === 'string' ? message.filename : '');
  const absolutePath = isBundledSamplePath(filename) ?
      filename.trim() :
      path.isAbsolute(filename) ?
      filename :
      resolveImportPath(document.uri.fsPath, filename, projectRoot);
  const uri = sampleUri(absolutePath) ?? vscode.Uri.file(absolutePath);
  const pathLower: string = absolutePath.toLowerCase();
  const fragment: string | undefined = typeof message.fragment === 'string' ? message.fragment : undefined;
  const newTab = !!message.newTab;
  const viewColumn = newTab ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active;
  try {
    // Prefer opening with our custom MMT editor when the file is an
    // .mmt
    if (pathLower.endsWith('.mmt')) {
      await vscode.commands.executeCommand(
          'vscode.openWith', uri, 'mmt.editor', {preview: false, viewColumn});
    } else {
      await vscode.commands.executeCommand('vscode.open', uri, {viewColumn});
    }

    // If a fragment (heading slug) was provided, scroll to it
    if (fragment) {
      await scrollToHeading(absolutePath, fragment);
    }

  } catch (err) {
    // Fallback to default text editor if custom opening fails
    try {
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, {preview: false});
      if (fragment) {
        await scrollToHeading(absolutePath, fragment);
      }
    } catch (e2) {
      vscode.window.showErrorMessage(
          `Failed to open file ${message.filename}: ${err}`);
    }
  }
}

export async function handleOpenUntitledMmt(message: any): Promise<void> {
  const content = typeof message?.content === 'string' ? message.content : '';
  const suggestedName =
      typeof message?.suggestedName === 'string' ? message.suggestedName : undefined;
  const newTab = !!message?.newTab;
  await openUntitledMmtWithContent(content, {
    suggestedName,
    viewColumn: newTab ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
  });
}

export async function handleOpenExternalUrl(message: any): Promise<void> {
  const raw = typeof message?.url === 'string' ? message.url.trim() : '';
  if (!raw) {
    return;
  }
  let uri: vscode.Uri;
  try {
    uri = vscode.Uri.parse(raw, true);
  } catch {
    vscode.window.showErrorMessage(`Invalid URL: ${raw}`);
    return;
  }
  if (uri.scheme !== 'http' && uri.scheme !== 'https') {
    vscode.window.showErrorMessage(`Only http(s) URLs can be opened: ${raw}`);
    return;
  }
  await vscode.env.openExternal(uri);
}

/**
 * Scroll the active editor to a heading matching the given fragment slug.
 * Fragment slugs follow GitHub-style: lowercase, spaces→dashes, leading `-`
 * for special chars.
 */
async function scrollToHeading(filePath: string, fragment: string) {
  try {
    const uri = vscode.Uri.file(filePath);
    const doc = await vscode.workspace.openTextDocument(uri);
    const text = doc.getText();
    const lines = splitNormalizedLines(text);
    const slug = fragment.toLowerCase().replace(/^-/, '');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line);
      if (!headingMatch) { continue; }
      const headingText = headingMatch[2];
      // GitHub-style slug: lowercase, strip non-alphanumeric except spaces/dashes,
      // replace spaces with dashes
      const headingSlug = headingText
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
      if (headingSlug === slug) {
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.uri.fsPath === filePath) {
          const pos = new vscode.Position(i, 0);
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(
            new vscode.Range(pos, pos),
            vscode.TextEditorRevealType.AtTop,
          );
        }
        return;
      }
    }
  } catch {
    // Silently ignore — the file is already open, just can't scroll
  }
}

export function handleListFiles(
    message: any, webviewPanel: vscode.WebviewPanel,
    document: vscode.TextDocument) {
  const {folder, recursive} = message;
  const docDir = path.dirname(document.uri.fsPath);
  const folderStr = String(folder ?? '');
  let folderPath: string;
  let projectRoot: string | undefined;
  let useProjectRootPaths = false;

  if (isProjectRootImport(folderStr)) {
    projectRoot = findProjectRoot(document.uri.fsPath);
    if (!projectRoot) {
      webviewPanel.webview.postMessage(
          {command: 'listFilesResult', folder, files: []});
      return;
    }
    const relativePart = folderStr.slice(2);
    folderPath = path.resolve(projectRoot, relativePart || '.');
    useProjectRootPaths = true;
  } else {
    folderPath = path.resolve(docDir, folderStr);
  }

  const results: string[] = [];
  const walk = (dir: string) => {
    try {
      const items = fs.readdirSync(dir, {withFileTypes: true});
      for (const it of items) {
        const full = path.join(dir, it.name);
        if (it.isDirectory()) {
          if (recursive) {
            walk(full);
          }
        } else if (it.isFile()) {
          if (dataImportProcessor.isImportAutocompletePath(full)) {
            let rel: string;
            if (useProjectRootPaths && projectRoot) {
              rel = '+/' + path.relative(projectRoot, full).split(path.sep).join('/');
            } else {
              rel = path.relative(docDir, full).split(path.sep).join('/');
            }
            results.push(rel);
          }
        }
      }
    } catch {
    }
  };
  try {
    walk(folderPath);
  } catch {
  }
  webviewPanel.webview.postMessage(
      {command: 'listFilesResult', folder, files: results});
}

export async function handleOpenMarkdownPreview(
    message: any, mmtProvider: any) {
  const {markdown, title} = message as {markdown?: string, title?: string};
  try {
    const folder = vscode.Uri.joinPath(
        mmtProvider.context.globalStorageUri, 'md-previews');
    // Ensure directory exists
    try {
      await vscode.workspace.fs.createDirectory(folder);
    } catch {
    }
    const safe =
        String(title || 'documentation').replace(/[^a-z0-9._-]+/gi, '_');
    const file = vscode.Uri.joinPath(folder, `${safe}-${Date.now()}.md`);
    await vscode.workspace.fs.writeFile(
        file, Buffer.from(String(markdown || ''), 'utf8'));
    await vscode.commands.executeCommand('markdown.showPreviewToSide', file);
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to open Markdown preview: ${err}`);
  }
}

export async function handleExportHtml(message: any) {
  const {html, title} = message;
  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(`${title}.html`),
    filters: {'HTML files': ['html']}
  });
  if (uri) {
    await vscode.workspace.fs.writeFile(uri, Buffer.from(html, 'utf8'));
    await showExportedNotification(`Exported to ${path.basename(uri.fsPath)}`, uri);
  }
}

export async function handleExportMarkdown(message: any) {
  const {markdown, title} = message;
  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(`${title || 'documentation'}.md`),
    filters: {'Markdown files': ['md', 'markdown']}
  });
  if (uri) {
    await vscode.workspace.fs.writeFile(
        uri, Buffer.from(markdown ?? '', 'utf8'));
    await showExportedNotification(`Exported to ${path.basename(uri.fsPath)}`, uri);
  }
}

const reportSerializers: Record<ReportFormat, (r: CollectedResults, o?: {
  projectRoot?: string;
  gitCommit?: string;
  gitBranch?: string;
  gitTag?: string;
  exportParams?: Record<string, string | number | boolean>;
}) => string> = {
  junit: generateJunitXml,
  mmt: generateMmtReport,
  html: generateReportHtml,
  md: generateReportMarkdown,
  'md-detailed': generateReportMarkdownDetailed,
};

function resolveDocumentExportParams(
    document: vscode.TextDocument,
    envVars: Record<string, unknown> = {},
): Record<string, string | number | boolean> | undefined {
  try {
    const raw = document.getText();
    const type = String(parseYaml(raw)?.type || '').trim();
    if (type !== 'suite') {
      return undefined;
    }
    const suite = yamlToSuite(raw);
    return resolveExportParams(suite.params, envVars);
  } catch {
    return undefined;
  }
}

const reportDefaults: Record<ReportFormat, {name: string; filters: Record<string, string[]>}> = {
  junit: {name: 'test-results.xml', filters: {'JUnit XML': ['xml']}},
  mmt: {name: 'test-results.mmt', filters: {'MMT Report': ['mmt']}},
  html: {name: 'test-results.html', filters: {'HTML': ['html']}},
  md: {name: 'test-results.md', filters: {'Markdown': ['md', 'markdown']}},
  'md-detailed': {name: 'test-results-detailed.md', filters: {'Markdown': ['md', 'markdown']}},
};

function exportStepStatus(status: any): TestStepStatus {
  if (status === 'failed' || status === 'cancelled' || status === 'passed') {
    return status;
  }
  return 'passed';
}

function exportRunResult(status: any): TestRunResult['result'] {
  if (status === 'failed' || status === 'cancelled' || status === 'passed' || status === 'skipped') {
    return status;
  }
  return 'failed';
}

function mapExportStepReports(reports: any[]): TestStepResult[] {
  return (Array.isArray(reports) ? reports : []).map((r: any, i: number) => ({
    stepIndex: r.stepIndex ?? i,
    stepType: r.stepType === 'assert' ? 'assert' as const : r.stepType === 'debug' ? 'debug' as const : 'check' as const,
    status: exportStepStatus(r.status),
    title: r.title,
    details: r.details,
    expects: Array.isArray(r.expects) ? r.expects.map((e: any) => ({
      comparison: e.comparison || '',
      actual: e.actual,
      expected: e.expected,
      similarity: typeof e.similarity === 'number' ? e.similarity : undefined,
      count: typeof e.count === 'number' ? e.count : undefined,
      status: exportStepStatus(e.status),
    })) : [],
    timestamp: r.timestamp || 0,
  }));
}

function webviewDataToCollectedResults(data: any): CollectedResults {
  // Test view sends: { type: 'test', stepReports, runState, outputs, filePath }
  if (data.type === 'test' && Array.isArray(data.stepReports)) {
    const finishedAt = typeof data.finishedAt === 'number'
      ? data.finishedAt
      : typeof data.startedAt === 'number' && typeof data.durationMs === 'number'
        ? data.startedAt + data.durationMs
        : undefined;
    const runResult = exportRunResult(data.runState);
    const run: TestRunResult = {
      runId: 'export',
      filePath: data.filePath,
      displayName: data.testTitle || (data.filePath ? path.basename(data.filePath) : undefined),
      result: runResult,
      steps: mapExportStepReports(data.stepReports),
      outputs: data.outputs,
      durationMs: data.durationMs ?? undefined,
    };
    return {
      type: 'test',
      suiteRun: typeof data.startedAt === 'number' ? {
        runId: 'export',
        startedAt: data.startedAt,
        finishedAt,
        success: runResult === 'passed' || runResult === 'skipped',
        totalRunnable: 1,
        testRuns: [run],
        durationMs: data.durationMs ?? undefined,
        suiteTitle: data.testTitle,
        suitePath: data.filePath ? path.basename(data.filePath) : undefined,
      } : undefined,
      testRuns: [run],
    };
  }

  // Suite/loadtest views send: { type: 'suite'|'loadtest', leafReportsById, leafRunStateById, displayNameById, ... }
  if ((data.type === 'suite' || data.type === 'loadtest') && (data.leafReportsById || data.leafRunStateById)) {
    const isLoadTest = data.type === 'loadtest';
    const finishedAt = typeof data.finishedAt === 'number'
      ? data.finishedAt
      : typeof data.startedAt === 'number' && typeof data.durationMs === 'number'
        ? data.startedAt + data.durationMs
        : undefined;
    const displayNameById: Record<string, string> = data.displayNameById || {};
    const leafReportsById = data.leafReportsById || {};
    const leafRunStateById = data.leafRunStateById || {};
    // Include skipped leaves that have run state but no step reports.
    const allIds = Array.from(new Set([
      ...Object.keys(leafReportsById),
      ...Object.keys(leafRunStateById),
    ]));
    const testRuns: TestRunResult[] = allIds.map((id) => {
      const steps = mapExportStepReports(leafReportsById[id] || []);
      return {
        runId: id,
        id,
        displayName: displayNameById[id] || undefined,
        result: exportRunResult(leafRunStateById[id]),
        steps,
      };
    });
    return {
      type: isLoadTest ? 'loadtest' : 'suite',
      suiteRun: {
        runId: 'export',
        startedAt: typeof data.startedAt === 'number' ? data.startedAt : Date.now(),
        finishedAt,
        success: data.suiteRunState === 'passed' || data.suiteRunState === 'skipped',
        totalRunnable: testRuns.length,
        testRuns,
        durationMs: data.durationMs ?? undefined,
        suiteTitle: data.suiteName ?? undefined,
        suitePath: data.filePath ? path.basename(data.filePath) : undefined,
      },
      testRuns,
      load: isLoadTest ? {
        ...(data.load || {}),
        tool: 'multimeter',
        scenario: data.suiteName ?? undefined,
        test: data.load?.test,
        config: data.load?.config || {
          threads: data.load?.threads,
          repeat: data.load?.repeat,
          rampup: data.load?.rampup,
        },
        summary: data.load?.summary,
      } : undefined,
    };
  }

  // Fallback: empty
  return {type: 'test', testRuns: []};
}

export async function handleExportReport(
    message: any,
    document: vscode.TextDocument,
    envVars: Record<string, unknown> = {},
) {
  try {
    const format = message.format as ReportFormat;
    if (!reportSerializers[format]) {
      vscode.window.showWarningMessage(`Unknown report format: ${format}`);
      return;
    }
    const results = webviewDataToCollectedResults(message.data || {});
    const projectRoot = findProjectRoot(document.uri.fsPath);
    const git = resolveGitCurrentSnapshot(projectRoot || path.dirname(document.uri.fsPath));
    const exportParams = resolveDocumentExportParams(document, envVars);
    const content = reportSerializers[format](results, {
      projectRoot,
      gitCommit: git.commit,
      gitBranch: git.branch,
      gitTag: git.tag,
      exportParams,
    });
    const defaults = reportDefaults[format];
    const docDir = path.dirname(document.uri.fsPath);
    const uri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(path.join(docDir, defaults.name)),
      filters: defaults.filters,
    });
    if (uri) {
      await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
      await showExportedNotification(`Report exported to ${path.basename(uri.fsPath)}`, uri);
    }
  } catch (err: any) {
    const msg = err?.message || String(err);
    vscode.window.showErrorMessage(`Failed to export report: ${msg}`);
  }
}

function normalizeFilters(filters: any): Record<string, string[]>|undefined {
  if (!filters) {
    return undefined;
  }
  // Already in vscode shape
  if (typeof filters === 'object' && !Array.isArray(filters)) {
    // ensure all values are arrays of strings
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(filters)) {
      if (typeof v === 'string') {
        out[k] = [v];
      } else if (Array.isArray(v)) {
        out[k] = v.map(String);
      }
    }
    return Object.keys(out).length ? out : undefined;
  }

  // Array shapes: either ['.mmt', 'json'] or [{name, extensions: []}]
  if (Array.isArray(filters)) {
    if (filters.length === 0) {
      return undefined;
    }
    // array of strings
    if (filters.every(f => typeof f === 'string')) {
      return {'Files': (filters as string[]).map(s => s.replace(/^\./, ''))};
    }
    // array of objects {name, extensions}
    const out: Record<string, string[]> = {};
    for (const item of filters) {
      if (!item) {
        continue;
      }
      const name = String(item.name || item.label || 'Files');
      const exts =
          Array.isArray(item.extensions) ? item.extensions.map(String) : [];
      if (!out[name]) {
        out[name] = [];
      }
      out[name].push(...exts.map((ex: string) => ex.replace(/^\./, '')));
    }
    return Object.keys(out).length ? out : undefined;
  }

  return undefined;
}

/**
 * Opens an OS file picker and returns the selected paths back to the webview.
 * message: { requestId?, filters?, defaultPath?, canSelectMany?, openLabel?,
 * callbackCommand? }
 */
export async function handleOpenOsFilePicker(
    message: any, webviewPanel?: vscode.WebviewPanel,
    document?: vscode.TextDocument, mmtProvider?: any) {
  try {
    const requestId = message?.requestId;
    const canSelectMany = !!message?.canSelectMany;
    const canSelectFolders = !!message?.canSelectFolders;
    const openLabel =
        typeof message?.openLabel === 'string' ? message.openLabel : undefined;
    const filters = normalizeFilters(message?.filters);

    let defaultUri: vscode.Uri|undefined;
    if (typeof message?.defaultPath === 'string' && message.defaultPath) {
      try {
        // Accept file:// URIs or plain paths
        const p = String(message.defaultPath);
        if (/^file:\/\//i.test(p)) {
          const fp = p.replace(/^file:\/\/+/, '/');
          defaultUri = vscode.Uri.file(fp);
        } else {
          defaultUri = vscode.Uri.file(p);
        }
      } catch {
        defaultUri = undefined;
      }
    } else if (document && document.uri && document.uri.fsPath) {
      defaultUri = vscode.Uri.file(path.dirname(document.uri.fsPath));
    }

    const uri = await vscode.window.showOpenDialog({
      // Allow selecting files always; optionally allow folders as well
      canSelectFiles: true,
      canSelectMany,
      canSelectFolders,
      openLabel,
      defaultUri,
      filters,
    });

    if (!webviewPanel) {
      // No webview to return to — if a callback command is provided, call it
      if (!uri || uri.length === 0) {
        if (message?.callbackCommand) {
          await vscode.commands.executeCommand(
              message.callbackCommand, {requestId, cancelled: true});
          return;
        }
        return;
      }
      if (message?.callbackCommand) {
        const paths = uri.map(u => u.fsPath);
        await vscode.commands.executeCommand(message.callbackCommand, {
          requestId,
          paths,
          path: paths.length === 1 ? paths[0] : undefined,
        });
      }
      return;
    }

    if (!uri || uri.length === 0) {
      webviewPanel.webview.postMessage({
        command: 'osFilePickerResult',
        requestId,
        cancelled: true,
      });
      return;
    }

    const paths = uri.map(u => u.fsPath);
    webviewPanel.webview.postMessage({
      command: 'osFilePickerResult',
      requestId,
      filePath: paths.length === 1 ? paths[0] : undefined,
      filePaths: paths,
    });
  } catch (err) {
    const requestId = message?.requestId;
    if (message?.callbackCommand) {
      try {
        await vscode.commands.executeCommand(message.callbackCommand, {
          requestId,
          error: String(err),
        });
        return;
      } catch {
      }
    }
    if (webviewPanel) {
      webviewPanel.webview.postMessage({
        command: 'osFilePickerResult',
        requestId,
        error: String(err),
      });
    }
  }
}