import { formatReportStepForAi, reportStepHasDetails, type StepReportItem } from './TestStepReportPanel';

const baseReport = (): StepReportItem => ({
  stepIndex: 1,
  stepType: 'check',
  status: 'passed',
  title: 'Check status',
  expects: [],
  timestamp: 1,
});

describe('reportStepHasDetails', () => {
  it('returns true when expects or raw details are present', () => {
    expect(reportStepHasDetails({
      ...baseReport(),
      expects: [{ comparison: 'a == b', status: 'passed', level: 'soft' } as any],
    })).toBe(true);
    expect(reportStepHasDetails({
      ...baseReport(),
      details: '{"_":{"status":200}}',
    })).toBe(true);
  });

  it('returns false for header-only rows without parsing details', () => {
    expect(reportStepHasDetails(baseReport())).toBe(false);
    expect(reportStepHasDetails({ ...baseReport(), details: '   ' })).toBe(false);
  });
});

describe('formatReportStepForAi', () => {
  it('dumps title, status, expects, and structured call details', () => {
    const text = formatReportStepForAi({
      ...baseReport(),
      status: 'failed',
      durationMs: 42,
      expects: [{
        comparison: 'status == 200',
        status: 'failed',
        level: 'require',
        actual: 500,
        expected: 200,
      } as any],
      details: JSON.stringify({
        _: {
          status: 500,
          stepKind: 'call',
          details: JSON.stringify({
            request: {
              method: 'GET',
              url: 'https://example.test/users',
              headers: {accept: 'application/json'},
              query: {id: '1'},
            },
            response: {
              statusText: 'Error',
              duration: 18,
              headers: {'content-type': 'application/json'},
              body: {ok: false},
            },
          }),
        },
        userId: 'abc',
      }),
    });

    expect(text).toContain('Check status');
    expect(text).toContain('Status: failed');
    expect(text).toContain('Duration: 42ms');
    expect(text).toContain('Require:');
    expect(text).toContain('[failed] status == 200');
    expect(text).toContain('got: 500');
    expect(text).toContain('Status code: 500 Error (18ms)');
    expect(text).toContain('id: 1');
    expect(text).toContain('userId: abc');
    expect(text).toContain('GET https://example.test/users');
    expect(text).toContain('accept: application/json');
    expect(text).toContain('"ok": false');
  });

  it('includes raw details when the step is not a structured call result', () => {
    const text = formatReportStepForAi({
      ...baseReport(),
      details: 'plain failure text',
    });
    expect(text).toContain('Details:');
    expect(text).toContain('plain failure text');
  });
});
