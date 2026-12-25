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
