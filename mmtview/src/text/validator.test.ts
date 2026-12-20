import {parseDocument} from 'yaml';
import {parseYamlDoc} from 'mmt-core/parse/markupConvertor';
import {
  extractEnvRefSites,
  extractExampleLineInfo,
  extractInputRefSites,
  extractRuntimeRefSites,
  findUnknownRuntimeRefProblems,
  findTestCallAliasProblems,
  findTestJudgeAliasProblems,
  findTestCallInputsProblems,
  findMultilineDescriptionProblems,
  findStageAfterProblems,
  findAuthProblems,
  findReportUnknownRootKeyProblems,
  extractSuiteTestLineInfo,
  computeMissingSuiteFileMarkers,
  getUndefinedExpectKeyDecorations,
  offsetToLineNumber,
  computeDuplicateServerMarkers,
  computeSuiteThenSeparatorMarkers,
  findSuiteThenSeparatorProblems,
  findDiscouragedBareEmbeddedTokenProblems,
  findExampleKeyProblems,
} from './validator';

describe('offsetToLineNumber', () => {
  it('maps byte offsets to 1-based lines with CRLF endings', () => {
    const content = ['line1', 'line2', 'line3'].join('\r\n');
    expect(offsetToLineNumber(content, 0)).toBe(1);
    expect(offsetToLineNumber(content, 7)).toBe(2); // start of "line2"
    expect(offsetToLineNumber(content, 14)).toBe(3); // start of "line3"
  });

  it('treats CRLF as a single line break (not two)', () => {
    const content = 'a\r\nb';
    expect(offsetToLineNumber(content, 1)).toBe(1); // \r before \n
    expect(offsetToLineNumber(content, 3)).toBe(2); // b on second line
  });
});

describe('extractExampleLineInfo', () => {
  it('uses the name key line when description precedes name', () => {
    const content = [
      'type: api',
      'url: https://example.com',
      'examples:',
      '  - description: first',
      '    name: Example One',
      '    inputs:',
      '      user: alice',
      '  - name: Inline Example',
      '    inputs:',
      '      user: bob',
    ].join('\n');
    const doc = parseDocument(content);
    const lines = extractExampleLineInfo(doc, content);
    expect(lines).toEqual([
      {index: 0, line: 5},
      {index: 1, line: 8},
    ]);
  });

  it('aligns example run glyphs on name with Windows CRLF', () => {
    const content = [
      'type: api',
      'url: https://example.com',
      'examples:',
      '  - description: first',
      '    name: Example One',
      '    inputs:',
      '      user: alice',
      '  - name: Inline Example',
      '    inputs:',
      '      user: bob',
    ].join('\r\n');
    const doc = parseDocument(content);
    const lines = extractExampleLineInfo(doc, content);
    expect(lines).toEqual([
      {index: 0, line: 5},
      {index: 1, line: 8},
    ]);
  });

  it('aligns example glyphs via parseYamlDoc on Windows CRLF', () => {
    // parseYamlDoc runs prepareYaml; ranges must still map onto the editor buffer.
    const content = [
      'type: api',
      'title: POST JSON body',
      'url: https://test.mmt.dev/echo',
      'method: post',
      'format: json',
      'body:',
      '  message: hello',
      'examples:',
      '  - name: example1',
      '    inputs:',
      '      message: hi',
    ].join('\r\n');
    const doc = parseYamlDoc(content);
    const lines = extractExampleLineInfo(doc, content);
    expect(lines).toEqual([{index: 0, line: 9}]);
  });

  it('falls back to the list item line when name is missing', () => {
    const content = [
      'type: api',
      'url: https://example.com',
      'examples:',
      '  - inputs:',
      '      user: alice',
    ].join('\n');
    const doc = parseDocument(content);
    const lines = extractExampleLineInfo(doc, content);
    expect(lines).toEqual([{index: 0, line: 4}]);
  });
});

describe('token site extraction', () => {
  it('extracts input refs with accessor syntax', () => {
    const content = [
      'type: api',
      'body:',
      '  first: <<i:message[0:1]>>',
      '  nested: i:profile.name',
    ].join('\n');
    const sites = extractInputRefSites(content);
    expect(sites.map((s) => s.name).sort()).toEqual(['message', 'profile']);
    expect(sites.some((s) => s.length >= 'i:message[0:1]'.length)).toBe(true);
  });

  it('skips plain i: refs inside YAML quotes but keeps <<i:>>', () => {
    const content = [
      'type: api',
      'inputs:',
      '  asd: x',
      'headers:',
      '  A: "i:sd"',
      '  B: \'i:missing\'',
      'body:',
      '  plain: i:xasd',
      '  angled: "<<i:also_missing>>"',
    ].join('\n');
    const sites = extractInputRefSites(content);
    expect(sites.map((s) => s.name).sort()).toEqual(['also_missing', 'xasd']);
  });

  it('does not treat a bare i: mixed into other text as an input ref', () => {
    const content = [
      'type: api',
      'inputs:',
      '  asd: x',
      'note: hello i:missing',
      'body: |-',
      '  user: i:also',
      'plain: i:xasd',
    ].join('\n');
    const sites = extractInputRefSites(content);
    expect(sites.map((s) => s.name)).toEqual(['xasd']);
  });

  it('skips plain e: refs inside YAML quotes but keeps <<e:>>', () => {
    const content = [
      'type: api',
      'headers:',
      '  A: "e:missing"',
      '  B: \'e:also\'',
      'url: e:bare_host',
      'path: "<<e:angled>>"',
    ].join('\n');
    const sites = extractEnvRefSites(content);
    expect(sites.map((s) => s.name).sort()).toEqual(['angled', 'bare_host']);
  });

  it('extracts env refs with accessor syntax', () => {
    const content = [
      'type: api',
      'url: <<e:base_url[0:8]>>',
      'headers:',
      '  X-User: <<e:user.name>>',
      '  X-Token: e:token[0]'
    ].join('\n');
    const sites = extractEnvRefSites(content);
    expect(sites.map((s) => s.name).sort()).toEqual(['base_url', 'token', 'user']);
    expect(sites.some((s) => s.length >= 'e:base_url[0:8]'.length)).toBe(true);
  });
});

describe('unknown r:/c: runtime refs', () => {
  it('extracts bare and angled r:/c: sites', () => {
    const content = [
      'type: api',
      'headers:',
      '  A: r:uuid',
      '  B: <<c:date>>',
      '  C: r:not_a_real_token',
      '  D: "r:quoted_literal"',
      '  E: hello r:uuid',
    ].join('\n');
    const sites = extractRuntimeRefSites(content);
    expect(sites.map((s) => `${s.prefix}:${s.name}`).sort()).toEqual([
      'c:date',
      'r:not_a_real_token',
      'r:uuid',
    ]);
  });

  it('warns only for unknown generator names', () => {
    const content = [
      'type: api',
      'headers:',
      '  A: r:uuid',
      '  B: r:not_a_real_token',
      '  C: <<c:nope>>',
    ].join('\n');
    const problems = findUnknownRuntimeRefProblems(content);
    expect(problems.map((p) => p.message).sort()).toEqual([
      'Unknown current token "nope"',
      'Unknown random token "not_a_real_token"',
    ]);
  });
});

describe('validator test call checks', () => {
  function buildDoc(content: string) {
    return parseDocument(content);
  }

  it('flags missing call aliases for test documents', () => {
    const content = `type: test\nimport:\n  foo: ./api.mmt\nsteps:\n  - call: bar\n`;
    const doc = buildDoc(content);
    const problems = findTestCallAliasProblems(content, doc, 'test', {foo: './api.mmt'});
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      message: 'bar is not imported',
      severity: 'warning',
    });
  });

  it('ignores call alias issues when alias exists', () => {
    const content = `type: test\nimport:\n  foo: ./api.mmt\nsteps:\n  - call: foo\n`;
    const doc = buildDoc(content);
    const problems = findTestCallAliasProblems(content, doc, 'test', {foo: './api.mmt'});
    expect(problems).toHaveLength(0);
  });

  it('flags missing judge aliases for test documents', () => {
    const content = `type: test\nimport:\n  gemini: ./judges/gemini.mmt\nsteps:\n  - judge: localJudge\n`;
    const doc = buildDoc(content);
    const problems = findTestJudgeAliasProblems(content, doc, 'test', {gemini: './judges/gemini.mmt'});
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      message: 'localJudge is not imported',
      severity: 'warning',
    });
  });

  it('ignores judge alias issues when alias exists', () => {
    const content = `type: test\nimport:\n  gemini: ./judges/gemini.mmt\nsteps:\n  - judge: gemini\n`;
    const doc = buildDoc(content);
    const problems = findTestJudgeAliasProblems(content, doc, 'test', {gemini: './judges/gemini.mmt'});
    expect(problems).toHaveLength(0);
  });

  it('flags unknown call inputs based on imported schema', () => {
    const content = `type: test\nimport:\n  foo: ./api.mmt\nsteps:\n  - call: foo\n    inputs:\n      id: 1\n      extra: 2\n`;
    const doc = buildDoc(content);
    const problems = findTestCallInputsProblems(content, doc, 'test', {foo: ['id']});
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      message: 'Input "extra" is not defined in imported "foo"',
    });
  });

  it('allows known inputs when imported schema matches', () => {
    const content = `type: test\nimport:\n  foo: ./api.mmt\nsteps:\n  - call: foo\n    inputs:\n      id: 1\n`;
    const doc = buildDoc(content);
    const problems = findTestCallInputsProblems(content, doc, 'test', {foo: ['id']});
    expect(problems).toHaveLength(0);
  });

  it('does not warn for default response outputs or paths below them', () => {
    const content = [
      'type: test',
      'import:',
      '  login: ./login.api.mmt',
      'steps:',
      '  - call: login',
      '    expect:',
      '      status: 200',
      '      body.user.id: 123',
      '      headers.Content-Type: application/json',
      '      cookies.sessionId: != null',
    ].join('\n');
    const doc = buildDoc(content);
    const monaco = {
      Range: class Range {
        constructor(
            public startLineNumber: number,
            public startColumn: number,
            public endLineNumber: number,
            public endColumn: number) {}
      },
    };
    const model = {
      getPositionAt: (offset: number) => {
        const before = content.slice(0, offset).split('\n');
        return {
          lineNumber: before.length,
          column: before[before.length - 1].length + 1,
        };
      },
    };

    const decorations = getUndefinedExpectKeyDecorations(
        monaco, model, content, doc, 'test',
        {login: ['body', 'headers', 'cookies', 'status', 'duration']},
        'warning');

    expect(decorations).toHaveLength(0);
  });

  it('allows hidden default output paths', () => {
    const content = [
      'type: test',
      'import:',
      '  login: ./login.api.mmt',
      'steps:',
      '  - call: login',
      '    expect:',
      '      _.body.body.message: hello',
      '      _.status: 200',
    ].join('\n');
    const doc = buildDoc(content);
    const monaco = {
      Range: class Range {
        constructor(
            public startLineNumber: number,
            public startColumn: number,
            public endLineNumber: number,
            public endColumn: number) {}
      },
    };
    const model = {
      getPositionAt: (offset: number) => {
        const before = content.slice(0, offset).split('\n');
        return {
          lineNumber: before.length,
          column: before[before.length - 1].length + 1,
        };
      },
    };

    const decorations = getUndefinedExpectKeyDecorations(
        monaco, model, content, doc, 'test',
        {login: ['body', 'headers', 'cookies', 'status', 'duration']},
        'warning');

    expect(decorations).toHaveLength(0);
  });

  it('still warns for output paths with an unknown root', () => {
    const content = [
      'type: test',
      'import:',
      '  login: ./login.api.mmt',
      'steps:',
      '  - call: login',
      '    expect:',
      '      unknown.value: true',
    ].join('\n');
    const doc = buildDoc(content);
    const monaco = {
      Range: class Range {
        constructor(
            public startLineNumber: number,
            public startColumn: number,
            public endLineNumber: number,
            public endColumn: number) {}
      },
    };
    const model = {
      getPositionAt: (offset: number) => {
        const before = content.slice(0, offset).split('\n');
        return {
          lineNumber: before.length,
          column: before[before.length - 1].length + 1,
        };
      },
    };

    const decorations = getUndefinedExpectKeyDecorations(
        monaco, model, content, doc, 'test',
        {login: ['body', 'headers', 'cookies', 'status', 'duration']},
        'warning');

    expect(decorations).toHaveLength(1);
  });

  it('still warns for paths below scalar default outputs', () => {
    const content = [
      'type: test',
      'import:',
      '  login: ./login.api.mmt',
      'steps:',
      '  - call: login',
      '    expect:',
      '      status.code: 200',
      '      duration.ms: 20',
    ].join('\n');
    const doc = buildDoc(content);
    const monaco = {
      Range: class Range {
        constructor(
            public startLineNumber: number,
            public startColumn: number,
            public endLineNumber: number,
            public endColumn: number) {}
      },
    };
    const model = {
      getPositionAt: (offset: number) => {
        const before = content.slice(0, offset).split('\n');
        return {
          lineNumber: before.length,
          column: before[before.length - 1].length + 1,
        };
      },
    };

    const decorations = getUndefinedExpectKeyDecorations(
        monaco, model, content, doc, 'test',
        {login: ['body', 'headers', 'cookies', 'status', 'duration']},
        'warning');

    expect(decorations).toHaveLength(2);
  });
});

describe('suite file reference extraction', () => {
  it('extracts suite-level servers and items for missing file markers', () => {
    const content = [
      'type: suite',
      'servers:',
      '  - mocks/missing-server.mmt',
      'items:',
      '  - then',
      '  - tests/login.mmt',
    ].join('\n');
    const doc = parseDocument(content);
    const refs = extractSuiteTestLineInfo(doc, content);
    expect(refs).toEqual([
      {path: 'mocks/missing-server.mmt', line: 3, column: expect.any(Number)},
      {path: 'tests/login.mmt', line: 6, column: expect.any(Number)},
    ]);
  });

  it('extracts +/ project-root suite items on their own line', () => {
    const content = [
      'type: suite',
      'title: Dynamic values',
      'description: Runs the examples',
      'items:',
      '  - random_types_test.mmt',
      '  - +/current_test.mmt',
    ].join('\n');
    const doc = parseYamlDoc(content);
    const refs = extractSuiteTestLineInfo(doc, content);
    expect(refs).toEqual([
      {path: 'random_types_test.mmt', line: 5, column: expect.any(Number)},
      {path: '+/current_test.mmt', line: 6, column: expect.any(Number)},
    ]);
  });

  it('marks a missing +/ suite item on the item line, not line 1', () => {
    const content = [
      'type: suite',
      'title: Dynamic values',
      'description: Runs the examples',
      'items:',
      '  - random_types_test.mmt',
      '  - +/current_test.mmt',
    ].join('\n');
    const monaco = {MarkerSeverity: {Warning: 4}};
    const model = {
      getLineCount: () => content.split('\n').length,
      getLineMaxColumn: (line: number) => (content.split('\n')[line - 1]?.length ?? 0) + 1,
    };
    const {markers} = computeMissingSuiteFileMarkers(
        monaco, model, content, parseYamlDoc(content), [{path: '+/current_test.mmt'}]);
    expect(markers).toHaveLength(1);
    expect(markers[0].startLineNumber).toBe(6);
    expect(markers[0].message).toContain('+/current_test.mmt');
  });
});

describe('computeDuplicateServerMarkers', () => {
  const monaco = {MarkerSeverity: {Error: 8, Warning: 4}};
  const modelFor = (content: string) => ({
    getLineCount: () => content.split('\n').length,
    getLineMaxColumn: (line: number) => (content.split('\n')[line - 1]?.length ?? 0) + 1,
  });

  const markersFor = (content: string, serverFiles: string[] = []) => {
    const doc = parseDocument(content);
    return computeDuplicateServerMarkers(
        monaco, modelFor(content), content, doc, 'suite', serverFiles);
  };

  it('flags a server listed in both servers: and items:', () => {
    const content = [
      'type: suite',
      'servers:',
      '  - mocks/api.mmt',
      'items:',
      '  - ./mocks/api.mmt',
      '  - tests/login.mmt',
    ].join('\n');

    const {markers, problems} = markersFor(content);
    expect(markers).toHaveLength(2);
    expect(markers.map((m: {startLineNumber: number}) => m.startLineNumber).sort()).toEqual([3, 5]);
    expect(markers[0].severity).toBe(monaco.MarkerSeverity.Error);
    expect(markers[0].message).toContain('listed more than once');
    expect(problems[0].severity).toBe('error');
  });

  it('flags a server repeated inside items: when the host reports its type', () => {
    const content = [
      'type: suite',
      'items:',
      '  - mocks/api.mmt',
      '  - tests/login.mmt',
      '  - mocks/api.mmt',
    ].join('\n');

    const {markers} = markersFor(content, ['mocks/api.mmt']);
    expect(markers).toHaveLength(2);
    expect(markers.map((m: {startLineNumber: number}) => m.startLineNumber).sort()).toEqual([3, 5]);
  });

  it('leaves single server references and repeated tests alone', () => {
    const content = [
      'type: suite',
      'servers:',
      '  - mocks/api.mmt',
      'items:',
      '  - tests/login.mmt',
      '  - tests/login.mmt',
    ].join('\n');

    expect(markersFor(content).markers).toEqual([]);
  });
});

describe('suite then separator validation', () => {
  const monaco = {MarkerSeverity: {Error: 8, Warning: 4}};
  const modelFor = (content: string) => ({
    getLineCount: () => content.split('\n').length,
    getLineMaxColumn: (line: number) => (content.split('\n')[line - 1]?.length ?? 0) + 1,
  });

  const markersFor = (content: string) => {
    const doc = parseDocument(content);
    return computeSuiteThenSeparatorMarkers(monaco, modelFor(content), content, doc, 'suite');
  };

  it('flags consecutive then separators', () => {
    const content = [
      'type: suite',
      'items:',
      '  - test/secure_health_test.mmt',
      '  - then',
      '  - then',
      '  - server/mock_server.mmt',
    ].join('\n');

    const {markers, problems} = markersFor(content);
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('consecutive');
    expect(problems[0].line).toBe(5);
    expect(markers).toHaveLength(1);
    expect(markers[0].startLineNumber).toBe(5);
    expect(markers[0].severity).toBe(monaco.MarkerSeverity.Error);
  });

  it('flags a leading then separator', () => {
    const content = [
      'type: suite',
      'items:',
      '  - then',
      '  - tests/login.mmt',
    ].join('\n');

    const {problems} = markersFor(content);
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('start');
    expect(problems[0].line).toBe(3);
  });

  it('flags a trailing then separator', () => {
    const content = [
      'type: suite',
      'items:',
      '  - tests/login.mmt',
      '  - then',
    ].join('\n');

    const {problems} = markersFor(content);
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('end');
    expect(problems[0].line).toBe(4);
  });

  it('flags a lone then entry', () => {
    const content = [
      'type: suite',
      'items:',
      '  - then',
    ].join('\n');

    const problems = findSuiteThenSeparatorProblems(parseDocument(content), content, 'suite');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('between groups');
  });

  it('accepts a valid then between groups', () => {
    const content = [
      'type: suite',
      'items:',
      '  - tests/login.mmt',
      '  - then',
      '  - tests/profile.mmt',
    ].join('\n');

    expect(markersFor(content).problems).toEqual([]);
  });

  it('flags then when suite mode is sequential', () => {
    const content = [
      'type: suite',
      'mode: sequential',
      'items:',
      '  - tests/login.mmt',
      '  - then',
      '  - tests/profile.mmt',
    ].join('\n');

    const problems = findSuiteThenSeparatorProblems(parseDocument(content), content, 'suite');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('sequential');
  });
});

describe('findMultilineDescriptionProblems', () => {
  it('warns when multiline description has no block-scalar indicator', () => {
    const content = [
      'type: api',
      'description: first line',
      '  second line',
      'url: http://example.com',
    ].join('\n');
    const problems = findMultilineDescriptionProblems(content);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      message: 'Multiline description should use "|" block scalar indicator',
      severity: 'warning',
      line: 2,
    });
  });

  it('does not warn when block-scalar indicator is present', () => {
    const content = [
      'type: api',
      'description: |',
      '  first line',
      '  second line',
      'url: http://example.com',
    ].join('\n');
    const problems = findMultilineDescriptionProblems(content);
    expect(problems).toHaveLength(0);
  });

  it('does not warn for single-line description', () => {
    const content = [
      'type: api',
      'description: just one line',
      'url: http://example.com',
    ].join('\n');
    const problems = findMultilineDescriptionProblems(content);
    expect(problems).toHaveLength(0);
  });

  it('does not warn when folded-style indicator is used', () => {
    const content = [
      'type: api',
      'description: >',
      '  first line',
      '  second line',
    ].join('\n');
    const problems = findMultilineDescriptionProblems(content);
    expect(problems).toHaveLength(0);
  });
});

describe('findStageAfterProblems', () => {
  function buildDoc(content: string) {
    return parseDocument(content);
  }

  it('flags after referencing a non-existent stage id', () => {
    const content = [
      'type: test',
      'stages:',
      '  - id: auth',
      '    steps:',
      '      - call: login',
      '  - id: profile',
      '    after: nonexistent',
      '    steps:',
      '      - call: getProfile',
    ].join('\n');
    const doc = buildDoc(content);
    const problems = findStageAfterProblems(content, doc, 'test');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      message: '"nonexistent" is not a valid stage id',
      severity: 'error',
    });
  });

  it('does not flag after referencing a valid stage id', () => {
    const content = [
      'type: test',
      'stages:',
      '  - id: auth',
      '    steps:',
      '      - call: login',
      '  - id: profile',
      '    after: auth',
      '    steps:',
      '      - call: getProfile',
    ].join('\n');
    const doc = buildDoc(content);
    const problems = findStageAfterProblems(content, doc, 'test');
    expect(problems).toHaveLength(0);
  });

  it('flags invalid entries in after array', () => {
    const content = [
      'type: test',
      'stages:',
      '  - id: auth',
      '    steps:',
      '      - call: login',
      '  - id: setup',
      '    steps:',
      '      - call: init',
      '  - id: profile',
      '    after:',
      '      - auth',
      '      - missing',
      '    steps:',
      '      - call: getProfile',
    ].join('\n');
    const doc = buildDoc(content);
    const problems = findStageAfterProblems(content, doc, 'test');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      message: '"missing" is not a valid stage id',
      severity: 'error',
    });
  });

  it('returns no problems for non-test documents', () => {
    const content = 'type: api\nurl: http://example.com\n';
    const doc = buildDoc(content);
    const problems = findStageAfterProblems(content, doc, 'api');
    expect(problems).toHaveLength(0);
  });
});

describe('findAuthProblems', () => {
  function buildDoc(content: string) {
    return parseDocument(content);
  }

  it('returns no problems when auth is absent', () => {
    const content = 'type: api\nurl: http://example.com\n';
    const doc = buildDoc(content);
    expect(findAuthProblems(content, doc, 'api')).toHaveLength(0);
  });

  it('returns no problems for auth: none', () => {
    const content = 'type: api\nurl: http://example.com\nauth: none\n';
    const doc = buildDoc(content);
    expect(findAuthProblems(content, doc, 'api')).toHaveLength(0);
  });

  it('flags invalid string auth value', () => {
    const content = 'type: api\nurl: http://example.com\nauth: invalid\n';
    const doc = buildDoc(content);
    const problems = findAuthProblems(content, doc, 'api');
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('error');
    expect(problems[0].message).toContain('invalid');
  });

  it('flags missing type field', () => {
    const content = 'type: api\nurl: http://example.com\nauth:\n  token: abc\n';
    const doc = buildDoc(content);
    const problems = findAuthProblems(content, doc, 'api');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('type');
  });

  it('flags bearer without token', () => {
    const content = 'type: api\nurl: http://example.com\nauth:\n  type: bearer\n';
    const doc = buildDoc(content);
    const problems = findAuthProblems(content, doc, 'api');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('token');
  });

  it('returns no problems for valid bearer', () => {
    const content = 'type: api\nurl: http://example.com\nauth:\n  type: bearer\n  token: abc\n';
    const doc = buildDoc(content);
    expect(findAuthProblems(content, doc, 'api')).toHaveLength(0);
  });

  it('flags basic without username or password', () => {
    const content = 'type: api\nurl: http://example.com\nauth:\n  type: basic\n  username: user\n';
    const doc = buildDoc(content);
    const problems = findAuthProblems(content, doc, 'api');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('password');
  });

  it('flags api-key with both header and query', () => {
    const content = 'type: api\nurl: http://example.com\nauth:\n  type: api-key\n  header: X-Key\n  query: key\n  value: abc\n';
    const doc = buildDoc(content);
    const problems = findAuthProblems(content, doc, 'api');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('exactly one');
  });

  it('flags oauth2 without token_url', () => {
    const content = 'type: api\nurl: http://example.com\nauth:\n  type: oauth2\n  grant: client_credentials\n  client_id: id\n  client_secret: secret\n';
    const doc = buildDoc(content);
    const problems = findAuthProblems(content, doc, 'api');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('token_url');
  });

  it('ignores non-api documents', () => {
    const content = 'type: test\nauth:\n  type: bearer\n';
    const doc = buildDoc(content);
    expect(findAuthProblems(content, doc, 'test')).toHaveLength(0);
  });
});

describe('findReportUnknownRootKeyProblems', () => {
  function buildDoc(content: string) {
    return parseYamlDoc(content);
  }

  it('flags root steps on report files', () => {
    const content = [
      'type: report',
      'kind: functional',
      'name: example.mmt',
      'overview:',
      '  checks: 1',
      'checks:',
      '  - name: status == 200',
      '    type: check',
      '    result: passed',
      'steps:',
      '  - name: POST echo',
      '    type: http',
      '    result: passed',
    ].join('\n');
    const doc = buildDoc(content);
    const problems = findReportUnknownRootKeyProblems(doc, content, 'report');
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain('steps');
  });

  it('allows overview and checks on report files', () => {
    const content = [
      'type: report',
      'kind: functional',
      'name: example.mmt',
      'overview:',
      '  checks: 1',
      'checks:',
      '  - name: status == 200',
      '    type: check',
      '    result: passed',
    ].join('\n');
    const doc = buildDoc(content);
    expect(findReportUnknownRootKeyProblems(doc, content, 'report')).toHaveLength(0);
  });
});

describe('findDiscouragedBareEmbeddedTokenProblems', () => {
  it('warns on bare tokens mixed into other text', () => {
    const content = [
      'type: api',
      'url: https://e:host/api',
      'headers:',
      '  Authorization: Bearer e:token',
      'id: r:uuid',
      'ok: <<e:host>>/x',
      'quoted: "e:token"',
    ].join('\n');
    const problems = findDiscouragedBareEmbeddedTokenProblems(content);
    expect(problems.length).toBeGreaterThanOrEqual(2);
    expect(problems.some((p) => p.message.includes('e:host'))).toBe(true);
    expect(problems.some((p) => p.message.includes('e:token'))).toBe(true);
    expect(problems.every((p) => p.severity === 'warning')).toBe(true);
  });

  it('does not warn on whole-value bare tokens', () => {
    const content = [
      'type: api',
      'url: e:base_url',
      'body:',
      '  n: r:int',
      '  t: c:epoch',
    ].join('\n');
    expect(findDiscouragedBareEmbeddedTokenProblems(content)).toEqual([]);
  });
});

describe('findExampleKeyProblems', () => {
  it('warns when example id has spaces or non-ASCII characters', () => {
    const withSpace = [
      'type: api',
      'url: https://example.com',
      'examples:',
      '  - id: Get Admin',
      '    title: Get Admin',
    ].join('\n');
    const spaceProblems = findExampleKeyProblems(withSpace, parseDocument(withSpace), 'api');
    expect(spaceProblems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'warning',
          message: expect.stringContaining('Get Admin'),
          line: 4,
        }),
      ])
    );

    const withNonAscii = [
      'type: api',
      'url: https://example.com',
      'examples:',
      '  - id: café',
      '    title: Cafe',
    ].join('\n');
    const nonAsciiProblems = findExampleKeyProblems(withNonAscii, parseDocument(withNonAscii), 'api');
    expect(nonAsciiProblems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'warning',
          message: expect.stringContaining('café'),
        }),
      ])
    );
  });

  it('does not warn for valid example ids', () => {
    const content = [
      'type: api',
      'url: https://example.com',
      'examples:',
      '  - id: Get_Admin-1',
      '    title: Get Admin',
    ].join('\n');
    const problems = findExampleKeyProblems(content, parseDocument(content), 'api');
    expect(problems.filter((p) => p.message.includes('should use only ASCII'))).toEqual([]);
  });
});
