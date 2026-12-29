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

/** Presets the Environment panel currently has selected. */
export function enabledPresetStatusNames(
    presetNames: string[], selections: Record<string, string>): string[] {
  return presetNames.filter(name => !!selections[name]);
}
