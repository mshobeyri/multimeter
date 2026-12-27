import * as vscode from 'vscode';

const MAX_HISTORY_ENTRIES = 500;

export interface HistoryItem {
  type: 'send' | 'recv' | 'error';
  method: string;
  protocol: string;
  serverType?: string;
  title: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  cookies?: Record<string, string>;
  content?: string;
  graphql?: {
    operation?: string;
    variables?: unknown;
    operationName?: string;
  };
  grpc?: {
    proto?: string;
    service?: string;
    method?: string;
    message?: unknown;
    stream?: string;
  };
  status?: number;
  statusText?: string;
  duration?: number;
  time?: string;
}

type HistoryFile = {v: 1; items: HistoryItem[]};

/**
 * Centralized, serialized history manager.
 *
 * Writes stay on one promise chain. Reads use the in-memory list after the
 * first load so each new entry does not re-parse the whole file.
 */
export class HistoryManager {
  private writeChain: Promise<void> = Promise.resolve();
  private historyFile: vscode.Uri;
  private items: HistoryItem[]|undefined;

  constructor(globalStorageUri: vscode.Uri) {
    this.historyFile =
        vscode.Uri.joinPath(globalStorageUri, 'history.json');
  }

  /** Append one entry and refresh the History panel. */
  add(item: HistoryItem): void {
    this.writeChain = this.writeChain.then(() => this.doAdd(item)).catch(() => {});
  }

  /** Clear all history and refresh the History panel. */
  clear(): void {
    this.writeChain =
        this.writeChain.then(() => this.doClear()).catch(() => {});
  }

  async readHistory(): Promise<HistoryItem[]> {
    await this.writeChain;
    return (await this.loadItems()).slice();
  }

  // -- private ---------------------------------------------------------

  private async loadItems(): Promise<HistoryItem[]> {
    if (this.items) {
      return this.items;
    }
    try {
      const data = await vscode.workspace.fs.readFile(this.historyFile);
      const parsed = JSON.parse(Buffer.from(data).toString('utf8'));
      this.items = normalizeHistory(parsed);
    } catch {
      this.items = [];
    }
    return this.items;
  }

  private async doAdd(item: HistoryItem): Promise<void> {
    const history = await this.loadItems();
    history.unshift({
      ...item,
      time: item.time ||
          new Date().toISOString().replace('T', ' ').substring(0, 19),
    });
    if (history.length > MAX_HISTORY_ENTRIES) {
      history.splice(MAX_HISTORY_ENTRIES);
    }
    await this.writeHistory(history);
    await vscode.commands.executeCommand('multimeter.history.refresh');
  }

  private async doClear(): Promise<void> {
    this.items = [];
    await this.writeHistory(this.items);
    await vscode.commands.executeCommand('multimeter.history.refresh');
  }

  private async writeHistory(history: HistoryItem[]): Promise<void> {
    const file: HistoryFile = {v: 1, items: history};
    await vscode.workspace.fs.writeFile(
        this.historyFile,
        Buffer.from(JSON.stringify(file), 'utf8'));
  }
}

function normalizeHistory(parsed: unknown): HistoryItem[] {
  if (Array.isArray(parsed)) {
    return parsed.filter(isHistoryItem);
  }
  if (parsed && typeof parsed === 'object' &&
      Array.isArray((parsed as HistoryFile).items)) {
    return (parsed as HistoryFile).items.filter(isHistoryItem);
  }
  return [];
}

function isHistoryItem(value: unknown): value is HistoryItem {
  return !!value && typeof value === 'object' &&
      typeof (value as HistoryItem).type === 'string' &&
      typeof (value as HistoryItem).title === 'string';
}
