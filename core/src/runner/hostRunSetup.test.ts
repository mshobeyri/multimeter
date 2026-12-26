import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {resolveHostRunEnv} from './hostRunSetup';
import {findNearestEnvFileSync} from '../util/fileHelper';

describe('hostRunSetup', () => {
  it('resolves suite preset from multimeter.mmt beside the suite when project root is missing', async () => {
    const files: Record<string, string> = {
      '/proj/suite.mmt': [
        'type: suite',
        'environment:',
        '  preset: staging',
        'items:',
        '  - a.mmt',
        '',
      ].join('\n'),
      '/proj/multimeter.mmt': [
        'type: env',
        'variables:',
        '  base_url:',
        '    local: http://local',
        '    staging: http://staging',
        'presets:',
        '  runner:',
        '    staging:',
        '      base_url: staging',
        '',
      ].join('\n'),
    };
    const resolved = await resolveHostRunEnv({
      rawText: files['/proj/suite.mmt'],
      filePath: '/proj/suite.mmt',
      fileLoader: async (p: string) => files[p] || '',
      cliOverridesSuiteEnv: true,
    });
    expect(resolved.envvar.base_url).toBe('http://staging');
  });

  it('fails when a required env file is missing', async () => {
    await expect(resolveHostRunEnv({
      rawText: 'type: test\nsteps:\n  - print: ok\n',
      filePath: '/proj/test.mmt',
      envFilePath: '/proj/missing.mmt',
      envFileRequired: true,
      fileLoader: async () => '',
    })).rejects.toThrow('Env file not found: /proj/missing.mmt');
  });

  it('rewrites a CLI-style ENOENT from the loader as Env file not found', async () => {
    const missing = path.join(os.tmpdir(), 'mmt-missing-env', 'no-such.mmt');
    await expect(resolveHostRunEnv({
      rawText: 'type: test\nsteps:\n  - print: ok\n',
      filePath: '/proj/test.mmt',
      envFilePath: missing,
      envFileRequired: true,
      fileLoader: async (p: string) => fs.readFileSync(p, 'utf8'),
    })).rejects.toThrow(`Env file not found: ${missing}`);
  });

  it('preserves the original error when a required env file cannot be parsed', async () => {
    await expect(resolveHostRunEnv({
      rawText: 'type: test\nsteps:\n  - print: ok\n',
      filePath: '/proj/test.mmt',
      envFilePath: '/proj/broken.mmt',
      envFileRequired: true,
      fileLoader: async () => {
        throw new Error('EACCES: permission denied');
      },
    })).rejects.toThrow('EACCES: permission denied');
  });

  it('loads env defaults and a named preset from the env file', async () => {
    const files: Record<string, string> = {
      '/proj/multimeter.mmt': [
        'type: env',
        'variables:',
        '  region:',
        '    eu: eu',
        '    us: us',
        'presets:',
        '  runner:',
        '    staging:',
        '      region: us',
        '',
      ].join('\n'),
    };
    const resolved = await resolveHostRunEnv({
      rawText: 'type: test\nsteps:\n  - print: ok\n',
      filePath: '/proj/test.mmt',
      envFilePath: '/proj/multimeter.mmt',
      preset: 'staging',
      manualEnvvars: {trace: true},
      fileLoader: async (p: string) => files[p] || '',
    });
    expect(resolved.envvar.region).toBe('us');
    expect(resolved.envvar.trace).toBe(true);
  });
});

describe('findNearestEnvFileSync', () => {
  it('prefers multimeter.mmt over env.mmt in the same directory', () => {
    const existing = new Set(['/proj/app/multimeter.mmt', '/proj/app/env.mmt']);
    const found = findNearestEnvFileSync(
        '/proj/app/test.mmt',
        (p) => existing.has(p),
        (p) => p.split('/').slice(0, -1).join('/') || '/',
        (...parts) => parts.join('/').replace(/\/+/g, '/'),
    );
    expect(found).toBe('/proj/app/multimeter.mmt');
  });
});
