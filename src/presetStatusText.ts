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

export function visiblePresetStatusNames(
    presetNames: string[], visibleNames: string[]): string[] {
  const visible = new Set(visibleNames);
  return presetNames.filter(name => visible.has(name));
}
