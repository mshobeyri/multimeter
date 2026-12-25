import {describe, expect, it} from '@jest/globals';

function suiteSuggestionLabels(): string[] {
  jest.resetModules();
  jest.doMock('../workspaceStorage', () => ({
    loadEnvVariables: () => () => undefined,
  }));
  (global as any).window = {
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    vscode: {postMessage: jest.fn()},
  };
  const monaco = {
    languages: {
      CompletionItemKind: {
        Property: 9,
        Keyword: 17,
        Text: 0,
        Enum: 12,
        EnumMember: 19,
        Snippet: 27,
        Value: 11,
      },
      CompletionItemInsertTextRule: {InsertAsSnippet: 4},
    },
  };
  const {KeySuggestionsByParent} = require('./AutoComplete');
  const byParent = KeySuggestionsByParent(monaco);
  return (byParent.suite || []).map((item: {label?: string}) => String(item.label || ''));
}

function getParentContext(lines: string[], currentIndent: number, firstLine: string): string {
  if (currentIndent === 0) {
    if (firstLine === 'type: api') {
      return 'api';
    }
    if (firstLine === 'type: env') {
      return 'env';
    }
    if (firstLine === 'type: doc') {
      return 'doc';
    }
    if (firstLine === 'type: test') {
      return 'test';
    }
    if (firstLine === 'type: suite') {
      return 'suite';
    }
  }

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.trim()) {
      continue;
    }

    const indent = line.search(/\S|$/);
    if (indent < currentIndent) {
      const match = line.trim().match(/^\s*(\w+):/);
      if (match) {
        return match[1];
      }

      if (line.trim().startsWith('- ')) {
        for (let j = i - 1; j >= 0; j--) {
          const upperLine = lines[j];
          if (!upperLine.trim()) {
            continue;
          }
          const upperMatch = upperLine.trim().match(/^\s*(\w+):/);
          if (upperMatch) {
            return upperMatch[1];
          }
        }
      }
      break;
    }
  }
  return 'root';
}

describe('suite autocomplete context', () => {
  it('detects items: as parent for list items', () => {
    const content = ['type: suite', 'items:', '  - api1.mmt'];
    const firstLine = content[0].trim();
    const linesBefore = content.slice(0, 2); // before the list item
    const currentIndent = 2; // two spaces before '-'
    expect(getParentContext(linesBefore, currentIndent, firstLine)).toBe('items');
  });

  it('includes root-only environment and export keys', () => {
    const labels = suiteSuggestionLabels();
    expect(labels).toEqual(expect.arrayContaining([
      'environment',
      'servers',
      'export',
      'items',
      'mode',
    ]));
  });

  it('inserts a space before suite mode values', () => {
    jest.resetModules();
    jest.doMock('../workspaceStorage', () => ({
      loadEnvVariables: () => () => undefined,
    }));
    (global as any).window = {
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      vscode: {postMessage: jest.fn()},
    };
    const monaco = {
      languages: {
        CompletionItemKind: {
          Property: 9,
          Keyword: 17,
          Text: 0,
          Enum: 12,
          EnumMember: 19,
          Snippet: 27,
          Value: 11,
        },
        CompletionItemInsertTextRule: {InsertAsSnippet: 4},
      },
    };
    const {KeySuggestionsByParent} = require('./AutoComplete');
    const byParent = KeySuggestionsByParent(monaco);
    const values = [...(byParent['suite-mode'] || [])]
      .sort((a: {sortText: string}, b: {sortText: string}) => a.sortText.localeCompare(b.sortText))
      .map((item: {insertText?: string}) => String(item.insertText || ''));
    expect(values).toEqual([' sequential', ' parallel']);
    const modeKey = (byParent.suite || []).find((item: {label?: string}) => item.label === 'mode');
    expect(modeKey.insertText).toBe('mode: sequential');
  });
});
