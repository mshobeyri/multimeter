import {
  editorLayoutFromYamlPaneSize,
  isEditorLayoutMode,
  yamlPaneSplitSetting,
  yamlSplitForGlobalBoth,
} from './editorLayout';

describe('editorLayoutFromYamlPaneSize', () => {
  it('maps Only YAML and Only UI settings to single-pane layouts', () => {
    expect(editorLayoutFromYamlPaneSize('Only YAML')).toBe('yaml');
    expect(editorLayoutFromYamlPaneSize('yaml')).toBe('yaml');
    expect(editorLayoutFromYamlPaneSize('Only UI')).toBe('ui');
    expect(editorLayoutFromYamlPaneSize('ui')).toBe('ui');
  });

  it('treats split and width settings as the both layout', () => {
    expect(editorLayoutFromYamlPaneSize('50%-50%')).toBe('full');
    expect(editorLayoutFromYamlPaneSize('400px')).toBe('full');
    expect(editorLayoutFromYamlPaneSize(40)).toBe('full');
    expect(editorLayoutFromYamlPaneSize(undefined)).toBe('full');
  });
});

describe('yamlSplitForGlobalBoth', () => {
  it('keeps the current split, otherwise the last split, otherwise 50%-50%', () => {
    expect(yamlPaneSplitSetting('40%-60%')).toBe('40%-60%');
    expect(yamlPaneSplitSetting('400px')).toBe('400px');
    expect(yamlPaneSplitSetting(30)).toBe('30%-70%');
    expect(yamlPaneSplitSetting('Only YAML')).toBeUndefined();
    expect(yamlSplitForGlobalBoth('40%-60%', '20%-80%')).toBe('40%-60%');
    expect(yamlSplitForGlobalBoth('Only UI', '30%-70%')).toBe('30%-70%');
    expect(yamlSplitForGlobalBoth('Only YAML', undefined)).toBe('50%-50%');
  });
});

describe('isEditorLayoutMode', () => {
  it('accepts the three editor layout modes', () => {
    expect(isEditorLayoutMode('full')).toBe(true);
    expect(isEditorLayoutMode('yaml')).toBe(true);
    expect(isEditorLayoutMode('ui')).toBe(true);
    expect(isEditorLayoutMode('split')).toBe(false);
  });
});
