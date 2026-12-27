import {detectImportSource, isSpecSourceKind} from 'mmt-core/convert/importConvertor';
import {connectionTracker} from 'mmt-core/network/networkCoreNode';
import * as vscode from 'vscode';

import {setupChatParticipants} from './assistant/assistant';
import {registerMcpProvider} from './mcpProvider';
import {HistoryManager} from './historyManager';
import {convertUriToMmt} from './mmtAPI/convertToMmt';
import {convertUriToPostman} from './mmtAPI/convertToPostman';
import {openProjectRootEnvFile} from './mmtAPI/file';
import {MmtDocumentLinkProvider} from './mmtDocumentLinkProvider';
import {
  editorLayoutFromYamlPaneSize,
  yamlPaneSplitSetting,
  yamlSplitForGlobalBoth,
} from './editorLayout';
import {MmtEditorProvider} from './mmtEditorProvider';
import CachePanel from './panels/CachePanel';
import ConnectionsPanel from './panels/ConnectionsPanel';
import {registerMultimeterDockTrees} from './panels/DockTreeProvider';
import EnvironmentPanel from './panels/EnvironmentPanel';
import HistoryPanel from './panels/HistoryPanel';
import MockServerPanel from './panels/MockServerPanel';
import StartPanel, {openSimplePostRequest} from './panels/StartPanel';
import {initOnboarding, OnboardingController, getOnboarding} from './onboarding';
import {registerPresetStatusBar, refreshPresetStatusBar} from './presetStatusBar';
import {registerRunFileDecoration} from './runFileDecoration';
import {registerRunStatusBar} from './runStatusBar';
import TempFilesPanel from './panels/TempFilesPanel';
import {TempFilesController} from './tempFiles/tempFilesController';
import {TEMP_MMT_SCHEME} from './tempFiles/tempMmtUri';
import {openUntitledGalleryMmt} from './untitledGalleryMmt';
import {SAMPLE_SCHEME, SampleFileSystemProvider} from './samples/sampleDocuments';
import {loadWorkspaceEnvFile} from './workspaceEnvLoader';
import {isSpecFamilyPath} from './mmtSourceFormat';
import {initTelemetry} from './telemetry/telemetry';

export function activate(context: vscode.ExtensionContext) {
  initTelemetry(context);
  context.subscriptions.push(vscode.workspace.registerFileSystemProvider(
      SAMPLE_SCHEME, new SampleFileSystemProvider(),
      {isCaseSensitive: true, isReadonly: true}));
  const onboarding = initOnboarding(context);
  const historyManager = new HistoryManager(context.globalStorageUri);
  const tempFiles = new TempFilesController(context);
  const mmtviewPanel = new MmtEditorProvider(context, historyManager);

  registerEditorProvider(context, mmtviewPanel);
  registerDocumentLinks(context);

  const {
    historyPanel,
    environmentPanel,
    connectionsPanel,
    cachePanel,
    mockServerPanel,
  } = registerSidePanels(context, historyManager, onboarding, tempFiles);

  registerConnectionsCommands(context, connectionsPanel);
  registerCacheCommands(context, cachePanel);
  registerHistoryCommands(context, historyPanel, historyManager);
  registerEnvironmentCommands(context, environmentPanel, mmtviewPanel);
  registerMockServerCommands(context, mockServerPanel);
  registerMiscCommands(context);

  registerRunStatusBar(context);
  registerRunFileDecoration(context);
  registerPresetStatusBar(context, environmentPanel);

  setupChatParticipants(context);
  registerMcpProvider(context);
}

// ---------------------------------------------------------------------------
// Registration helpers
// ---------------------------------------------------------------------------

function registerDocumentLinks(context: vscode.ExtensionContext): void {
  const schemes = ['file', 'untitled', TEMP_MMT_SCHEME, SAMPLE_SCHEME, 'vscode-remote', 'vscode-vfs'];
  const provider = new MmtDocumentLinkProvider();
  for (const scheme of schemes) {
    context.subscriptions.push(vscode.languages.registerDocumentLinkProvider(
        {language: 'mmt', scheme}, provider));
  }
}

function registerEditorProvider(
    context: vscode.ExtensionContext, mmtviewPanel: MmtEditorProvider): void {
  context.subscriptions.push(
      vscode.window.registerCustomEditorProvider('mmt.editor', mmtviewPanel, {
        webviewOptions: {retainContextWhenHidden: true, enableFindWidget: true}
      }));
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(
      'mmt.httpEditor', mmtviewPanel, {
        webviewOptions: {retainContextWhenHidden: true, enableFindWidget: true}
      }));
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(
      'mmt.brunoEditor', mmtviewPanel, {
        webviewOptions: {retainContextWhenHidden: true, enableFindWidget: true}
      }));
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(
      'mmt.specEditor', mmtviewPanel, {
        webviewOptions: {retainContextWhenHidden: true, enableFindWidget: true}
      }));

  mmtviewPanel.syncDefaultLayoutContext();

  rememberYamlSplit(context);
  context.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration('multimeter.editor.yamlPaneSize')) {
          rememberYamlSplit(context);
        }
        if (event.affectsConfiguration('multimeter.body.auto.format') ||
            event.affectsConfiguration('multimeter.body.lineNumbers') ||
            event.affectsConfiguration('multimeter.editor.fontSize') ||
            event.affectsConfiguration('multimeter.editor.yamlPaneSize') ||
            event.affectsConfiguration(
                'multimeter.editor.collapseDescription')) {
          mmtviewPanel.broadcastConfig();
        }
      }));

  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.mmt.show.full', () => {
        mmtviewPanel.showPanel('full');
      }));
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.mmt.show.yaml', () => {
        mmtviewPanel.showPanel('yaml');
      }));
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.mmt.show.ui', () => {
        mmtviewPanel.showPanel('ui');
      }));
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mmt.layout.global.full', () => {
        const value = yamlSplitForGlobalBoth(
            currentYamlPaneSize(),
            context.globalState.get(LAST_YAML_SPLIT_KEY));
        return applyYamlPaneSizeToAllFiles(mmtviewPanel, value);
      }));
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mmt.layout.global.yaml', () => {
        return applyYamlPaneSizeToAllFiles(mmtviewPanel, 'Only YAML');
      }));
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mmt.layout.global.ui', () => {
        return applyYamlPaneSizeToAllFiles(mmtviewPanel, 'Only UI');
      }));
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mmt.layout.settings', () => {
        return vscode.commands.executeCommand(
            'workbench.action.openSettings',
            'multimeter.editor.yamlPaneSize');
      }));
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.sendRequest', () => {
        mmtviewPanel.postToActivePanel({command: 'sendRequest'});
      }));
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.runFile', async (uri?: vscode.Uri) => {
        const targetUri = resolveMmtTargetUri(uri);
        if (!targetUri) {
          vscode.window.showErrorMessage('Please select a Multimeter file to run');
          return;
        }
        await vscode.commands.executeCommand(
            'vscode.openWith', targetUri, mmtViewTypeForUri(targetUri),
            {preview: false});
        await mmtviewPanel.runOpenedDocument(targetUri);
      }));
}

function registerSidePanels(
    context: vscode.ExtensionContext, historyManager: HistoryManager,
    onboarding: OnboardingController,
    tempFiles: TempFilesController): {
  historyPanel: HistoryPanel; environmentPanel: EnvironmentPanel;
  connectionsPanel: ConnectionsPanel; cachePanel: CachePanel;
  mockServerPanel: MockServerPanel;
} {
  registerMultimeterDockTrees(context);

  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      TempFilesPanel.viewType, new TempFilesPanel(context, tempFiles),
      {webviewOptions: {retainContextWhenHidden: true}}));

  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      StartPanel.viewType, new StartPanel(context, onboarding),
      {webviewOptions: {retainContextWhenHidden: true}}));

  const mockServerPanel = new MockServerPanel(context, historyManager);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      'multimeter.mock.server', mockServerPanel,
      {webviewOptions: {retainContextWhenHidden: true}}));

  const environmentPanel = new EnvironmentPanel(context);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      'multimeter.environment', environmentPanel,
      {webviewOptions: {retainContextWhenHidden: true}}));

  const historyPanel = new HistoryPanel(context);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      'multimeter.history', historyPanel,
      {webviewOptions: {retainContextWhenHidden: true}}));

  const connectionsPanel = new ConnectionsPanel(context);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      'multimeter.connections', connectionsPanel,
      {webviewOptions: {retainContextWhenHidden: true}}));

  const cachePanel = new CachePanel(context);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
      CachePanel.viewType, cachePanel,
      {webviewOptions: {retainContextWhenHidden: true}}));

  return {
    historyPanel,
    environmentPanel,
    connectionsPanel,
    cachePanel,
    mockServerPanel,
  };
}

function registerConnectionsCommands(
    context: vscode.ExtensionContext,
    connectionsPanel: ConnectionsPanel): void {
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.connections.refresh', () => {
        connectionsPanel.refresh();
      }));

  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.connections.closeAll', () => {
        connectionTracker.closeAll();
      }));
}

function registerCacheCommands(
    context: vscode.ExtensionContext, cachePanel: CachePanel): void {
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.cache.refresh', () => {
        cachePanel.refresh();
      }));
}

function registerMockServerCommands(
    context: vscode.ExtensionContext,
    mockServerPanel: MockServerPanel): void {
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mock.server.copyAddress',
      () => mockServerPanel.copyServerAddress()));
}

function registerHistoryCommands(
    context: vscode.ExtensionContext, historyPanel: HistoryPanel,
    historyManager: HistoryManager): void {
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.history.clear', () => {
        historyManager.clear();
      }));
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.history.refresh', () => {
        historyPanel.refreshHistory();
      }));
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.history.show', async (opts?: {openLatest?: boolean}) => {
        if (opts?.openLatest) {
          historyPanel.openLatest();
        }
        await vscode.commands.executeCommand('multimeter.history.focus');
      }));
}

function registerEnvironmentCommands(
    context: vscode.ExtensionContext, environmentPanel: EnvironmentPanel,
    mmtviewPanel: MmtEditorProvider): void {
  const openSettingsCommand =
      vscode.commands.registerCommand('multimeter.setting.open', () => {
        vscode.commands.executeCommand(
            'workbench.action.openSettings', 'multimeter');
      });
  context.subscriptions.push(openSettingsCommand);

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.environment.clear', async () => {
        await environmentPanel.clearEnvironments();
        mmtviewPanel.refreshEnvironmentVars();
      }));
  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.environment.refresh', () => {
        environmentPanel.refreshEnvironmentVars();
        mmtviewPanel.refreshEnvironmentVars();
        refreshPresetStatusBar();
      }));

  // Load workspace environment file on activation (after panels are registered)
  loadWorkspaceEnvFile(context).then(() => {
    // Trigger refresh after loading to update panels
    environmentPanel.refreshEnvironmentVars();
    mmtviewPanel.refreshEnvironmentVars();
    refreshPresetStatusBar();
  });

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.environment.startAdd', () => {
        environmentPanel.startAddVariable();
      }));

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.environment.focusVariable', async (name?: string) => {
        await vscode.commands.executeCommand('multimeter.environment.focus');
        if (typeof name === 'string' && name.trim()) {
          environmentPanel.focusVariable(name.trim());
        }
      }));

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.environment.loadFromFile', async () => {
        // Force reload when manually triggered (overwrites existing values)
        await loadWorkspaceEnvFile(context, true);
        environmentPanel.refreshEnvironmentVars();
        mmtviewPanel.refreshEnvironmentVars();
      }));

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.environment.openProjectFile', async (uri?: vscode.Uri) => {
        const targetUri = resolveMmtTargetUri(uri);
        await openProjectRootEnvFile(targetUri?.fsPath);
      }));
}

function registerMiscCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.convert.toMmt', async (uri?: vscode.Uri) => {
        await convertUriToMmt(uri);
      }));

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.convert.toPostman', async (uri?: vscode.Uri) => {
        await convertUriToPostman(uri);
      }));

  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.apiTest.new', async () => {
        await openUntitledGalleryMmt();
      }));

  context.subscriptions.push(
      vscode.commands.registerCommand(
          'multimeter.start.newRequest', async () => {
            await openSimplePostRequest();
          }));

  context.subscriptions.push(
      vscode.commands.registerCommand('multimeter.getStarted.reset', async () => {
        await getOnboarding()?.reset();
      }));

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mmt.show.as.text', async (uri?: vscode.Uri) => {
        const targetUri = resolveMmtTargetUri(uri);
        if (!targetUri || !isMmtFamilyUri(targetUri)) {
          vscode.window.showErrorMessage(
              'Please select an MMT, HTTP, Bruno, OpenAPI, Postman, or WSDL file');
          return;
        }
        await closeMatchingTabs(targetUri, (tab) =>
            tab.input instanceof vscode.TabInputCustom &&
            tab.group.viewColumn === vscode.ViewColumn.Active);
        const document = await vscode.workspace.openTextDocument(targetUri);
        await vscode.window.showTextDocument(document, {
          preview: false,
          preserveFocus: false,
        });
        if (hasMmtExtension(targetUri)) {
          await vscode.languages.setTextDocumentLanguage(document, 'mmt');
        }
      }));

  context.subscriptions.push(vscode.commands.registerCommand(
      'multimeter.mmt.show.as.mmt', async (uri?: vscode.Uri) => {
        const targetUri = resolveMmtTargetUri(uri);
        if (!targetUri || !isMmtFamilyUri(targetUri)) {
          vscode.window.showErrorMessage(
              'Please select an MMT, HTTP, Bruno, OpenAPI, Postman, or WSDL file');
          return;
        }
        // Spec-family extensions (.json/.yaml/…) need content sniffing; Bruno
        // collection manifests are excluded from isSpecFamilyPath already.
        if (isSpecFamilyUri(targetUri) && !hasMmtExtension(targetUri)) {
          const document = await vscode.workspace.openTextDocument(targetUri);
          const kind = detectImportSource(document.getText(), targetUri.fsPath);
          if (!isSpecSourceKind(kind)) {
            vscode.window.showErrorMessage(
                'This file does not look like an OpenAPI spec, Postman collection, or WSDL.');
            return;
          }
        }
        // Prefer openWith over closing/recreating tabs so remote/docker URIs
        // keep their scheme and VS Code can reuse the existing group cleanly.
        await vscode.commands.executeCommand(
            'vscode.openWith',
            targetUri,
            mmtViewTypeForUri(targetUri),
            {preview: false});
      }));
}

function resolveMmtTargetUri(uri?: vscode.Uri): vscode.Uri|undefined {
  if (uri) {
    return uri;
  }
  return vscode.window.activeTextEditor?.document.uri ||
      resolveActiveCustomEditorUri();
}

function uriPathForExt(uri: vscode.Uri): string {
  // Prefer path (posix) so remote/docker URIs still end with ".mmt".
  return (uri.path || uri.fsPath || '').toLowerCase();
}

function hasMmtExtension(uri: vscode.Uri): boolean {
  return uriPathForExt(uri).endsWith('.mmt');
}

function isSpecFamilyUri(uri: vscode.Uri): boolean {
  return isSpecFamilyPath(uriPathForExt(uri));
}

function isBrunoJsonPath(lowerPath: string): boolean {
  const base = lowerPath.replace(/\\/g, '/').split('/').pop() || '';
  return base === 'bruno.json';
}

function isMmtFamilyUri(uri: vscode.Uri): boolean {
  const lowerPath = uriPathForExt(uri);
  return lowerPath.endsWith('.mmt') || lowerPath.endsWith('.http') ||
      lowerPath.endsWith('.https') || lowerPath.endsWith('.bru') ||
      lowerPath.endsWith('.bruno') || isBrunoJsonPath(lowerPath) ||
      isSpecFamilyPath(lowerPath);
}

const LAST_YAML_SPLIT_KEY = 'multimeter.editor.lastYamlSplit';

function currentYamlPaneSize(): unknown {
  return vscode.workspace.getConfiguration('multimeter').get('editor.yamlPaneSize');
}

function rememberYamlSplit(context: vscode.ExtensionContext): void {
  const split = yamlPaneSplitSetting(currentYamlPaneSize());
  if (split) {
    void context.globalState.update(LAST_YAML_SPLIT_KEY, split);
  }
}

async function applyYamlPaneSizeToAllFiles(
    panel: MmtEditorProvider, value: string): Promise<void> {
  await vscode.workspace.getConfiguration('multimeter')
      .update(
          'editor.yamlPaneSize', value, vscode.ConfigurationTarget.Global);
  panel.showPanel(editorLayoutFromYamlPaneSize(value), 'all', value);
}

function mmtViewTypeForUri(uri: vscode.Uri): string {
  const lowerPath = uriPathForExt(uri);
  if (lowerPath.endsWith('.http') || lowerPath.endsWith('.https')) {
    return 'mmt.httpEditor';
  }
  if (lowerPath.endsWith('.bru') || lowerPath.endsWith('.bruno') ||
      isBrunoJsonPath(lowerPath)) {
    return 'mmt.brunoEditor';
  }
  if (isSpecFamilyPath(lowerPath)) {
    return 'mmt.specEditor';
  }
  return 'mmt.editor';
}

function resolveActiveCustomEditorUri(): vscode.Uri|undefined {
  for (const group of vscode.window.tabGroups.all) {
    const tab = group.activeTab;
    if (tab?.input instanceof vscode.TabInputCustom) {
      return tab.input.uri;
    }
  }
  return undefined;
}

async function closeMatchingTabs(
    targetUri: vscode.Uri,
    matches: (tab: vscode.Tab) => boolean): Promise<void> {
  const tabs = vscode.window.tabGroups.all.flatMap(group => group.tabs)
                   .filter(tab => {
                     const input = tab.input as {uri?: vscode.Uri}|undefined;
                     return !!input?.uri &&
                         input.uri.toString() === targetUri.toString() &&
                         matches(tab);
                   });
  for (const tab of tabs) {
    await vscode.window.tabGroups.close(tab);
  }
}

