import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import {resolveProjectRootEnvFilePath} from './file';
import {resolveWorkspaceEnvFilePath} from './network';

jest.mock('./network', () => ({
  resolveWorkspaceEnvFilePath: jest.fn(() => undefined),
}));

jest.mock('vscode', () => ({
  workspace: {workspaceFolders: undefined},
  window: {
    showWarningMessage: () => {},
    showErrorMessage: () => {},
    showTextDocument: async () => {},
  },
  commands: {
    executeCommand: async () => {},
  },
  Uri: {
    file: (p: string) => ({fsPath: p, toString: () => p}),
  },
}), {virtual: true});

describe('resolveProjectRootEnvFilePath', () => {
  let tmpRoot = '';
  const mockedWorkspaceEnv =
      resolveWorkspaceEnvFilePath as jest.MockedFunction<
          typeof resolveWorkspaceEnvFilePath>;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-project-env-'));
    mockedWorkspaceEnv.mockReset();
    mockedWorkspaceEnv.mockReturnValue(undefined);
  });

  afterEach(() => {
    if (tmpRoot) {
      fs.rmSync(tmpRoot, {recursive: true, force: true});
    }
  });

  it('returns the nearest multimeter.mmt walked up from the current file', () => {
    const projectRoot = path.join(tmpRoot, 'project');
    const testsDir = path.join(projectRoot, 'test', 'auth');
    fs.mkdirSync(testsDir, {recursive: true});
    const envFile = path.join(projectRoot, 'multimeter.mmt');
    fs.writeFileSync(envFile, 'type: env\n');
    const currentFile = path.join(testsDir, 'test_login.mmt');
    fs.writeFileSync(currentFile, 'type: test\n');

    expect(resolveProjectRootEnvFilePath(currentFile)).toBe(envFile);
  });

  it('returns env.mmt when that is the nearest project env file', () => {
    const projectRoot = path.join(tmpRoot, 'project');
    const testsDir = path.join(projectRoot, 'test');
    fs.mkdirSync(testsDir, {recursive: true});
    const envFile = path.join(projectRoot, 'env.mmt');
    fs.writeFileSync(envFile, 'type: env\n');
    const currentFile = path.join(testsDir, 'login.mmt');
    fs.writeFileSync(currentFile, 'type: test\n');

    expect(resolveProjectRootEnvFilePath(currentFile)).toBe(envFile);
  });

  it('uses the configured workspace env file when no multimeter.mmt is found', () => {
    const projectRoot = path.join(tmpRoot, 'examples');
    const testsDir = path.join(projectRoot, 'tests');
    fs.mkdirSync(testsDir, {recursive: true});
    const envFile = path.join(projectRoot, 'env.mmt');
    fs.writeFileSync(envFile, 'type: env\n');
    const currentFile = path.join(testsDir, 'login.mmt');
    fs.writeFileSync(currentFile, 'type: test\n');
    mockedWorkspaceEnv.mockReturnValue(envFile);

    expect(resolveProjectRootEnvFilePath(currentFile)).toBe(envFile);
  });

  it('returns undefined when no project env file can be resolved', () => {
    const currentFile = path.join(tmpRoot, 'orphan.mmt');
    fs.writeFileSync(currentFile, 'type: test\n');

    expect(resolveProjectRootEnvFilePath(currentFile)).toBeUndefined();
  });
});
