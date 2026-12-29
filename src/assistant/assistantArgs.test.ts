jest.mock('vscode', () => {
  const fs = require('fs');
  const path = require('path');
  const createOutputChannel = () => ({
    trace: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    show: jest.fn(),
  });
  class EventEmitter {
    event = () => ({dispose() {}});
    fire() {}
    dispose() {}
  }
  return {
    EventEmitter,
    Uri: {
      file: (p: string) => ({fsPath: path.resolve(p)}),
    },
    window: {
      createOutputChannel,
      showErrorMessage: jest.fn(),
      showWarningMessage: jest.fn(),
      showInformationMessage: jest.fn(),
    },
    workspace: {
      fs: {
        readFile: async (uri: {fsPath: string}) => fs.promises.readFile(uri.fsPath),
      },
    },
  };
}, {virtual: true});

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {parseAssistantRunArgs} from './assistantArgs';

interface TempContext {
  workspaceState: {
    get: jest.Mock<any, any>;
  };
}

describe('parseAssistantRunArgs', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, {recursive: true, force: true});
      }
    }
  });

  function createTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assistant-args-'));
    tempDirs.push(dir);
    return dir;
  }

  it('parses manual inputs, environment options, and workspace env state', async () => {
    const dir = createTempDir();
    const filePath = path.join(dir, 'api.mmt');
    const fileContents = 'type: api\nname: example';
    fs.writeFileSync(filePath, fileContents, 'utf8');

    const envPath = path.join(dir, 'envs.mmt');
    fs.writeFileSync(envPath, `type: env\nvariables:\n  API_URL:\n    dev: http://dev.example.com\n    prod: http://prod.example.com\n  AUTH_TOKEN:\n    default: authToken\npresets:\n  runner:\n    dev:\n      API_URL: dev\n      AUTH_TOKEN: default\n`, 'utf8');

    const extraPath = path.join(dir, 'extra.txt');
    fs.writeFileSync(extraPath, 'extra-data', 'utf8');

    const context: TempContext = {
      workspaceState: {
        get: jest.fn().mockReturnValue([
          {name: 'LOCAL_ONLY', value: 'from-context'},
          {name: 'UNUSED', value: 'value'},
        ]),
      },
    };

    const prompt = `${filePath} --input limit=5 --env debug=true --environment-file ${path.basename(envPath)} --preset runner.dev --print-js --out output.log`;

    const result = await parseAssistantRunArgs(dir, prompt, context as any);

    expect(result.printJs).toBe(true);
    expect(result.outFile).toBe('output.log');

    const {runFileOptions} = result;
    expect(runFileOptions.filePath).toBe(filePath);
    expect(runFileOptions.file).toBe(fileContents);
    expect(runFileOptions.manualInputs).toEqual({limit: 5});
    expect(runFileOptions.manualEnvvars).toEqual({debug: true});
    expect(runFileOptions.envvar).toEqual({
      LOCAL_ONLY: 'from-context',
      UNUSED: 'value',
      debug: true,
      API_URL: 'http://dev.example.com',
      AUTH_TOKEN: 'authToken',
    });

    const loaderResult = await runFileOptions.fileLoader('extra.txt');
    expect(loaderResult).toBe('extra-data');
  });

  it('supports short -i and -e flags', async () => {
    const dir = createTempDir();
    const filePath = path.join(dir, 'api.mmt');
    fs.writeFileSync(filePath, 'type: api\nname: short-flags', 'utf8');

    const context: TempContext = {
      workspaceState: {get: jest.fn().mockReturnValue([])},
    };

    const prompt = `${filePath} -i limit 5 -i token=abc123 -e certificate=sss -e stage beta -o result.json`;
    const result = await parseAssistantRunArgs(dir, prompt, context as any);

    expect(result.outFile).toBe('result.json');
    expect(result.runFileOptions.manualInputs).toEqual({limit: 5, token: 'abc123'});
    expect(result.runFileOptions.manualEnvvars).toEqual({certificate: 'sss', stage: 'beta'});
  });

  it('supports short -F, -P, and multiple presets', async () => {
    const dir = createTempDir();
    const filePath = path.join(dir, 'api.mmt');
    fs.writeFileSync(filePath, 'type: api\nname: preset-flags', 'utf8');

    const envPath = path.join(dir, 'envs.mmt');
    fs.writeFileSync(envPath, `type: env
variables:
  API_URL:
    dev: http://dev.example.com
    prod: http://prod.example.com
  MODE:
    debug: debug
    release: release
presets:
  runner:
    dev:
      API_URL: dev
      MODE: debug
  custom:
    prod:
      MODE: release
`, 'utf8');

    const context: TempContext = {
      workspaceState: {get: jest.fn().mockReturnValue([])},
    };

    const prompt =
        `${filePath} -F ${path.basename(envPath)} -P runner.dev -P custom.prod`;
    const result = await parseAssistantRunArgs(dir, prompt, context as any);

    expect(result.runFileOptions.envvar).toEqual({
      API_URL: 'http://dev.example.com',
      MODE: 'release',
    });
  });

  it('fails when the named env file is missing', async () => {
    const dir = createTempDir();
    const filePath = path.join(dir, 'check.mmt');
    fs.writeFileSync(filePath, 'type: test\nsteps:\n  - check: 1 == 1\n', 'utf8');
    const context: TempContext = {
      workspaceState: {get: jest.fn().mockReturnValue([])},
    };
    await expect(parseAssistantRunArgs(dir, `${filePath} -F missing.mmt`, context as any))
        .rejects.toThrow(/Env file not found:.*missing\.mmt/);
  });

  it('applies suite environment variables', async () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, 'suite-env.mmt'), 'type: env\nvariables:\n  region: eu\n', 'utf8');
    const suitePath = path.join(dir, 'suite.mmt');
    fs.writeFileSync(suitePath, [
      'type: suite',
      'environment:',
      '  file: suite-env.mmt',
      'items:',
      '  - check.mmt',
      '',
    ].join('\n'), 'utf8');
    const context: TempContext = {
      workspaceState: {get: jest.fn().mockReturnValue([])},
    };
    const result = await parseAssistantRunArgs(dir, suitePath, context as any);
    expect(result.runFileOptions.envvar).toEqual(expect.objectContaining({region: 'eu'}));
  });

  it('throws when no file argument is provided', async () => {
    const context: TempContext = {
      workspaceState: {get: jest.fn().mockReturnValue([])},
    };

    await expect(parseAssistantRunArgs('/tmp', '', context as any))
        .rejects.toThrow(/Usage: \/run/);
  });
});
