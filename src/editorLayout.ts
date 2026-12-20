export type EditorLayoutMode = 'full'|'yaml'|'ui';

export const EDITOR_LAYOUT_CONTEXT = 'multimeter.editorLayout';

export const DEFAULT_YAML_SPLIT = '50%-50%';

export function yamlPaneSplitSetting(raw: unknown): string|undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw < 100) {
    return `${raw}%-${100 - raw}%`;
  }
  const text = String(raw ?? '').trim();
  if (/^\d+(?:\.\d+)?%-\d+(?:\.\d+)?%$/.test(text) ||
      /^\d+(?:\.\d+)?px$/.test(text)) {
    return text;
  }
  return undefined;
}

export function yamlSplitForGlobalBoth(
    current: unknown, remembered: unknown): string {
  return yamlPaneSplitSetting(current) ?? yamlPaneSplitSetting(remembered) ??
      DEFAULT_YAML_SPLIT;
}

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
