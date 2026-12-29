import {outputExtractor} from 'mmt-core';

export const DEFAULT_OUTPUT_KEYS = Array.isArray(outputExtractor.DEFAULT_OUTPUT_KEYS) ?
  outputExtractor.DEFAULT_OUTPUT_KEYS : ['body', 'headers', 'cookies', 'status', 'duration'];
export const SCALAR_DEFAULT_OUTPUT_KEYS = new Set(['status', 'duration']);

export function isAllowedOutputKeyReference(outputKey: string, allowedKeys: Set<string>): boolean {
  if (allowedKeys.has(outputKey)) {
    return true;
  }
  if (outputKey.startsWith('_.')) {
    const hiddenKey = outputKey.slice(2);
    const dotIdx = hiddenKey.indexOf('.');
    const rootKey = dotIdx >= 0 ? hiddenKey.slice(0, dotIdx) : hiddenKey;
    const hasAccessor = dotIdx >= 0;
    return DEFAULT_OUTPUT_KEYS.includes(rootKey) && (!hasAccessor || !SCALAR_DEFAULT_OUTPUT_KEYS.has(rootKey));
  }
  const accessorMatch = outputKey.match(/^([^.[\s]+)(?:\.|\[)/);
  if (!accessorMatch) {
    return false;
  }
  const rootKey = accessorMatch[1];
  return allowedKeys.has(rootKey) && !SCALAR_DEFAULT_OUTPUT_KEYS.has(rootKey);
}

export function offsetToLineNumber(content: string, offset: number): number {
  if (offset <= 0) {
    return 1;
  }
  let line = 1;
  const limit = Math.min(offset, content.length);
  for (let i = 0; i < limit; i++) {
    const ch = content.charCodeAt(i);
    if (ch === 10) {
      // LF (also the LF half of CRLF)
      line += 1;
    } else if (ch === 13) {
      // Bare CR (legacy Mac). Skip when followed by LF — CRLF is one break.
      if (i + 1 >= content.length || content.charCodeAt(i + 1) !== 10) {
        line += 1;
      }
    }
  }
  return line;
}

export function offsetToColumn(content: string, offset: number): number {
  const pre = content.slice(0, Math.max(0, offset));
  const lastNl = pre.lastIndexOf('\n');
  return lastNl >= 0 ? pre.length - lastNl : pre.length + 1;
}

export function columnFromOffset(content: string, offset: number): number {
  const lastNl = content.lastIndexOf('\n', Math.max(0, offset - 1));
  return lastNl >= 0 ? offset - lastNl : offset + 1;
}
