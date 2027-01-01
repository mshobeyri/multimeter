import {isMap, isPair, isSeq} from 'yaml';

/**
 * Empty maps/seqs stay `{}` / `[]`. Once they have items, serialize as block
 * YAML so UI edits that start from an empty shell do not keep flow style.
 */
export function forceBlockStyleForNonEmptyCollections(node: unknown): void {
  if (!node) {
    return;
  }
  if (isMap(node) || isSeq(node)) {
    if (node.items.length > 0) {
      node.flow = false;
    }
    if (isMap(node)) {
      for (const item of node.items) {
        if (isPair(item)) {
          forceBlockStyleForNonEmptyCollections(item.value);
        }
      }
      return;
    }
    for (const item of node.items) {
      forceBlockStyleForNonEmptyCollections(item);
    }
  }
}
