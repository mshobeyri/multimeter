import {splitSuiteGroups, suiteToYaml, yamlToSuite} from './suiteParsePack';

describe('suiteParsePack', () => {
  it('parses suite and keeps then tokens', () => {
    const raw = `type: suite\ntitle: X\nitems:\n  - a.mmt\n  - then\n  - b.mmt\n`;
    const suite = yamlToSuite(raw);
    expect(suite.type).toBe('suite');
    expect(suite.title).toBe('X');
    expect(suite.items).toEqual(['a.mmt', 'then', 'b.mmt']);
  });

  it('accepts legacy tests field as alias for items', () => {
    const raw = `type: suite\ntitle: Legacy\ntests:\n  - a.mmt\n  - then\n  - b.mmt\n`;
    const suite = yamlToSuite(raw);
    expect(suite.items).toEqual(['a.mmt', 'then', 'b.mmt']);
  });

  it('prefers items over legacy tests when both are present', () => {
    const raw = `type: suite\nitems:\n  - preferred.mmt\ntests:\n  - legacy.mmt\n`;
    const suite = yamlToSuite(raw);
    expect(suite.items).toEqual(['preferred.mmt']);
  });

  it('splits into groups by then', () => {
    expect(splitSuiteGroups(['a', 'then', 'b', 'c', 'then', 'd']))
        .toEqual([['a'], ['b', 'c'], ['d']]);
  });

  it('splits sequential mode into one group per item', () => {
    expect(splitSuiteGroups(['a', 'b', 'c'], 'sequential'))
        .toEqual([['a'], ['b'], ['c']]);
  });

  it('rejects then in sequential mode', () => {
    expect(() => splitSuiteGroups(['a', 'then', 'b'], 'sequential'))
        .toThrow(/sequential/i);
    expect(() => yamlToSuite('type: suite\nmode: sequential\nitems:\n  - a.mmt\n  - then\n  - b.mmt\n'))
        .toThrow(/sequential/i);
  });

  it('parses suite mode and rejects unknown values', () => {
    expect(yamlToSuite('type: suite\nitems:\n  - a.mmt\n').mode).toBeUndefined();
    expect(yamlToSuite('type: suite\nmode: parallel\nitems:\n  - a.mmt\n').mode).toBe('parallel');
    expect(yamlToSuite('type: suite\nmode: sequential\nitems:\n  - a.mmt\n  - b.mmt\n').mode)
        .toBe('sequential');
    expect(() => yamlToSuite('type: suite\nmode: series\nitems:\n  - a.mmt\n'))
        .toThrow(/parallel or sequential/);
  });

  it('rejects leading then', () => {
    expect(() => splitSuiteGroups(['then', 'a']))
        .toThrow(/empty group/i);
  });

  it('rejects trailing then', () => {
    expect(() => splitSuiteGroups(['a', 'then']))
        .toThrow(/cannot end/i);
  });

  it('returns no groups for empty items', () => {
    expect(splitSuiteGroups([])).toEqual([]);
    expect(splitSuiteGroups(['', '  '])).toEqual([]);
    expect(splitSuiteGroups([], 'sequential')).toEqual([]);
  });

  it('parses environment config with preset and variables', () => {
    const raw = `
type: suite
title: With Environment
environment:
  preset: staging
  file: ./envs/custom.mmt
  variables:
    API_URL: http://localhost:8080
    DEBUG: true
items:
  - test.mmt
`;
    const suite = yamlToSuite(raw);
    expect(suite.environment).toBeDefined();
    expect(suite.environment?.preset).toBe('staging');
    expect(suite.environment?.file).toBe('./envs/custom.mmt');
    expect(suite.environment?.variables).toEqual({
      API_URL: 'http://localhost:8080',
      DEBUG: true,
    });
  });

  it('parses export paths', () => {
    const raw = `
type: suite
title: With Exports
items:
  - test.mmt
export:
  - ./reports/results.xml
  - +/reports/summary.html
`;
    const suite = yamlToSuite(raw);
    expect(suite.export).toEqual([
      './reports/results.xml',
      '+/reports/summary.html',
    ]);
  });

  it('parses params scalars after export', () => {
    const raw = `
type: suite
title: With Params
export:
  - ./out.html
params:
  version: e:version
  build: 7
  flagged: true
  nested:
    skip: me
items:
  - test.mmt
`;
    const suite = yamlToSuite(raw);
    expect(suite.params).toEqual({
      version: 'e:version',
      build: 7,
      flagged: true,
    });
    const yaml = suiteToYaml(suite);
    expect(yaml.indexOf('export:')).toBeLessThan(yaml.indexOf('params:'));
    expect(yaml.indexOf('params:')).toBeLessThan(yaml.indexOf('items:'));
    expect(yamlToSuite(yaml).params).toEqual(suite.params);
  });

  it('parses filter only and skip', () => {
    const raw = `
type: suite
title: Filtered
filter:
  only:
    - smoke
  skip:
    - flaky
items:
  - test.mmt
`;
    const suite = yamlToSuite(raw);
    expect(suite.filter).toEqual({only: ['smoke'], skip: ['flaky']});
  });

  it('parses filter list shorthand as only', () => {
    const raw = `
type: suite
filter:
  - smoke
  - api
items:
  - test.mmt
`;
    expect(yamlToSuite(raw).filter).toEqual({only: ['smoke', 'api']});
  });

  it('ignores empty environment config', () => {
    const raw = `
type: suite
title: Empty Env
environment: {}
items:
  - test.mmt
`;
    const suite = yamlToSuite(raw);
    expect(suite.environment).toBeUndefined();
  });

  it('ignores empty export array', () => {
    const raw = `
type: suite
title: Empty Export
items:
  - test.mmt
export: []
`;
    const suite = yamlToSuite(raw);
    expect(suite.export).toBeUndefined();
  });

  it('suiteToYaml emits items', () => {
    const yaml = suiteToYaml({type: 'suite', items: ['test.mmt']});
    expect(yaml).toContain('type: suite');
    expect(yaml).toContain('items:');
    expect(yaml).not.toContain('title:');
    expect(yaml).not.toContain('tests:');
  });

  it('parses tags, import, and servers', () => {
    const raw = `
type: suite
title: Full
description: Nested
tags:
  - smoke
  - ""
  - 1
import:
  lib: ./lib.mmt
servers:
  - mock.mmt
items:
  - test.mmt
`;
    const suite = yamlToSuite(raw);
    expect(suite.tags).toEqual(['smoke']);
    expect(suite.import).toEqual({lib: './lib.mmt'});
    expect(suite.servers).toEqual(['mock.mmt']);
    expect(suite.description).toBe('Nested');
  });

  it('rejects non-suite documents and empty items', () => {
    expect(() => yamlToSuite('type: test\nsteps: []\n')).toThrow(/Not a suite/);
    expect(() => yamlToSuite('type: suite\nitems: []\n')).toThrow(/non-empty array/);
  });

  it('round-trips optional suite fields through suiteToYaml', () => {
    const yaml = suiteToYaml({
      type: 'suite',
      title: 'T',
      description: 'D',
      tags: ['smoke'],
      filter: {only: ['api'], skip: ['flaky']},
      import: {lib: './lib.mmt'},
      servers: ['mock.mmt'],
      export: ['./out.xml'],
      environment: {preset: 'staging', file: './env.mmt', variables: {A: '1'}},
      items: ['a.mmt'],
    });
    expect(yaml).toContain('title: T');
    expect(yaml).toContain('description: D');
    expect(yaml).toContain('smoke');
    expect(yaml).toContain('only:');
    expect(yaml).toContain('skip:');
    expect(yaml).toContain('import:');
    expect(yaml).toContain('servers:');
    expect(yaml).toContain('export:');
    expect(yaml).toContain('preset: staging');
    const parsed = yamlToSuite(yaml);
    expect(parsed.filter).toEqual({only: ['api'], skip: ['flaky']});
    expect(parsed.environment?.preset).toBe('staging');
  });

  it('omits empty environment and skip-only filter noise', () => {
    const yaml = suiteToYaml({
      type: 'suite',
      filter: {skip: ['wip']},
      environment: {variables: {}},
      items: ['a.mmt'],
    });
    expect(yaml).toContain('skip:');
    expect(yaml).not.toContain('only:');
    expect(yaml).not.toContain('environment:');
  });

  it('skips blank item names when splitting groups', () => {
    expect(splitSuiteGroups(['a', '', 'then', 'b'])).toEqual([['a'], ['b']]);
  });
});
