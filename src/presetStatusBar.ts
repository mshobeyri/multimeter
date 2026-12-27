import {derivePresetSelections} from 'mmt-core/env/envPresetMatch';
import type {EnvPresets, EnvVariable} from 'mmt-core/data/EnvData';
import {isRuntimeEnvSource} from 'mmt-core/env/workspaceEnvVars';
import * as vscode from 'vscode';

import EnvironmentPanel, {resolveEnvVarSource} from './panels/EnvironmentPanel';
import {
  formatPresetStatusText,
  visiblePresetStatusNames,
} from './presetStatusText';

const COMMAND_ID = 'multimeter.environment.pickPreset';

let statusBarItem: vscode.StatusBarItem|undefined;
let environmentPanel: EnvironmentPanel|undefined;
let extensionContext: vscode.ExtensionContext|undefined;

function readPresets(context: vscode.ExtensionContext): EnvPresets {
  const presets = context.workspaceState.get<EnvPresets>(
      'multimeter.environment.presets', {});
  return presets && typeof presets === 'object' ? presets : {};
}

function readEnvVars(context: vscode.ExtensionContext): EnvVariable[] {
  const stored = context.workspaceState.get<EnvVariable[]|Record<string, any>>(
      'multimeter.environment.storage', []);
  const raw = Array.isArray(stored) ? stored : Object.values(stored || {});
  return raw.filter(item => item && typeof item === 'object') as EnvVariable[];
}

export function refreshPresetStatusBar(): void {
  if (!statusBarItem || !extensionContext) {
    return;
  }
  const presets = readPresets(extensionContext);
  const presetNames = visiblePresetStatusNames(
      Object.keys(presets),
      environmentPanel?.getPresetStatusBarVisible() || []);
  if (presetNames.length === 0) {
    statusBarItem.hide();
    return;
  }
  const envVars = readEnvVars(extensionContext).filter(
      item => !isRuntimeEnvSource(resolveEnvVarSource(item)));
  const selections = derivePresetSelections(envVars, presets);
  const text = formatPresetStatusText(selections, presetNames);
  statusBarItem.text = `$(chevron-down) ${text}`;
  statusBarItem.tooltip = `Presets: ${text}\nClick to change`;
  statusBarItem.show();
}

async function pickPreset(): Promise<void> {
  if (!extensionContext || !environmentPanel) {
    return;
  }
  const presets = readPresets(extensionContext);
  const presetNames = visiblePresetStatusNames(
      Object.keys(presets),
      environmentPanel.getPresetStatusBarVisible());
  if (presetNames.length === 0) {
    vscode.window.showInformationMessage('No environment presets are loaded.');
    return;
  }
  const envVars = readEnvVars(extensionContext).filter(
      item => !isRuntimeEnvSource(resolveEnvVarSource(item)));
  const selections = derivePresetSelections(envVars, presets);
  const items: Array<vscode.QuickPickItem & {presetName: string; envName: string}> =
      [];
  for (const presetName of presetNames) {
    const group = presets[presetName];
    if (!group || typeof group !== 'object') {
      continue;
    }
    for (const envName of Object.keys(group)) {
      items.push({
        label: `${presetName}: ${envName}`,
        description: selections[presetName] === envName ? 'current' : undefined,
        presetName,
        envName,
      });
    }
  }
  const pick = await vscode.window.showQuickPick(items, {
    title: 'Environment presets',
    placeHolder: formatPresetStatusText(selections, presetNames),
  });
  if (!pick) {
    return;
  }
  await environmentPanel.applyPreset(pick.presetName, pick.envName);
  refreshPresetStatusBar();
}

export function registerPresetStatusBar(
    context: vscode.ExtensionContext, panel: EnvironmentPanel): void {
  extensionContext = context;
  environmentPanel = panel;
  panel.onEnvironmentChanged = () => refreshPresetStatusBar();
  statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = COMMAND_ID;
  context.subscriptions.push(
      statusBarItem,
      vscode.commands.registerCommand(COMMAND_ID, () => pickPreset()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => refreshPresetStatusBar()),
  );
  refreshPresetStatusBar();
}
