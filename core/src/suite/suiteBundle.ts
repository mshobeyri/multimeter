import {
  SuiteEnvironment,
  SuiteHierarchyNode,
  SuiteHierarchyRootNode,
  SuiteYamlFilter,
} from '../data/SuiteData';
import {createSuiteNodeId} from './suiteNodeId';

export type SuiteBundleNodeKind = 'group'|'suite'|'test'|'api'|'server'|'missing'|'cycle';

function resolveNodeId(node: SuiteHierarchyNode, indexPath: number[]): string {
  const existing = (node as any)?.id;
  if (typeof existing === 'string' && existing) {
    return existing;
  }
  return createSuiteNodeId(indexPath);
}

export type SuiteBundleNode =
  | {kind: 'group'; id: string; label: string; children: SuiteBundleNode[]}
  | {kind: 'suite'; id: string; path: string; title?: string; children: SuiteBundleNode[]; servers?: string[]; tags?: string[]; filter?: SuiteYamlFilter}
  | {kind: 'test'; id: string; path: string; title?: string; tags?: string[]}
  | {kind: 'api'; id: string; path: string; title?: string; tags?: string[]}
  | {kind: 'server'; id: string; path: string; title?: string}
  | {kind: 'missing'; id: string; path: string}
  | {kind: 'cycle'; id: string; path: string};

export interface SuiteBundle {
  rootSuitePath: string;
  rootTitle?: string;
  bundle: SuiteBundleNode[];
  /** Server file paths to start before suite execution and keep running throughout. */
  servers?: string[];
  /** Environment configuration (root-only, from suite file). */
  environment?: SuiteEnvironment;
  /** Export file paths to generate after suite completion (root-only). */
  export?: string[];
  /** Extra / override report overview params (root-only). */
  params?: Record<string, string | number | boolean>;
  target?: string;
  /** YAML `filter:` from the root suite file. */
  filter?: SuiteYamlFilter;
}

export function createSuiteBundle(params: {
  rootSuitePath: string;
  hierarchy: SuiteHierarchyRootNode;
  servers?: string[];
  environment?: SuiteEnvironment;
  export?: string[];
  params?: Record<string, string | number | boolean>;
  target?: string;
}): SuiteBundle {
  const {rootSuitePath, hierarchy, servers, environment, target} = params;

  const build = (nodes: readonly SuiteHierarchyNode[], indexPath: number[]): SuiteBundleNode[] => {
    const out: SuiteBundleNode[] = [];

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const nextIndexPath = [...indexPath, i];

      if (node.kind === 'group') {
        const id = resolveNodeId(node, nextIndexPath);
        out.push({
          kind: 'group',
          id,
          label: node.label,
          children: build(node.children, nextIndexPath),
        });
        continue;
      }

      if (node.kind === 'suite') {
        const id = resolveNodeId(node, nextIndexPath);
        const suiteNode: SuiteBundleNode = {
          kind: 'suite',
          id,
          path: node.path,
          children: build(node.children, nextIndexPath),
        };
        if (typeof node.title === 'string' && node.title.trim()) {
          suiteNode.title = node.title.trim();
        }
        if (Array.isArray(node.tags) && node.tags.length > 0) {
          suiteNode.tags = node.tags;
        }
        if (node.filter) {
          suiteNode.filter = node.filter;
        }
        if (Array.isArray(node.servers) && node.servers.length > 0) {
          suiteNode.servers = node.servers;
        }
        out.push(suiteNode);
        continue;
      }

      if (node.kind === 'test') {
        const id = resolveNodeId(node, nextIndexPath);
        const testNode: SuiteBundleNode = {kind: 'test', id, path: node.path};
        if (typeof node.title === 'string' && node.title.trim()) {
          testNode.title = node.title.trim();
        }
        if (Array.isArray(node.tags) && node.tags.length > 0) {
          testNode.tags = node.tags;
        }
        out.push(testNode);
        continue;
      }

      if (node.kind === 'api') {
        const id = resolveNodeId(node, nextIndexPath);
        const apiNode: SuiteBundleNode = {kind: 'api', id, path: node.path};
        if (typeof node.title === 'string' && node.title.trim()) {
          apiNode.title = node.title.trim();
        }
        if (Array.isArray(node.tags) && node.tags.length > 0) {
          apiNode.tags = node.tags;
        }
        out.push(apiNode);
        continue;
      }

      if (node.kind === 'server') {
        const id = resolveNodeId(node, nextIndexPath);
        const serverNode: SuiteBundleNode = {kind: 'server', id, path: node.path};
        if (node.title) {
          (serverNode as any).title = node.title;
        }
        out.push(serverNode);
        continue;
      }

      if (node.kind === 'missing') {
        const id = resolveNodeId(node, nextIndexPath);
        out.push({kind: 'missing', id, path: node.path});
        continue;
      }

      if (node.kind === 'cycle') {
        const id = resolveNodeId(node, nextIndexPath);
        out.push({kind: 'cycle', id, path: node.path});
        continue;
      }
    }

    return out;
  };

  return {
    rootSuitePath,
    rootTitle: hierarchy.title,
    bundle: (() => {
      const built = build(hierarchy.children, []);
      const hasAnyGroup = built.some((n) => n.kind === 'group');
      if (hasAnyGroup || built.length === 0) {
        return built;
      }
      // Match suiteHierarchy semantics: if there is no explicit group,
      // treat all root entries as being in a single group.
      return [{kind: 'group', id: createSuiteNodeId([0]), label: 'Group 1', children: built}];
    })(),
    servers: Array.isArray(servers) && servers.length > 0 ? servers : undefined,
    environment: environment ?? undefined,
    export: Array.isArray(params.export) && params.export.length > 0 ? params.export : undefined,
    params: params.params && Object.keys(params.params).length > 0 ?
        params.params :
        undefined,
    target: typeof target === 'string' && target ? target : undefined,
    filter: hierarchy.filter,
  };
}
