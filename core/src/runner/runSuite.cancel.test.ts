import {prepareSuiteRun} from './runSuite';
import {createSuiteBundle} from '../suite/suiteBundle';
import {executeSuiteBundle} from '../suite/suiteBundleRunner';

const childTest = 'type: test\nname: child\nsteps: []\n';

const runFileOk = async () => ({
  docType: 'test' as const,
  displayName: 'child',
  identifier: 'child',
  js: '',
  result: {success: true, durationMs: 1, errors: [], logs: []},
  inputsUsed: {},
  envVarsUsed: {},
});

function makeBundle(
    children: any[],
    extra: Record<string, any> = {},
) {
  return createSuiteBundle({
    rootSuitePath: '/tmp/suite.mmt',
    hierarchy: {
      kind: 'suite',
      id: 'root',
      path: '/tmp/suite.mmt',
      title: extra.title || 'Cancel suite',
      children,
    },
    servers: extra.servers,
  } as any);
}

function baseOptions(overrides: Record<string, any> = {}) {
  return {
    file: '',
    fileType: 'raw',
    filePath: '/tmp/suite.mmt',
    manualInputs: {},
    envvar: {},
    manualEnvvars: {},
    fileLoader: async () => childTest,
    jsRunner: async () => {},
    logger: () => {},
    reporter: () => {},
    ...overrides,
  };
}

describe('suite bundle cancellation', () => {
  it('keeps suite title and manual inputs on prepare', () => {
    const prepared = prepareSuiteRun(
        'type: suite\ntitle: Cancel suite\nitems:\n  - test1.mmt\n', {k: 1});
    expect(prepared.title).toBe('Cancel suite');
    expect(prepared.inputsUsed).toEqual({k: 1});
  });

  it('stops before starting the next group when aborted', async () => {
    const controller = new AbortController();
    let loads = 0;
    const bundle = makeBundle([
      {kind: 'group', id: 'g1', label: 'G1', children: [{kind: 'test', id: 't1', path: '/tmp/test1.mmt'}]},
      {kind: 'group', id: 'g2', label: 'G2', children: [{kind: 'test', id: 't2', path: '/tmp/test2.mmt'}]},
    ]);

    const out = await executeSuiteBundle({
      bundle,
      options: baseOptions({
        abortSignal: controller.signal,
        fileLoader: async () => {
          loads += 1;
          controller.abort();
          return childTest;
        },
      }) as any,
      preLogs: [],
      runFile: runFileOk as any,
    });
    expect(loads).toBeGreaterThanOrEqual(1);
    expect(out.result?.success).toBe(false);
  });

  it('skips tests when suite servers cannot start and still prepends preLogs', async () => {
    const bundle = makeBundle(
        [{kind: 'test', id: 't1', path: '/tmp/test1.mmt'}],
        {title: 'Servers', servers: ['/tmp/mock.mmt']},
    );
    const logs: string[] = [];
    const out = await executeSuiteBundle({
      bundle,
      options: baseOptions({
        logger: (_l: string, m: string) => logs.push(m),
      }) as any,
      preLogs: [{level: 'info', message: 'prelog'}],
      runFile: async () => {
        throw new Error('should not run children');
      },
    });
    expect(out.result?.success).toBe(false);
    expect(logs.some(l => l.includes('no server runner'))).toBe(true);
    expect(out.result?.logs).toContain('prelog');
  });

  it('starts suite servers, registers them, and reports cleanup errors', async () => {
    const bundle = makeBundle(
        [{kind: 'test', id: 't1', path: '/tmp/test1.mmt'}],
        {title: 'Servers', servers: ['./mock.mmt']},
    );
    const logs: string[] = [];
    const out = await executeSuiteBundle({
      bundle,
      options: baseOptions({
        projectRoot: '/tmp',
        logger: (_l: string, m: string) => logs.push(m),
        serverRunner: async () => () => {
          throw new Error('stop failed');
        },
      }) as any,
      preLogs: [],
      runFile: runFileOk as any,
    });
    expect(out.result?.success).toBe(true);
    expect(logs.some(l => l.includes('Error stopping server'))).toBe(true);
  });

  it('fails when a suite server throws and records child load failures', async () => {
    const withServer = makeBundle(
        [{kind: 'test', id: 't1', path: '/tmp/test1.mmt'}],
        {title: 'Boom', servers: ['/tmp/mock.mmt']},
    );
    const startFail = await executeSuiteBundle({
      bundle: withServer,
      options: baseOptions({
        serverRunner: async () => {
          throw new Error('bind');
        },
      }) as any,
      preLogs: [],
      runFile: runFileOk as any,
    });
    expect(startFail.result?.success).toBe(false);

    const childFailBundle = makeBundle(
        [{kind: 'test', id: 'gone', path: '/tmp/gone.mmt'}],
        {title: 'Child fail'},
    );
    const childFail = await executeSuiteBundle({
      bundle: childFailBundle,
      options: baseOptions({
        fileLoader: async () => {
          throw new Error('ENOENT gone');
        },
      }) as any,
      preLogs: [],
      runFile: runFileOk as any,
    });
    expect(childFail.result?.success).toBe(false);
    expect(childFail.result?.errors.some((e: string) => e.includes('ENOENT'))).toBe(true);
  });

  it('cancels a parallel group member via a delayed abort flag', async () => {
    const bundle = makeBundle([
      {kind: 'test', id: 'a', path: '/tmp/a.mmt'},
      {kind: 'test', id: 'b', path: '/tmp/b.mmt'},
    ], {title: 'Parallel cancel'});
    let reads = 0;
    const abortSignal = {
      get aborted() {
        reads += 1;
        return reads > 1;
      },
    };
    const out = await executeSuiteBundle({
      bundle,
      options: baseOptions({abortSignal}) as any,
      preLogs: [],
      runFile: runFileOk as any,
    });
    expect(out.result?.success).toBe(false);
  });
});
