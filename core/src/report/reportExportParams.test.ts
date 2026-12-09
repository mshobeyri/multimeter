import {
  mergeReportOverviewParams,
  parseExportParams,
  reportParamLabel,
  resolveExportParams,
} from './reportExportParams';

describe('reportExportParams', () => {
  it('parses basic scalar params and drops nested values', () => {
    expect(parseExportParams({
      version: 'e:version',
      build: 12,
      ok: true,
      nested: {a: 1},
      blank: '',
    })).toEqual({
      version: 'e:version',
      build: 12,
      ok: true,
      blank: '',
    });
  });

  it('resolves e: tokens with env values', () => {
    expect(resolveExportParams({
      version: 'e:version',
      label: 'rel-<<e:channel>>',
      build: 3,
    }, {version: '1.2.3', channel: 'beta'})).toEqual({
      version: '1.2.3',
      label: 'rel-beta',
      build: 3,
    });
  });

  it('merges overrides after defaults and appends unknown keys', () => {
    const rows = mergeReportOverviewParams([
      {key: 'duration', value: '1s'},
      {key: 'branch', value: 'main'},
      {key: 'commit', value: 'abc12345'},
      {key: 'passed', value: 2},
    ], {
      commit: 'custom',
      version: 'e:version',
    });
    expect(rows.map((r) => [r.key, r.value])).toEqual([
      ['duration', '1s'],
      ['branch', 'main'],
      ['commit', 'custom'],
      ['passed', 2],
      ['version', 'e:version'],
    ]);
    expect(rows.find((r) => r.key === 'version')?.label).toBe('Version');
  });

  it('labels known overview keys', () => {
    expect(reportParamLabel('started_at')).toBe('Started at');
    expect(reportParamLabel('checks')).toBe('Total checks');
    expect(reportParamLabel('my_build_id')).toBe('My Build Id');
  });
});
