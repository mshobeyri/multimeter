import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import type {JSONValue} from 'mmt-core/data/CommonData';
import {applyEnvVarLastUpdates, asEnvVarList} from 'mmt-core/env/envVarLastUpdate';
import type {EnvVariable, EnvVarSource} from 'mmt-core/data/EnvData';
import {findProjectRootSync} from 'mmt-core/util/fileHelper';

import {derivePresetSelections} from 'mmt-core/env/envPresetMatch';
import {isRuntimeEnvSource} from 'mmt-core/env/workspaceEnvVars';
import {envPanelValueView, resolveEnvPanelIncomingValue} from './envPanelValue';

export type {EnvVarSource} from 'mmt-core/data/EnvData';

const PRESET_STATUS_BAR_VISIBLE_KEY =
    'multimeter.environment.presetStatusBarVisible';

export default class EnvironmentPanel implements vscode.WebviewViewProvider {
  public static readonly viewType = 'multimeter.environment';
  public onEnvironmentChanged?: () => void;
  private view?: vscode.WebviewView;

  constructor(private readonly context: vscode.ExtensionContext) {}

  public resolveWebviewView(
      webviewView: vscode.WebviewView,
      context: vscode.WebviewViewResolveContext,
      token: vscode.CancellationToken,
  ) {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri]
    };

    webviewView.webview.html = this.getHtmlForWebview();


    this.refreshEnvironmentVars();

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        setTimeout(() => {
          this.refreshEnvironmentVars();
        }, 100);
      }
    });

    webviewView.webview.onDidReceiveMessage(async message => {
      switch (message.type) {
        case 'refresh': {
          this.refreshEnvironmentVars();
          break;
        }
        case 'multimeter.environment.set': {
          const environmentVars = this.getWorkspaceEnvironmentVars();
          const requestedSource = parseEnvVarSource(message.source);
          // Runtime edits target the runtime row; env-table edits (including
          // file→manual) target the environment-layer row of the same name.
          let idx = -1;
          if (requestedSource === 'runtime') {
            idx = environmentVars.findIndex(
                v => v.name === message.name &&
                    isRuntimeEnvSource(resolveEnvVarSource(v)));
          } else {
            idx = environmentVars.findIndex(
                v => v.name === message.name &&
                    !isRuntimeEnvSource(resolveEnvVarSource(v)));
            if (idx === -1) {
              idx = environmentVars.findIndex(v => v.name === message.name);
            }
          }
          if (idx !== -1) {
            const source = requestedSource ??
                environmentVars[idx].source ?? 'file';
            environmentVars[idx].value =
                resolveEnvPanelIncomingValue(message.value, source);
            environmentVars[idx].label = message.label;
            environmentVars[idx].source = source;
            await this.persistWorkspaceEnvironmentVars(environmentVars);
            await vscode.commands.executeCommand('multimeter.environment.refresh');
          }
          break;
        }
        case 'multimeter.environment.applyPreset': {
          const presetName = typeof message.presetName === 'string' ? message.presetName : '';
          const envName = typeof message.envName === 'string' ? message.envName : '';
          if (!presetName || !envName) {
            break;
          }
          await this.applyPreset(presetName, envName);
          break;
        }
        case 'multimeter.environment.togglePresetStatusBar': {
          const presetName =
              typeof message.presetName === 'string' ? message.presetName : '';
          if (!presetName) {
            break;
          }
          await this.togglePresetStatusBarVisible(presetName);
          this.refreshEnvironmentVars();
          break;
        }
        case 'multimeter.environment.clear': {
          const scope = message.scope === 'file' || message.scope === 'runtime' ||
                  message.scope === 'manual' || message.scope === 'all' ?
              message.scope :
              'all';
          await this.clearEnvironments(scope);
          await vscode.commands.executeCommand('multimeter.environment.refresh');
          break;
        }
        case 'multimeter.environment.add': {
          const name = typeof message.name === 'string' ? message.name.trim() : '';
          if (!name) {
            break;
          }
          const environmentVars = this.getWorkspaceEnvironmentVars();
          const existing = environmentVars.find(
              v => v.name === name &&
                  !isRuntimeEnvSource(resolveEnvVarSource(v)));
          if (existing) {
            vscode.window.showWarningMessage(
                `Environment variable "${name}" already exists.`);
            break;
          }
          const newVar: EnvVariable = {
            name,
            label: 'Manual',
            value: resolveEnvPanelIncomingValue(message.value ?? '', 'manual'),
            options: [],
            source: 'manual'
          };
          environmentVars.push(newVar);
          await this.persistWorkspaceEnvironmentVars(environmentVars);
          await vscode.commands.executeCommand('multimeter.environment.refresh');
          this.refreshEnvironmentVars();
          break;
        }
        case 'multimeter.environment.delete': {
          const name = typeof message.name === 'string' ? message.name : '';
          if (!name) {
            break;
          }
          const environmentVars = this.getWorkspaceEnvironmentVars();
          const requestedSource = parseEnvVarSource(message.source);
          const idx = requestedSource === 'runtime' ?
              environmentVars.findIndex(
                  v => v.name === name &&
                      isRuntimeEnvSource(resolveEnvVarSource(v))) :
              environmentVars.findIndex(
                  v => v.name === name &&
                      !isRuntimeEnvSource(resolveEnvVarSource(v)));
          if (idx !== -1) {
            environmentVars.splice(idx, 1);
            await this.persistWorkspaceEnvironmentVars(environmentVars);
            await vscode.commands.executeCommand('multimeter.environment.refresh');
            this.refreshEnvironmentVars();
          }
          break;
        }
        case 'openRelativeFile': {
          const filename =
              typeof message.filename === 'string' ? message.filename.trim() : '';
          if (filename) {
            await this.openEnvRelativeFile(filename);
          }
          break;
        }
      }
    });
  }

  /** Open a `./…mmt` env value from the Environment side panel. */
  private async openEnvRelativeFile(filename: string): Promise<void> {
    const rel = filename.replace(/^\.\//, '');
    const candidates: string[] = [];
    const activePath = vscode.window.activeTextEditor?.document.uri.fsPath;
    if (activePath) {
      const projectRoot =
          findProjectRootSync(activePath, fs.existsSync, path.dirname, path.join);
      if (projectRoot) {
        candidates.push(path.join(projectRoot, rel));
      }
      candidates.push(path.resolve(path.dirname(activePath), filename));
    }
    for (const folder of vscode.workspace.workspaceFolders || []) {
      const root = folder.uri.fsPath;
      candidates.push(path.join(root, rel));
      const envRel = vscode.workspace.getConfiguration('multimeter')
                         .get<string>('workspaceEnvFile', 'multimeter.mmt') ||
          'multimeter.mmt';
      const envPath = path.isAbsolute(envRel) ? envRel : path.join(root, envRel);
      if (fs.existsSync(envPath)) {
        candidates.push(path.resolve(path.dirname(envPath), filename));
      }
    }
    let absolutePath = candidates.find(p => fs.existsSync(p));
    if (!absolutePath) {
      const base = path.basename(rel);
      const found = await vscode.workspace.findFiles(`**/${base}`, null, 5);
      absolutePath = found[0]?.fsPath;
    }
    if (!absolutePath) {
      vscode.window.showWarningMessage(`Could not find file: ${filename}`);
      return;
    }
    const uri = vscode.Uri.file(absolutePath);
    try {
      if (absolutePath.toLowerCase().endsWith('.mmt')) {
        await vscode.commands.executeCommand(
            'vscode.openWith', uri, 'mmt.editor', {preview: false});
      } else {
        await vscode.commands.executeCommand('vscode.open', uri);
      }
    } catch {
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, {preview: false});
    }
  }

  private getHtmlForWebview(): string {
    const htmlPath =
        path.join(this.context.extensionPath, 'res', 'environment.html');
    const cssPath = path.join(this.context.extensionPath, 'res', 'common.css');

    let html = fs.readFileSync(htmlPath, 'utf8');
    const css = fs.readFileSync(cssPath, 'utf8');

    html = html.replace('</head>', `<style>${css}</style></head>`);

    return html;
  }

  startAddVariable(): void {
    const send = () => {
      this.view?.webview.postMessage({
        command: 'multimeter.environment.startAdd',
      });
    };
    send();
    setTimeout(send, 200);
    setTimeout(send, 500);
  }

  /** Focus/scroll the named variable row after the Environment view is shown. */
  focusVariable(name: string): void {
    const variable = String(name || '').trim();
    if (!variable) {
      return;
    }
    const send = () => {
      this.view?.webview.postMessage({
        command: 'multimeter.environment.focusVariable',
        name: variable,
      });
    };
    send();
    setTimeout(send, 200);
    setTimeout(send, 500);
  }

  refreshEnvironmentVars() {
    const environmentVars = this.getWorkspaceEnvironmentVars();
    const presets = this.getWorkspaceEnvironmentPresets();
    const presetSelections = derivePresetSelections(
        this.environmentLayerVars(environmentVars), presets);
    this.view?.webview.postMessage({
      command: 'multimeter.environment.panel.refresh',
      data: environmentVars.map(envVar => {
        const view = envPanelValueView(envVar.value as JSONValue|undefined);
        return {
          ...envVar,
          displayValue: view.displayValue,
          typeLabel: view.typeLabel,
        };
      }),
      presets,
      presetSelections,
      presetStatusBarVisible: this.getPresetStatusBarVisible(),
    });
    this.onEnvironmentChanged?.();
  }

  getPresetStatusSnapshot(): {
    presets: Record<string, any>;
    selections: Record<string, string>;
    visibleNames: string[];
  } {
    const presets = this.getWorkspaceEnvironmentPresets();
    return {
      presets,
      selections: derivePresetSelections(
          this.environmentLayerVars(this.getWorkspaceEnvironmentVars()),
          presets),
      visibleNames: this.getPresetStatusBarVisible(),
    };
  }

  getPresetStatusBarVisible(): string[] {
    const stored = this.context.workspaceState.get<unknown>(
        PRESET_STATUS_BAR_VISIBLE_KEY, []);
    if (!Array.isArray(stored)) {
      return [];
    }
    return stored.filter((name): name is string => typeof name === 'string');
  }

  async togglePresetStatusBarVisible(presetName: string): Promise<void> {
    const visible = this.getPresetStatusBarVisible();
    const next = visible.includes(presetName) ?
        visible.filter(name => name !== presetName) :
        [...visible, presetName];
    await this.context.workspaceState.update(
        PRESET_STATUS_BAR_VISIBLE_KEY, next);
  }

  private async persistWorkspaceEnvironmentVars(environmentVars: EnvVariable[]) {
    const stored = this.context.workspaceState.get(
        'multimeter.environment.storage', []);
    const stamped = applyEnvVarLastUpdates(environmentVars, asEnvVarList(stored));
    await this.context.workspaceState.update(
        'multimeter.environment.storage', stamped);
  }

  private environmentLayerVars(environmentVars: EnvVariable[]): EnvVariable[] {
    return environmentVars.filter(
        v => !isRuntimeEnvSource(resolveEnvVarSource(v)));
  }

  private getWorkspaceEnvironmentVars(): EnvVariable[] {
    try {
      // Preserve storage order: env-file vars first (YAML order), then manual adds.
      const storedVars = this.context.workspaceState.get<EnvVariable[]|Record<string, any>>(
          'multimeter.environment.storage', []);

      const raw = Array.isArray(storedVars) ?
          storedVars :
          Object.values(storedVars || {});
      return raw.map(normalizeEnvironmentVar);
    } catch (error) {
      console.error(
          'Failed to load environment variables from workspace storage:',
          error);
      return [];
    }
  }

  private getWorkspaceEnvironmentPresets(): Record<string, any> {
    try {
      const presets = this.context.workspaceState.get<Record<string, any>>(
          'multimeter.environment.presets', {});
      return presets || {};
    } catch (error) {
      console.error(
          'Failed to load environment presets from workspace storage:',
          error);
      return {};
    }
  }

  async applyPreset(presetName: string, envName: string) {
    const presets = this.getWorkspaceEnvironmentPresets();
    const presetGroup = presets?.[presetName];
    if (!presetGroup) {
      vscode.window.showWarningMessage(
          `Preset "${presetName}" was not found.`);
      return;
    }
    const mapping = presetGroup?.[envName];
    if (!mapping || typeof mapping !== 'object') {
      vscode.window.showWarningMessage(
          `Preset option "${envName}" was not found for ${presetName}.`);
      return;
    }

    const environmentVars = this.getWorkspaceEnvironmentVars();
    let updated = false;
    const normalizedMapping = mapping as Record<string, any>;
    for (const variable of environmentVars) {
      if (isRuntimeEnvSource(resolveEnvVarSource(variable))) {
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(normalizedMapping, variable.name)) {
        continue;
      }
      const desired = normalizedMapping[variable.name];
      const options = Array.isArray(variable.options) ? variable.options : [];
      const match = options.find(opt => {
        const label = typeof opt.label === 'string' ? opt.label : String(opt.label);
        const value =
            typeof opt.value === 'string' || typeof opt.value === 'number' ||
                typeof opt.value === 'boolean' ? opt.value : String(opt.value);
        if (typeof desired === 'string') {
          return label === desired || String(value) === desired;
        }
        return value === desired;
      });
      if (match) {
        if (variable.value !== match.value || variable.label !== match.label) {
          variable.value = match.value;
          variable.label = match.label;
          updated = true;
        }
      } else if (typeof desired !== 'undefined') {
        if (variable.value !== desired) {
          variable.value = desired;
          variable.label = String(desired);
          updated = true;
        }
      }
    }

    if (updated) {
      await this.persistWorkspaceEnvironmentVars(environmentVars);
      await vscode.commands.executeCommand('multimeter.environment.refresh');
    } else {
      // Vars already matched; still refresh so derived preset selection shows.
      this.refreshEnvironmentVars();
    }
  }

  async clearEnvironments(scope: 'file'|'runtime'|'manual'|'all' = 'all') {
    try {
      if (scope === 'all') {
        const result = await vscode.window.showWarningMessage(
            'Are you sure you want to clear all environment variables?',
            {modal: true}, 'Clear All');

        if (result !== 'Clear All') {
          return;
        }

        await this.context.workspaceState.update(
            'multimeter.environment.storage', []);
        await this.context.workspaceState.update(
            'multimeter.environment.presets', {});

        vscode.window.showInformationMessage('Environment variables cleared');
        this.refreshEnvironmentVars();
        return;
      }

      const label = scope === 'file' ? 'file' :
          scope === 'runtime' ? 'runtime' :
                                'manual';
      const confirmLabel = scope === 'file' ? 'Clear file variables' :
          scope === 'runtime'              ? 'Clear runtime variables' :
                                             'Clear manual variables';
      const result = await vscode.window.showWarningMessage(
          `Are you sure you want to clear ${label} environment variables?`,
          {modal: true}, confirmLabel);

      if (result !== confirmLabel) {
        return;
      }

      const environmentVars = this.getWorkspaceEnvironmentVars();
      const remaining = environmentVars.filter(
          v => resolveEnvVarSource(v) !== scope);
      await this.persistWorkspaceEnvironmentVars(remaining);
      vscode.window.showInformationMessage(
          scope === 'file' ? 'File variables cleared' :
              scope === 'runtime' ? 'Runtime variables cleared' :
                                    'Manual variables cleared');
      this.refreshEnvironmentVars();
    } catch (error) {
      vscode.window.showErrorMessage(
          `Failed to clear environment variables: ${error}`);
    }
  }
}

function parseEnvVarSource(value: unknown): EnvVarSource|undefined {
  if (value === 'file' || value === 'manual' || value === 'runtime') {
    return value;
  }
  return undefined;
}

function normalizeEnvironmentVar(raw: any): EnvVariable {
  const source = parseEnvVarSource(raw?.source) ??
      (raw?.isManual === true ? 'manual' : undefined) ??
      inferLegacyEnvVarSource(raw);
  const lastUpdate = typeof raw?.lastUpdate === 'number' && Number.isFinite(raw.lastUpdate) ?
      raw.lastUpdate :
      undefined;
  return {
    name: typeof raw?.name === 'string' ? raw.name : String(raw?.name ?? ''),
    label: typeof raw?.label === 'string' ? raw.label : String(raw?.label ?? ''),
    value: raw?.value,
    options: Array.isArray(raw?.options) ? raw.options : [],
    source,
    ...(lastUpdate !== undefined ? {lastUpdate} : {}),
  };
}

function inferLegacyEnvVarSource(envVar: any): EnvVarSource {
  const label = typeof envVar?.label === 'string' ? envVar.label : '';
  if ((!Array.isArray(envVar?.options) || envVar.options.length === 0) &&
      (label === 'api' || label === 'test' || label.startsWith('api - ') ||
       label.startsWith('test - '))) {
    return 'runtime';
  }
  return 'file';
}

export function resolveEnvVarSource(envVar: EnvVariable): EnvVarSource {
  return parseEnvVarSource(envVar.source) ?? inferLegacyEnvVarSource(envVar);
}
