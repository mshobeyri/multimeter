import {buildSuiteHierarchyFromSuiteFile} from './suiteHierarchy';

describe('suiteHierarchy (core)', () => {
  test('expands imported suite into tests using fileLoader (relative paths)', async () => {
    const files: Record<string, string> = {
      '/root/root.mmt': ['type: suite', 'items:', '  - ./suite1.mmt'].join('\n'),
      '/root/suite1.mmt': ['type: suite', 'title: suite 1', 'items:', '  - test.mmt', '  - test1.mmt'].join('\n'),
      '/root/test.mmt': ['type: test'].join('\n'),
      '/root/test1.mmt': ['type: test'].join('\n'),
    };

    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/root.mmt',
      suiteRawText: files['/root/root.mmt'],
      fileLoader,
    });

      expect(tree).toEqual({
        kind: 'suite',
        id: 'suite-node:root',
        path: '/root/root.mmt',
        title: undefined,
        children: [
          {
            kind: 'group',
            id: 'suite-node:0',
            label: 'Group 1',
            children: [
              {
                kind: 'suite',
                id: 'suite-node:0.0',
                path: '/root/suite1.mmt',
                title: 'suite 1',
                children: [
                  {
                    kind: 'group',
                    id: 'suite-node:0.0.0',
                    label: 'Group 1',
                    children: [
                      {kind: 'test', id: 'suite-node:0.0.0.0', path: '/root/test.mmt', title: undefined},
                      {kind: 'test', id: 'suite-node:0.0.0.1', path: '/root/test1.mmt', title: undefined},
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
  });
  
  test('nested suites with groups keep tests under group nodes', async () => {
    const files: Record<string, string> = {
      '/repo/root.suite.mmt': ['type: suite', 'items:', '  - ./child.suite.mmt'].join('\n'),
      '/repo/child.suite.mmt': ['type: suite', 'items:', '  - ./first.test.mmt', '  - then', '  - ./second.test.mmt'].join('\n'),
      '/repo/first.test.mmt': 'type: test\n',
      '/repo/second.test.mmt': 'type: test\n',
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/repo/root.suite.mmt',
      suiteRawText: files['/repo/root.suite.mmt'],
      fileLoader,
    });

      expect(tree).toEqual({
        kind: 'suite',
        id: 'suite-node:root',
        path: '/repo/root.suite.mmt',
        children: [
          {
            kind: 'group',
            id: 'suite-node:0',
            label: 'Group 1',
            children: [
              {
                kind: 'suite',
                id: 'suite-node:0.0',
                path: '/repo/child.suite.mmt',
                children: [
                  {
                    kind: 'group',
                    id: 'suite-node:0.0.0',
                    label: 'Group 1',
                    children: [
                      {kind: 'test', id: 'suite-node:0.0.0.0', path: '/repo/first.test.mmt'},
                    ],
                  },
                  {
                    kind: 'group',
                    id: 'suite-node:0.0.1',
                    label: 'Group 2',
                    children: [
                      {kind: 'test', id: 'suite-node:0.0.1.0', path: '/repo/second.test.mmt'},
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
  });

  test('sequential mode puts each item in its own group and leaves nested suite mode alone', async () => {
    const files: Record<string, string> = {
      '/repo/root.mmt': ['type: suite', 'mode: sequential', 'items:', '  - ./child.mmt', '  - ./second.test.mmt'].join('\n'),
      '/repo/child.mmt': ['type: suite', 'items:', '  - ./first.test.mmt', '  - ./parallel.test.mmt'].join('\n'),
      '/repo/first.test.mmt': 'type: test\n',
      '/repo/parallel.test.mmt': 'type: test\n',
      '/repo/second.test.mmt': 'type: test\n',
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/repo/root.mmt',
      suiteRawText: files['/repo/root.mmt'],
      fileLoader,
    });

    expect(tree.children).toEqual([
      {
        kind: 'group',
        id: 'suite-node:0',
        label: 'Group 1',
        children: [
          {
            kind: 'suite',
            id: 'suite-node:0.0',
            path: '/repo/child.mmt',
            children: [
              {
                kind: 'group',
                id: 'suite-node:0.0.0',
                label: 'Group 1',
                children: [
                  {kind: 'test', id: 'suite-node:0.0.0.0', path: '/repo/first.test.mmt', title: undefined},
                  {kind: 'test', id: 'suite-node:0.0.0.1', path: '/repo/parallel.test.mmt', title: undefined},
                ],
              },
            ],
          },
        ],
      },
      {
        kind: 'group',
        id: 'suite-node:1',
        label: 'Group 2',
        children: [
          {kind: 'test', id: 'suite-node:1.0', path: '/repo/second.test.mmt', title: undefined},
        ],
      },
    ]);
  });

  test('suite hierarchy preserves groups and duplicate tests in nested suites', async () => {
    const files: Record<string, string> = {
      '/repo/suite.mmt': ['type: suite', 'items:', '  - suite1.mmt'].join('\n'),
      '/repo/suite1.mmt': ['type: suite', 'items:', '  - test.mmt', '  - test.mmt', '  - then', '  - test1.mmt'].join('\n'),
      '/repo/test.mmt': 'type: test\n',
      '/repo/test1.mmt': 'type: test\n',
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/repo/suite.mmt',
      suiteRawText: files['/repo/suite.mmt'],
      fileLoader,
    });

      expect(tree).toEqual({
        kind: 'suite',
        id: 'suite-node:root',
        path: '/repo/suite.mmt',
        children: [
          {
            kind: 'group',
            id: 'suite-node:0',
            label: 'Group 1',
            children: [
              {
                kind: 'suite',
                id: 'suite-node:0.0',
                path: '/repo/suite1.mmt',
                children: [
                  {
                    kind: 'group',
                    id: 'suite-node:0.0.0',
                    label: 'Group 1',
                    children: [
                      {kind: 'test', id: 'suite-node:0.0.0.0', path: '/repo/test.mmt'},
                      {kind: 'test', id: 'suite-node:0.0.0.1', path: '/repo/test.mmt'},
                    ],
                  },
                  {
                    kind: 'group',
                    id: 'suite-node:0.0.1',
                    label: 'Group 2',
                    children: [
                      {kind: 'test', id: 'suite-node:0.0.1.0', path: '/repo/test1.mmt'},
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
  });

  test('nested suite servers: stay on the suite, not mixed into items', async () => {
    const files: Record<string, string> = {
      '/root/root.mmt': ['type: suite', 'items:', '  - ./inner.mmt'].join('\n'),
      '/root/inner.mmt': [
        'type: suite',
        'servers:',
        '  - ./mock.mmt',
        'items:',
        '  - ./test.mmt',
      ].join('\n'),
      '/root/mock.mmt': ['type: server', 'title: User mock', 'port: 3000'].join('\n'),
      '/root/test.mmt': 'type: test\n',
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/root.mmt',
      suiteRawText: files['/root/root.mmt'],
      fileLoader,
    });

    const inner = (tree.children[0] as any).children[0];
    expect(inner.kind).toBe('suite');
    expect(inner.servers).toEqual(['./mock.mmt']);
    expect(inner.serverItems).toEqual([
      {
        kind: 'server',
        id: 'suite-node:0.0.-1.0',
        path: '/root/mock.mmt',
        title: 'User mock',
      },
    ]);
    const firstGroup = inner.children[0];
    expect(firstGroup.kind).toBe('group');
    expect(firstGroup.children[0]).toEqual({
      kind: 'test',
      id: 'suite-node:0.0.0.0',
      path: '/root/test.mmt',
      title: undefined,
    });
  });

  test('root suite servers: stay on the node and are not prepended to items', async () => {
    const files: Record<string, string> = {
      '/root/root.mmt': [
        'type: suite',
        'servers:',
        '  - ./mock.mmt',
        'items:',
        '  - ./test.mmt',
      ].join('\n'),
      '/root/mock.mmt': ['type: server', 'title: User mock', 'port: 3000'].join('\n'),
      '/root/test.mmt': 'type: test\n',
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/root.mmt',
      suiteRawText: files['/root/root.mmt'],
      fileLoader,
    });

    expect(tree.servers).toEqual(['./mock.mmt']);
    expect((tree.children[0] as any).children[0]).toEqual({
      kind: 'test',
      id: 'suite-node:0.0',
      path: '/root/test.mmt',
      title: undefined,
    });
  });

  test('resolves +/ suite and test items from project root', async () => {
    const files: Record<string, string> = {
      '/project/suites/collection.mmt': [
        'type: suite',
        'items:',
        '  - +/suites/auth.mmt',
      ].join('\n'),
      '/project/suites/auth.mmt': [
        'type: suite',
        'title: Auth',
        'items:',
        '  - +/tests/auth.mmt',
      ].join('\n'),
      '/project/tests/auth.mmt': [
        'type: test',
        'title: Auth test',
      ].join('\n'),
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/project/suites/collection.mmt',
      suiteRawText: files['/project/suites/collection.mmt'],
      fileLoader,
      projectRoot: '/project',
    });

    const nested = (tree.children[0] as any).children[0];
    expect(nested.kind).toBe('suite');
    expect(nested.path).toBe('/project/suites/auth.mmt');
    expect(nested.title).toBe('Auth');
    expect(nested.children[0].children[0]).toEqual({
      kind: 'test',
      id: 'suite-node:0.0.0.0',
      path: '/project/tests/auth.mmt',
      title: 'Auth test',
    });
  });

  test('includes type: api leaves', async () => {
    const files: Record<string, string> = {
      '/repo/suite.mmt': ['type: suite', 'items:', '  - ./get.mmt'].join('\n'),
      '/repo/get.mmt': [
        'type: api',
        'title: Get JSON',
        'tags:',
        '  - smoke',
        'url: https://test.mmt.dev/json',
        'examples:',
        '  - name: ok',
        '    expect:',
        '      status: 200',
      ].join('\n'),
    };
    const fileLoader = async (p: string) => files[p] ?? '';
    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/repo/suite.mmt',
      suiteRawText: files['/repo/suite.mmt'],
      fileLoader,
    });
    expect(tree.children[0]).toMatchObject({
      kind: 'group',
      children: [{
        kind: 'api',
        path: '/repo/get.mmt',
        title: 'Get JSON',
        tags: ['smoke'],
      }],
    });
  });

  test('maxDepth: 0 returns title only without walking items', async () => {
    const files: Record<string, string> = {
      '/root/suite1.mmt': [
        'type: suite',
        'title: suite 1',
        'tags:',
        '  - smoke',
        'items:',
        '  - test.mmt',
        '  - test1.mmt',
      ].join('\n'),
      '/root/test.mmt': ['type: test', 'title: T0'].join('\n'),
      '/root/test1.mmt': ['type: test', 'title: T1'].join('\n'),
    };
    const loaded: string[] = [];
    const fileLoader = async (p: string) => {
      loaded.push(p);
      return files[p] ?? '';
    };

    const shallow = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/suite1.mmt',
      suiteRawText: files['/root/suite1.mmt'],
      fileLoader,
      maxDepth: 0,
    });

    expect(shallow).toEqual({
      kind: 'suite',
      id: 'suite-node:root',
      path: '/root/suite1.mmt',
      title: 'suite 1',
      tags: ['smoke'],
      children: [],
    });
    expect(loaded).toEqual([]);
  });

  test('maxDepth: 1 stubs nested suites without walking their items', async () => {
    const files: Record<string, string> = {
      '/root/root.mmt': ['type: suite', 'items:', '  - ./suite1.mmt'].join('\n'),
      '/root/suite1.mmt': [
        'type: suite',
        'title: suite 1',
        'tags:',
        '  - smoke',
        'items:',
        '  - test.mmt',
        '  - test1.mmt',
      ].join('\n'),
      '/root/test.mmt': ['type: test', 'title: T0'].join('\n'),
      '/root/test1.mmt': ['type: test', 'title: T1'].join('\n'),
    };
    const loaded: string[] = [];
    const fileLoader = async (p: string) => {
      loaded.push(p);
      return files[p] ?? '';
    };

    const shallow = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/root.mmt',
      suiteRawText: files['/root/root.mmt'],
      fileLoader,
      maxDepth: 1,
    });

    expect(shallow).toEqual({
      kind: 'suite',
      id: 'suite-node:root',
      path: '/root/root.mmt',
      title: undefined,
      children: [
        {
          kind: 'group',
          id: 'suite-node:0',
          label: 'Group 1',
          children: [
            {
              kind: 'suite',
              id: 'suite-node:0.0',
              path: '/root/suite1.mmt',
              title: 'suite 1',
              tags: ['smoke'],
              children: [],
            },
          ],
        },
      ],
    });
    expect(loaded).toEqual(['/root/suite1.mmt']);
    expect(loaded).not.toContain('/root/test.mmt');

    const full = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/root.mmt',
      suiteRawText: files['/root/root.mmt'],
      fileLoader: async (p: string) => files[p] ?? '',
    });
    const nested = (full.children[0] as any).children[0];
    expect(nested.kind).toBe('suite');
    expect(nested.children[0].children).toEqual([
      {kind: 'test', id: 'suite-node:0.0.0.0', path: '/root/test.mmt', title: 'T0'},
      {kind: 'test', id: 'suite-node:0.0.0.1', path: '/root/test1.mmt', title: 'T1'},
    ]);
  });

  test('maxDepth: 1 on a nested suite root includes its direct leaves', async () => {
    const files: Record<string, string> = {
      '/root/suite1.mmt': [
        'type: suite',
        'title: suite 1',
        'items:',
        '  - test.mmt',
        '  - ./inner.mmt',
      ].join('\n'),
      '/root/test.mmt': ['type: test', 'title: T0'].join('\n'),
      '/root/inner.mmt': [
        'type: suite',
        'title: inner',
        'items:',
        '  - deep.mmt',
      ].join('\n'),
      '/root/deep.mmt': ['type: test', 'title: Deep'].join('\n'),
    };
    const fileLoader = async (p: string) => files[p] ?? '';

    const tree = await buildSuiteHierarchyFromSuiteFile({
      suiteFilePath: '/root/suite1.mmt',
      suiteRawText: files['/root/suite1.mmt'],
      fileLoader,
      maxDepth: 1,
    });

    expect(tree.children[0]).toMatchObject({
      kind: 'group',
      children: [
        {kind: 'test', path: '/root/test.mmt', title: 'T0'},
        {kind: 'suite', path: '/root/inner.mmt', title: 'inner', children: []},
      ],
    });
  });
});
