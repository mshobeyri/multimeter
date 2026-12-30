export function formatPresetStatusText(
    selections: Record<string, string>,
    presetNames: string[]): string {
  if (presetNames.length === 0) {
    return '';
  }
  return presetNames
      .map(name => `${name}: ${selections[name] || '—'}`)
      .join(', ');
}

/** Presets the Environment panel marked visible for the status bar. */
export function visiblePresetStatusNames(
    presetNames: string[], visibleNames: string[]): string[] {
  const visible = new Set(visibleNames);
  return presetNames.filter(name => visible.has(name));
}

/** Show preset names beside the globe only when 1–3 presets are visible. */
export function statusBarShowsPresetText(presetNames: string[]): boolean {
  return presetNames.length > 0 && presetNames.length <= 3;
}
