import {
  formatPresetStatusText,
  visiblePresetStatusNames,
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

describe('visiblePresetStatusNames', () => {
  it('keeps only presets that are marked visible', () => {
    expect(visiblePresetStatusNames(['env', 'runner'], ['runner']))
        .toEqual(['runner']);
  });

  it('shows no presets until one is marked visible', () => {
    expect(visiblePresetStatusNames(['env', 'runner'], [])).toEqual([]);
  });
});
