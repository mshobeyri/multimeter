jest.mock('vscode', () => ({
  workspace: {
    textDocuments: [] as Array<{
      uri: {scheme: string; fsPath: string};
      version: number;
      isDirty: boolean;
      getText: () => string;
    }>,
  },
}), {virtual: true});

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

import {clearSuiteHierarchyCache} from './suiteHierarchyCache';
import {
  SuiteFileStore,
  acquireSuiteSession,
  awaitSuiteWarmup,
  clearAllSuiteSessions,
  getSuiteFileStore,
  releaseSuiteSession,
  SUITE_FILE_STORE_CONCURRENCY,
} from './suiteFileStore';

describe('suiteFileStore', () => {
  let tmpDir: string;

  beforeEach(() => {
    clearSuiteHierarchyCache();
    clearAllSuiteSessions();
    (vscode.workspace as any).textDocuments = [];
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-file-store-'));
  });

  afterEach(() => {
    clearSuiteHierarchyCache();
    clearAllSuiteSessions();
    fs.rmSync(tmpDir, {recursive: true, force: true});
  });

  function write(rel: string, content: string): string {
    const full = path.join(tmpDir, rel);
    fs.mkdirSync(path.dirname(full), {recursive: true});
    fs.writeFileSync(full, content, 'utf8');
    return full;
  }

  it('dedupes parallel gets for the same path', async () => {
    const filePath = write('a.mmt', 'type: test\ntitle: A\nsteps:\n  - assert: 1 == 1\n');
    const store = new SuiteFileStore();
    const [a, b, c] = await Promise.all([
      store.get(filePath),
      store.get(filePath),
      store.get(filePath),
    ]);
    expect(a).toContain('title: A');
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(store.size()).toBe(1);
    store.dispose();
  });

  it('prefers open editor text over disk', async () => {
    const filePath = write('open.mmt', 'disk version');
    (vscode.workspace as any).textDocuments = [{
      uri: {scheme: 'file', fsPath: filePath},
      version: 2,
      isDirty: true,
      getText: () => 'editor version',
    }];
    const store = new SuiteFileStore();
    expect(await store.get(filePath)).toBe('editor version');
    store.dispose();
  });

  it('reloads when the file stamp changes after a cache hit', async () => {
    const filePath = write('stale.mmt', 'version one');
    const store = new SuiteFileStore();
    expect(await store.get(filePath)).toContain('version one');

    fs.writeFileSync(filePath, 'version two', 'utf8');
    // Distinct mtime so stampFile sees a change on fast filesystems.
    const next = Date.now() / 1000 + 5;
    fs.utimesSync(filePath, next, next);

    expect(await store.get(filePath)).toContain('version two');
    store.dispose();
  });

  it('clears RAM when the last panel releases the session', async () => {
    const child = write('child.mmt', [
      'type: test',
      'title: Child',
      'steps:',
      '  - assert: 1 == 1',
      '',
    ].join('\n'));
    const root = write('root.mmt', [
      'type: suite',
      'title: Root',
      'items:',
      '  - child.mmt',
      '',
    ].join('\n'));
    const rootText = fs.readFileSync(root, 'utf8');

    acquireSuiteSession({
      suitePath: root,
      panelId: 'panel:1',
      rootText,
    });
    const warm = await awaitSuiteWarmup(root);
    expect(warm).toBeTruthy();
    expect(warm!.fileCount).toBeGreaterThanOrEqual(1);
    expect(getSuiteFileStore(root)?.size()).toBeGreaterThanOrEqual(1);

    releaseSuiteSession(root, 'panel:1');
    expect(getSuiteFileStore(root)).toBeUndefined();
    // silence unused
    expect(child).toBeTruthy();
  });

  it('exposes the agreed concurrency cap', () => {
    expect(SUITE_FILE_STORE_CONCURRENCY).toBe(8);
  });
});
