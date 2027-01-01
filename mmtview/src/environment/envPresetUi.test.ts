import {
  boardsToPresets,
  envPresetResolvedPreview,
  envPresetValueOptions,
  presetsToBoards,
} from './envPresetUi';

describe('envPresetUi', () => {
  it('preserves typed preset scalars', () => {
    const boards = presetsToBoards({
      runner: {
        dev: {port: 8080, secure: true, token: null},
      },
    });
    expect(boardsToPresets(boards)).toEqual({
      runner: {
        dev: {port: 8080, secure: true, token: null},
      },
    });
  });

  it('coerces string display values and drops empty env maps', () => {
    expect(boardsToPresets([
      {
        name: 'runner',
        values: [
          {
            env: 'dev',
            bindings: [
              {variable: 'port', value: '8080'},
              {variable: 'name', value: 'local'},
            ],
          },
          {env: 'empty', bindings: []},
          {env: '', bindings: [{variable: 'x', value: 1}]},
        ],
      },
      {name: '', values: [{env: 'dev', bindings: [{variable: 'a', value: 1}]}]},
    ])).toEqual({
      runner: {
        dev: {port: 8080, name: 'local'},
      },
    });
  });

  it('ignores object and list preset values', () => {
    expect(boardsToPresets([
      {
        name: 'runner',
        values: [
          {
            env: 'dev',
            bindings: [
              {variable: 'port', value: '8080'},
              {variable: 'nested', value: {a: 1} as any},
              {variable: 'list', value: [1, 2] as any},
              {variable: 'json', value: '{"x":1}'},
            ],
          },
        ],
      },
    ])).toEqual({
      runner: {
        dev: {port: 8080},
      },
    });
  });

  it('offers tag picks for maps and scalar picks for lists', () => {
    expect(envPresetValueOptions('api_url', {
      local: 'https://local.mmt.dev',
      prod: 'https://test.mmt.dev',
    })).toEqual([
      {
        stored: 'local',
        label: 'local — https://local.mmt.dev',
        display: 'https://local.mmt.dev',
        resolved: 'https://local.mmt.dev',
      },
      {
        stored: 'prod',
        label: 'prod — https://test.mmt.dev',
        display: 'https://test.mmt.dev',
        resolved: 'https://test.mmt.dev',
      },
    ]);
    expect(envPresetValueOptions('timeout', [5000, 10000])).toEqual([
      {stored: 5000, label: '5000', display: '5000', resolved: 5000},
      {stored: 10000, label: '10000', display: '10000', resolved: 10000},
    ]);
    expect(envPresetValueOptions('timeout', 5000)).toEqual([
      {stored: 5000, label: '5000', display: '5000', resolved: 5000},
    ]);
    expect(envPresetResolvedPreview(
        {api_url: {local: 'https://local.mmt.dev'}},
        'api_url',
        'local',
    )).toBe('https://local.mmt.dev');
  });
});
