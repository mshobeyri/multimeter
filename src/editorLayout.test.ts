import {
  editorLayoutFromYamlPaneSize,
  isEditorLayoutMode,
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

describe('isEditorLayoutMode', () => {
  it('accepts the three editor layout modes', () => {
    expect(isEditorLayoutMode('full')).toBe(true);
    expect(isEditorLayoutMode('yaml')).toBe(true);
    expect(isEditorLayoutMode('ui')).toBe(true);
    expect(isEditorLayoutMode('split')).toBe(false);
  });
});
