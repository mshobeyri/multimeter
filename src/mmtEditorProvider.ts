import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {withNewline} from 'mmt-core/util/textLines';

import {HistoryManager} from './historyManager';
import {keepMmtEditorSoon} from './keepEditor';
import {messageReceived} from './mmtAPI/mmtAPI';
import {
  abortRunsForPanel,
  handleRunCurrentDocument,
  panelHasActiveRun,
} from './mmtAPI/run';
import {getPanelId} from './mmtAPI/panelId';
import {stopMocksBoundToEditor} from './mmtAPI/mockRunner';
import {buildThemeTokenMessage} from './themeTokenColors';
import {getOnboarding, coachTargetForTask, OnboardingTaskId} from './onboarding';
import {resolveSourceFormat} from './mmtSourceFormat';
import {brunoWebviewExtras} from './brunoCollection';
import {sendError, trackEditorOpen} from './telemetry/telemetry';
import {
  EDITOR_LAYOUT_CONTEXT,
  editorLayoutFromYamlPaneSize,
  isEditorLayoutMode,
  type EditorLayoutMode,
} from './editorLayout';
import {JSer} from 'mmt-core';
import {
  onSuiteRootContentChanged,
  releaseSuiteSession,
} from './mmtAPI/suiteFileStore';

export class MmtEditorProvider implements vscode.CustomTextEditorProvider {
  private static instance: MmtEditorProvider|null = null;
  private activeWebviewPanels: Set<vscode.WebviewPanel> = new Set();
  private panelLayouts: Map<vscode.WebviewPanel, EditorLayoutMode> = new Map();
  private fileReadTimeouts: Map<vscode.WebviewPanel, NodeJS.Timeout> =
      new Map();
  private lastOpened?:
      {document: vscode.TextDocument; panel: vscode.WebviewPanel};
  private diagnostics: vscode.DiagnosticCollection;
  public readonly historyManager: HistoryManager;
  // Tracks pending webview-initiated edits per document URI so that the
  // onDidChangeTextDocument listener can distinguish external changes (undo,
  // revert) from changes the webview itself requested.
  private _webviewEditCount: Map<string, number> = new Map();

  // Static method to get the provider instance
  public static getInstance(): MmtEditorProvider|null {
    return MmtEditorProvider.instance;
  }

  constructor(private readonly context: vscode.ExtensionContext, historyManager: HistoryManager) {
    // Set the static instance when constructor is called
    MmtEditorProvider.instance = this;
    this.historyManager = historyManager;
    this.diagnostics =
        vscode.languages.createDiagnosticCollection('multimeter');
    this.context.subscriptions.push(this.diagnostics);
    const onboarding = getOnboarding();
    if (onboarding) {
      this.context.subscriptions.push(onboarding.onChange(snapshot => {
        this.syncCoachArrow(snapshot.currentTaskId);
      }));
    }
  }

  // Method to send message to all active webview panels
  public sendMessageToAllPanels(message: any) {
    this.activeWebviewPanels.forEach(panel => {
      panel.webview.postMessage(message);
    });
  }

  public getEditorConfigMessage() {
    try {
      const config = vscode.workspace.getConfiguration('multimeter');
      const bodyAutoFormat = !!config.get<boolean>('body.auto.format');
      const bodyLineNumbers = !!config.get<boolean>('body.lineNumbers');
      const editorFontSize = config.get<number>('editor.fontSize');
      const yamlPaneSizeRaw = config.get<string|number>('editor.yamlPaneSize');
      const yamlPaneSize = typeof yamlPaneSizeRaw === 'string' && yamlPaneSizeRaw.trim() ?
          yamlPaneSizeRaw.trim() :
          typeof yamlPaneSizeRaw === 'number' && Number.isFinite(yamlPaneSizeRaw) && yamlPaneSizeRaw > 0 ?
          `${yamlPaneSizeRaw}%-${100 - yamlPaneSizeRaw}%` :
          '50%-50%';
      const collapseDescription = !!config.get<boolean>('editor.collapseDescription');
      const reportSpillBytes = config.get<number>('suite.reportSpillBytes');
      return {
        command: 'config',
        bodyAutoFormat,
        bodyLineNumbers,
        editorFontSize,
        yamlPaneSize,
        collapseDescription,
        reportSpillBytes: typeof reportSpillBytes === 'number' && reportSpillBytes >= 0 ?
            reportSpillBytes :
            2097152,
      };
    } catch {
      return {
        command: 'config',
        bodyAutoFormat: false,
        bodyLineNumbers: false,
        editorFontSize: 12,
        yamlPaneSize: '50%-50%',
        collapseDescription: false,
        reportSpillBytes: 2097152,
      };
    }
  }

  public broadcastConfig() {
    const message = this.getEditorConfigMessage();
    this.sendMessageToAllPanels(message);
  }

  private postMessageToPanel(
      panel: vscode.WebviewPanel|undefined|null, message: any) {
    if (!panel) {
      return;
    }
    try {
      panel.webview.postMessage(message);
    } catch {
    }
  }

  public refreshEnvironmentVars() {
    const message = {command: 'multimeter.environment.refresh'};
    this.sendMessageToAllPanels(message);
  }

  public postToActivePanel(message: any) {
    const activePanel =
        Array.from(this.activeWebviewPanels).find(panel => panel.active);
    this.postMessageToPanel(activePanel, message);
  }

  public showPanel(
      panelId: EditorLayoutMode, scope: 'active'|'all' = 'active',
      yamlPaneSize?: string) {
    const message = yamlPaneSize ?
        {command: 'multimeter.mmt.show.panel', panelId, yamlPaneSize} :
        {command: 'multimeter.mmt.show.panel', panelId};

    if (scope === 'all') {
      this.activeWebviewPanels.forEach(panel => {
        this.setPanelLayout(panel, panelId);
        this.postMessageToPanel(panel, message);
      });
      this.syncActiveLayoutContext();
      return;
    }

    const activePanel =
        Array.from(this.activeWebviewPanels).find(panel => panel.active);
    if (activePanel) {
      this.setPanelLayout(activePanel, panelId);
      this.postMessageToPanel(activePanel, message);
    } else {
      this.activeWebviewPanels.forEach(panel => {
        this.panelLayouts.set(panel, panelId);
      });
      this.syncActiveLayoutContext();
      this.sendMessageToAllPanels(message);
    }
  }

  public syncDefaultLayoutContext(): void {
    this.syncLayoutContext(this.defaultLayoutFromConfig());
  }

  private defaultLayoutFromConfig(): EditorLayoutMode {
    try {
      const raw =
          vscode.workspace.getConfiguration('multimeter').get('editor.yamlPaneSize');
      return editorLayoutFromYamlPaneSize(raw);
    } catch {
      return 'full';
    }
  }

  private setPanelLayout(
      panel: vscode.WebviewPanel, layout: EditorLayoutMode): void {
    this.panelLayouts.set(panel, layout);
    if (panel.active) {
      this.syncLayoutContext(layout);
    }
  }

  private syncActiveLayoutContext(): void {
    const activePanel =
        Array.from(this.activeWebviewPanels).find(panel => panel.active);
    const layout = activePanel ?
        (this.panelLayouts.get(activePanel) ?? this.defaultLayoutFromConfig()) :
        this.defaultLayoutFromConfig();
    this.syncLayoutContext(layout);
  }

  private syncLayoutContext(layout: EditorLayoutMode): void {
    void vscode.commands.executeCommand(
        'setContext', EDITOR_LAYOUT_CONTEXT, layout);
  }

  private syncCoachArrow(taskId: OnboardingTaskId|null): void {
    this.sendMessageToAllPanels({
      command: 'multimeter.coachArrow',
      target: coachTargetForTask(taskId),
    });
  }

  public getLastOpenedUri(): vscode.Uri|undefined {
    return this.lastOpened?.document.uri;
  }

  public async runOpenedDocument(uri: vscode.Uri): Promise<void> {
    const ready = await this.waitForOpened(uri);
    if (!ready || !this.lastOpened) {
      return;
    }
    await handleRunCurrentDocument(
        {command: 'runCurrentDocument'}, this.lastOpened.panel,
        this.lastOpened.document, this);
  }

  public async waitForOpened(uri: vscode.Uri, timeoutMs = 2500): Promise<boolean> {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (this.lastOpened &&
          this.lastOpened.document.uri.toString() === uri.toString() &&
          this.activeWebviewPanels.has(this.lastOpened.panel)) {
        await new Promise(resolve => setTimeout(resolve, 350));
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return false;
  }

  public async resolveCustomTextEditor(
      document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel,
      _token: vscode.CancellationToken): Promise<void> {
    try {
      await this.resolveCustomTextEditorInner(document, webviewPanel);
    } catch (err) {
      sendError('editor', 'open_failed');
      throw err;
    }
  }

  private async resolveCustomTextEditorInner(
      document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel):
      Promise<void> {
    // Add this panel to the active panels set
    this.activeWebviewPanels.add(webviewPanel);
    this.setPanelLayout(webviewPanel, this.defaultLayoutFromConfig());
    this.lastOpened = {document, panel: webviewPanel};
    try {
      trackEditorOpen(document.getText());
    } catch {
      // ignore telemetry failures
    }
    getOnboarding()?.onOpenedMmt();

    // Remove panel when it's disposed
    webviewPanel.onDidDispose(() => {
      // Closing the editor aborts any run still bound to this panel.
      if (panelHasActiveRun(webviewPanel)) {
        abortRunsForPanel(webviewPanel);
      }
      // Drop suite FileStore RAM when no panel still holds this suite open.
      try {
        releaseSuiteSession(document.uri.fsPath, getPanelId(webviewPanel));
      } catch {
        // ignore
      }
      // UI-started mocks are bound to this editor; panel-started ones are not.
      stopMocksBoundToEditor(document.uri);
      this.activeWebviewPanels.delete(webviewPanel);
      this.panelLayouts.delete(webviewPanel);
      if (this.lastOpened?.panel === webviewPanel) {
        this.lastOpened = undefined;
      }
      this.syncActiveLayoutContext();
      const timeout = this.fileReadTimeouts.get(webviewPanel);
      if (timeout) {
        clearTimeout(timeout);
        this.fileReadTimeouts.delete(webviewPanel);
      }
      this.diagnostics.delete(document.uri);
    });

    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri],
    };

    const htmlPath =
        path.join(this.context.extensionPath, 'mmtview', 'build', 'index.html');
    const htmlContent = fs.readFileSync(htmlPath, 'utf8');
    const buildPath = path.join(this.context.extensionPath, 'mmtview', 'build');
    const fixUri = (file: string) => {
      const rel = String(file || '').replace(/^\/+/, '').replace(/^\.\//, '');
      return webviewPanel.webview.asWebviewUri(
          vscode.Uri.file(path.join(buildPath, rel)));
    };
    const coachUri = webviewPanel.webview.asWebviewUri(
        vscode.Uri.joinPath(this.context.extensionUri, 'res', 'coachArrow.js'));
    // Replace all src/href with webview-safe URIs
    let html =
        htmlContent
            .replace(/src="(.+?)"/g, (match, p1) => `src="${fixUri(p1)}"`)
            .replace(/href="(.+?)"/g, (match, p1) => `href="${fixUri(p1)}"`)
            .replace('</body>', `<script src="${coachUri}"></script></body>`);

    webviewPanel.webview.html = html;
    webviewPanel.webview.onDidReceiveMessage(async (message) => {
      if (message?.command === 'editorLayoutChanged' &&
          isEditorLayoutMode(message.layout)) {
        this.setPanelLayout(webviewPanel, message.layout);
        return;
      }
      messageReceived(message, webviewPanel, document, this);
    });

    const viewStateListener = webviewPanel.onDidChangeViewState(event => {
      if (event.webviewPanel.active) {
        this.syncActiveLayoutContext();
      }
    });

    const pushCoach = () => {
      this.syncCoachArrow(getOnboarding()?.snapshot().currentTaskId || null);
    };
    setTimeout(pushCoach, 400);
    setTimeout(pushCoach, 1200);

    // Push current theme token colors as soon as the webview is ready.
    setTimeout(() => {
      try {
        webviewPanel.webview.postMessage(buildThemeTokenMessage());
      } catch {
        // ignore disposed webview
      }
    }, 0);

    // Sync external document changes (undo, revert/discard) back to the
    // webview so it never holds stale content.
    const changeDocumentSubscription =
        vscode.workspace.onDidChangeTextDocument(e => {
          if (e.document.uri.toString() !== document.uri.toString()) {
            return;
          }
          const key = document.uri.toString();
          const count = this._webviewEditCount.get(key) || 0;
          if (count > 0) {
            // This change was initiated by the webview – skip the echo.
            this._webviewEditCount.set(key, count - 1);
            return;
          }
          // External change (undo, revert, etc.) – push new content.
          const nextText = document.getText();
          webviewPanel.webview.postMessage({
            command: 'documentContentChanged',
            uri: document.uri.toString(),
            content: nextText,
            ...brunoWebviewExtras(
                resolveSourceFormat(nextText, document.uri.fsPath),
                document.uri.fsPath),
          });
          try {
            if (JSer.fileType(document.uri.fsPath, nextText) === 'suite') {
              onSuiteRootContentChanged(document.uri.fsPath, nextText);
            }
          } catch {
            // ignore
          }
        });

    const themeListener = vscode.window.onDidChangeActiveColorTheme(() => {
      webviewPanel.webview.postMessage(buildThemeTokenMessage());
    });
    webviewPanel.onDidDispose(() => {
      changeDocumentSubscription.dispose();
      themeListener.dispose();
      viewStateListener.dispose();
    });
  }

  updateTextDocument(
      document: vscode.TextDocument, text: string,
      origin: 'webview'|'host' = 'webview') {
    // Monaco / webview always speak LF; VS Code documents on Windows are often
    // CRLF. Convert to the document EOL before compare/replace so we do not
    // full-rewrite on every keystroke (that races echo and jumps the cursor).
    const eol = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
    const normalized = withNewline(String(text ?? ''), eol);
    if (document.getText() === normalized) {
      if (origin === 'host') {
        this.syncWebviewDocument(document);
      }
      return Promise.resolve(true);
    }
    // UI/YAML edits should keep a preview tab open (same idea as a dirty file).
    keepMmtEditorSoon(document.uri);
    const key = document.uri.toString();
    // webview: skip onDidChangeTextDocument echo into the webview.
    if (origin === 'webview') {
      this._webviewEditCount.set(
          key, (this._webviewEditCount.get(key) || 0) + 1);
    }
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(
        document.positionAt(0), document.positionAt(document.getText().length));
    edit.replace(document.uri, fullRange, normalized);
    return vscode.workspace.applyEdit(edit).then(applied => {
      if (!applied && origin === 'webview') {
        const current = this._webviewEditCount.get(key) || 0;
        if (current > 0) {
          this._webviewEditCount.set(key, current - 1);
        }
      }
      if (applied && origin === 'host') {
        this.syncWebviewDocument(document);
      }
      // Webview edits skip the onDidChangeTextDocument echo; still refresh FileStore.
      if (applied) {
        try {
          if (JSer.fileType(document.uri.fsPath, normalized) === 'suite') {
            onSuiteRootContentChanged(document.uri.fsPath, normalized);
          }
        } catch {
          // ignore
        }
      }
      return applied;
    });
  }

  private syncWebviewDocument(document: vscode.TextDocument): void {
    if (!this.lastOpened ||
        this.lastOpened.document.uri.toString() !== document.uri.toString()) {
      return;
    }
    this.lastOpened.panel.webview.postMessage({
      command: 'documentContentChanged',
      uri: document.uri.toString(),
      content: document.getText(),
      ...brunoWebviewExtras(
          resolveSourceFormat(document.getText(), document.uri.fsPath),
          document.uri.fsPath),
    });
  }
}

export function getTimeString() {
  const now = new Date();
  return now.toLocaleString();
}
