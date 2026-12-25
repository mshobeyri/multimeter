import {yamlToAPI} from '../parse/apiParsePack';
import {validateAuth} from '../parse/apiParsePack';
import {apiToJSfunc, rootTestToJsfunc, testToJsfunc,} from './JSer';
import {APIContext, restoreUrlEncodedJsPlaceholders} from './JSerAPI';
import {setFileLoader} from './JSerFileLoader';
import {importsToJsfunc} from './JSerImports';
import {runJSCode} from '../runner/jsRunner';
import {TestContext, variableReplacer} from './JSerTest';
import {assertToJSfunc, checkToJSfunc, collectCallHttpIds, conditionalStatementToJSfunc, delayToJSfunc, flowStagesToJsfunc, flowToJsFunc, formatLogicalCondition, parseComparisonParts, parseExpectValue, parseLogicalCondition, setenvToJSfunc} from './JSerTestFlow';
import {createTestFileLoaderMock} from '../runner/testFileLoaderMock';
import {normalizeReportConfig} from '../data/TestData';
import {OMIT_SENTINEL} from '../tokens/omitKeyword';

describe('normalizeReportConfig', () => {
  it('returns defaults when undefined', () => {
    const result = normalizeReportConfig(undefined);
    expect(result).toEqual({ internal: 'all', external: 'fails' });
  });

  it('applies string shorthand to both internal and external', () => {
    expect(normalizeReportConfig('all')).toEqual({ internal: 'all', external: 'all' });
    expect(normalizeReportConfig('fails')).toEqual({ internal: 'fails', external: 'fails' });
    expect(normalizeReportConfig('none')).toEqual({ internal: 'none', external: 'none' });
  });

  it('uses object values with defaults for missing fields', () => {
    expect(normalizeReportConfig({ internal: 'none' })).toEqual({ internal: 'none', external: 'fails' });
    expect(normalizeReportConfig({ external: 'all' })).toEqual({ internal: 'all', external: 'all' });
    expect(normalizeReportConfig({ internal: 'fails', external: 'none' })).toEqual({ internal: 'fails', external: 'none' });
  });
});

describe('setenvToJSfunc', () => {
  it('emits one setenv_ call for multiple keys', () => {
    const js = setenvToJSfunc({ xxx: 111, yyy: 12121 }, true);
    expect(js).toBe('setenv_({ "xxx": 111, "yyy": 12121 });');
  });

  it('returns empty string when not root', () => {
    expect(setenvToJSfunc({ xxx: 111 }, false)).toBe('');
  });
});

describe('flowStagesToJsfunc', () => {
  it('generates parallel execution for independent stages', async () => {
    const stages = [
      {
        id: 'stage1',
        steps: [
          {type: 'call', id: 'step1', target: 'apiFunc1', inputs: ['a']},
        ],
      },
      {
        id: 'stage2',
        steps: [
          {type: 'call', id: 'step2', target: 'apiFunc2', inputs: ['b']},
        ],
      },
    ];
    const js = await flowStagesToJsfunc(stages as any, true);
    expect(js).toContain('const stage1Promise = (async () =>');
    expect(js).toContain('const stage2Promise = (async () =>');
    expect(js).toContain('await Promise.all([stage1Promise, stage2Promise]);');
  });

  it('generates dependency handling for dependent stages', async () => {
    const stages = [
      {
        id: 'stage1',
        steps: [
          {type: 'call', id: 'step1', target: 'apiFunc1', inputs: ['a']},
        ],
      },
      {
        id: 'stage2',
        after: ['stage1'],
        steps: [
          {type: 'call', id: 'step2', target: 'apiFunc2', inputs: ['b']},
        ],
      },
    ];
    const js = await flowStagesToJsfunc(stages as any, true);
    expect(js).toContain('await Promise.all([stage1Promise]);');
    expect(js).toContain('const stage2Promise = (async () =>');
    expect(js).toContain('await Promise.all([stage1Promise, stage2Promise]);');
  });

  it('handles multiple dependencies', async () => {
    const stages = [
      {
        id: 'stage1',
        steps: [
          {type: 'call', id: 'step1', target: 'apiFunc1', inputs: ['a']},
        ],
      },
      {
        id: 'stage2',
        steps: [
          {type: 'call', id: 'step2', target: 'apiFunc2', inputs: ['b']},
        ],
      },
      {
        id: 'stage3',
        after: ['stage1', 'stage2'],
        steps: [
          {type: 'call', id: 'step3', target: 'apiFunc3', inputs: ['c']},
        ],
      },
    ];
    const js = await flowStagesToJsfunc(stages as any, true);
    expect(js).toContain('await Promise.all([stage1Promise, stage2Promise]);');
    expect(js).toContain('const stage3Promise = (async () =>');
    expect(js).toContain(
        'await Promise.all([stage1Promise, stage2Promise, stage3Promise]);');
  });

  it('injects early return when stage condition exists', async () => {
    const stages = [
      {
        id: 'stage1',
        condition: 'equals(status, 200)',
        steps: [
          {type: 'call', id: 'step1', target: 'apiFunc1', inputs: ['a']},
        ],
      },
      {
        id: 'stage2',
        steps: [
          {type: 'call', id: 'step2', target: 'apiFunc2', inputs: ['b']},
        ],
      },
    ];
    const js = await flowStagesToJsfunc(stages as any, true);
    expect(js).toContain('const stage1Promise = (async () =>');
    // Presence of condition should introduce an early-return guard
    expect(js).toContain('if (!(');
    expect(js).toContain('return;');
    // Final Promise.all should include both launched stages
    expect(js).toContain('await Promise.all([stage1Promise, stage2Promise]);');
  });

  it('defaults to no condition (treated as true) when absent', async () => {
    const stages = [
      {
        id: 'stage1',
        steps: [
          {type: 'call', id: 'step1', target: 'apiFunc1', inputs: ['a']},
        ],
      },
      {
        id: 'stage2',
        steps: [
          {type: 'call', id: 'step2', target: 'apiFunc2', inputs: ['b']},
        ],
      },
    ];
    const js = await flowStagesToJsfunc(stages as any, true);
    expect(js).toContain('const stage1Promise = (async () =>');
    // No condition means no early-return guard injected
    expect(js.includes('if (!(')).toBe(false);
    expect(js).toContain('await Promise.all([stage1Promise, stage2Promise]);');
  });
});

describe('testToJsfunc (multi-stage)', () => {
  it('generates code for a test with only stages', async () => {
    const ctx: TestContext = {
      name: 'multiStageTest',
      test: {
        stages: [
          {
            id: 'stage1',
            steps: [
              {type: 'call', id: 'step1', target: 'apiFunc1', inputs: ['a']},
            ],
          },
          {
            id: 'stage2',
            after: ['stage1'],
            steps: [
              {type: 'call', id: 'step2', target: 'apiFunc2', inputs: ['b']},
            ],
          },
        ],
      } as any,
      inputs: {a: '', b: ''},
      envVars: {},
    };
    // Patch testToJsfunc to use flowStagesToJsfunc for this test
    const originalFlowStagesToJsfunc = (globalThis as any).flowStagesToJsfunc;
    (globalThis as any).flowStagesToJsfunc = flowStagesToJsfunc;
    const js = await testToJsfunc(ctx, true);
    (globalThis as any).flowStagesToJsfunc = originalFlowStagesToJsfunc;
    expect(js).toContain('const stage1Promise = (async () =>');
    expect(js).toContain('const stage2Promise = (async () =>');
    expect(js).toContain('await Promise.all([stage1Promise]);');
    expect(js).toContain('await Promise.all([stage1Promise, stage2Promise]);');
  });
});

describe('CSV import parsing', () => {
  it('wires through importsToJsfunc with a loader', async () => {
    const csv = `name,family,age\nmehrdad,shobeyri,35\n`;
    setFileLoader(async (p: string) => {
      if (p.endsWith('.csv')) {
        return csv;
      }
      return '';
    });
    const bundle = await importsToJsfunc({users: 'users.csv'});
    const users = new Function(bundle + '\nreturn users_;')();
    expect(users).toEqual([{name: 'mehrdad', family: 'shobeyri', age: 35}]);
  });

  it('keeps overlapping import generation on each call loader', async () => {
    const loaderFor = (file: string, body: string) => async (p: string) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return p.endsWith(file) ? body : '';
    };
    const [jsA, jsB] = await Promise.all([
      importsToJsfunc(
          {rows: '/root/a.csv'}, undefined, '/root/a.mmt', undefined,
          loaderFor('a.csv', 'name\nalpha\n')),
      importsToJsfunc(
          {rows: '/root/b.csv'}, undefined, '/root/b.mmt', undefined,
          loaderFor('b.csv', 'name\nbeta\n')),
    ]);
    expect(jsA).toContain('alpha');
    expect(jsA).not.toContain('beta');
    expect(jsB).toContain('beta');
    expect(jsB).not.toContain('alpha');
  });

  it('maps csv import keys to generated names in root imports', async () => {
    const csv = `name,age\nmehrdad,35\n`;
    setFileLoader(async (p: string) => {
      if (p === '/root/users.csv') {
        return csv;
      }
      return '';
    });

    const js = await rootTestToJsfunc({
      name: 'csvRunner',
      test: {
        import: {users: '/root/users.csv'},
        steps: [{print: 'hello'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/testflow.mmt',
    });

    expect(js).toContain('const users_ = [');
    expect(js).toContain('const users = users_');
    expect(js).not.toMatch(/const imports =/);
  });

  it('maps relative csv imports to canonical names', async () => {
    const csv = `name\nmehrdad\n`;
    setFileLoader(async (p: string) => {
      if (p === '/root/data/users.csv') {
        return csv;
      }
      return '';
    });

    const js = await rootTestToJsfunc({
      name: 'csvRunner',
      test: {
        import: {users: '../data/users.csv'},
        steps: [{print: 'hello'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/tests/main.mmt',
    });

    expect(js).not.toMatch(/const imports =/);
    expect(js).toContain('const users_ = [');
    expect(js).toContain('const users = users_');
  });


  it('detects circular imports and throws import error',
     async () => {
       setFileLoader(async (p: string) => {
         if (p === 'a.mmt') {
           return 'type: test\nimport:\n  b: b.mmt\n';
         }
         if (p === 'b.mmt') {
           return 'type: test\nimport:\n  a: a.mmt\n';
         }
         return '';
       });

       // Circular import: a -> b -> a
       await expect(importsToJsfunc({a: 'a.mmt'}))
           .rejects.toThrow(/Import error.*Circular import detected/);
     });

  it('resolves nested import paths relative to each file', async () => {
    const seen: string[] = [];
    setFileLoader(async (p: string) => {
      seen.push(p);
      if (p === '/root/a.mmt') {
        return 'type: test\nimport:\n  b: ../../../b.mmt\n';
      }
      if (p === '/b.mmt') {
        return 'type: test\nimport:\n  c: /c.mmt\n';
      }
      if (p === '/c.mmt') {
        return 'type: api\nprotocol: http\nmethod: GET\nurl: http://example.com\n';
      }
      return '';
    });

    const bundle = await importsToJsfunc({a: '/root/a.mmt'});
    expect(bundle).toContain('const a_ = async');
    expect(bundle).toContain('const c_ = async');
    expect(seen).toEqual(
        expect.arrayContaining(['/root/a.mmt', '/b.mmt', '/c.mmt']));
  });

  it('throws import error when import content is empty', async () => {
    setFileLoader(async (p: string) => {
      if (p === 'a.mmt') {
        return 'type: test\nimport:\n  b: b.mmt\n';
      }
      if (p === 'b.mmt') {
        return '';
      }
      return '';
    });
    await expect(importsToJsfunc({a: 'a.mmt'}))
        .rejects.toThrow(/Import error.*Imported file not found/);
  });

  it('fails the import walk when a nested test has invalid YAML', async () => {
    setFileLoader(async (p: string) => {
      if (p === '/root/outer.mmt') {
        return 'type: test\nimport:\n  nested: /root/nested.mmt\n';
      }
      if (p === '/root/nested.mmt') {
        return 'type: test\nimport:\n  leaf: /root/leaf.mmt\nurl: http://example.com\n  bad: indent\n';
      }
      if (p === '/root/leaf.mmt') {
        return 'type: test\nsteps:\n  - print: leaf\n';
      }
      return '';
    });
    try {
      await importsToJsfunc({outer: '/root/outer.mmt'}, undefined, '/root/main.mmt');
      throw new Error('expected import to fail');
    } catch (error: any) {
      expect(error.name).toBe('ImportCodeError');
      expect(error.path).toBe('/root/nested.mmt');
      expect(String(error.message)).toMatch(/Import error in \/root\/nested\.mmt/);
    }
  });

  it('attaches the imported file path to YAML parse errors', async () => {
    setFileLoader(async (p: string) => {
      if (p === '/root/broken.mmt') {
        return 'type: api\nurl: http://example.com\n  bad: indent\n';
      }
      return '';
    });
    try {
      await importsToJsfunc({echo: '/root/broken.mmt'}, undefined, '/root/main.mmt');
      throw new Error('expected import to fail');
    } catch (error: any) {
      expect(error.name).toBe('ImportCodeError');
      expect(error.path).toBe('/root/broken.mmt');
      expect(String(error.message)).toMatch(/Import error in \/root\/broken\.mmt/);
    }
  });

  it('throws when call expect references output not defined by imported API', async () => {
    const mock = createTestFileLoaderMock({
      '/root/main.mmt': [
        'type: test',
        'import:',
        '  echo: /root/echo.mmt',
        'steps:',
        '  - call: echo',
        '    expect:',
        '      missing_value: null',
      ].join('\n'),
      '/root/echo.mmt': [
        'type: api',
        'url: https://example.com',
        'format: json',
        'outputs:',
        '  declared_value: body.value',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    await expect(rootTestToJsfunc({
      name: 'main',
      test: {
        type: 'test',
        import: { echo: '/root/echo.mmt' },
        steps: [
          {
            call: 'echo',
            expect: { missing_value: 'null' },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    })).rejects.toThrow(/undefined output\(s\) in expect: "missing_value"/i);
  });

  it('allows hidden default output paths for imported APIs', async () => {
    const mock = createTestFileLoaderMock({
      '/root/main.mmt': [
        'type: test',
        'import:',
        '  echo: /root/echo.mmt',
        'steps:',
        '  - call: echo',
        '    expect:',
        '      _.body.body.message: hello',
        '      _.status: 200',
      ].join('\n'),
      '/root/echo.mmt': [
        'type: api',
        'url: https://example.com',
        'format: json',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    await expect(rootTestToJsfunc({
      name: 'main',
      test: {
        type: 'test',
        import: { echo: '/root/echo.mmt' },
        steps: [
          {
            call: 'echo',
            expect: {
              '_.body.body.message': 'hello',
              '_.status': 200,
            },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    })).resolves.toContain('_.body.body.message == hello');
  });

  it('throws when call debug references output not defined by imported test', async () => {
    const mock = createTestFileLoaderMock({
      '/root/main.mmt': [
        'type: test',
        'import:',
        '  child: /root/child.mmt',
        'steps:',
        '  - call: child',
        '    debug:',
        '      missing_value: == 1',
      ].join('\n'),
      '/root/child.mmt': [
        'type: test',
        'outputs:',
        '  declared_value: 1',
        'steps:',
        '  - print: hello',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    await expect(rootTestToJsfunc({
      name: 'main',
      test: {
        type: 'test',
        import: { child: '/root/child.mmt' },
        steps: [
          {
            call: 'child',
            debug: { missing_value: '== 1' },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    })).rejects.toThrow(/undefined output\(s\) in debug: "missing_value"/i);
  });

  it('names imported test functions by title and emits in reverse order',
     async () => {
       const mock = createTestFileLoaderMock({
         '/root/main.mmt':
             'type: test\nimport:\n  first: /root/first.mmt\n  second: /root/second.mmt\nsteps: []\n',
         '/root/first.mmt':
             'type: test\ntitle: First Title\nsteps:\n  - print: one\n',
         '/root/second.mmt':
             'type: test\ntitle: Second Title\nsteps:\n  - print: two\n',
       });
       setFileLoader(mock.fileLoader);

       const bundle = await importsToJsfunc({main: '/root/main.mmt'});
       // reverse emission => second_* comes before first_*
      const idxSecond = bundle.indexOf('const second_ = async');
      const idxFirst = bundle.indexOf('const first_ = async');
      expect(idxSecond).toBeGreaterThanOrEqual(0);
      expect(idxFirst).toBeGreaterThanOrEqual(0);
      expect(idxSecond).toBeLessThan(idxFirst);
     });

  it('falls back to filename when title is missing and resolves conflicts with suffix',
     async () => {
       const mock = createTestFileLoaderMock({
         '/root/a1.mmt': 'type: test\nsteps: []\n',
         '/other/a1.mmt': 'type: test\nsteps: []\n',
       });
       setFileLoader(mock.fileLoader);
       const bundle =
           await importsToJsfunc({x: '/root/a1.mmt', y: '/other/a1.mmt'});
      expect(bundle).toContain('const a1_1_ = async');
      expect(bundle).toMatch(/const a1_\d+_ = async/);
     });

  it('injects `imports` alias object in generated test functions', async () => {
    const mock = createTestFileLoaderMock({
      '/root/main.mmt':
          'type: test\nimport:\n  m: /root/my file.mmt\nsteps:\n  - call: m\n',
      '/root/my file.mmt': 'type: test\nsteps:\n  - print: hi\n',
    });
    setFileLoader(mock.fileLoader);
    const bundle = await importsToJsfunc({main: '/root/main.mmt'});
    expect(bundle).toContain('const my_file_ = async');
    // and an imports alias assignment inside the importing test (const m = my_file_)
    expect(bundle).toContain('const main_ = async');
    expect(bundle).toContain('const m = my_file_');
  });

  it('does not error when a test has no imports', async () => {
    const mock = createTestFileLoaderMock({
      '/root/noimp.mmt': 'type: test\nsteps:\n  - print: hi\n',
    });
    setFileLoader(mock.fileLoader);
    const bundle = await importsToJsfunc({main: '/root/noimp.mmt'});
    expect(bundle).toContain('const noimp_ = async');
  });
});

describe('env token replacements in generated JS', () => {
  it('replaces e:VAR and <<e:VAR>> inside template literals',
     async () => {
       const ctx: TestContext = {
         name: 'envTplTest',
         test: {
           steps:
               [{print: 'FOO=<e:FOO>, BAR=<<e:BAR>>, BAZ=e:BAZ, QUX=e:{QUX}'} as
                any]
         } as any,
         inputs: {},
         envVars: {}
       };
       const js = await rootTestToJsfunc(ctx);
       expect(js).toContain('<e:FOO>');
       expect(js).toContain('${(await mmtEnv_("BAR"))}');
       expect(js).toContain('${(await mmtEnv_("BAZ"))}');
       expect(js).toContain('e:{QUX}');
       expect(js).not.toContain('${(await mmtEnv_("FOO"))}');
       expect(js).not.toContain('${(await mmtEnv_("QUX"))}');
     });

  it('resolves r: and c: tokens in print and call titles', async () => {
    const js = await rootTestToJsfunc({
      name: 'currentPrint',
      test: {
        steps: [
          {call: 'echo', id: 'result', title: 'c:city', expect: {status: 200}} as any,
          {print: 'c:datetime'} as any,
          {print: 'now <<c:time>>'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(js).toContain("mmtCurrent_('city')");
    expect(js).toContain("console.log(mmtCurrent_('datetime'));");
    expect(js).toContain("${mmtCurrent_('time')}");
  });

  it('replaces tokens outside template literals with await mmtEnv_ lookup',
     async () => {
       const ctx: TestContext = {
         name: 'envOutsideTest',
         test: {
           steps: [{ for: 'let i = 0; i < e:LIMIT; i++', steps: [ { print: 'ok' } as any ]
           } as any]
         } as any,
         inputs: {},
         envVars: {}
       };
       const js = await rootTestToJsfunc(ctx);
       expect(js).toContain('(await mmtEnv_("LIMIT", null, \'lookup\'))');
     });

  it('variableReplacer works on raw JS strings inside and outside template literals',
     () => {
       const input = [
         'const a = e:AAA;', 'const b = e:{BBB};',
         'console.log(`X=<e:FOO> Y=<<e:BAR>> Z=e:BAZ W=e:{QUX}`);'
       ].join('\n');
       const out = variableReplacer(input);
       expect(out).toContain('const a = (await mmtEnv_("AAA", null, \'lookup\'));');
       expect(out).toContain('const b = e:{BBB};');
       expect(out).toContain(
           '`X=<e:FOO> Y=${(await mmtEnv_("BAR"))} Z=${(await mmtEnv_("BAZ"))} W=e:{QUX}`');
     });

  it('leaves quoted token text alone in strings and templates', () => {
    const input = [
      'const header = "<<e:HOST>>";',
      'const curly = "{{e:HOST}}";',
      'const xml = `&lt;&lt;e:HOST&gt;&gt;`;',
      'const body = `{"age":"<<e:HOST>>"}`;',
      'const xmlCurly = `<quoted_curly>{{c:day}}</quoted_curly>`;',
      'const live = `value=<<e:FOO>>`;',
    ].join('\n');
    const out = variableReplacer(input);
    expect(out).toContain('const header = "<<e:HOST>>";');
    expect(out).toContain('const curly = "{{e:HOST}}";');
    expect(out).toContain('`&lt;&lt;e:HOST&gt;&gt;`');
    expect(out).toContain('"age":"<<e:HOST>>"');
    expect(out).toContain('<quoted_curly>{{c:day}}</quoted_curly>');
    expect(out).not.toContain('(await mmtEnv_("HOST"))');
    expect(out).toContain('${(await mmtEnv_("FOO"))}');
  });

  it('does not double-wrap pre-existing ${envVariables.VAR} inside template literals',
     () => {
       // This is the exact regression: generated code may already have
       // ${envVariables.FOO} inside a template literal. replaceInsideTpl must
       // leave them as-is instead of producing ${${envVariables.FOO}}.
       const input = 'console.log(`url=${envVariables.HOST}/api`);';
       const out = variableReplacer(input);
       expect(out).toContain('`url=${envVariables.HOST}/api`');
       expect(out).not.toContain('${${');
     });

  it('does not double-wrap when mixing pre-existing and new env tokens in template',
     () => {
       // Template has both a pre-existing ${envVariables.HOST} and a raw e:PORT
       const input = 'const u = `http://${envVariables.HOST}:e:PORT/path`;';
       const out = variableReplacer(input);
       expect(out).toContain('${envVariables.HOST}');
       expect(out).toContain('${(await mmtEnv_("PORT"))}');
       expect(out).not.toContain('${${');
     });

  it('does not double-wrap with <<e:VAR>> inside template literal',
     () => {
       const input = 'const s = `value=<<e:FOO>>`;';
       const out = variableReplacer(input);
       expect(out).toContain('${(await mmtEnv_("FOO"))}');
       expect(out).not.toContain('${${');
     });

  it('preserves non-env ${...} expressions in template literals', () => {
    const input = 'const x = `${someVar} and e:NAME`;';
    const out = variableReplacer(input);
    expect(out).toContain('${someVar}');
    expect(out).toContain('${(await mmtEnv_("NAME"))}');
    expect(out).not.toContain('${${');
  });

  it('handles envVariables references outside template literals without wrapping',
     () => {
       // Outside backticks, envVariables.FOO should stay plain (no ${...})
       const input = 'if (envVariables.FLAG) { run(); }';
       const out = variableReplacer(input);
       expect(out).toContain('envVariables.FLAG');
       expect(out).not.toContain('${envVariables.FLAG}');
     });

  it('supports env accessor syntax inside and outside template literals', () => {
    const input = [
      'const a = e:AAA[0:1];',
      'const b = `X=<<e:FOO[0]>> Y=<<e:BAR[0:2]>>`;'
    ].join('\n');
    const out = variableReplacer(input);
    expect(out).toContain('(await mmtEnv_("AAA", "[0:1]", \'lookup\'))');
    expect(out).toContain('${(await mmtEnv_("FOO", "[0]"))}');
    expect(out).toContain('${(await mmtEnv_("BAR", "[0:2]"))}');
  });
});

describe('toInputsParams env token handling', () => {
  it('converts e:VAR input default to sync mmtEnv_ (no await in defaults)', () => {
    const {toInputsParams} = require('./JSerHelper');
    const result = toInputsParams({ host: 'e:HOST' }, '=');
    expect(result).toContain('mmtEnv_("HOST")');
    expect(result).not.toContain('await mmtEnv_');
    expect(result).not.toContain('e:HOST');
  });

  it('converts <<e:VAR>> partial input to template with sync mmtEnv_', () => {
    const {toInputsParams} = require('./JSerHelper');
    const result = toInputsParams({ url: 'http://<<e:HOST>>/path' }, '=');
    expect(result).toContain('${mmtEnv_("HOST")}');
    expect(result).not.toContain('await mmtEnv_');
    expect(result).not.toContain('${${');
  });

  it('does not double-wrap if value already contains envVariables reference', () => {
    const {toInputsParams} = require('./JSerHelper');
    // Edge case: a value that somehow already has envVariables.HOST
    // (shouldn't normally happen, but must not produce ${${envVariables.HOST}})
    const result = toInputsParams({ url: '${envVariables.HOST}/api' }, '=');
    expect(result).not.toContain('${${');
  });
});

describe('interdependent input defaults', () => {
  it('rootTestToJsfunc defers resolveInputsMap to runtime (no env embed)', async () => {
    const js = await rootTestToJsfunc({
      name: 'composeInputs',
      test: {
        title: 'compose',
        tags: [],
        description: '',
        inputs: {
          card: 'e:card',
          seq: 'e:seq',
          short: '<<i:card[0:4]>>',
          id: '<<i:short>>_<<i:seq>>',
        },
        steps: [{print: '<<i:id>>'} as any],
      } as any,
      inputs: {},
      envVars: {card: '4111111111111111', seq: '42'},
    });
    expect(js).not.toContain('const envVariables =');
    expect(js).toContain('resolveInputsMapAsync_(__mmtRawInputs, envVariables)');
    expect(js).toContain('"card":"e:card"');
    expect(js).toContain('"seq":"e:seq"');
    expect(js).toContain('"short":"<<i:card[0:4]>>"');
    expect(js).toContain('"id":"<<i:short>>_<<i:seq>>"');
    expect(js).not.toMatch(/return compose_inputs_\(\{\}\);/);
  });

  it('manual overrides stay in raw inputs for runtime resolveInputsMap', async () => {
    const js = await rootTestToJsfunc({
      name: 'overrideInputs',
      test: {
        title: 'override',
        tags: [],
        description: '',
        inputs: {
          card: 'e:card',
          seq: 'e:seq',
          id: '<<i:card>>_<<i:seq>>',
        },
        steps: [],
      } as any,
      inputs: {card: '9999000011112222', seq: '7'},
      envVars: {card: '4111111111111111', seq: '42'},
    });
    expect(js).toContain('resolveInputsMapAsync_(__mmtRawInputs, envVariables)');
    expect(js).toContain('"card":"9999000011112222"');
    expect(js).toContain('"seq":"7"');
    expect(js).toContain('"id":"<<i:card>>_<<i:seq>>"');
  });

  it('API codegen turns asd_<<i:message>> into asd_${message} default', async () => {
    const apiJs = await apiToJSfunc({
      name: 'echo',
      api: {
        type: 'api',
        title: 'Echo API',
        inputs: {
          // xx before message — ordering must still emit message first
          xx: 'asd_<<i:message>>',
          message: 'hello world',
        },
        url: 'https://test.mmt.dev/echo',
        method: 'post',
        format: 'json',
        body: {xxx: 'i:xx'},
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(apiJs).toMatch(/xx\s*=\s*`asd_\$\{message\}`/);
    expect(apiJs).not.toContain('asd_<<i:message>>');
    // Destructuring order: message before xx so the default can see it
    const paramsMatch = apiJs.match(/const echo = async \(\{([^}]*)\}/);
    expect(paramsMatch?.[1]).toBeDefined();
    const params = paramsMatch![1];
    expect(params.indexOf('message')).toBeLessThan(params.indexOf('xx'));
  });

  it('keeps quotes around numeric inputs in XML attributes', async () => {
    const apiJs = await apiToJSfunc({
      name: 'xmlAttr',
      api: {
        type: 'api',
        title: 'XML attr',
        inputs: {age: 100, active: true, ver: '1.0'},
        url: 'https://test.mmt.dev/echo',
        method: 'post',
        format: 'xml',
        body: {
          body: {
            item: {
              _attributes: {id: 'i:age', on: 'i:active', ver: 'i:ver'},
              _text: 'i:age',
            },
          },
        },
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(apiJs).toContain('id="${age}"');
    expect(apiJs).toContain('on="${active}"');
    expect(apiJs).toContain('ver="${ver}"');
    expect(apiJs).not.toContain('JSON.stringify(age)');
  });

  it('keeps a missing i: token as its text instead of a ReferenceError', async () => {
    const apiJs = await apiToJSfunc({
      name: 'echo',
      api: {
        type: 'api',
        title: 'Echo API',
        inputs: {message: 'hello'},
        url: 'https://test.mmt.dev/<<i:missing>>',
        method: 'post',
        format: 'json',
        body: {note: 'hi <<i:missing>>', ok: 'i:message'},
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(apiJs).toContain('https://test.mmt.dev/i:missing');
    expect(apiJs).toContain('hi i:missing');
    expect(apiJs).not.toMatch(/\$\{\s*missing\s*\}/);
    expect(apiJs).toContain('${message}');

    const testJs = await testToJsfunc({
      name: 'missingInput',
      test: {
        title: 'missing',
        tags: [],
        description: '',
        inputs: {message: 'hello'},
        steps: [{print: '<<i:missing>> <<i:message>>'} as any],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(testJs).toContain('i:missing');
    expect(testJs).toContain('${message}');
    expect(testJs).not.toMatch(/\$\{\s*missing\s*\}/);
  });
});

describe('output o: tokens in tests', () => {
  it('set o: keys write outputs paths and reads use outputs.', async () => {
    const js = await rootTestToJsfunc({
      name: 'outputTokens',
      test: {
        title: 'output tokens',
        tags: [],
        description: '',
        outputs: {asd: null, user: null},
        steps: [
          {set: {'o:asd': 100, 'o:user.name': 'alice'}} as any,
          {print: 'v=<<o:asd>>'} as any,
          {check: '<<o:asd>> == 100'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(js).toContain('outputs.asd = 100;');
    expect(js).toContain('outputs.user.name = `alice`;');
    expect(js).toContain('console.log(`v=${outputs.asd}`);');
    expect(js).toMatch(/outputs\.asd/);
    expect(js).not.toContain('o:asd =');
    expect(js).not.toContain('<<o:asd>>');
  });
});

describe('step id locals across stages', () => {
  it('hoists call id to high scope and reads via ${id.field}', async () => {
    const js = await rootTestToJsfunc({
      name: 'idLocals',
      test: {
        title: 'id locals',
        tags: [],
        description: '',
        steps: [
          {call: 'login', id: 'doLogin'} as any,
          {print: 't=${doLogin.token}'} as any,
          {check: '${doLogin.status} == 200'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(js).toContain('let doLogin;');
    expect(js).toContain('doLogin = await login(');
    expect(js).not.toContain('const doLogin =');
    expect(js).toContain('console.log(`t=${doLogin.token}`);');
    expect(js).not.toContain('ids_');
    expect(js).not.toContain('<<id:');
  });

  it('keeps ids reachable after if/for blocks', async () => {
    const js = await rootTestToJsfunc({
      name: 'idIf',
      test: {
        title: 'id if',
        tags: [],
        description: '',
        steps: [
          {
            if: '1 == 1',
            steps: [{call: 'login', id: 'doLogin'}],
          } as any,
          {print: '${doLogin.token}'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(js).toContain('let doLogin;');
    expect(js).toContain('doLogin = await login(');
    // Whole-value ${doLogin.token} stays typed (not string-wrapped).
    expect(js).toContain('console.log(doLogin.token)');
    expect(js).not.toContain('console.log(`${doLogin.token}`)');
  });

  it('hoists step ids across stages for ${id} after after:', async () => {
    const js = await rootTestToJsfunc({
      name: 'idStages',
      test: {
        title: 'id stages',
        tags: [],
        description: '',
        stages: [
          {
            id: 'login',
            steps: [{call: 'login', id: 'doLogin'}],
          },
          {
            id: 'profile',
            after: 'login',
            steps: [
              {print: '${doLogin.token}'} as any,
            ],
          },
        ],
      } as any,
      inputs: {},
      envVars: {},
    });
    expect(js).toContain('let doLogin;');
    expect(js).toContain('doLogin = await login(');
    expect(js).not.toContain('const doLogin =');
    expect(js).toContain('await Promise.all([loginPromise]);');
    expect(js).toContain('const profilePromise = (async () => {');
    expect(js).toContain('console.log(doLogin.token)');
    expect(js).not.toContain('console.log(`${doLogin.token}`)');
    expect(js).not.toContain('ids_');
  });
});

describe('step reporter instrumentation', () => {
  it('relies on shared check_ helper instead of inlining reporter code', async () => {
    const ctx: TestContext = {
      name: 'reporterTest',
      test: {steps: [{check: 'a == b'} as any]} as any,
      inputs: {},
      envVars: {},
    };
    const js = await rootTestToJsfunc(ctx);
    expect(js).not.toContain('__mmtReportStepHandler');
    expect(js).toContain("check_(");
    expect(js).toContain("'check'");
  });

  it('reports failed checks and asserts (default)', () => {
    // useExternalReport=false means internal run (direct)
    const checkJs = checkToJSfunc('foo == bar', false);
    expect(checkJs).toContain("check_(");
    expect(checkJs).toContain("'check'");
    expect(checkJs).toContain('foo == bar');

    const assertJs = assertToJSfunc('foo != bar', false);
    expect(assertJs).toContain("check_(");
    expect(assertJs).toContain("'assert'");
    expect(assertJs).toContain('foo != bar');
  });

  it('reports success when report: all (internal run)', () => {
    // useExternalReport=false means internal run
    const checkJs = checkToJSfunc({ actual: 'foo', operator: '==', expected: 'bar', report: 'all' } as any, false);
    // report level 'all' means report on success too
    expect(checkJs).toContain("'all'");
    expect(checkJs).toContain("'check'");
    
    const assertJs = assertToJSfunc({ actual: 'foo', operator: '!=', expected: 'bar', report: 'all' } as any, false);
    expect(assertJs).toContain("'all'");
    expect(assertJs).toContain("'assert'");
  });

  it('reports only failures with report: fails (default external)', () => {
    // useExternalReport=true means external run (suite or import)
    const checkJs = checkToJSfunc({ actual: 'foo', operator: '==', expected: 'bar' } as any, true);
    // Default external report level is 'fails'
    expect(checkJs).toContain("'fails'");
    expect(checkJs).toContain("'check'");
  });

  it('suppresses all reports with report: none', () => {
    // useExternalReport=false means internal run, but report: none overrides
    const checkJs = checkToJSfunc({ actual: 'foo', operator: '==', expected: 'bar', report: 'none' } as any, false);
    // report level 'none' is passed to check_ helper
    expect(checkJs).toContain("'none'");
  });

  it('supports object form report with internal/external', () => {
    // useExternalReport=false means use internal config
    const checkJs = checkToJSfunc({ actual: 'foo', operator: '==', expected: 'bar', report: { internal: 'all', external: 'none' } } as any, false);
    // Internal run with report.internal='all'
    expect(checkJs).toContain("'all'");
    
    // useExternalReport=true means use external config
    const checkJsExt = checkToJSfunc({ actual: 'foo', operator: '==', expected: 'bar', report: { internal: 'all', external: 'none' } } as any, true);
    // External run with report.external='none'
    expect(checkJsExt).toContain("'none'");
  });
});

describe('check/assert details templating', () => {
  it('preserves ${...} expressions in details (call result vars)', () => {
    // useExternalReport=false means internal run
    const js = checkToJSfunc({
      actual: 'a',
      operator: '==',
      expected: 'b',
      details: 'result code is ${myCall.result_code}',
    } as any, false);

    // Details is emitted as a template literal so ${...} resolves at runtime.
    expect(js).toContain('`result code is ${myCall.result_code}`');
    expect(js).toContain("check_(");
  });

  it('resolves default output roots in ${...} check actual values', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'checkDefaultOutputAccess',
      test: {
        type: 'test',
        steps: [
          {
            call: 'echo',
            id: 'xxx',
            expect: {
              'body.body.username': 'mehrdad',
            },
          } as any,
          {
            check: {
              title: 'xx',
              actual: '${xxx.body.body.username}',
              operator: '==',
              expected: 'mehrdad',
              details: 'xxx',
            },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    await runJSCode({
      js: `
        const echo = async () => ({ _: { body: { body: { username: 'mehrdad' } } } });
        ${js}
      `,
      title: 'check-default-output-access-runtime',
      logger: jest.fn(),
      runId: 'run-check-default-output',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const checkStep = events.find((event) => event.scope === 'test-step' && event.stepType === 'check');
    expect(checkStep).toBeDefined();
    expect(checkStep?.status).toBe('passed');
    expect(checkStep?.expects?.[0]).toMatchObject({
      comparison: 'body.body.username == mehrdad',
      actual: 'mehrdad',
      expected: 'mehrdad',
      status: 'passed',
    });
  });

  it('treats missing path as omit in check object comparisons', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'checkMissingPathAsOmit',
      test: {
        type: 'test',
        steps: [
          {
            call: 'echo',
            id: 'xxx',
          } as any,
          {
            check: {
              title: 'xx',
              actual: '${xxx.body.body.undefined}',
              operator: '==',
              expected: OMIT_SENTINEL as any,
              details: 'xxx',
            },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    await runJSCode({
      js: `
        const echo = async () => ({ _: { body: { body: { username: 'mehrdad' } } } });
        ${js}
      `,
      title: 'check-missing-path-as-omit',
      logger: jest.fn(),
      runId: 'run-check-missing-path-omit',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const checkStep = events.find((event) =>
      event.scope === 'test-step' &&
      event.stepType === 'check' &&
      Array.isArray(event.expects) &&
      event.expects.length > 0);
    expect(checkStep).toBeDefined();
    expect(checkStep?.status).toBe('passed');
    expect(checkStep?.expects?.[0]).toMatchObject({
      comparison: 'xxx.body.body.undefined == omit',
      status: 'passed',
    });
  });

  it('compares numeric call outputs with unquoted numeric expected values', () => {
    const statusCheck = checkToJSfunc('${iter.status} == 200', false);
    expect(statusCheck).toContain('equals_(');
    expect(statusCheck).toContain(', 200),');
    expect(statusCheck).not.toContain('`200`');

    const statusCodeCheck = checkToJSfunc('${iter.status_code} == 200', false);
    expect(statusCodeCheck).toContain('equals_(iter.status_code, 200)');

    const objectCheck = checkToJSfunc({
      actual: '${iter.status}',
      operator: '==',
      expected: 200,
    } as any, false);
    expect(objectCheck).toContain(', 200),');
    expect(objectCheck).not.toContain('`200`');
  });

  it('keeps quoted expected values as strings in runtime checks', () => {
    const checkJs = checkToJSfunc('${iter.status} == "200"', false);
    expect(checkJs).toContain('`200`');
    expect(checkJs).not.toContain(', 200),');
  });

  it('passes numeric status checks against call outputs at runtime', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'numericStatusCheck',
      test: {
        type: 'test',
        steps: [
          {
            call: 'echo',
            id: 'iter',
          } as any,
          {check: '${iter.status} == 200'} as any,
          {check: '${iter.status_code} == 200'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    await runJSCode({
      js: `
        const echo = async () => ({ status: 200, status_code: 200, _: { status: 200 } });
        ${js}
      `,
      title: 'numeric-status-check-runtime',
      logger: jest.fn(),
      runId: 'run-numeric-status-check',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const checkSteps = events.filter((event) =>
      event.scope === 'test-step' &&
      event.stepType === 'check' &&
      Array.isArray(event.expects) &&
      event.expects.length > 0);
    expect(checkSteps).toHaveLength(2);
    expect(checkSteps.every((step) => step.status === 'passed')).toBe(true);
  });
});

describe('rootTestToJsfunc + import tracker', () => {
  it('keeps top-level imports mapping as key->key when tracker lacks alias', async () => {
    const mock = createTestFileLoaderMock({
      '/root/testflow.mmt':
          'type: test\nimport:\n  kxxx: /root/txxx.mmt\nsteps:\n  - call: kxxx\n',
      '/root/txxx.mmt': 'type: test\nsteps:\n  - print: hi\n',
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {kxxx: '/root/txxx.mmt'},
        steps: [{call: 'kxxx'} as any],
      } as any,
      inputs: {},
      envVars: {url: 'http://localhost:8080'},
      filePath: '/root/testflow.mmt',
    });

    // Process store binds envVariables at runtime; codegen must not embed it.
    expect(js).not.toContain('const envVariables =');
    expect(js).toContain('resolveInputsMapAsync_(__mmtRawInputs, envVariables)');
    expect(js).toContain('const testflow_ = async');
    expect(js).toContain('kxxx = txxx_;');
  });

  it('resolves relative paths when building root aliases', async () => {
    const mock = createTestFileLoaderMock({
      '/root/testflow.mmt':
          'type: test\nimport:\n  kxxx: ./txxx.mmt\nsteps:\n  - call: kxxx\n',
      '/root/txxx.mmt': 'type: test\nsteps:\n  - print: hi\n',
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {kxxx: './txxx.mmt'},
        steps: [{call: 'kxxx'} as any],
      } as any,
      inputs: {},
      envVars: {url: 'http://localhost:8080'},
      filePath: '/root/testflow.mmt',
    });

    expect(js).toContain('kxxx = txxx_;');
  });

  it('converts imported .http files into callable test functions', async () => {
    const mock = createTestFileLoaderMock({
      '/root/requests.http': `### Login
POST https://test.mmt.dev/echo
Content-Type: application/json

{"username":"ada"}

> {%
  client.global.set("token", response.body.token);
%}

### Profile
GET https://test.mmt.dev/headers
Authorization: Bearer {{token}}
`,
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'http_import_test',
      test: {
        import: {requests: './requests.http'},
        steps: [{call: 'requests'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    expect(js).toContain('const requests_ = async');
    expect(js).toContain('const requests = requests_;');
    expect(js).toContain('https://test.mmt.dev/echo');
    expect(js).toContain('https://test.mmt.dev/headers');
    expect(js).toContain('setenv_({ "token"');
    expect(js).toContain('request_1');
    expect(js).toContain('Bearer');
    expect(js).toContain('(await mmtEnv_("token"))');
  });

  it('converts imported .bru files into callable test functions', async () => {
    const mock = createTestFileLoaderMock({
      '/root/requests.bru': `meta {
  name: Get Profile
}

get {
  url: https://test.mmt.dev/headers
  body: none
  auth: none
}
`,
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'bruno_import_test',
      test: {
        import: {requests: './requests.bru'},
        steps: [{call: 'requests'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    expect(js).toContain('const requests_ = async');
    expect(js).toContain('const requests = requests_;');
    expect(js).toContain('https://test.mmt.dev/headers');
  });

  it('resolves bare subdirectory paths without ./ prefix for mmt imports', async () => {
    const mock = createTestFileLoaderMock({
      '/root/tests/api/echo.mmt': 'type: api\nprotocol: http\nmethod: GET\nurl: http://example.com\n',
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'barepath',
      test: {
        import: {echo: 'api/echo.mmt'},
        steps: [{call: 'echo'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/tests/main.mmt',
    });

    expect(js).toContain('echo = echo_;');
  });

  it('resolves bare subdirectory paths without ./ prefix for csv imports', async () => {
    const csv = 'name,age\nalice,30\nbob,25\n';
    setFileLoader(async (p: string) => {
      if (p === '/root/tests/data/users.csv') {
        return csv;
      }
      return '';
    });

    const js = await rootTestToJsfunc({
      name: 'barecsv',
      test: {
        import: {users: 'data/users.csv'},
        steps: [{print: 'hello'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/tests/main.mmt',
    });

    expect(js).toContain('const users_ = [');
    expect(js).toContain('const users = users_');
  });

  it('bare and dotslash subdirectory paths produce identical results', async () => {
    const mock = createTestFileLoaderMock({
      '/root/tests/api/echo.mmt': 'type: api\nprotocol: http\nmethod: GET\nurl: http://example.com\n',
    });
    setFileLoader(mock.fileLoader);

    const jsBare = await rootTestToJsfunc({
      name: 'bare',
      test: {
        import: {echo: 'api/echo.mmt'},
        steps: [{call: 'echo'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/tests/main.mmt',
    });

    const jsDot = await rootTestToJsfunc({
      name: 'dot',
      test: {
        import: {echo: './api/echo.mmt'},
        steps: [{call: 'echo'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/tests/main.mmt',
    });

    // Both should contain the same import alias assignment
    expect(jsBare).toContain('echo = echo_;');
    expect(jsDot).toContain('echo = echo_;');
  });
});

describe('empty test items are valid', () => {
  it('generates http request steps from test flow', async () => {
    const ctx: TestContext = {
      name: 'httpStepTest',
      test: {
        inputs: {userId: '42'},
        steps: [{
          http: 'https://example.com/users/<<i:userId>>',
          id: 'getUser',
          title: 'Get User',
          method: 'get',
          timeout: 5000,
          format: 'json',
          expect: {'body.body.xxx': 'sss'},
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };

    const js = await testToJsfunc(ctx, true);

    expect(js).toContain('const __http_0 = async');
    expect(js).toContain('let getUser;');
    expect(js).toContain('getUser = await __http_0({});');
    expect(js).toContain('https://example.com/users/${userId}');
    expect(js).toContain('timeout: 5000');
    expect(js).toContain('extractOutputs_');
    expect(js).not.toContain('"body.body.xxx": "body.body.xxx"');
    expect(js).toContain('getUser._ ? getUser._["body"] : undefined');
    expect(js).toContain('body.body.xxx == sss');
    expect(js).toContain("getUser._.stepKind = 'http';");
    expect(js).toContain('getUser[__mmtOutKey] = getUser._[__mmtOutKey];');
    expect(js).toContain('getUser._.body = JSON.parse(getUser._.body);');
    expect(js).toContain('checkExpects_');
  });

  it('handles empty assert without throwing and generates no code',
     async () => {
       const ctx: TestContext = {
         name: 'emptyAssert',
         test: {steps: [{assert: ''} as any]} as any,
         inputs: {},
         envVars: {}
       };
       const js = await testToJsfunc(ctx, true);
       expect(js).toContain('let outputs');
     });

  it('handles empty check without throwing and generates no code', async () => {
    const ctx: TestContext = {
      name: 'emptyCheck',
      test: {steps: [{check: ''} as any]} as any,
      inputs: {},
      envVars: {}
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('let outputs');
  });

  it('supports object-form check and assert with title/details', async () => {
    const ctx: TestContext = {
      name: 'objectCheckAssert',
      test: {
        steps: [
          {check: {actual: 1, expected: 2, operator: '==', title: 't1', details: 'd1'}},
          {assert: {actual: 'x', expected: 3, operator: '>=', title: 't2', details: 'd2'}},
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('t1');
    expect(js).toContain('d1');
    expect(js).toContain('t2');
    expect(js).toContain('d2');
  });

  it('handles empty if gracefully (treated as true) and nests steps',
     async () => {
       const ctx: TestContext = {
         name: 'emptyIf',
         test: {
           steps: [{
             if: '', steps: [ { print: 'ok' } as any ]
           } as any]
         } as any,
         inputs: {},
         envVars: {}
       };
       const js = await testToJsfunc(ctx, true);
       expect(js).toContain('if (true)');
     });

  it('emits else branch for if steps', async () => {
    const ctx: TestContext = {
      name: 'ifElse',
      test: {
        steps: [{
          if: 'status == 200',
          steps: [{print: 'ok'} as any],
          else: [{print: 'fail'} as any],
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('if (');
    expect(js).toContain('} else {');
    expect(js).toContain('ok');
    expect(js).toContain('fail');
  });
});

describe('call steps without expect', () => {
  it('still binds a result var and emits a report row when no expect', async () => {
    const ctx: TestContext = {
      name: 'callNoCheck',
      test: {
        steps: [{call: 'login'} as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('const _login_0 = await login(');
    expect(js).toContain('checkExpects_');
    expect(js).toContain('const __mmtExpectItems = [');
  });

  it('generates unique variable names for duplicate call aliases', async () => {
    const ctx: TestContext = {
      name: 'duplicateCalls',
      test: {
        steps: [
          {call: 'login', expect: { status: 200 }} as any,
          {call: 'login', expect: { name: 'ok' }} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    // First call at index 0
    expect(js).toContain('const _login_0 = await login(');
    expect(js).toContain('Object.prototype.hasOwnProperty.call(_login_0, "status")');
    // Second call at index 1 — different variable name
    expect(js).toContain('const _login_1 = await login(');
    expect(js).toContain('equals_(_login_1.name, `ok`)');
  });
});

describe('parseExpectValue', () => {
  it('defaults plain number to == operator', () => {
    expect(parseExpectValue(200)).toEqual({ operator: '==', expected: 200 });
  });

  it('defaults plain boolean to == operator', () => {
    expect(parseExpectValue(true)).toEqual({ operator: '==', expected: true });
    expect(parseExpectValue(false)).toEqual({ operator: '==', expected: false });
  });

  it('defaults null, object, and array to deep equality', () => {
    expect(parseExpectValue(null)).toEqual({ operator: '==', expected: null });
    expect(parseExpectValue({ message: 'hello' } as any)).toEqual({ operator: '==', expected: { message: 'hello' } });
    expect(parseExpectValue(['a', 'b'] as any)).toEqual({ operator: '==', expected: ['a', 'b'] });
  });

  it('defaults plain string to == operator without re-coercing omit/null', () => {
    expect(parseExpectValue('hello')).toEqual({ operator: '==', expected: 'hello' });
    expect(parseExpectValue('omit')).toEqual({ operator: '==', expected: 'omit' });
    expect(parseExpectValue('null')).toEqual({ operator: '==', expected: 'null' });
    expect(parseExpectValue('200')).toEqual({ operator: '==', expected: '200' });
  });

  it('parses == operator prefix with YAML-typed expected', () => {
    expect(parseExpectValue('== 200')).toEqual({ operator: '==', expected: 200 });
    expect(parseExpectValue('== "200"')).toEqual({ operator: '==', expected: '200' });
  });

  it('parses != operator prefix with YAML-typed expected', () => {
    expect(parseExpectValue('!= 500')).toEqual({ operator: '!=', expected: 500 });
  });

  it('parses < operator prefix with YAML-typed expected', () => {
    expect(parseExpectValue('< 100')).toEqual({ operator: '<', expected: 100 });
  });

  it('parses > operator prefix with YAML-typed expected', () => {
    expect(parseExpectValue('> 0')).toEqual({ operator: '>', expected: 0 });
  });

  it('parses <= operator prefix with YAML-typed expected', () => {
    expect(parseExpectValue('<= 300')).toEqual({ operator: '<=', expected: 300 });
  });

  it('parses >= operator prefix with YAML-typed expected', () => {
    expect(parseExpectValue('>= 100')).toEqual({ operator: '>=', expected: 100 });
  });

  it('parses =@ (is in) operator prefix', () => {
    expect(parseExpectValue('=@ success')).toEqual({ operator: '=@', expected: 'success' });
  });

  it('parses =C (contains) operator prefix', () => {
    expect(parseExpectValue('=C success')).toEqual({ operator: '=C', expected: 'success' });
  });

  it('parses !C (not contains) operator prefix', () => {
    expect(parseExpectValue('!C error')).toEqual({ operator: '!C', expected: 'error' });
  });

  it('parses =S (as-string equal) operator prefix', () => {
    expect(parseExpectValue('=S true')).toEqual({ operator: '=S', expected: true });
    expect(parseExpectValue('=S "true"')).toEqual({ operator: '=S', expected: 'true' });
  });

  it('parses new regex, count, and fuzzy operators', () => {
    expect(parseExpectValue('=* /ok/i')).toEqual({ operator: '=*', expected: '/ok/i' });
    expect(parseExpectValue('!* /fail/')).toEqual({ operator: '!*', expected: '/fail/' });
    expect(parseExpectValue('=# 3')).toEqual({ operator: '=#', expected: 3 });
    expect(parseExpectValue('!# 0')).toEqual({ operator: '!#', expected: 0 });
    expect(parseExpectValue('>% John')).toEqual({ operator: '>%', expected: 'John' });
    expect(parseExpectValue('>0% John')).toEqual({ operator: '>0%', expected: 'John' });
    expect(parseExpectValue('>10% John')).toEqual({ operator: '>10%', expected: 'John' });
    expect(parseExpectValue('<75% admin')).toEqual({ operator: '<75%', expected: 'admin' });
    expect(parseExpectValue('<100% admin')).toEqual({ operator: '<100%', expected: 'admin' });
  });

  it('handles expected value with spaces', () => {
    expect(parseExpectValue('== hello world')).toEqual({ operator: '==', expected: 'hello world' });
  });

  it('handles operator-only (no expected value)', () => {
    expect(parseExpectValue('==')).toEqual({ operator: '==', expected: '' });
  });

  it('unquotes empty string markers', () => {
    expect(parseExpectValue("== ''")).toEqual({ operator: '==', expected: '' });
    expect(parseExpectValue('== ""')).toEqual({ operator: '==', expected: '' });
  });

  it('unquotes quoted expected values for all operator prefixes', () => {
    const cases: Array<[string, string, string]> = [
      ['==', '== "fail test"', 'fail test'],
      ['!=', '!= "fail test"', 'fail test'],
      ['=i', '=i "Fail Test"', 'Fail Test'],
      ['!i', '!i "Fail Test"', 'Fail Test'],
      ['=X', '=X "  hi  "', '  hi  '],
      ['!X', '!X "  hi  "', '  hi  '],
      ['=iX', '=iX "  Hi  "', '  Hi  '],
      ['!iX', '!iX "  Hi  "', '  Hi  '],
      ['=@', '=@ "needle"', 'needle'],
      ['!@', '!@ "needle"', 'needle'],
      ['=C', '=C "fail test"', 'fail test'],
      ['!C', '!C "fail test"', 'fail test'],
      ['=^', '=^ "pre"', 'pre'],
      ['!^', '!^ "pre"', 'pre'],
      ['=$', '=$ "suf"', 'suf'],
      ['!$', '!$ "suf"', 'suf'],
      ['=*', '=* "/ok/i"', '/ok/i'],
      ['!*', '!* "/fail/"', '/fail/'],
      ['=S', '=S "true"', 'true'],
      ['!S', '!S "false"', 'false'],
      ['=#', '=# "3"', '3'],
      ['!#', '!# "0"', '0'],
      ['<#', '<# "3"', '3'],
      ['<=#', '<=# "3"', '3'],
      ['>#', '># "3"', '3'],
      ['>=#', '>=# "3"', '3'],
      ['>%', '>% "John"', 'John'],
      ['<%', '<% "admin"', 'admin'],
      ['>80%', '>80% "John"', 'John'],
      ['=~', '=~ "2026-01-01T00:00:00Z"', '2026-01-01T00:00:00Z'],
      ['=s~', '=s~ "2026-01-01T00:00:00Z"', '2026-01-01T00:00:00Z'],
      ['=5s~', '=5s~ "2026-01-01T00:00:00Z"', '2026-01-01T00:00:00Z'],
      ['!1m~', '!1m~ "14:30:00"', '14:30:00'],
      ['<', '< "100"', '100'],
      ['>', '> "0"', '0'],
      ['<=', '<= "300"', '300'],
      ['>=', '>= "100"', '100'],
    ];
    for (const [op, raw, expected] of cases) {
      expect(parseExpectValue(raw)).toEqual({ operator: op, expected });
    }
    expect(parseExpectValue("== 'fail test'")).toEqual({ operator: '==', expected: 'fail test' });
    // Quoted "omit" stays a literal string; bare omit stays the keyword path.
    expect(parseExpectValue('== "omit"')).toEqual({ operator: '==', expected: 'omit' });
    expect(parseExpectValue('== omit')).toEqual({ operator: '==', expected: null });
  });
});

describe('conditionalStatementToJSfunc', () => {
  it('parses fuzzy operators after multi-word actual values', () => {
    expect(conditionalStatementToJSfunc('mehrdad zahra >100% mehrdad sahar'))
        .toBe('fuzzyMatch_("mehrdad zahra", "mehrdad sahar", 100)');
  });

  it('uses 80 percent as the default fuzzy threshold for >%', () => {
    expect(conditionalStatementToJSfunc('name >% Jon'))
        .toBe('fuzzyMatch_("name", "Jon", 80)');
    expect(conditionalStatementToJSfunc('name <% admin'))
        .toBe('notFuzzyMatch_("name", "admin", 80)');
  });

  it('emits time comparison helpers with velocity', () => {
    expect(conditionalStatementToJSfunc('created =5s~ "2026-09-18T12:00:00Z"'))
        .toBe('timeEquals_("created", "2026-09-18T12:00:00Z", "5s")');
    expect(conditionalStatementToJSfunc('created =s~ "2026-09-18T12:00:00Z"'))
        .toBe('timeEquals_("created", "2026-09-18T12:00:00Z", "1s")');
    expect(conditionalStatementToJSfunc('created =~ "2026-09-18T12:00:00Z"'))
        .toBe('equalsAsString_("created", "2026-09-18T12:00:00Z")');
    expect(conditionalStatementToJSfunc('created !1m30s~ "14:30:00"'))
        .toBe('notTimeEquals_("created", "14:30:00", "1m30s")');
    expect(conditionalStatementToJSfunc('created =10s~ c:datetime'))
        .toBe("timeEquals_(\"created\", mmtCurrent_('datetime'), \"10s\")");
  });

  it('combines comparisons with && and ||', () => {
    expect(conditionalStatementToJSfunc('${a} == 1 && ${b} == 2'))
        .toBe('equals_(a, 1) && equals_(b, 2)');
    expect(conditionalStatementToJSfunc('${a} == 1 || ${b} == 2'))
        .toBe('equals_(a, 1) || equals_(b, 2)');
    expect(conditionalStatementToJSfunc('${a} == 1 && ${b} == 2 || ${c} != 3'))
        .toBe('(equals_(a, 1) && equals_(b, 2)) || notEquals_(c, 3)');
    expect(conditionalStatementToJSfunc('${a} == 1 || ${b} == 2 && ${c} == 3'))
        .toBe('equals_(a, 1) || (equals_(b, 2) && equals_(c, 3))');
  });

  it('treats bare words as YAML strings and ${…} as JS', () => {
    // Default output keys (status/body/…) use the same _-fallback access as actual.
    expect(conditionalStatementToJSfunc('${result.status} == 200'))
        .toBe('equals_((Object.prototype.hasOwnProperty.call(result, "status") ? result["status"] : (result._ ? result._["status"] : undefined)), 200)');
    expect(conditionalStatementToJSfunc('${result.custom} == 200'))
        .toBe('equals_(result.custom, 200)');
    expect(conditionalStatementToJSfunc('12s == 100'))
        .toBe('equals_("12s", 100)');
    expect(conditionalStatementToJSfunc('akjsdhk == true'))
        .toBe('equals_("akjsdhk", true)');
  });

  it('supports ignore-case, trim, and length comparison operators', () => {
    expect(conditionalStatementToJSfunc('name =i John'))
        .toBe('equalsIgnoreCase_("name", "John")');
    expect(conditionalStatementToJSfunc('name !i John'))
        .toBe('notEqualsIgnoreCase_("name", "John")');
    expect(conditionalStatementToJSfunc('name =X John'))
        .toBe('trimEquals_("name", "John")');
    expect(conditionalStatementToJSfunc('name !X John'))
        .toBe('notTrimEquals_("name", "John")');
    expect(conditionalStatementToJSfunc('name =iX John'))
        .toBe('trimEqualsIgnoreCase_("name", "John")');
    expect(conditionalStatementToJSfunc('name !iX John'))
        .toBe('notTrimEqualsIgnoreCase_("name", "John")');
    expect(conditionalStatementToJSfunc('items <# 3'))
        .toBe('lengthLess_("items", 3)');
    expect(conditionalStatementToJSfunc('items <=# 3'))
        .toBe('lengthLessOrEqual_("items", 3)');
    expect(conditionalStatementToJSfunc('items ># 3'))
        .toBe('lengthGreater_("items", 3)');
    expect(conditionalStatementToJSfunc('items >=# 3'))
        .toBe('lengthGreaterOrEqual_("items", 3)');
    expect(conditionalStatementToJSfunc('${items} <# 3'))
        .toBe('lengthLess_(items, 3)');
  });

  it('treats == omit and != omit as presence checks', () => {
    expect(conditionalStatementToJSfunc('${x} == omit'))
        .toBe('isOmitted_(x)');
    expect(conditionalStatementToJSfunc('${x} != omit'))
        .toBe('isNotOmitted_(x)');
    expect(checkToJSfunc('${x} == omit', false)).toContain('isOmitted_(x)');
    expect(checkToJSfunc('${x} != omit', false)).toContain('isNotOmitted_(x)');
  });
});

describe('expect on call steps', () => {
  it('generates check from simple expect map (default == operator)', async () => {
    const ctx: TestContext = {
      name: 'callExpect',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: 200 },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('const _login_0 = await login(');
    expect(js).toContain('equals_(_login_0.status_code, 200)');
    expect(js).toContain("checkExpects_(");
  });

  it('generates check from string expect with explicit operator', async () => {
    const ctx: TestContext = {
      name: 'callExpectOp',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: '== 200' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(_login_0.status_code, 200)');
  });

  it('keeps quoted numeric expect values as strings', async () => {
    const ctx: TestContext = {
      name: 'callExpectQuotedNum',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: '== "200"' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(_login_0.status_code, `200`)');
  });

  it('generates check from != operator', async () => {
    const ctx: TestContext = {
      name: 'callExpectNe',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: '!= 500' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('notEquals_(_login_0.status_code, 500)');
  });

  it('generates multiple checks from array expect value', async () => {
    const ctx: TestContext = {
      name: 'callExpectArr',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: ['== 200', '!= 500'] },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(_login_0.status_code, 200)');
    expect(js).toContain('notEquals_(_login_0.status_code, 500)');
  });

  it('generates deep object equality for call expect values', async () => {
    const ctx: TestContext = {
      name: 'objectExpect',
      test: {
        steps: [
          {call: 'echo', id: 'result', expect: { body: { message: 'hello worlds' } }} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('Object.prototype.hasOwnProperty.call(result, "body")');
    expect(js).toContain('{"message":"hello worlds"}');
  });

  it('generates one comparison per scalar array expect value', async () => {
    const ctx: TestContext = {
      name: 'arrayExpect',
      test: {
        steps: [
          {call: 'echo', id: 'result', expect: { items: ['a', 'b'] }} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(result.items, `a`)');
    expect(js).toContain('equals_(result.items, `b`)');
    expect(js).toContain('items == a');
    expect(js).toContain('items == b');
  });

  it('reports failed object expect comparisons at execution time', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'objectExpectRun',
      test: {
        type: 'test',
        steps: [
          {
            call: 'echo',
            id: 'result',
            expect: { body: { message: 'hello worlds' } },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    });

    await runJSCode({
      js: `
        const echo = async () => ({ body: { message: 'hello world' } });
        ${js}
      `,
      title: 'object-expect-runtime',
      logger: jest.fn(),
      runId: 'run-object-expect',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const failedStep = events.find((event) => event.scope === 'test-step' && event.status === 'failed');
    expect(failedStep).toBeDefined();
    expect(failedStep?.expects?.[0]).toMatchObject({
      status: 'failed',
      comparison: 'body == {"message":"hello worlds"}',
      actual: { message: 'hello world' },
      expected: { message: 'hello worlds' },
    });
  });

  it('generates checks for multiple fields', async () => {
    const ctx: TestContext = {
      name: 'callExpectMulti',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: 200, token: '!= null' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(_login_0.status_code, 200)');
    expect(js).toContain('isNotOmitted_(_login_0.token)');
  });

  it('supports dot-notation for nested field access', async () => {
    const ctx: TestContext = {
      name: 'callExpectDot',
      test: {
        steps: [{
          call: 'getUser',
          expect: { 'body.user.name': '== John' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('Object.prototype.hasOwnProperty.call(_getUser_0, "body")');
    expect(js).toContain('mmtAccess_((Object.prototype.hasOwnProperty.call(_getUser_0, "body")');
    expect(js).toContain('equals_(mmtAccess_(');
  });

  it('falls back to hidden default outputs for body and status at execution time', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'hiddenDefaultsRun',
      test: {
        type: 'test',
        steps: [
          {
            call: 'echo',
            expect: {
              'body.message': 'hello world',
              status: 200,
              '_.status': 200,
            },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    });

    await runJSCode({
      js: `
        const echo = async () => ({ _: { body: { message: 'hello world' }, status: 200 } });
        ${js}
      `,
      title: 'hidden-defaults-runtime',
      logger: jest.fn(),
      runId: 'run-hidden-defaults',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const step = events.find((event) => event.scope === 'test-step');
    expect(step).toMatchObject({status: 'passed'});
    expect(step?.expects).toHaveLength(3);
  });

  it('supports template expressions in expected value', async () => {
    const ctx: TestContext = {
      name: 'callExpectTpl',
      test: {
        inputs: { message: 'hello' },
        steps: [{
          call: 'echo',
          id: 'result',
          expect: { echoed_message: '== <<i:message>>' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    // Whole-value input token stays typed (not string-wrapped).
    expect(js).toContain('equals_(result.echoed_message, message)');
    expect(js).not.toContain('equals_(result.echoed_message, `${message}`)');
  });

  it('preserves types for whole-value ${…} refs in expect maps', async () => {
    const ctx: TestContext = {
      name: 'callExpectCrossStep',
      test: {
        steps: [
          {
            call: 'echo',
            id: 'i1',
            expect: { 'body.body.xxx': 10 },
          } as any,
          {
            call: 'echo',
            id: 'i2',
            expect: { 'body.body.xxx': '${i1.body.body.xxx}' },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    // Expected must be a typed JS ref (with output access), not a string template.
    expect(js).toContain(
        'equals_(mmtAccess_((Object.prototype.hasOwnProperty.call(i2, "body") ? i2["body"] : (i2._ ? i2._["body"] : undefined)), ".body.xxx"), mmtAccess_((Object.prototype.hasOwnProperty.call(i1, "body") ? i1["body"] : (i1._ ? i1._["body"] : undefined)), ".body.xxx"))');
    expect(js).not.toContain('`${i1.body.body.xxx}`');
  });

  it('preserves types for whole-value ${…} expected in object checks', () => {
    const checkJs = checkToJSfunc({
      actual: 10,
      operator: '==',
      expected: '${i1.body.body.xxx}',
    } as any, false);
    expect(checkJs).toContain(
        'equals_(10, mmtAccess_((Object.prototype.hasOwnProperty.call(i1, "body") ? i1["body"] : (i1._ ? i1._["body"] : undefined)), ".body.xxx"))');
    expect(checkJs).not.toContain('equals_(10, `${i1.body.body.xxx}`)');
  });

  it('keeps whole-value ${x} typed in var/set while plain and mixed text stay strings', async () => {
    const ctx: TestContext = {
      name: 'varSetTypedRef',
      test: {
        steps: [
          {var: {x: 10, label: 'hello', mixed: '${x}-suffix', copy: '${x}'}} as any,
          {set: {y: '${x}', title: 'plain', joined: 'id-${x}'}} as any,
          {check: {actual: 10, operator: '==', expected: '${x}'}} as any,
          {check: {actual: 10, operator: '==', expected: '${y}'}} as any,
          {check: {actual: 'hello', operator: '==', expected: '${label}'}} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('var x = 10;');
    expect(js).toContain('var label = `hello`;');
    expect(js).toContain('var mixed = `${x}-suffix`;');
    expect(js).toContain('var copy = x;');
    expect(js).not.toContain('var copy = `${x}`;');
    expect(js).toContain('y = x;');
    expect(js).not.toContain('y = `${x}`;');
    expect(js).toContain('title = `plain`;');
    expect(js).toContain('joined = `id-${x}`;');
    expect(js).toContain('equals_(10, x)');
    expect(js).toContain('equals_(10, y)');
    expect(js).not.toContain('equals_(10, `${x}`)');
    expect(js).not.toContain('equals_(10, `${y}`)');
  });

  it('keeps concatenated i:/e: and any multi-${…} value as string templates', async () => {
    const ctx: TestContext = {
      name: 'mixedTokenTemplates',
      test: {
        inputs: {xx: 'a', yyy: 'b'},
        steps: [
          {var: {
            joinedInputs: '<<i:xx>>_<<i:yyy>>',
            joinedEnv: '<<e:HOST>>_<<e:PATH>>',
            joinedSlash: '<<i:xx>>/<<i:yyy>>',
            joinedAdjacent: '<<i:xx>><<i:yyy>>',
            joinedDollar: '${xx}_${yyy}',
            joinedAdjacentDollar: '${xx}${yyy}',
            joinedSlashDollar: '${xx}/${yyy}',
            propPath: '${user.name}',
          }} as any,
          {check: {
            actual: '${joinedInputs}',
            operator: '==',
            expected: '<<i:xx>>_<<i:yyy>>',
          }} as any,
          {check: {
            actual: '${joinedDollar}',
            operator: '==',
            expected: '${xx}_${yyy}',
          }} as any,
          {check: {
            actual: '${joinedAdjacentDollar}',
            operator: '==',
            expected: '${xx}${yyy}',
          }} as any,
          {check: {
            actual: '${propPath}',
            operator: '==',
            expected: '${user.name}',
          }} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('var joinedInputs = `${xx}_${yyy}`;');
    expect(js).toContain(
        'var joinedEnv = `${(await mmtEnv_("HOST"))}_${(await mmtEnv_("PATH"))}`;');
    expect(js).toContain('var joinedSlash = `${xx}/${yyy}`;');
    expect(js).toContain('var joinedAdjacent = `${xx}${yyy}`;');
    expect(js).toContain('var joinedDollar = `${xx}_${yyy}`;');
    expect(js).toContain('var joinedAdjacentDollar = `${xx}${yyy}`;');
    expect(js).toContain('var joinedSlashDollar = `${xx}/${yyy}`;');
    expect(js).not.toContain('var joinedDollar = xx}_${yyy');
    expect(js).not.toContain('var joinedAdjacentDollar = xx}${yyy');
    expect(js).toContain('var propPath = user.name;');
    expect(js).toContain('equals_(joinedInputs, `${xx}_${yyy}`)');
    expect(js).toContain('equals_(joinedDollar, `${xx}_${yyy}`)');
    expect(js).toContain('equals_(joinedAdjacentDollar, `${xx}${yyy}`)');
    expect(js).toContain('equals_(propPath, user.name)');
    expect(js).not.toContain('equals_(propPath, `${user.name}`)');
  });

  it('passes runtime int equality against whole-value ${x} from var', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'runtimeTypedVarRef',
      test: {
        type: 'test',
        steps: [
          {var: {x: 10}} as any,
          {check: {actual: 10, operator: '==', expected: '${x}'}} as any,
          {check: {actual: '${x}', operator: '==', expected: 10}} as any,
          // Mixed text forces a string ("100"), so int equality fails.
          {check: {actual: 10, operator: '==', expected: '${x}0'}} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    await runJSCode({
      js: `${js}`,
      title: 'runtime-typed-var-ref',
      logger: jest.fn(),
      runId: 'run-typed-var-ref',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const checks = events.filter(
        (e) => e.scope === 'test-step' && e.stepType === 'check');
    expect(checks).toHaveLength(3);
    expect(checks[0]?.status).toBe('passed');
    expect(checks[1]?.status).toBe('passed');
    expect(checks[2]?.status).toBe('failed');
  });

  it('resolves current and random tokens in expected values at runtime', async () => {
    const ctx: TestContext = {
      name: 'callExpectDynamic',
      test: {
        steps: [{
          call: 'echo',
          id: 'result',
          expect: {
            created_at: '=^ c:date',
            request_id: '=^ req-<<r:uuid>>',
            expires_at: '=^ c:utc_datetime(+1h)',
          },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };

    const js = await testToJsfunc(ctx, true);
    expect(js).toContain(
        "startsWith_(result.created_at, mmtCurrent_('date'))");
    expect(js).toContain("mmtRandom_('uuid')");
    expect(js).toContain("mmtCurrent_('utc_datetime(+1h)')");
    expect(js).not.toContain('`c:date`');
  });

  it('uses id as result variable when call has id', async () => {
    const ctx: TestContext = {
      name: 'callExpectId',
      test: {
        steps: [{
          call: 'login',
          id: 'res',
          expect: { status_code: 200 },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('let res;');
    expect(js).toContain('res = await login(');
    expect(js).toContain('equals_(res.status_code, 200)');
  });

  it('expect generates multiple checks in field order', async () => {
    const ctx: TestContext = {
      name: 'callExpectOrder',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: 200, token: '!= null' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    const statusIdx = js.indexOf('equals_(_login_0.status_code, 200)');
    const tokenIdx = js.indexOf('isNotOmitted_(_login_0.token)');
    expect(statusIdx).toBeGreaterThan(-1);
    expect(tokenIdx).toBeGreaterThan(-1);
    expect(statusIdx).toBeLessThan(tokenIdx);
  });

  it('expect is non-throwing (no assertion failure throw)', async () => {
    const ctx: TestContext = {
      name: 'callExpectNoThrow',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: 200 },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    // Soft expect uses check unless a require item fails
    expect(js).toContain('checkExpects_(');
    expect(js).toContain("level: \"expect\"");
    expect(js).toContain("__mmtHardFailed ? 'assert' : 'check'");
    expect(js).not.toContain("level: \"require\"");
  });

  it('require is hard-failing and tags level', async () => {
    const ctx: TestContext = {
      name: 'callRequire',
      test: {
        steps: [{
          call: 'login',
          require: { token: '!= null' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('const _login_0 = await login(');
    expect(js).toContain("level: \"require\"");
    expect(js).toContain("__mmtHardFailed ? 'assert' : 'check'");
  });

  it('combines expect and require in one report box', async () => {
    const ctx: TestContext = {
      name: 'callExpectRequire',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: 200 },
          require: { token: '!= null' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain("level: \"expect\"");
    expect(js).toContain("level: \"require\"");
    expect(js.match(/checkExpects_/g)?.length).toBe(1);
  });

  it('handles plain string expect value (default equality)', async () => {
    const ctx: TestContext = {
      name: 'callExpectStr',
      test: {
        steps: [{
          call: 'login',
          expect: { name: 'alice' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(_login_0.name, `alice`)');
  });

  it('handles boolean expect value', async () => {
    const ctx: TestContext = {
      name: 'callExpectBool',
      test: {
        steps: [{
          call: 'login',
          expect: { active: true },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equals_(_login_0.active, true)');
  });

  it('generates as-string equals for =S / !S expect operators', async () => {
    const ctx: TestContext = {
      name: 'callExpectAsString',
      test: {
        steps: [{
          call: 'getXml',
          expect: { active: '=S true', code: '!S 0' },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('equalsAsString_(_getXml_0.active, true)');
    expect(js).toContain('notEqualsAsString_(_getXml_0.code, 0)');
  });

  it('uses step title in generated checks when provided', async () => {
    const ctx: TestContext = {
      name: 'callExpectTitle',
      test: {
        steps: [{
          call: 'login',
          title: 'Login validation',
          expect: { status_code: 200 },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('Login validation');
  });

  it('applies sibling report and title on an inline check', async () => {
    const ctx: TestContext = {
      name: 'inlineCheckReport',
      test: {
        steps: [{
          check: 'status == 200',
          title: 'Status is 200',
          report: 'all',
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, false);
    expect(js).toContain("'all'");
    expect(js).toContain('Status is 200');
  });

  it('passes report config to generated checks', async () => {
    const ctx: TestContext = {
      name: 'callExpectReport',
      test: {
        steps: [{
          call: 'login',
          expect: { status_code: 200 },
          report: 'none',
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    // With report: 'none', the check_ helper will suppress reporting at runtime
    expect(js).toContain("'none'");
  });

  it('uses call alias as fallback title when no step title', async () => {
    const ctx: TestContext = {
      name: 'callExpectFallback',
      test: {
        steps: [{
          call: 'verifyUser',
          expect: { status_code: 200 },
        } as any],
      } as any,
      inputs: {},
      envVars: {},
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('verifyUser');
  });

  it('renders omit keyword in reports instead of omit sentinel', async () => {
    const events: Record<string, any>[] = [];
    const js = await rootTestToJsfunc({
      name: 'omitInReports',
      test: {
        type: 'test',
        steps: [
          {
            call: 'echo',
            id: 'xxx',
            expect: {
              x: OMIT_SENTINEL as any,
            },
          } as any,
          {
            check: {
              title: 'xx',
              actual: '${xxx.x}',
              operator: '==',
              expected: OMIT_SENTINEL as any,
              details: 'xxx',
            },
          } as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/root/main.mmt',
    });

    await runJSCode({
      js: `
        const echo = async () => ({ x: '__MMT_OMIT__' });
        ${js}
      `,
      title: 'omit-report-runtime',
      logger: jest.fn(),
      runId: 'run-omit-report',
      reporter: (event: Record<string, any>) => {
        events.push(event);
      },
    });

    const stepEvents = events.filter((event) => event.scope === 'test-step');
    expect(stepEvents).toHaveLength(2);
    const callExpectEvent = stepEvents[0];
    const checkEvent = stepEvents[1];

    expect(callExpectEvent.expects?.[0]).toMatchObject({
      comparison: 'x == omit',
      actual: 'omit',
      expected: null,
      status: 'passed',
    });
    expect(checkEvent.expects?.[0]).toMatchObject({
      comparison: 'xxx.x == omit',
      status: 'passed',
    });
  });
});

describe('body inputs numeric/boolean templating', () => {
  it('does not quote numbers, floats, and booleans in JSON body', async () => {
    const apiYaml = [
      'type: api', 'protocol: http', 'method: post', 'format: json',
      'url: http://<<e:HOST>>/login', 'inputs:', '  username: username@gmail.com',
      '  password: 123456', '  pi: 3.14', '  name: true', 'body: |',
      '  {"user":"${username}","pass":${password},"pi":${pi},"flag":${name}}'
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'login_api', inputs: {}, envVars: {}} as
        any;
    const js = await apiToJSfunc(ctx);
    // url should interpolate env without double wrapping (now uses __resolvedUrl)
    expect(js).toContain('__resolvedUrl = `http://${(await mmtEnv_("HOST"))}/login`');
    expect(js).toContain('url: __resolvedUrl');
    // numbers and booleans should be passed via var)
    expect(js).toContain('"pass":${password}');
    expect(js).toContain('"pi":${pi}');
    expect(js).toContain('\"flag\":${name}');
    // username remains a string at runtime
    expect(js).toContain('\"user\":\"${username}\"');
  });

  it('encodes a string override of a number input as JSON', async () => {
    const apiYaml = [
      'type: api',
      'method: post',
      'format: json',
      'url: https://example.com/echo',
      'inputs:',
      '  xxx: 10',
      '  flag: true',
      '  label: hello',
      '  meta:',
      '    a: 1',
      'body:',
      '  xxx: i:xxx',
      '  flag: i:flag',
      '  label: i:label',
      '  meta: i:meta',
    ].join('\n');
    const js = await apiToJSfunc({
      api: yamlToAPI(apiYaml),
      name: 'echo_api',
      inputs: {},
      envVars: {},
    } as any);
    expect(js).toContain('${JSON.stringify(xxx)}');
    expect(js).toContain('${JSON.stringify(flag)}');
    expect(js).toContain('${JSON.stringify(meta)}');
    expect(js).toContain('"${label}"');
    expect(js).not.toContain('"xxx":${xxx}');

    const match = js.match(/body:\s*(`(?:\\`|[^`])*`)/);
    expect(match).toBeTruthy();
    const render = (values: Record<string, unknown>) => {
      const names = Object.keys(values);
      const fn = new Function(...names, `return ${match![1]};`);
      return JSON.parse(fn(...names.map(name => values[name])));
    };

    expect(render({
      xxx: 'asdasd',
      flag: 'nope',
      label: 12,
      meta: {a: 1},
    })).toEqual({
      xxx: 'asdasd',
      flag: 'nope',
      label: '12',
      meta: {a: 1},
    });
    expect(render({
      xxx: 'a"b\\c',
      flag: false,
      label: 'hi',
      meta: {a: 2},
    })).toEqual({
      xxx: 'a"b\\c',
      flag: false,
      label: 'hi',
      meta: {a: 2},
    });
    expect(render({
      xxx: 12,
      flag: true,
      label: 'hello',
      meta: {a: 1},
    })).toEqual({
      xxx: 12,
      flag: true,
      label: 'hello',
      meta: {a: 1},
    });
  });
});

describe('restoreUrlEncodedJsPlaceholders', () => {
  it('restores simple ${name} placeholders', () => {
    const encoded = new URLSearchParams({a: '${iii}', b: 'plain'}).toString();
    const out = restoreUrlEncodedJsPlaceholders(encoded);
    expect(out).toContain("encodeURIComponent(String(iii ?? ''))");
    expect(out).toContain('b=plain');
    expect(out).not.toMatch(/%24%7Biii%7D/i);
  });

  it('restores spaces encoded as + inside accessor expressions', () => {
    const encoded = new URLSearchParams({
      part: "${mmtAccess_(xxx, '[1:2]')}",
    }).toString();
    expect(encoded).toContain('+'); // URLSearchParams uses + for spaces
    const out = restoreUrlEncodedJsPlaceholders(encoded);
    expect(out).toContain("mmtAccess_(xxx, '[1:2]')");
    expect(out).not.toContain("mmtAccess_(xxx,+'[1:2]')");
  });

  it('restores env accessor expressions that use double-quoted accessors', () => {
    const encoded = new URLSearchParams({
      short: '${mmtAccess_(envVariables.USERNAME, "[0:3]")}',
    }).toString();
    const out = restoreUrlEncodedJsPlaceholders(encoded);
    expect(out).toContain('mmtAccess_(envVariables.USERNAME, "[0:3]")');
    expect(out).not.toContain(',+"[');
  });

  it('restores multiple placeholders in one field and across fields', () => {
    const encoded = new URLSearchParams({
      path: '/u/${userId}/p/${postId}',
      flag: '${on}',
    }).toString();
    const out = restoreUrlEncodedJsPlaceholders(encoded);
    expect(out).toContain("encodeURIComponent(String(userId ?? ''))");
    expect(out).toContain("encodeURIComponent(String(postId ?? ''))");
    expect(out).toContain("encodeURIComponent(String(on ?? ''))");
  });

  it('leaves already-encoded non-placeholder content alone', () => {
    const encoded = 'note=hello%20world&at=a%40b.com';
    expect(restoreUrlEncodedJsPlaceholders(encoded)).toBe(encoded);
  });
});

describe('urlencoded body inputs (apiToJSfunc)', () => {
  const toJs = async (yamlLines: string[], envVars: Record<string, any> = {}) =>
      apiToJSfunc({
        api: yamlToAPI(yamlLines.join('\n')),
        name: 'form_api',
        inputs: {},
        envVars,
      } as any);

  it('interpolates i: placeholders instead of sending encoded ${name}', async () => {
    const js = await toJs([
      'type: api',
      'protocol: http',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  iii: hello',
      'body:',
      '  xxx: i:iii',
      '  yyy: plain',
    ]);
    expect(js).not.toContain('%24%7Biii%7D');
    expect(js).toContain("encodeURIComponent(String(iii ?? ''))");
    expect(js).toContain('yyy=plain');
  });

  it('interpolates placeholders embedded in larger urlencoded values', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  userId: u1',
      'body:',
      '  path: /users/<<i:userId>>/profile',
    ]);
    expect(js).toContain("encodeURIComponent(String(userId ?? ''))");
    expect(js).not.toMatch(/%24%7BuserId%7D/i);
  });

  it('preserves slice accessors on inputs after urlencoded encoding', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  xxx: hello',
      'body:',
      '  part: i:xxx[1:2]',
    ]);
    expect(js).toContain("mmtAccess_(xxx, '[1:2]')");
    expect(js).not.toContain("mmtAccess_(xxx,+'[1:2]')");
    expect(js).toContain("encodeURIComponent(String(mmtAccess_(xxx, '[1:2]') ?? ''))");
  });

  it('preserves index and property accessors on inputs', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  xxx: hello',
      '  user:',
      '    name: ada',
      'body:',
      '  first: i:xxx[0]',
      '  name: <<i:user.name>>',
    ]);
    expect(js).toContain("mmtAccess_(xxx, '[0]')");
    expect(js).toContain("mmtAccess_(user, '.name')");
    expect(js).not.toMatch(/,\+'/);
  });

  it('preserves open-ended and chained accessors', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  xxx: hello-world',
      'body:',
      '  tail: i:xxx[1:]',
      '  head: i:xxx[:4]',
    ]);
    expect(js).toContain("mmtAccess_(xxx, '[1:]')");
    expect(js).toContain("mmtAccess_(xxx, '[:4]')");
    expect(js).not.toMatch(/,\+'/);
  });

  it('keeps e: tokens as runtime interpolations in urlencoded bodies', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'body:',
      '  user: e:USERNAME',
      '  short: <<e:USERNAME[0:3]>>',
    ]);
    expect(js).toContain('encodeURIComponent(String((await mmtEnv_("USERNAME")) ?? \'\'))');
    expect(js).toContain('(await mmtEnv_("USERNAME", "[0:3]"))');
    expect(js).not.toMatch(/e%3AUSERNAME/i);
  });

  it('leaves single-angle and brace env spellings as text in urlencoded bodies', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'body:',
      '  a: <e:HOST>',
      '  b: e:{HOST}',
      '  c: <<e:HOST>>',
    ]);
    expect(js.match(/mmtEnv_\("HOST"\)/g)?.length).toBe(1);
    expect(js).toMatch(/%3Ce%3AHOST%3E|e%3A%7BHOST/i);
  });

  it('resolves env-backed input defaults through slice accessors', async () => {
    // inputs.xxx defaults to e:TOKEN; body uses only a slice of that input.
    // Both the env link and the accessor must survive urlencoded encoding.
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  xxx: e:TOKEN',
      'body:',
      '  part: i:xxx[1:2]',
    ]);
    expect(js).toMatch(/xxx\s*=\s*mmtEnv_\("TOKEN"\)/);
    expect(js).toContain("mmtAccess_(xxx, '[1:2]')");
    expect(js).not.toContain("mmtAccess_(xxx,+'[1:2]')");
  });

  it('interpolates multiple tokens mixed with static text in one field', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  id: u1',
      'body:',
      '  path: /tenants/<<e:TENANT>>/users/<<i:id>>/<<e:TENANT[0]>>',
    ]);
    expect(js).toContain('encodeURIComponent(String((await mmtEnv_("TENANT")) ?? \'\'))');
    expect(js).toContain("encodeURIComponent(String(id ?? ''))");
    expect(js).toContain('(await mmtEnv_("TENANT", "[0]"))');
    expect(js).not.toMatch(/%24%7B|e%3ATENANT/i);
  });

  it('keeps unresolved r: / c: tokens as runtime calls (not percent-encoded)', async () => {
    // Dynamic names and parameterized generators must remain runtime calls
    // instead of becoming r%3A… / c%3A… literals.
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'body:',
      '  rnd: r:customToken',
      '  now: c:customNow',
      '  bounded: r:int(10,20)',
      '  sized: r:string(12)',
      '  slice: <<r:customToken[0:2]>>',
    ]);
    expect(js).toContain("mmtRandom_('customToken')");
    expect(js).toContain("mmtCurrent_('customNow')");
    expect(js).toContain("mmtRandom_('int(10,20)')");
    expect(js).toContain("mmtRandom_('string(12)')");
    expect(js).toContain('mmtAccess_(mmtRandom_(\'customToken\'), "[0:2]")');
    expect(js).not.toMatch(/r%3AcustomToken|c%3AcustomNow/i);
  });

  it('resolves standalone dynamic JSON body fields at request execution', async () => {
    const js = await apiToJSfunc({
      api: {
        type: 'api',
        url: 'https://example.com/echo',
        method: 'post',
        format: 'json',
        body: {
          id: 'r:uuid',
          count: 'r:int(10,20)',
          created: 'c:utc_datetime(+1h)',
          label: 'item-<<r:alphanumeric(8)>>',
        },
      } as any,
      name: 'dynamicBody',
      inputs: {},
      envVars: {},
    });
    expect(js).toContain("JSON.stringify(mmtRandom_('uuid'))");
    expect(js).toContain("JSON.stringify(mmtRandom_('int(10,20)'))");
    expect(js).toContain(
        "JSON.stringify(mmtCurrent_('utc_datetime(+1h)'))");
    expect(js).toContain("mmtRandom_('alphanumeric(8)')");
    expect(js).not.toContain('"r:uuid"');
    expect(js).not.toContain('"r:int(10,20)"');
  });

  it('keeps a whole-field env token’s JSON type', async () => {
    const js = await apiToJSfunc({
      api: {
        type: 'api',
        url: 'https://example.com/echo',
        method: 'post',
        format: 'json',
        body: {
          n: 'e:count',
          flag: 'e:ok',
          label: 'hello <<e:count>>',
        },
      } as any,
      name: 'envBody',
      inputs: {},
      envVars: {},
    });
    expect(js).toContain('JSON.stringify((await mmtEnv_("count")))');
    expect(js).toContain('JSON.stringify((await mmtEnv_("ok")))');
    expect(js).toContain('hello ${(await mmtEnv_("count"))}');
    expect(js).not.toContain('\\"n\\":"${mmtEnv_');
    expect(js).not.toContain('\\"flag\\":"${mmtEnv_');

    const sendBody = async (env: Record<string, unknown>): Promise<string> => {
      const mmtEnv_ = (name: string) => (
        Object.prototype.hasOwnProperty.call(env, name) ? env[name] : 'e:' + name
      );
      let sent = '';
      const fn = new Function(
          'mmtEnv_',
          'send_',
          'protocolFromUrl_',
          'applyOmitToRequest_',
          'extractOutputs_',
          `${js}\nreturn envBody;`,
      ) as (...args: unknown[]) => () => Promise<unknown>;
      const envBody = fn(
          mmtEnv_,
          async (req: {body?: string}) => {
            sent = String(req.body ?? '');
            return {
              status: 200, statusText: 'OK', body: {}, headers: {}, cookies: {}, duration: 1,
            };
          },
          () => 'https',
          () => {},
          () => ({}),
      );
      await envBody();
      return sent;
    };

    const numeric = JSON.parse(await sendBody({count: 10, ok: true}));
    expect(numeric.n).toBe(10);
    expect(numeric.flag).toBe(true);
    expect(numeric.label).toBe('hello 10');

    const quoted = JSON.parse(await sendBody({count: '10', ok: false}));
    expect(quoted.n).toBe('10');
    expect(quoted.flag).toBe(false);
    expect(quoted.label).toBe('hello 10');
  });

  it('still encodes static reserved characters in neighboring fields', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: urlencoded',
      'url: https://example.com/form',
      'inputs:',
      '  name: ada',
      'body:',
      '  email: a@b.com',
      '  note: hello world',
      '  who: i:name',
    ]);
    expect(js).toMatch(/email=a%40b\.com/);
    expect(js).toMatch(/note=hello(\+|%20)world/);
    expect(js).toContain("encodeURIComponent(String(name ?? ''))");
  });

  it('does not break json bodies that use the same accessors and env tokens', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: json',
      'url: https://example.com/json',
      'inputs:',
      '  xxx: hello',
      'body:',
      '  part: i:xxx[1:2]',
      '  user: e:USERNAME',
    ]);
    expect(js).toContain("mmtAccess_(xxx, '[1:2]')");
    expect(js).toContain('JSON.stringify((await mmtEnv_("USERNAME")))');
    expect(js).not.toContain('encodeURIComponent(String(mmtAccess_');
  });

  it('does not break xml bodies that use input slices and env tokens', async () => {
    const js = await toJs([
      'type: api',
      'method: post',
      'format: xml',
      'url: https://example.com/xml',
      'inputs:',
      '  xxx: hello',
      'body:',
      '  root:',
      '    part: i:xxx[1:2]',
      '    user: <<e:USERNAME>>',
    ]);
    expect(js).toContain("mmtAccess_(xxx, '[1:2]')");
    expect(js).toContain('${(await mmtEnv_("USERNAME"))}');
    expect(js).not.toContain('encodeURIComponent(String(mmtAccess_');
  });
});

describe('urlencoded tokens through multilevel imports', () => {
  // importsToJsfunc → apiToJSfunc always passes envVars: {}. That is the path
  // where leftover e:/r:/c: tokens used to be percent-encoded away.

  const urlencodedApiYaml = [
    'type: api',
    'title: Form Login',
    'method: post',
    'format: urlencoded',
    'url: https://example.com/form',
    'inputs:',
    '  token: e:AUTH_TOKEN',
    'body:',
    '  part: i:token[1:2]',
    '  user: e:USERNAME',
    '  short: <<e:USERNAME[0:3]>>',
    '  path: /tenants/<<e:TENANT>>/<<i:token[0]>>',
  ].join('\n');

  function expectUrlencodedTokenJs(js: string) {
    expect(js).toMatch(/token\s*=\s*mmtEnv_\("AUTH_TOKEN"\)/);
    expect(js).toContain("mmtAccess_(token, '[1:2]')");
    expect(js).not.toContain("mmtAccess_(token,+'[1:2]')");
    expect(js).toContain("encodeURIComponent(String(mmtAccess_(token, '[1:2]') ?? ''))");
    expect(js).toContain('encodeURIComponent(String((await mmtEnv_("USERNAME")) ?? \'\'))');
    expect(js).toContain('(await mmtEnv_("USERNAME", "[0:3]"))');
    expect(js).toContain('encodeURIComponent(String((await mmtEnv_("TENANT")) ?? \'\'))');
    expect(js).toContain("mmtAccess_(token, '[0]')");
    expect(js).not.toMatch(/%24%7B|e%3AUSERNAME|e%3ATENANT|e%3AAUTH_TOKEN/i);
  }

  it('preserves accessors and env tokens when API is imported one level deep', async () => {
    const mock = createTestFileLoaderMock({
      '/root/main.mmt': [
        'type: test',
        'import:',
        '  form: /root/apis/form.mmt',
        'steps:',
        '  - call: form',
      ].join('\n'),
      '/root/apis/form.mmt': urlencodedApiYaml,
    });
    setFileLoader(mock.fileLoader);

    const bundle = await importsToJsfunc({main: '/root/main.mmt'});
    // Public names are basename-based (title is display-only).
    expect(bundle).toContain('const form_ = async');
    expect(bundle).toContain('const form = form_');
    expectUrlencodedTokenJs(bundle);
  });

  it('preserves accessors and env tokens through a two-level import chain', async () => {
    // root → suite/helper test → urlencoded API
    const mock = createTestFileLoaderMock({
      '/project/runner.mmt': [
        'type: test',
        'import:',
        '  flow: /project/tests/flow.mmt',
        'steps:',
        '  - call: flow',
      ].join('\n'),
      '/project/tests/flow.mmt': [
        'type: test',
        'title: Login Flow',
        'import:',
        '  form: /project/apis/form.mmt',
        'steps:',
        '  - call: form',
      ].join('\n'),
      '/project/apis/form.mmt': urlencodedApiYaml,
    });
    setFileLoader(mock.fileLoader);

    const bundle = await importsToJsfunc({runner: '/project/runner.mmt'});
    expect(bundle).toContain('const flow_ = async');
    expect(bundle).toContain('const form_ = async');
    expect(bundle).toContain('const form = form_');
    expectUrlencodedTokenJs(bundle);
  });

  it('preserves tokens when generating the root test that imports nested form API', async () => {
    const mock = createTestFileLoaderMock({
      '/project/tests/flow.mmt': [
        'type: test',
        'import:',
        '  form: +/apis/form.mmt',
        'steps:',
        '  - call: form',
      ].join('\n'),
      '/project/apis/form.mmt': urlencodedApiYaml,
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'runner',
      test: {
        import: {flow: '+/tests/flow.mmt'},
        steps: [{call: 'flow'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/project/runner.mmt',
      projectRoot: '/project',
    });

    expect(js).toContain('const flow =');
    expect(js).toContain('const form =');
    expectUrlencodedTokenJs(js);
  });

  it('preserves tokens across three levels (root → mid → leaf test → api)', async () => {
    const mock = createTestFileLoaderMock({
      '/project/runner.mmt': [
        'type: test',
        'import:',
        '  suite: /project/tests/suite.mmt',
        'steps:',
        '  - call: suite',
      ].join('\n'),
      '/project/tests/suite.mmt': [
        'type: test',
        'title: Suite',
        'import:',
        '  leaf: /project/tests/leaf.mmt',
        'steps:',
        '  - call: leaf',
      ].join('\n'),
      '/project/tests/leaf.mmt': [
        'type: test',
        'title: Leaf',
        'import:',
        '  form: /project/apis/form.mmt',
        'steps:',
        '  - call: form',
        '    inputs:',
        '      token: e:OVERRIDE_TOKEN',
      ].join('\n'),
      '/project/apis/form.mmt': urlencodedApiYaml,
    });
    setFileLoader(mock.fileLoader);

    const bundle = await importsToJsfunc({runner: '/project/runner.mmt'});
    expect(bundle).toContain('const suite_ = async');
    expect(bundle).toContain('const leaf_ = async');
    expect(bundle).toContain('const form_ = async');
    expect(bundle).toContain('const form = form_');
    expectUrlencodedTokenJs(bundle);
    // Call-site override still references env at the leaf test layer
    expect(bundle).toMatch(/OVERRIDE_TOKEN/);
    expect(bundle).toMatch(/mmtEnv_\("OVERRIDE_TOKEN"\)/);
  });
});

describe('multipart request body (apiToJSfunc)', () => {
  it('builds multipart body from text and file parts at runtime', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: post',
      'format: multipart',
      'url: https://example.com/upload',
      'body:',
      '  - name: description',
      '    value: hello',
      '  - name: file',
      '    file: ./payload.bin',
    ].join('\n');
    const js = await apiToJSfunc({
      api: yamlToAPI(apiYaml),
      name: 'upload_multipart',
      inputs: {},
      envVars: {},
    } as any);
    expect(js).toContain('buildMultipartBodyFromParts_');
    expect(js).toContain('name: "description"');
    expect(js).toContain('file: `./payload.bin`');
    expect(js).toContain('__multipartBuilt_.contentType');
    expect(js).toContain("applyOmitToRequest_(req_, 'multipart')");
    expect(js).toContain('<multipart \' + (req_.body && req_.body.length || 0) + \' bytes>');
  });

  it('builds multipart from the JSON array string the body editor uses', async () => {
    const api = yamlToAPI([
      'type: api',
      'protocol: http',
      'method: post',
      'format: multipart',
      'url: https://example.com/upload',
      'body:',
      '  - name: description',
      '    value: hello',
    ].join('\n'));
    api.body = JSON.stringify([
      {name: 'description', value: 'hello'},
      {name: 'file', file: './payload.bin'},
    ], null, 2);
    const js = await apiToJSfunc({
      api,
      name: 'upload_multipart_json',
      inputs: {},
      envVars: {},
    } as any);
    expect(js).toContain('name: "description"');
    expect(js).toContain('file: `./payload.bin`');
    expect(js).toContain('buildMultipartBodyFromParts_');
  });
});

describe('html request body (apiToJSfunc)', () => {
  it('sets text/html Content-Type and keeps the raw body', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: post',
      'format: html',
      'url: https://example.com/page',
      'body: |',
      '  <html><body>hello</body></html>',
    ].join('\n');
    const js = await apiToJSfunc({
      api: yamlToAPI(apiYaml),
      name: 'html_page',
      inputs: {},
      envVars: {},
    } as any);
    expect(js).toContain('"Content-Type": `text/html`');
    expect(js).toContain('<html><body>hello</body></html>');
  });
});

describe('none request body (apiToJSfunc)', () => {
  it('omits the request body when format is none', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: post',
      'format: none',
      'url: https://example.com/ping',
      'body:',
      '  ignored: true',
    ].join('\n');
    const js = await apiToJSfunc({
      api: yamlToAPI(apiYaml),
      name: 'ping_none',
      inputs: {},
      envVars: {},
    } as any);
    expect(js).toContain('body: undefined');
    expect(js).not.toContain('"Content-Type"');
  });
});

describe('binary request body (apiToJSfunc)', () => {
  it('loads bytes via readBinaryFile_ and sets octet-stream Content-Type', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: post',
      'format: binary',
      'url: https://example.com/upload',
      'body: ./payload.bin',
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'upload_api', inputs: {}, envVars: {}} as
        any;
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('readBinaryFile_');
    expect(js).toContain('__binaryBody_ = await readBinaryFile_(__binaryPath_)');
    expect(js).toContain('body: __binaryBody_');
    expect(js).toContain('"Content-Type": `application/octet-stream`');
    expect(js).toContain('<binary \' + (req_.body && req_.body.length || 0) + \' bytes>');
    expect(js).not.toMatch(/body:\s*`\.\/payload\.bin`/);
  });

  it('respects an explicit Content-Type header for binary', async () => {
    const apiYaml = [
      'type: api',
      'method: post',
      'format: binary',
      'url: https://example.com/upload',
      'headers:',
      '  Content-Type: application/pdf',
      'body: ./doc.pdf',
    ].join('\n');
    const js = await apiToJSfunc({
      api: yamlToAPI(apiYaml),
      name: 'upload_pdf',
      inputs: {},
      envVars: {},
    } as any);
    expect(js).toContain('"Content-Type": `application/pdf`');
    expect(js).not.toContain('application/octet-stream');
  });
});

describe('API query handling', () => {
  it('injects query parameters into generated request objects', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: get',
      'url: https://example.com/users',
      'inputs:',
      '  page: 1',
      'query:',
      '  page: i:page',
      '  locale: e:LOCALE',
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'users_api', inputs: {}, envVars: {}} as
        any;
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('query: {');
    // Whole-value i:page / ${page} keeps the input's YAML type (number default).
    expect(js).toContain('"page": page');
    expect(js).not.toContain('"page": `${page}`');
    expect(js).toContain('"locale": (await mmtEnv_("LOCALE"))');
  });

  it('injects timeout into generated request objects', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: get',
      'timeout: 5000',
      'url: https://example.com/users',
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'users_api', inputs: {}, envVars: {}} as
        any;
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('timeout: 5000');
  });
});

describe('delay step generation', () => {
  it('generates chunked delay with abort checks for ms and unit strings', async () => {
    const ctx1: TestContext = {
      name: 'delayTest1',
      test: {steps: [{delay: 500} as any]} as any,
      inputs: {},
      envVars: {}
    };
    const js1 = await testToJsfunc(ctx1, true);
    expect(js1).toContain('let __delayLeft = 500');
    expect(js1).toContain('Math.min(__delayLeft, 2000)');
    expect(js1).toContain('checkAbort_()');
    expect(js1).toContain('setTimeout(r, __wait)');

    const ctx2: TestContext = {
      name: 'delayTest2',
      test: {steps: [{delay: '2s'} as any]} as any,
      inputs: {},
      envVars: {}
    };
    const js2 = await testToJsfunc(ctx2, true);
    expect(js2).toContain('let __delayLeft = 2000');
    expect(js2).toContain('Math.min(__delayLeft, 2000)');

    const ctx3: TestContext = {
      name: 'delayTest3',
      test: {steps: [{delay: '1h5m'} as any]} as any,
      inputs: {},
      envVars: {}
    };
    const js3 = await testToJsfunc(ctx3, true);
    expect(js3).toContain('let __delayLeft = 3900000');
    expect(js3).toContain('Math.min(__delayLeft, 2000)');
    expect(js3).not.toContain('setTimeout(r, 3900000)');
  });

  it('resolves e: and i: delay values at runtime', async () => {
    const envJs = await testToJsfunc({
      name: 'delayEnv',
      test: {steps: [{delay: 'e:delay'} as any]} as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(envJs).toContain('mmtEnv_("delay")');
    expect(envJs).toContain('__parseDurationMs');
    expect(envJs).not.toContain('"e:delay"');

    const inputJs = await testToJsfunc({
      name: 'delayInput',
      test: {
        inputs: {wait: '50ms'},
        steps: [{delay: 'i:wait'} as any],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(inputJs).toContain('__parseDurationMs');
    expect(inputJs).not.toContain('"i:wait"');
    expect(inputJs).toMatch(/wait/);
  });
});

describe('repeat step generation', () => {
  it('generates time-based loop for combined duration strings', async () => {
    const ctx: TestContext = {
      name: 'repeatDurationTest',
      test: {steps: [{repeat: '5m3s', steps: [{print: 'tick'}]} as any]} as any,
      inputs: {},
      envVars: {}
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('Date.now() < start + 303000');
  });

  it('keeps bare numbers as count-based repeat', async () => {
    const ctx: TestContext = {
      name: 'repeatCountTest',
      test: {steps: [{repeat: 3, steps: [{print: 'tick'}]} as any]} as any,
      inputs: {},
      envVars: {}
    };
    const js = await testToJsfunc(ctx, true);
    expect(js).toContain('for (let i = 0; i < 3; i++)');
  });

  it('resolves e: and i: repeat values at runtime', async () => {
    const envJs = await testToJsfunc({
      name: 'repeatEnv',
      test: {
        steps: [{repeat: 'e:times', steps: [{print: 'tick'} as any]} as any],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(envJs).toContain('mmtEnv_("times")');
    expect(envJs).toContain('__repeatRaw');
    expect(envJs).not.toContain('i < e:times');

    const inputJs = await testToJsfunc({
      name: 'repeatInput',
      test: {
        inputs: {times: 2},
        steps: [{repeat: 'i:times', steps: [{print: 'tick'} as any]} as any],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(inputJs).toContain('__repeatRaw');
    expect(inputJs).not.toContain('i < i:times');
  });

  it('emits infinite loop for static inf', async () => {
    const js = await testToJsfunc({
      name: 'repeatInf',
      test: {steps: [{repeat: 'inf', steps: [{print: 'tick'} as any]} as any]} as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(js).toContain('for (;;)');
  });
});

describe('input defaults with e: references', () => {
  it('resolves e: refs in API input defaults to envVariables at runtime', async () => {
    // User scenario: input default is 'e:test', body uses i:xxx
    // The generated code should resolve e:test to envVariables.test
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: post',
      'format: json',
      'url: http://localhost:8080',
      'inputs:',
      '  xxx: e:test',
      'body:',
      '  username: i:xxx',
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'test_api', inputs: {}, envVars: {}} as any;
    const js = await apiToJSfunc(ctx);
    // Parameter defaults stay sync (no await); root resolveInputsMapAsync
    // materializes only e:-referenced file-backed getters before the call.
    expect(js).toContain('mmtEnv_("test")');
    expect(js).not.toContain('await mmtEnv_("test")');
    // Should NOT contain literal 'e:test' as a default value
    expect(js).not.toMatch(/xxx\s*=\s*`e:test`/);
  });

  it('resolves e: refs in test input defaults', async () => {
    const ctx: TestContext = {
      name: 'envRefTest',
      test: {
        inputs: { user: 'e:USERNAME' },
        steps: [{ log: 'i:user' } as any]
      } as any,
      inputs: {},
      envVars: {}
    };
    const js = await testToJsfunc(ctx, true);
    // Parameter defaults stay sync (no await).
    expect(js).toContain('mmtEnv_("USERNAME")');
    expect(js).not.toContain('await mmtEnv_("USERNAME")');
    expect(js).not.toMatch(/user\s*=\s*`e:USERNAME`/);
  });

  it('resolves r: refs in API input defaults to mmtRandom_ call', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: post',
      'format: json',
      'url: http://localhost:8080',
      'inputs:',
      '  userId: r:uuid',
      'body:',
      '  id: i:userId',
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'test_api', inputs: {}, envVars: {}} as any;
    const js = await apiToJSfunc(ctx);
    // The default value should call mmtRandom_('uuid')
    expect(js).toContain("mmtRandom_('uuid')");
    // Should NOT contain literal 'r:uuid'
    expect(js).not.toMatch(/userId\s*=\s*`r:uuid`/);
  });

  it('resolves c: refs in input defaults to mmtCurrent_ call', async () => {
    const apiYaml = [
      'type: api',
      'protocol: http',
      'method: get',
      'url: http://localhost:8080',
      'inputs:',
      '  timestamp: c:epoch',
      'query:',
      '  ts: i:timestamp',
    ].join('\n');
    const ctx: APIContext =
        {api: yamlToAPI(apiYaml), name: 'test_api', inputs: {}, envVars: {}} as any;
    const js = await apiToJSfunc(ctx);
    // The default value should call mmtCurrent_('epoch')
    expect(js).toContain("mmtCurrent_('epoch')");
    expect(js).not.toMatch(/timestamp\s*=\s*`c:epoch`/);
  });
});

describe('same-name file imports', () => {
  it('generates correct code when importing a file with the same basename via +/ path', async () => {
    // Scenario: regression/create_session.mmt imports +/smoke/create_session.mmt
    // which itself imports +/api/login.mmt
    const mock = createTestFileLoaderMock({
      '/project/smoke/create_session.mmt': [
        'type: test',
        'title: Create Session',
        'import:',
        '  login: +/api/login.mmt',
        'inputs:',
        '  username: ""',
        '  password: ""',
        'steps:',
        '  - call: login',
        '    inputs:',
        '      username: i:username',
        '      password: i:password',
      ].join('\n'),
      '/project/api/login.mmt': [
        'type: api',
        'protocol: http',
        'method: POST',
        'url: http://example.com/login',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {create_session: '+/smoke/create_session.mmt'},
        steps: [
          {call: 'create_session', inputs: {username: 'user@test.com', password: '123'}} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/project/regression/create_session.mmt',
      projectRoot: '/project',
    });

    // The imported smoke create_session function must be defined
    expect(js).toContain('const create_session_ = async');
    // The API login function must be defined
    expect(js).toContain('const login_ = async');
    // The root function must wire up the alias correctly
    expect(js).toContain('const create_session = create_session_');
    // The login alias inside the smoke test must be wired
    expect(js).toContain('const login = login_');
  });

  it('generates distinct function names when two files share the same basename', async () => {
    const mock = createTestFileLoaderMock({
      '/project/a/helper.mmt': 'type: test\ntitle: Helper A\nsteps:\n  - print: a\n',
      '/project/b/helper.mmt': 'type: test\ntitle: Helper B\nsteps:\n  - print: b\n',
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {
          helperA: '/project/a/helper.mmt',
          helperB: '/project/b/helper.mmt',
        },
        steps: [
          {call: 'helperA'} as any,
          {call: 'helperB'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/project/main.mmt',
    });

    // Both functions must exist with distinct names
    expect(js).toContain('const helper_ = async');
    expect(js).toContain('const helper_1_ = async');
    // Aliases must point to the correct distinct functions
    expect(js).toContain('const helperA = helper_');
    expect(js).toContain('const helperB = helper_1_');
  });

  it('resolves nested +/ imports correctly in alias maps', async () => {
    // Parent imports child via +/, child imports grandchild via +/
    const mock = createTestFileLoaderMock({
      '/project/tests/child.mmt': [
        'type: test',
        'import:',
        '  api: +/apis/shared.mmt',
        'steps:',
        '  - call: api',
      ].join('\n'),
      '/project/apis/shared.mmt': [
        'type: api',
        'protocol: http',
        'method: GET',
        'url: http://example.com',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {child: '+/tests/child.mmt'},
        steps: [{call: 'child'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/project/runner.mmt',
      projectRoot: '/project',
    });

    // The API function must be emitted
    expect(js).toContain('const shared_ = async');
    // The child test must use the correct alias for the API
    expect(js).toContain('const api = shared_');
    // The root must wire up the child alias
    expect(js).toContain('const child = child_');
  });

  it('handles files with same titles imported from different directories', async () => {
    const mock = createTestFileLoaderMock({
      '/project/auth/login.mmt': [
        'type: test',
        'title: Login Flow',
        'steps:',
        '  - print: auth login',
      ].join('\n'),
      '/project/admin/login.mmt': [
        'type: test',
        'title: Login Flow',
        'steps:',
        '  - print: admin login',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {
          authLogin: '/project/auth/login.mmt',
          adminLogin: '/project/admin/login.mmt',
        },
        steps: [
          {call: 'authLogin'} as any,
          {call: 'adminLogin'} as any,
        ],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/project/main.mmt',
    });

    // Both must exist with distinct names (same basename → collision suffix)
    expect(js).toContain('const login_ = async');
    expect(js).toContain('const login_1_ = async');
    // Aliases must be correctly assigned
    expect(js).toContain('const authLogin = login_');
    expect(js).toContain('const adminLogin = login_1_');
  });

  it('handles deeply nested imports where intermediate file shares name with leaf', async () => {
    // root imports setup.mmt, which imports api/setup.mmt (same basename)
    const mock = createTestFileLoaderMock({
      '/project/tests/setup.mmt': [
        'type: test',
        'import:',
        '  api_setup: +/api/setup.mmt',
        'steps:',
        '  - call: api_setup',
      ].join('\n'),
      '/project/api/setup.mmt': [
        'type: api',
        'protocol: http',
        'method: POST',
        'url: http://example.com/setup',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'testflow',
      test: {
        import: {setup: '+/tests/setup.mmt'},
        steps: [{call: 'setup'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/project/runner.mmt',
      projectRoot: '/project',
    });

    // Both setup files must get distinct function names
    expect(js).toContain('const setup_ = async');
    expect(js).toContain('const setup_1_ = async');
    // The nested alias must point to the correct function
    expect(js).toContain('const api_setup = setup_1_');
    // The root alias must point to the test setup
    expect(js).toContain('const setup = setup_');
  });

  it('avoids root function name collision with imported file basename', async () => {
    const mock = createTestFileLoaderMock({
      '/examples/intermediate/22_omit_keyword/omit_keyword.mmt': [
        'type: api',
        'title: Omit keyword',
        'url: https://test.mmt.dev/echo',
        'method: post',
        'format: json',
        'inputs:',
        '  displayName: Alex',
        'body:',
        '  displayName: i:displayName',
      ].join('\n'),
    });
    setFileLoader(mock.fileLoader);

    const js = await rootTestToJsfunc({
      name: 'Omit_keyword',
      test: {
        type: 'test',
        title: 'Omit keyword',
        import: {profile: './omit_keyword.mmt'},
        steps: [{call: 'profile', id: 'update'} as any],
      } as any,
      inputs: {},
      envVars: {},
      filePath: '/examples/intermediate/22_omit_keyword/omit_keyword_test.mmt',
    });

    expect(js).toContain('const omit_keyword_ = async');
    expect(js).toContain('const omit_keyword_1_ = async');
    expect(js).toContain('const profile = omit_keyword_');
    expect(js).toContain('resolveInputsMapAsync_(__mmtRawInputs, envVariables)');
    expect(js).toContain('return omit_keyword_1_(__mmtResolvedInputs);');
    expect(js.match(/const omit_keyword_ = async/g)?.length).toBe(1);
    expect(js.match(/const omit_keyword_1_ = async/g)?.length).toBe(1);
  });
});

describe('auth field (apiToJSfunc)', () => {
  it('generates Bearer Authorization header', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: {type: 'bearer', token: 'my-token'},
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('req_.headers["Authorization"]');
    expect(js).toContain('Bearer');
    expect(js).toContain('my-token');
  });

  it('generates Basic Authorization header', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: {type: 'basic', username: 'user', password: 'pass'},
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('req_.headers["Authorization"]');
    expect(js).toContain('Basic');
    expect(js).toContain('btoa');
  });

  it('generates API key header', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: {type: 'api-key', header: 'X-API-Key', value: 'secret123'},
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('req_.headers["X-API-Key"]');
    expect(js).toContain('secret123');
  });

  it('generates API key query parameter', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: {type: 'api-key', query: 'api_key', value: 'secret123'},
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('req_.query["api_key"]');
    expect(js).toContain('secret123');
  });

  it('generates OAuth2 client_credentials token fetch', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: {
          type: 'oauth2', grant: 'client_credentials',
          token_url: 'https://auth.example.com/token',
          client_id: 'my_id', client_secret: 'my_secret', scope: 'read write',
        },
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('grant_type');
    expect(js).toContain('client_credentials');
    expect(js).toContain('auth.example.com/token');
    expect(js).toContain('_tokenData.access_token');
  });

  it('does not override explicit Authorization header', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        headers: {Authorization: 'Custom xyz'},
        auth: {type: 'bearer', token: 'my-token'},
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    // explicit header is in the initial headers object
    expect(js).toContain('"Authorization"');
    expect(js).toContain('Custom xyz');
    // auth guard: only set if not present
    expect(js).toContain('if (!req_.headers["Authorization"])');
  });

  it('auth: none generates no auth code', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: 'none',
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).not.toContain('req_.headers["Authorization"]');
  });

  it('env variable substitution works in auth token', async () => {
    const ctx: APIContext = {
      api: {
        type: 'api', url: 'https://test.mmt.dev', method: 'get', format: 'json',
        auth: {type: 'bearer', token: '<<e:token>>'},
      } as any,
      name: 'myApi', inputs: {}, envVars: {},
    };
    const js = await apiToJSfunc(ctx);
    expect(js).toContain('(await mmtEnv_("token"))');
  });
});

describe('validateAuth', () => {
  it('returns undefined for undefined input', () => {
    expect(validateAuth(undefined)).toBeUndefined();
  });

  it('returns none for "none" string', () => {
    expect(validateAuth('none')).toBe('none');
  });

  it('validates bearer auth', () => {
    expect(validateAuth({type: 'bearer', token: 'abc'})).toEqual({type: 'bearer', token: 'abc'});
  });

  it('throws for bearer without token', () => {
    expect(() => validateAuth({type: 'bearer'})).toThrow('token');
  });

  it('validates basic auth', () => {
    expect(validateAuth({type: 'basic', username: 'u', password: 'p'}))
        .toEqual({type: 'basic', username: 'u', password: 'p'});
  });

  it('throws for basic without password', () => {
    expect(() => validateAuth({type: 'basic', username: 'u'})).toThrow('password');
  });

  it('validates api-key with header', () => {
    expect(validateAuth({type: 'api-key', header: 'X-Key', value: 'v'}))
        .toEqual({type: 'api-key', header: 'X-Key', value: 'v'});
  });

  it('validates api-key with query', () => {
    expect(validateAuth({type: 'api-key', query: 'key', value: 'v'}))
        .toEqual({type: 'api-key', query: 'key', value: 'v'});
  });

  it('throws for api-key with both header and query', () => {
    expect(() => validateAuth({type: 'api-key', header: 'X', query: 'q', value: 'v'})).toThrow('exactly one');
  });

  it('throws for api-key without header or query', () => {
    expect(() => validateAuth({type: 'api-key', value: 'v'})).toThrow('header');
  });

  it('throws for invalid auth type', () => {
    expect(() => validateAuth({type: 'unknown'})).toThrow('Must be one of');
  });

  it('throws for non-object auth', () => {
    expect(() => validateAuth(42)).toThrow('expected an object');
  });

  it('validates oauth2', () => {
    const result = validateAuth({
      type: 'oauth2', grant: 'client_credentials',
      token_url: 'https://x', client_id: 'id', client_secret: 's',
    });
    expect(result).toEqual({
      type: 'oauth2', grant: 'client_credentials',
      token_url: 'https://x', client_id: 'id', client_secret: 's',
    });
  });

  it('throws for oauth2 without token_url', () => {
    expect(() => validateAuth({
      type: 'oauth2', grant: 'client_credentials', client_id: 'id', client_secret: 's',
    })).toThrow('token_url');
  });
});

describe('parseComparisonParts and logical conditions', () => {
  it('skips a leading operator with no actual and returns null when none remain', () => {
    expect(parseComparisonParts('== 200')).toBeNull();
    expect(parseComparisonParts('not-an-operator')).toBeNull();
    expect(parseComparisonParts('status == 200')).toEqual({
      actual: 'status',
      operator: '==',
      expected: '200',
    });
  });

  it('formats empty and joined logical conditions', () => {
    expect(formatLogicalCondition([], [])).toBe('');
    expect(parseLogicalCondition('')).toEqual({clauses: [], joins: []});
    expect(parseLogicalCondition('a == 1 || b == 2 && c == 3')).toEqual({
      clauses: ['a == 1', 'b == 2', 'c == 3'],
      joins: ['||', '&&'],
    });
    expect(formatLogicalCondition(
        [
          {actual: 'a', operator: '==', expected: '1'},
          {actual: 'b', operator: '!=', expected: '2'},
        ],
        ['||'])).toBe('a == 1 || b != 2');
    expect(formatLogicalCondition(
        [
          {actual: 'a', operator: '==', expected: '1'},
          {actual: 'b', operator: '==', expected: '2'},
        ],
        [])).toBe('a == 1 && b == 2');
  });

  it('treats empty ${} and blank operands as undefined', () => {
    expect(conditionalStatementToJSfunc('${  } == 1')).toContain('undefined');
    expect(conditionalStatementToJSfunc('   ')).toBe('true');
  });
});

describe('check/assert object form and unusual operators', () => {
  const ops: Array<{op: string; helper: string}> = [
    {op: '<', helper: 'less_'},
    {op: '>', helper: 'greater_'},
    {op: '<=', helper: 'lessOrEqual_'},
    {op: '>=', helper: 'greaterOrEqual_'},
    {op: '==', helper: 'equals_'},
    {op: '!=', helper: 'notEquals_'},
    {op: '=i', helper: 'equalsIgnoreCase_'},
    {op: '!i', helper: 'notEqualsIgnoreCase_'},
    {op: '=X', helper: 'trimEquals_'},
    {op: '!X', helper: 'notTrimEquals_'},
    {op: '=iX', helper: 'trimEqualsIgnoreCase_'},
    {op: '!iX', helper: 'notTrimEqualsIgnoreCase_'},
    {op: '=@', helper: 'isAt_'},
    {op: '!@', helper: 'isNotAt_'},
    {op: '=C', helper: 'contains_'},
    {op: '!C', helper: 'notContains_'},
    {op: '=*', helper: 'matches_'},
    {op: '!*', helper: 'notMatches_'},
    {op: '=S', helper: 'equalsAsString_'},
    {op: '!S', helper: 'notEqualsAsString_'},
    {op: '=^', helper: 'startsWith_'},
    {op: '!^', helper: 'notStartsWith_'},
    {op: '=$', helper: 'endsWith_'},
    {op: '!$', helper: 'notEndsWith_'},
    {op: '=#', helper: 'lengthEquals_'},
    {op: '!#', helper: 'notLengthEquals_'},
    {op: '<#', helper: 'lengthLess_'},
    {op: '<=#', helper: 'lengthLessOrEqual_'},
    {op: '>#', helper: 'lengthGreater_'},
    {op: '>=#', helper: 'lengthGreaterOrEqual_'},
  ];

  it('emits helpers for ${actual} object-form checks of every operator', () => {
    for (const {op, helper} of ops) {
      const js = checkToJSfunc(
          {actual: '${status}', expected: 'x', operator: op} as any, false);
      expect(js).toContain(`${helper}(`);
    }
  });

  it('emits fuzzy helpers and omit helpers from object-form checks', () => {
    expect(checkToJSfunc(
        {actual: '${name}', expected: 'John', operator: '>50%'} as any, false))
        .toContain('fuzzyMatch_(');
    expect(checkToJSfunc(
        {actual: '${name}', expected: 'John', operator: '<50%'} as any, false))
        .toContain('notFuzzyMatch_(');
    expect(checkToJSfunc(
        {actual: '${created}', expected: '2026-01-01T00:00:00Z', operator: '=5s~'} as any, false))
        .toContain('timeEquals_(');
    expect(checkToJSfunc(
        {actual: '${created}', expected: '2026-01-01T00:00:00Z', operator: '!s~'} as any, false))
        .toContain('notTimeEquals_(');
    expect(checkToJSfunc(
        {actual: '${created}', expected: '2026-01-01T00:00:00Z', operator: '!~'} as any, false))
        .toContain('notEqualsAsString_(');
    expect(checkToJSfunc(
        {actual: '${name}', expected: 'John', operator: '>%'} as any, false))
        .toContain('fuzzyMatch_(');
    expect(checkToJSfunc(
        {actual: '${x}', expected: null, operator: '=='} as any, false))
        .toContain('isOmitted_(');
    expect(checkToJSfunc(
        {actual: '${x}', expected: null, operator: '!='} as any, false))
        .toContain('isNotOmitted_(');
    expect(checkToJSfunc(
        {actual: '${x}', expected: null, operator: '=C'} as any, false))
        .toContain('contains_(');
    expect(checkToJSfunc(
        {actual: '${x}', expected: 'y', operator: '??'} as any, false))
        .toContain('true');
  });

  it('parses typed scalars in string comparisons and rejects invalid objects', () => {
    expect(checkToJSfunc('flag == true', false)).toContain('equals_');
    expect(checkToJSfunc('flag == false', false)).toContain('equals_');
    expect(checkToJSfunc('v == null', false)).toContain('equals_');
    expect(() => checkToJSfunc('no-operator-here', false)).toThrow('Invalid check format');
    expect(() => checkToJSfunc({actual: 'x'} as any, false)).toThrow('actual');
    expect(assertToJSfunc('', false)).toBe('');
  });
});

describe('test flow codegen: judge, http, empty, stages', () => {
  it('emits judge_, skips empty judge/call/http/run, and serializes judge values', async () => {
    const js = await testToJsfunc({
      name: 'judgeFlow',
      test: {
        steps: [
          {judge: ''},
          {call: '  '},
          {http: ''},
          {run: ''},
          {
            judge: 'myJudge',
            id: 'j1',
            title: 'quality',
            context: {n: 1, ok: true, empty: null, list: [1, '${x}'], nested: {a: '${y}'}},
            expect: {score: 0.8},
            require: {safe: true},
          },
        ],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(js).toContain('await judge_(myJudge');
    expect(js).toContain('j1 = await judge_');
    expect(js).toContain('"n": 1');
    expect(js).toContain('null');
  });

  it('emits expect/require/debug maps including multi-operator arrays', async () => {
    const js = await testToJsfunc({
      name: 'expectMaps',
      test: {
        steps: [
          {
            call: 'getUser',
            id: 'u',
            expect: {status: ['== 200', '!= 500'], body: 'ok'},
            require: {status: 200},
            debug: {status: ['== 200']},
          },
          {call: 'ping', debug: true},
        ],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(js).toContain('checkExpects_');
    expect(js).toContain("level: \"require\"");
    expect(js).toContain("'debug'");
  });

  it('collects nested call/http ids and rejects unknown stage after ids', async () => {
    expect(collectCallHttpIds(undefined)).toEqual([]);
    expect(collectCallHttpIds([
      {
        if: 'x == 1',
        steps: [{call: 'a', id: 'inner'} as any],
        else: [{http: 'https://x', id: 'elseHttp'} as any],
      } as any,
    ])).toEqual(['inner', 'elseHttp']);

    await expect(flowStagesToJsfunc([
      {id: 'a', after: ['missing'], steps: [{print: 'x'} as any]},
    ] as any, true)).rejects.toThrow('not a valid stage id');
  });

  it('handles empty stages, unnamed stages, string after, and empty setenv', async () => {
    expect(await flowStagesToJsfunc([] as any, true)).toBe('');
    expect(setenvToJSfunc({}, true)).toBe('');
    const unnamed = await flowStagesToJsfunc([
      {steps: [{print: 'one'} as any]},
    ] as any, true);
    expect(unnamed).toContain('Promise = (async () =>');

    const ok = await flowStagesToJsfunc([
      {id: 'first', steps: [{print: 'one'} as any]},
      {id: 'second', after: 'first', steps: [{print: 'two'} as any]},
    ] as any, true);
    expect(ok).toContain('await Promise.all([firstPromise]);');

    const delayJs = delayToJSfunc(100);
    expect(delayJs).toContain('checkAbort_()');
    expect(delayJs).toContain('setTimeout');

    const flow = await flowToJsFunc({steps: []} as any, true);
    expect(flow).toBe('');
  });

  it('emits delay/for/repeat/js/set/var and print-as-debug when not root', async () => {
    const js = await testToJsfunc({
      name: 'miscSteps',
      test: {
        steps: [
          {delay: '10ms'},
          {repeat: '1s', steps: [{print: 'tick'} as any]},
          {for: 'const item of items', steps: [{print: '${item}'} as any]},
          {js: 'const z = 1;'},
          {set: {foo: 1}},
          {var: {n: 2}},
          {const: {c: 3}},
          {let: {l: 'x'}},
          {print: 'hi'},
        ],
      } as any,
      inputs: {},
      envVars: {},
    }, false);
    expect(js).toContain('checkAbort_()');
    expect(js).toContain('for (const start = Date.now()');
    expect(js).toContain('for (const item of items)');
    expect(js).toContain('const z = 1;');
    expect(js).toContain('console.debug');
  });

  it('emits startServer_ for run steps and http functions for http steps', async () => {
    const js = await testToJsfunc({
      name: 'httpRun',
      test: {
        steps: [
          {run: 'mock'},
          {http: 'https://example.com/x', method: 'get', expect: {status: 200}},
        ],
      } as any,
      inputs: {},
      envVars: {},
    }, true);
    expect(js).toContain('await startServer_(mock);');
    expect(js).toContain('const __http_1 = async');
    expect(js).toContain('checkExpects_');
  });
});

describe('apiToJSfunc graphql, grpc, cookies, auth edge cases', () => {
  it('compiles GraphQL operation, variables, and error detection', async () => {
    const js = await apiToJSfunc({
      api: {
        type: 'api',
        protocol: 'graphql',
        url: 'https://example.com/graphql',
        graphql: {
          operation: 'query { ping }',
        },
      } as any,
      name: 'gqlApi',
      inputs: {},
      envVars: {},
      reportOutputKeys: ['body'],
    });
    expect(js).toContain("protocol: 'graphql'");
    expect(js).toContain('application/json');
    expect(js).not.toContain('operationName:');
    expect(js).toContain('graphqlErrors');
    const jsVars = await apiToJSfunc({
      api: {
        type: 'api',
        protocol: 'graphql',
        url: 'https://example.com/graphql',
        graphql: {
          operation: 'query Q($id: ID!) { item(id: $id) { id } }',
          variables: {id: 1, flag: true},
          operationName: 'Q',
        },
      } as any,
      name: 'gqlApi2',
      inputs: {},
      envVars: {},
    });
    expect(jsVars).toContain('operationName:');
    expect(jsVars).toContain('"id":');
    expect(js).toContain('applyGraphqlWireRequest_(req_)');
    expect(jsVars).toContain('applyGraphqlWireRequest_(req_)');
  });

  it('compiles gRPC with message, stream, and reflect proto default', async () => {
    const js = await apiToJSfunc({
      api: {
        type: 'api',
        protocol: 'grpc',
        url: 'localhost:50051',
        grpc: {
          service: 'pkg.Svc',
          method: 'Do',
          message: {n: 1, s: 'hi'},
          stream: 'unary',
        },
      } as any,
      name: 'grpcApi',
      inputs: {},
      envVars: {},
    });
    expect(js).toContain("protocol: 'grpc'");
    expect(js).toContain('sendGrpc_');
    expect(js).toContain("'reflect'");
    expect(js).toContain("'unary'");
    const jsProto = await apiToJSfunc({
      api: {
        type: 'api',
        protocol: 'grpc',
        url: 'localhost:50051',
        grpc: {proto: 'svc.proto', service: 'S', method: 'M'},
      } as any,
      name: 'grpcProto',
      inputs: {},
      envVars: {},
    });
    expect(jsProto).toContain('svc.proto');
  });

  it('folds cookies into Cookie header and drops undefined query values', async () => {
    const js = await apiToJSfunc({
      api: {
        type: 'api',
        url: 'https://example.com',
        method: 'get',
        cookies: {a: '1', b: '2'},
        query: {keep: 'yes', drop: undefined},
      } as any,
      name: 'cookieApi',
      inputs: {},
      envVars: {},
    });
    expect(js).toContain('"Cookie"');
    expect(js).toContain('a=1');
    expect(js).toContain('"keep"');
    expect(js).not.toContain('"drop"');
  });

  it('emits oauth2 without scope and skips empty api-key', async () => {
    const oauth = await apiToJSfunc({
      api: {
        type: 'api',
        url: 'https://example.com',
        method: 'get',
        auth: {
          type: 'oauth2',
          token_url: 'https://auth.example.com/token',
          client_id: 'id',
          client_secret: 'secret',
        },
      } as any,
      name: 'oauthApi',
      inputs: {},
      envVars: {},
    });
    expect(oauth).toContain('client_credentials');
    expect(oauth).not.toContain('scope:');

    const emptyKey = await apiToJSfunc({
      api: {
        type: 'api',
        url: 'https://example.com',
        method: 'get',
        auth: {type: 'api-key', value: 'x'},
      } as any,
      name: 'keyApi',
      inputs: {},
      envVars: {},
    });
    expect(emptyKey).not.toContain('X-API-Key');

    const unknownAuth = await apiToJSfunc({
      api: {
        type: 'api',
        url: 'https://example.com',
        method: 'get',
        auth: {type: 'digest'},
      } as any,
      name: 'digestApi',
      inputs: {},
      envVars: {},
    });
    expect(unknownAuth).not.toContain('Authorization');
  });

  it('sets urlencoded Content-Type when missing and restores empty/invalid placeholders', () => {
    expect(restoreUrlEncodedJsPlaceholders('%24%7B%7D')).toBe('%24%7B%7D');
    expect(restoreUrlEncodedJsPlaceholders('%24%7B%E0%A4%A%7D')).toBe('%24%7B%E0%A4%A%7D');
  });
});

