import {
  enabledPresetStatusNames,
  formatPresetStatusText,
} from './presetStatusText';

describe('formatPresetStatusText', () => {
  it('joins current preset selections for the status bar', () => {
    expect(formatPresetStatusText(
               {env: 'dev', runner: 'staging'}, ['env', 'runner']))
        .toBe('env: dev, runner: staging');
  });

  it('shows a dash when a preset group has no matching option', () => {
    expect(formatPresetStatusText({env: 'dev'}, ['env', 'runner']))
        .toBe('env: dev, runner: —');
  });
});

describe('enabledPresetStatusNames', () => {
  it('keeps presets that currently have a selection', () => {
    expect(enabledPresetStatusNames(
               ['env', 'runner'], {env: 'dev'}))
        .toEqual(['env']);
  });

  it('shows nothing when the panel has no selected preset', () => {
    expect(enabledPresetStatusNames(['env', 'runner'], {})).toEqual([]);
  });
});
