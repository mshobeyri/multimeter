import fs from 'fs';
import os from 'os';
import path from 'path';

import {handleRun} from './handlers';

function writeProject(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-mcp-env-'));
  fs.mkdirSync(path.join(root, 'test'));
  fs.mkdirSync(path.join(root, 'api'));
  fs.writeFileSync(path.join(root, 'multimeter.mmt'), [
    'type: env',
    'variables:',
    '  base_url: https://test.mmt.dev',
    '  region: eu',
    'presets:',
    '  runner:',
    '    staging:',
    '      region: us',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'api', 'echo.mmt'), [
    'type: api',
    'url: e:base_url',
    'method: GET',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'test', 'check.mmt'), [
    'type: test',
    'steps:',
    '  - check: e:base_url == https://test.mmt.dev',
    '    report: all',
    '  - check: e:region == eu',
    '    report: all',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'test', 'import.mmt'), [
    'type: test',
    'import:',
    '  echoApi: +/api/echo.mmt',
    'steps:',
    '  - call: echoApi',
    '    id: echoed',
    '    expect:',
    '      status: == 200',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'suite.mmt'), [
    'type: suite',
    'environment:',
    '  variables:',
    '    region: suite',
    'items:',
    '  - test/suite_region.mmt',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'test', 'suite_region.mmt'), [
    'type: test',
    'steps:',
    '  - check: e:region == suite',
    '    report: all',
    '',
  ].join('\n'));
  return root;
}

describe('MCP run env', () => {
  let root = '';

  beforeEach(() => {
    root = writeProject();
  });

  afterEach(() => {
    fs.rmSync(root, {recursive: true, force: true});
  });

  it('loads the nearest multimeter.mmt', async () => {
    const result = await handleRun({
      file: 'test/check.mmt',
      workspaceRoot: root,
      quiet: true,
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.errors).toEqual([]);
    expect(payload.success).toBe(true);
  });

  it('applies a preset, and lets env override it', async () => {
    fs.writeFileSync(path.join(root, 'test', 'region.mmt'), [
      'type: test',
      'steps:',
      '  - check: e:region == us',
      '    report: all',
      '',
    ].join('\n'));
    const presetRun = await handleRun({
      file: 'test/region.mmt',
      workspaceRoot: root,
      preset: 'staging',
      quiet: true,
    });
    expect(JSON.parse(presetRun.content[0].text).success).toBe(true);

    fs.writeFileSync(path.join(root, 'test', 'region.mmt'), [
      'type: test',
      'steps:',
      '  - check: e:region == override',
      '    report: all',
      '',
    ].join('\n'));
    const overrideRun = await handleRun({
      file: 'test/region.mmt',
      workspaceRoot: root,
      preset: 'staging',
      env: {region: 'override'},
      quiet: true,
    });
    expect(JSON.parse(overrideRun.content[0].text).success).toBe(true);
  });

  it('applies suite environment variables', async () => {
    const result = await handleRun({
      file: 'suite.mmt',
      workspaceRoot: root,
      quiet: true,
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.errors).toEqual([]);
    expect(payload.success).toBe(true);
  });

  it('resolves +/ imports from the project root', async () => {
    const result = await handleRun({
      file: 'test/import.mmt',
      workspaceRoot: root,
      quiet: true,
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.errors).toEqual([]);
    expect(payload.success).toBe(true);
  });

  it('fails when the caller names a missing env file', async () => {
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-mcp-missing-env-'));
    try {
      fs.writeFileSync(path.join(bare, 'check.mmt'), [
        'type: test',
        'steps:',
        '  - check: 1 == 1',
        '    report: all',
        '',
      ].join('\n'));
      const result = await handleRun({
        file: 'check.mmt',
        workspaceRoot: bare,
        envFile: 'missing.mmt',
        quiet: true,
      });
      const payload = JSON.parse(result.content[0].text);
      expect(payload.success).toBe(false);
      expect(payload.errors.join('\n')).toMatch(/Env file not found:.*missing\.mmt/);
    } finally {
      fs.rmSync(bare, {recursive: true, force: true});
    }
  });

  it('still runs when the caller passes env and there is no env file', async () => {
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-mcp-bare-'));
    try {
      fs.writeFileSync(path.join(bare, 'check.mmt'), [
        'type: test',
        'steps:',
        '  - check: e:token == abc',
        '    report: all',
        '',
      ].join('\n'));
      const result = await handleRun({
        file: 'check.mmt',
        workspaceRoot: bare,
        env: {token: 'abc'},
        quiet: true,
      });
      expect(JSON.parse(result.content[0].text).success).toBe(true);
    } finally {
      fs.rmSync(bare, {recursive: true, force: true});
    }
  });
});
