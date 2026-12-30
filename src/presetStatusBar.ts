import type {EnvPresets} from 'mmt-core/data/EnvData';
import * as vscode from 'vscode';

import EnvironmentPanel from './panels/EnvironmentPanel';
import {
  formatPresetStatusText,
  statusBarShowsPresetText,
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
  if (!status) {
    statusBarItem.hide();
    return;
  }
  const showPresetText = statusBarShowsPresetText(status.presetNames);
  statusBarItem.text = showPresetText ? `$(globe) ${status.text}` : '$(globe)';
  statusBarItem.tooltip = status.presetNames.length > 0 ?
      `Environment: ${status.text}\nClick to open the panel or change a preset` :
      'Click to open Environment Variables';
  statusBarItem.show();
}

interface OpenPanelPick extends vscode.QuickPickItem {
  action: 'openPanel';
}

interface PresetHeaderPick extends vscode.QuickPickItem {
  action: 'header';
}

interface PresetOptionPick extends vscode.QuickPickItem {
  action: 'preset';
  presetName: string;
  envName: string;
}

type PresetPickItem = OpenPanelPick|PresetHeaderPick|PresetOptionPick;

function separator(): vscode.QuickPickItem {
  return {
    label: '',
    kind: vscode.QuickPickItemKind.Separator,
  };
}

function buildPresetPickItems(
    status: ReturnType<typeof readPresetStatus>):
    Array<PresetPickItem|vscode.QuickPickItem> {
  const items: Array<PresetPickItem|vscode.QuickPickItem> = [{
    action: 'openPanel',
    label: '$(globe) Open Environment Variables',
  }];
  if (!status) {
    return items;
  }
  for (const presetName of status.presetNames) {
    const group = status.presets[presetName];
    if (!group || typeof group !== 'object') {
      continue;
    }
    const envNames = Object.keys(group);
    if (envNames.length === 0) {
      continue;
    }
    items.push(separator());
    items.push({
      action: 'header',
      label: presetName,
    });
    for (const envName of envNames) {
      items.push({
        action: 'preset',
        label: `  ${envName}`,
        description: status.selections[presetName] === envName ? 'current' :
                                                                undefined,
        presetName,
        envName,
      });
    }
  }
  return items;
}

async function pickPreset(): Promise<void> {
  if (!environmentPanel) {
    return;
  }
  const status = readPresetStatus();
  const items = buildPresetPickItems(status);
  const hasPresetOption = items.some(
      item => 'action' in item && item.action === 'preset');
  if (!hasPresetOption) {
    await vscode.commands.executeCommand('multimeter.environment.focus');
    return;
  }
  const pick = await vscode.window.showQuickPick(items, {
    title: 'Environment',
    placeHolder: status && status.presetNames.length > 0 ? status.text :
                                                           'Environment Variables',
  });
  if (!pick || !('action' in pick)) {
    return;
  }
  if (pick.action === 'openPanel') {
    await vscode.commands.executeCommand('multimeter.environment.focus');
    return;
  }
  if (pick.action === 'header') {
    await pickPreset();
    return;
  }
  if (pick.action !== 'preset') {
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
