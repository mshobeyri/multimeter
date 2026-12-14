import type * as vscode from 'vscode';

const panelIds = new WeakMap<object, string>();
let panelIdSeq = 0;

/** Stable per-panel id for session maps (suite FileStore, active runs). */
export function getPanelId(panel: vscode.WebviewPanel): string {
  let id = panelIds.get(panel);
  if (!id) {
    id = `panel:${++panelIdSeq}`;
    panelIds.set(panel, id);
  }
  return id;
}
