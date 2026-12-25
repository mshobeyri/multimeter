import {offsetToLineNumber} from './validatorShared';
import type {ExampleLineInfo} from './validatorTypes';

type RootKeyInfo = {
  key: string;
  line: number;
};

type ImportLineInfo = {
  alias: string;
  path?: string;
  line: number;
};

/**
 * Line numbers for each entry in the top-level `examples:` array.
 * Prefers `id:` (then legacy `name:`) so run glyphs align with the identifier
 * even when `description` or a block `-` precedes it in YAML.
 */
export function extractExampleLineInfo(
    doc: any, content: string): ExampleLineInfo[] {
  if (!doc || !doc.contents) {
    return [];
  }
  const root: any = doc.contents;
  const rootItems: any[] = Array.isArray(root?.items) ? root.items : [];
  const examplesPair = rootItems.find(item => item?.key?.value === 'examples');
  if (!examplesPair || !examplesPair.value) {
    return [];
  }
  const seqItems: any[] =
      Array.isArray(examplesPair.value?.items) ? examplesPair.value.items : [];
  const positions: ExampleLineInfo[] = [];
  seqItems.forEach((exampleNode, idx) => {
    const pairs: any[] = Array.isArray(exampleNode?.items) ? exampleNode.items : [];
    const idPair = pairs.find((pair: any) => pair?.key?.value === 'id');
    const namePair = pairs.find((pair: any) => pair?.key?.value === 'name');
    const labelPair = idPair || namePair;
    let offset: number|undefined;
    if (labelPair?.key && Array.isArray(labelPair.key.range) &&
        typeof labelPair.key.range[0] === 'number') {
      offset = labelPair.key.range[0];
    } else if (Array.isArray(exampleNode?.range) &&
        typeof exampleNode.range[0] === 'number') {
      offset = exampleNode.range[0];
    } else if (
        exampleNode?.key && Array.isArray(exampleNode.key.range) &&
        typeof exampleNode.key.range[0] === 'number') {
      offset = exampleNode.key.range[0];
    }
    if (typeof offset === 'number') {
      positions.push({line: offsetToLineNumber(content, offset), index: idx});
    }
  });
  return positions;
}

export function extractRootKeyInfo(doc: any, content: string): RootKeyInfo[] {
  const items: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  return items
    .map((item) => {
      const key = item?.key?.value;
      if (typeof key !== "string" || !key.trim()) {
        return null;
      }
      const offset = Array.isArray(item?.key?.range)
        ? item.key.range[0]
        : Array.isArray(item?.range)
          ? item.range[0]
          : undefined;
      const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
      return { key, line } as RootKeyInfo;
    })
    .filter(Boolean) as RootKeyInfo[];
}

export function extractImportLineInfo(doc: any, content: string): ImportLineInfo[] {
  const items: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const importPair = items.find((entry) => {
    const key = entry?.key?.value;
    return key === "import";
  });
  if (!importPair || !importPair.value) {
    return [];
  }
  const mapItems: any[] = Array.isArray(importPair.value.items) ? importPair.value.items : [];
  return mapItems
    .map((pair) => {
      const alias = typeof pair?.key?.value === "string" ? pair.key.value : undefined;
      if (!alias) {
        return null;
      }
      const path = typeof pair?.value?.value === "string" ? pair.value.value : undefined;
      const offset =
        Array.isArray(pair?.value?.range) && typeof pair.value.range[0] === "number"
          ? pair.value.range[0]
          : Array.isArray(pair?.range)
            ? pair.range[0]
            : undefined;
      const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
      return { alias, path, line } as ImportLineInfo;
    })
    .filter(Boolean) as ImportLineInfo[];
}
