import { splitSuiteGroups as splitCoreSuiteGroups } from 'mmt-core/parse/suiteParsePack';

export type SuiteImportDocType = 'suite' | 'test' | 'api' | 'env' | 'doc' | 'unknown' | 'missing';

export type SuiteImportTreeNode = {
  id: string;
  path: string;
  docType: SuiteImportDocType;
  cycle?: boolean;
  error?: string;
  children?: SuiteImportTreeNode[];
  kind?: 'suite-file' | 'group' | 'suite-info';
  // Only on suite nodes.
  items?: string[];
  mode?: string;
  groups?: string[][];
};

export type SuiteImportTreeResult = {
  results: Record<string, { path: string; docType: SuiteImportDocType; items?: string[]; mode?: string; cycle?: boolean; error?: string }>;
};

const stableIdFor = (kind: string, key: string) => `suite-import-node:${kind}:${key}`;

export const createNode = (path: string, docType: SuiteImportDocType): SuiteImportTreeNode => ({
  id: stableIdFor('path', path),
  path,
  docType,
});

export const createGroupNode = (parentPath: string, groupIndex: number): SuiteImportTreeNode => ({
  id: stableIdFor('group', `${parentPath}#${groupIndex}`),
  path: `Group ${groupIndex + 1}`,
  docType: 'unknown',
  children: [],
});

export const splitSuiteGroups = (items: string[], mode?: string): string[][] => {
  return splitCoreSuiteGroups(items, mode === 'sequential' ? 'sequential' : undefined);
};

export const buildSuiteInfoChildren = (suitePath: string, groups: string[][]): SuiteImportTreeNode[] => {
  const suiteInfoNode: SuiteImportTreeNode = {
    id: `suite-import-node:suite-info:${suitePath}`,
    path: 'Suite info',
    docType: 'unknown',
    kind: 'suite-info',
  };
  const groupNodes = groups.map((_, gi) => {
    const n = createGroupNode(suitePath, gi);
    n.kind = 'group';
    return n;
  });
  return [suiteInfoNode, ...groupNodes];
};
