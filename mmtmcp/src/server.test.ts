import {buildValidationSuggestions} from './tools/handlers';
import fs from 'fs';
import path from 'path';

import {SERVER_INSTRUCTIONS, createMmtMcpServer, resolveMcpServerVersion} from './server';

describe('Multimeter MCP server', () => {
  it('exposes Copilot-facing tools with clear descriptions', () => {
    const server = createMmtMcpServer();
    expect(server).toBeDefined();
    expect(SERVER_INSTRUCTIONS).toContain('FIRST tool-call batch');
    expect(SERVER_INSTRUCTIONS).toContain('read_documentation');
    expect(SERVER_INSTRUCTIONS).toContain('scaffold_test');
    expect(SERVER_INSTRUCTIONS).toContain('api_card');
    expect(SERVER_INSTRUCTIONS).toContain('patch only');
    expect(SERVER_INSTRUCTIONS).toContain('suggest_assertions');
    expect(SERVER_INSTRUCTIONS).toContain('validate');
  });

  it('reports the MCP package version', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
    expect(resolveMcpServerVersion()).toBe(pkg.version);
    expect(resolveMcpServerVersion()).not.toBe('0.3.0');
  });

  it('builds actionable validation suggestions', () => {
    const suggestions = buildValidationSuggestions([
      'call step is missing required "id" field',
      'Invalid test file: unknown key(s): "foo"',
    ]);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.some(item => /unique id/i.test(item))).toBe(true);
  });
});
