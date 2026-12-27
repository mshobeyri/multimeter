import type {EnvPresets} from 'mmt-core/data/EnvData';
import * as vscode from 'vscode';

import EnvironmentPanel from './panels/EnvironmentPanel';
import {
  formatPresetStatusText,
  visiblePresetStatusNames,
} from './presetStatusText';

const COMMAND_ID = 'multimeter.environment.pickPreset';

let statusBarItem: vscode.StatusBarItem|undefined;
let environmentPanel: EnvironmentPanel|undefined;

function readPresetStatus(): {
  presets: EnvPresets;
  presetNames: string[];
  selections: Record<string, string>;
  text: string;
}|undefined {
  if (!environmentPanel) {
    return undefined;
  }
  const snapshot = environmentPanel.getPresetStatusSnapshot();
  const presets = snapshot.presets && typeof snapshot.presets === 'object' ?
      snapshot.presets as EnvPresets :
      {};
  const presetNames = visiblePresetStatusNames(
      Object.keys(presets), snapshot.visibleNames);
  return {
    presets,
    presetNames,
    selections: snapshot.selections,
    text: formatPresetStatusText(snapshot.selections, presetNames),
  };
}

export function refreshPresetStatusBar(): void {
  if (!statusBarItem) {
    return;
  }
  const status = readPresetStatus();
  if (!status || status.presetNames.length === 0) {
    statusBarItem.hide();
    return;
  }
  statusBarItem.text = `$(chevron-down) ${status.text}`;
  statusBarItem.tooltip = `Presets: ${status.text}\nClick to change`;
  statusBarItem.show();
}

async function pickPreset(): Promise<void> {
  if (!environmentPanel) {
    return;
  }
  const status = readPresetStatus();
  if (!status || status.presetNames.length === 0) {
    vscode.window.showInformationMessage('No environment presets are loaded.');
    return;
  }
  const items: Array<vscode.QuickPickItem & {presetName: string; envName: string}> =
      [];
  for (const presetName of status.presetNames) {
    const group = status.presets[presetName];
    if (!group || typeof group !== 'object') {
      continue;
    }
    for (const envName of Object.keys(group)) {
      items.push({
        label: `${presetName}: ${envName}`,
        description: status.selections[presetName] === envName ? 'current' :
                                                                undefined,
        presetName,
        envName,
      });
    }
  }
  const pick = await vscode.window.showQuickPick(items, {
    title: 'Environment presets',
    placeHolder: status.text,
  });
  if (!pick) {
    return;
  }
  await environmentPanel.applyPreset(pick.presetName, pick.envName);
}

export function registerPresetStatusBar(
    context: vscode.ExtensionContext, panel: EnvironmentPanel): void {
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
