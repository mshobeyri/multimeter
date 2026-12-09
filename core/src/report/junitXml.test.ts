import { generateJunitXml, escapeXml } from './junitXml';
import type { CollectedResults, TestRunResult, TestStepResult } from './reportCollector';

function makeStep(overrides: Partial<TestStepResult> = {}): TestStepResult {
  return {
    stepIndex: 0,
    stepType: 'check',
    status: 'passed',
    expects: [],
    timestamp: 1709720000000,
    ...overrides,
  };
}

function makeRun(overrides: Partial<TestRunResult> = {}): TestRunResult {
  return {
    runId: 'run-1',
    result: 'passed',
    steps: [],
    ...overrides,
  };
}

describe('escapeXml', () => {
  it('escapes all XML special characters', () => {
    expect(escapeXml('a & b < c > d " e \' f')).toBe(
      'a &amp; b &lt; c &gt; d &quot; e &apos; f'
    );
  });

  it('handles empty string', () => {
    expect(escapeXml('')).toBe('');
  });
});

describe('generateJunitXml', () => {
  it('generates valid XML for standalone test with all passes', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [
        makeRun({
          displayName: 'my-test.mmt',
          filePath: 'tests/my-test.mmt',
          durationMs: 1234,
          steps: [
            makeStep({ stepIndex: 0, title: 'status == 200', durationMs: 100 }),
            makeStep({ stepIndex: 1, title: 'body.name == John', durationMs: 50 }),
          ],
        }),
      ],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<testsuites');
    expect(xml).toContain('tests="2"');
    expect(xml).toContain('failures="0"');
    expect(xml).toContain('<testsuite name="my-test.mmt"');
    expect(xml).toContain('file="tests/my-test.mmt"');
    expect(xml).toContain('<testcase name="status == 200"');
    expect(xml).toContain('<testcase name="body.name == John"');
    expect(xml).not.toContain('<failure');
    expect(xml).toContain('</testsuites>');
  });

  it('rewrites absolute file paths to +/ when projectRoot is set', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [
        makeRun({
          displayName: 'fail.mmt',
          filePath: '/proj/demo/test/fail.mmt',
          steps: [makeStep({title: 'ok'})],
        }),
      ],
    };
    const xml = generateJunitXml(results, {projectRoot: '/proj/demo'});
    expect(xml).toContain('file="+/test/fail.mmt"');
    expect(xml).not.toContain('/proj/demo');
  });

  it('generates failure elements for failed steps', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [
        makeRun({
          displayName: 'test.mmt',
          steps: [
            makeStep({
              stepIndex: 0,
              title: 'name == John',
              status: 'failed',
              expects: [{ comparison: '==', actual: 'Jane', expected: 'John', status: 'failed' }],
              durationMs: 50,
            }),
          ],
        }),
      ],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('failures="1"');
    expect(xml).toContain('<failure');
    expect(xml).toContain('expected: John');
    expect(xml).toContain('actual: Jane');
    expect(xml).toContain('operator: ==');
    expect(xml).toContain('type="check"');
  });

  it('generates nested testsuites for suite run', () => {
    const results: CollectedResults = {
      type: 'suite',
      suiteRun: {
        runId: 'suite-1',
        suitePath: 'my-suite.mmt',
        startedAt: 1709720000000,
        finishedAt: 1709720003456,
        durationMs: 3456,
        success: true,
        totalRunnable: 2,
        testRuns: [],
      },
      testRuns: [
        makeRun({
          displayName: 'test-a.mmt',
          filePath: 'tests/test-a.mmt',
          durationMs: 1000,
          steps: [makeStep({ title: 'check-a' })],
        }),
        makeRun({
          displayName: 'test-b.mmt',
          filePath: 'tests/test-b.mmt',
          durationMs: 2000,
          steps: [makeStep({ title: 'check-b' })],
        }),
      ],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('name="my-suite.mmt"');
    expect(xml).toContain('tests="2"');
    expect(xml).toContain('<testsuite name="test-a.mmt"');
    expect(xml).toContain('<testsuite name="test-b.mmt"');
    expect(xml).toContain('time="3.456"');
  });

  it('nests suite tree and omits group nodes', () => {
    const results: CollectedResults = {
      type: 'suite',
      suiteRun: {
        runId: 'suite-1',
        suitePath: 'my-suite.mmt',
        startedAt: 1709720000000,
        durationMs: 1000,
        success: true,
        totalRunnable: 1,
        testRuns: [],
      },
      testRuns: [
        makeRun({ id: 'suite-node:0', displayName: 'Group 1', docType: 'group', result: 'passed' }),
        makeRun({ id: 'suite-node:0.0', displayName: 'child-suite.mmt', docType: 'suite', result: 'passed' }),
        makeRun({
          id: 'suite-node:0.0.0',
          displayName: 'nested-test.mmt',
          docType: 'test',
          steps: [makeStep({ title: 'ok' })],
        }),
      ],
    };

    const xml = generateJunitXml(results);
    expect(xml).not.toContain('Group 1');
    expect(xml).toContain('<testsuite name="child-suite.mmt"');
    expect(xml).toContain('<testsuite name="nested-test.mmt"');
    expect(xml).toContain('<testcase name="ok"');
    expect(xml.indexOf('child-suite.mmt')).toBeLessThan(xml.indexOf('nested-test.mmt'));
  });

  it('handles empty test (no steps)', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [makeRun({ displayName: 'empty.mmt' })],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('tests="0"');
    expect(xml).toContain('<testsuite name="empty.mmt" tests="0"');
    expect(xml).not.toContain('<testcase');
  });

  it('escapes special characters in names', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [
        makeRun({
          displayName: 'test <"special"> & \'chars\'',
          steps: [
            makeStep({
              title: 'value == "a & b"',
            }),
          ],
        }),
      ],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('test &lt;&quot;special&quot;&gt; &amp; &apos;chars&apos;');
    expect(xml).toContain('value == &quot;a &amp; b&quot;');
  });

  it('includes cancelled property when run was cancelled', () => {
    const results: CollectedResults = {
      type: 'suite',
      suiteRun: {
        runId: 'suite-1',
        startedAt: 1709720000000,
        success: false,
        cancelled: true,
        totalRunnable: 5,
        testRuns: [],
      },
      testRuns: [],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('<property name="cancelled" value="true"/>');
  });

  it('uses suiteName option when provided', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [makeRun()],
    };

    const xml = generateJunitXml(results, { suiteName: 'My Custom Suite' });
    expect(xml).toContain('name="My Custom Suite"');
  });

  it('uses step index as fallback name when title is missing', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [
        makeRun({
          steps: [makeStep({ stepIndex: 3 })],
        }),
      ],
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('name="Check"');
  });

  it('emits load snapshots instead of series properties', () => {
    const results: CollectedResults = {
      type: 'loadtest',
      testRuns: [],
      load: {
        summary: {requests: 4, successes: 4, failures: 0},
        config: {threads: 2, repeat: 2, rampup: '0s'},
        snapshots: [
          {at: 0, active_threads: 1, requests: 1, throughput: 1, response_time: 10, errors: 0, error_rate: 0},
          {at: 1, active_threads: 2, requests: 4, throughput: 3, response_time: 12, errors: 0, error_rate: 0},
        ],
      },
    };

    const xml = generateJunitXml(results);
    expect(xml).toContain('name="load.snapshots.0.at" value="0"');
    expect(xml).toContain('name="load.snapshots.1.active_threads" value="2"');
    expect(xml).not.toContain('load.series');
    expect(xml).not.toContain('load.tool');
    expect(xml).not.toContain('timestamp');
  });

  it('emits skipped testcase for skipped suite items', () => {
    const results: CollectedResults = {
      type: 'suite',
      testRuns: [
        makeRun({runId: 'skip-1', result: 'skipped', displayName: 'slow', filePath: '/root/slow.mmt'}),
      ],
    };
    const xml = generateJunitXml(results);
    expect(xml).toContain('skipped="1"');
    expect(xml).toContain('<skipped/>');
  });

  it('falls back when duration, timestamp, or failure details are missing', () => {
    const circular: any = {};
    circular.self = circular;
    const results: CollectedResults = {
      type: 'test',
      testRuns: [
        makeRun({
          durationMs: -5,
          steps: [
            makeStep({
              title: undefined,
              stepIndex: 0,
              status: 'failed',
              timestamp: undefined,
              durationMs: undefined,
              expects: [{comparison: '==', status: 'failed'}],
            }),
            makeStep({
              title: 'obj',
              status: 'failed',
              expects: [
                {comparison: '==', expected: {a: 1}, actual: circular, status: 'failed'},
                {comparison: '==', expected: null, actual: undefined, status: 'failed'},
              ],
            }),
          ],
        }),
      ],
    };
    const xml = generateJunitXml(results);
    expect(xml).toContain('time="0.000"');
    expect(xml).toContain('name="Check"');
    expect(xml).toContain('operator: ==');
    expect(xml).toContain('expected: {&quot;a&quot;:1}');
  });

  it('emits load series snapshots when snapshots are absent', () => {
    const results: CollectedResults = {
      type: 'loadtest',
      suiteRun: {runId: 's', startedAt: 1_000, success: true, totalRunnable: 0, testRuns: []},
      testRuns: [],
      load: {
        summary: {requests: 2},
        config: {threads: 1, started_at: '1970-01-01T00:00:01.000Z'},
        series: [
          {timestamp: '1970-01-01T00:00:03.000Z', requests: 2, throughput: 1.23456},
        ],
      },
    };
    const xml = generateJunitXml(results);
    expect(xml).toContain('name="load.snapshots.0.at" value="2"');
    expect(xml).toContain('name="load.threads" value="1"');
  });

  it('ignores load data without snapshots or series', () => {
    const results: CollectedResults = {
      type: 'loadtest',
      testRuns: [],
      load: {summary: {requests: 1}},
    };
    const xml = generateJunitXml(results);
    expect(xml).not.toContain('load.snapshots');
  });

  it('emits params as properties and overrides git defaults', () => {
    const results: CollectedResults = {
      type: 'test',
      testRuns: [{
        runId: '1',
        result: 'passed',
        steps: [],
      }],
    };
    const xml = generateJunitXml(results, {
      gitBranch: 'main',
      gitCommit: 'abcdef12',
      exportParams: {commit: 'override', version: '1.2.3'},
    });
    expect(xml).toContain('<property name="branch" value="main"/>');
    expect(xml).toContain('<property name="commit" value="override"/>');
    expect(xml).toContain('<property name="version" value="1.2.3"/>');
    expect(xml).not.toContain('value="abcdef12"');
  });
});
