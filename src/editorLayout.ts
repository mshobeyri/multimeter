export type EditorLayoutMode = 'full'|'yaml'|'ui';

export const EDITOR_LAYOUT_CONTEXT = 'multimeter.editorLayout';

export function isEditorLayoutMode(value: unknown): value is EditorLayoutMode {
  return value === 'full' || value === 'yaml' || value === 'ui';
}

export function editorLayoutFromYamlPaneSize(raw: unknown): EditorLayoutMode {
  const text = String(raw ?? '').trim().toLowerCase();
  if (text === 'only yaml' || text === 'yaml') {
    return 'yaml';
  }
  if (text === 'only ui' || text === 'ui') {
    return 'ui';
  }
  return 'full';
}
