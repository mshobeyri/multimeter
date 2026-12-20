import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

import {findProjectRootSync} from 'mmt-core/util/fileHelper';
import {readBundledSample} from 'mmt-core/samples/bundledSamples';
import type {FileLoader} from 'mmt-core/runner/runConfig';

import {
  getCachedSuiteHierarchy,
  stampFile,
  type SuiteHierarchyTree,
} from './suiteHierarchyCache';

/** Cap parallel disk/doc reads (same lesson as hierarchy request pool). */
export const SUITE_FILE_STORE_CONCURRENCY = 8;

function normalizePath(p: string): string {
  return String(p ?? '').replace(/\\/g, '/');
}

/**
 * Prefer an already-open editor buffer (unsaved edits), else read from disk.
 * Avoids openTextDocument for every nested file during hierarchy warmup.
 */
export async function readSuiteFileText(absPath: string): Promise<string> {
  if (!absPath) {
    return '';
  }
  const sample = readBundledSample(absPath);
  if (sample !== undefined) {
    return sample;
  }
  const open = vscode.workspace.textDocuments.find(
      (doc) => doc.uri.scheme === 'file' && doc.uri.fsPath === absPath);
  if (open) {
    return open.getText();
  }
  try {
    return await fs.promises.readFile(absPath, 'utf8');
  } catch {
    return '';
  }
}

type TextEntry = {
  content: string;
  stamp: string;
};

/**
 * Session-scoped path → content RAM for one open suite editor.
 * Dedupes loads; caps concurrency; cleared when the suite panel closes.
 */
export class SuiteFileStore {
  private readonly text = new Map<string, TextEntry>();
  private readonly pending = new Map<string, Promise<string>>();
  private active = 0;
  private readonly waiters: Array<() => void> = [];
  private generation = 0;
  private disposed = false;

  get isDisposed(): boolean {
    return this.disposed;
  }

  dispose(): void {
    this.disposed = true;
    this.generation += 1;
    this.text.clear();
    this.pending.clear();
    while (this.waiters.length) {
      const next = this.waiters.shift();
      if (next) {
        next();
      }
    }
  }

  /** Put known text (e.g. open suite document) without a disk round-trip. */
  seed(absPath: string, content: string, stamp: string): void {
    if (this.disposed || !absPath) {
      return;
    }
    const key = normalizePath(absPath);
    this.text.set(key, {content, stamp});
    this.pending.delete(key);
  }

  invalidate(absPath: string): void {
    if (!absPath) {
      return;
    }
    const key = normalizePath(absPath);
    this.text.delete(key);
    this.pending.delete(key);
  }

  size(): number {
    return this.text.size;
  }

  async get(absPath: string): Promise<string> {
    if (this.disposed || !absPath) {
      return '';
    }
    const key = normalizePath(absPath);
    const hit = this.text.get(key);
    if (hit) {
      // Re-stamp on every hit so nested edits (disk or other tabs) are not served stale.
      let now = '';
      try {
        now = await stampFile(absPath);
      } catch {
        now = 'missing';
      }
      if (now === hit.stamp) {
        return hit.content;
      }
      this.text.delete(key);
    }

    let pending = this.pending.get(key);
    if (!pending) {
      const gen = this.generation;
      pending = (async () => {
        await this.acquireSlot();
        try {
          if (this.disposed || gen !== this.generation) {
            return '';
          }
          const again = this.text.get(key);
          if (again) {
            let againStamp = '';
            try {
              againStamp = await stampFile(absPath);
            } catch {
              againStamp = 'missing';
            }
            if (againStamp === again.stamp) {
              return again.content;
            }
            this.text.delete(key);
          }
          const content = await readSuiteFileText(absPath);
          const stamp = await stampFile(absPath);
          if (!this.disposed && gen === this.generation) {
            this.text.set(key, {content, stamp});
          }
          return content;
        } finally {
          this.pending.delete(key);
          this.releaseSlot();
        }
      })();
      this.pending.set(key, pending);
    }
    return pending;
  }

  asLoader(): FileLoader {
    return async (requestedPath: string) => this.get(requestedPath);
  }

  private async acquireSlot(): Promise<void> {
    if (this.active < SUITE_FILE_STORE_CONCURRENCY) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
    if (this.disposed) {
      return;
    }
    this.active += 1;
  }

  private releaseSlot(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) {
      next();
    }
  }
}

type SuiteSession = {
  suitePath: string;
  store: SuiteFileStore;
  /** Panel ids currently holding this session open. */
  panelIds: Set<string>;
  /** Full-tree warmup (no leafPrefix / maxDepth). */
  warmup: Promise<WarmupResult>|null;
  warmupGeneration: number;
};

export type WarmupResult = {
  tree: SuiteHierarchyTree;
  fromCache: boolean;
  durationMs: number;
  fileCount: number;
};

const sessions = new Map<string, SuiteSession>();

function sessionKey(suitePath: string): string {
  return normalizePath(path.resolve(suitePath));
}

export function getSuiteSession(suitePath: string): SuiteSession|undefined {
  return sessions.get(sessionKey(suitePath));
}

export function getSuiteFileStore(suitePath: string): SuiteFileStore|undefined {
  return getSuiteSession(suitePath)?.store;
}

/**
 * Attach a suite editor panel to a FileStore session and kick background full
 * hierarchy warmup. Does not block the caller (open stays instant).
 */
export function acquireSuiteSession(params: {
  suitePath: string;
  panelId: string;
  rootText: string;
  projectRoot?: string;
}): SuiteSession {
  const key = sessionKey(params.suitePath);
  let session = sessions.get(key);
  if (!session || session.store.isDisposed) {
    session = {
      suitePath: key,
      store: new SuiteFileStore(),
      panelIds: new Set(),
      warmup: null,
      warmupGeneration: 0,
    };
    sessions.set(key, session);
  }
  session.panelIds.add(params.panelId);
  void seedAndWarmup(session, params.rootText, params.projectRoot);
  return session;
}

async function seedAndWarmup(
    session: SuiteSession, rootText: string,
    projectRoot?: string): Promise<void> {
  const stamp = await stampFile(session.suitePath);
  session.store.seed(session.suitePath, rootText, stamp);
  ensureSuiteWarmup(session, projectRoot);
}

/**
 * Start (or reuse) full hierarchy warmup for the session.
 * Safe to call repeatedly; shares one in-flight promise.
 */
export function ensureSuiteWarmup(
    session: SuiteSession, projectRoot?: string): Promise<WarmupResult> {
  if (session.warmup) {
    return session.warmup;
  }
  const gen = ++session.warmupGeneration;
  const started = Date.now();
  session.warmup = (async (): Promise<WarmupResult> => {
    const resolvedRoot = projectRoot ??
        findProjectRootSync(
            session.suitePath, fs.existsSync, path.dirname, path.join) ??
        undefined;
    const result = await getCachedSuiteHierarchy({
      suiteFilePath: session.suitePath,
      projectRoot: resolvedRoot,
      loadRootText: async () => session.store.get(session.suitePath),
      fileLoader: session.store.asLoader(),
    });
    if (gen !== session.warmupGeneration || session.store.isDisposed) {
      return {
        tree: result.tree,
        fromCache: result.fromCache,
        durationMs: Date.now() - started,
        fileCount: session.store.size(),
      };
    }
    return {
      tree: result.tree,
      fromCache: result.fromCache,
      durationMs: Date.now() - started,
      fileCount: session.store.size(),
    };
  })();
  session.warmup.catch(() => {
    if (session.warmupGeneration === gen) {
      session.warmup = null;
    }
  });
  return session.warmup;
}

/** Wait for in-flight/full warmup; used by Start so it joins the same pipeline. */
export async function awaitSuiteWarmup(suitePath: string): Promise<WarmupResult|undefined> {
  const session = getSuiteSession(suitePath);
  if (!session) {
    return undefined;
  }
  if (!session.warmup) {
    ensureSuiteWarmup(session);
  }
  try {
    return await session.warmup!;
  } catch {
    return undefined;
  }
}

/** Root suite text changed in the editor — refresh seed and rebuild warmup. */
export function onSuiteRootContentChanged(
    suitePath: string, rootText: string): void {
  const session = getSuiteSession(suitePath);
  if (!session || session.store.isDisposed) {
    return;
  }
  session.warmup = null;
  session.warmupGeneration += 1;
  void stampFile(session.suitePath).then((stamp) => {
    session.store.invalidate(session.suitePath);
    session.store.seed(session.suitePath, rootText, stamp);
    ensureSuiteWarmup(session);
  });
}

/** Invalidate one path (and drop warmup so Start rebuilds tree from FileStore). */
export function invalidateSuiteFile(suitePath: string, filePath: string): void {
  const session = getSuiteSession(suitePath);
  if (!session) {
    return;
  }
  session.store.invalidate(filePath);
  session.warmup = null;
  session.warmupGeneration += 1;
}

/**
 * Release a panel's hold on the session. When no panels remain, dispose the
 * FileStore (RAM cleanup).
 */
export function releaseSuiteSession(suitePath: string, panelId: string): void {
  const key = sessionKey(suitePath);
  const session = sessions.get(key);
  if (!session) {
    return;
  }
  session.panelIds.delete(panelId);
  if (session.panelIds.size > 0) {
    return;
  }
  session.warmup = null;
  session.warmupGeneration += 1;
  session.store.dispose();
  sessions.delete(key);
}

/** Test helper. */
export function clearAllSuiteSessions(): void {
  for (const session of sessions.values()) {
    session.store.dispose();
  }
  sessions.clear();
}
