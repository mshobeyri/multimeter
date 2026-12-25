import fs from 'fs';
import os from 'os';
import path from 'path';

import {formatMmtYaml} from 'mmt-core/parse/mmtFormat';
import {
  handleApiCard,
  handleDiscoverApi,
  handleFormat,
  handleListExamples,
  handleReadDocumentation,
  handleScaffoldTest,
  handleSuggestAssertions,
  handleValidate,
  handleRun,
  isRunFailure,
} from './handlers';

describe('MCP handlers', () => {
  const repoRoot = path.resolve(__dirname, '..', '..', '..');
  const workspaceRoot = repoRoot;

  it('list_examples exposes goldenSmoke few-shot pair', async () => {
    process.env.MMT_EXAMPLES_DIR = path.resolve(repoRoot, 'examples');
    const result = await handleListExamples({maxItems: 5});
    const payload = JSON.parse(result.content[0].text);
    expect(payload.patterns[0].name).toBe('golden-smoke-pair');
    expect(payload.goldenSmoke.api).toMatch(/type:\s*api/);
    expect(payload.goldenSmoke.test).toMatch(/type:\s*test/);
    expect(payload.usage).toMatch(/patch only/i);
    // Few-shot must already be canonical Format Document order (agents mirror it).
    expect(formatMmtYaml(payload.goldenSmoke.api, 'echo.mmt').formatted)
        .toBe(payload.goldenSmoke.api);
    expect(formatMmtYaml(payload.goldenSmoke.test, 'echo-smoke.mmt').formatted)
        .toBe(payload.goldenSmoke.test);
  });

  it('read_documentation returns the offline guide', async () => {
    process.env.MMT_GUIDES_DIR = path.resolve(repoRoot, 'docs', 'AI');
    const result = await handleReadDocumentation({topic: 'offline', pack: 'min'});
    const payload = JSON.parse(result.content[0].text);
    expect(payload.topic).toBe('offline');
    expect(payload.sections[0].fileName).toBe('offline-agent.md');
    expect(payload.sections[0].content).toContain('Offline');
  });

  it('read_documentation defaults to min pack', async () => {
    process.env.MMT_GUIDES_DIR = path.resolve(repoRoot, 'docs', 'AI');
    const result = await handleReadDocumentation({topic: 'test'});
    const payload = JSON.parse(result.content[0].text);
    expect(payload.topic).toBe('test');
    expect(payload.pack).toBe('min');
    expect(payload.sections[0].fileName).toBe('min/test.md');
    expect(payload.sections[0].content.length).toBeLessThan(4000);
  });

  it('read_documentation full pack returns generate-test.md', async () => {
    process.env.MMT_GUIDES_DIR = path.resolve(repoRoot, 'docs', 'AI');
    const result = await handleReadDocumentation({topic: 'test', pack: 'full'});
    const payload = JSON.parse(result.content[0].text);
    expect(payload.pack).toBe('full');
    expect(payload.sections[0].fileName).toBe('generate-test.md');
  });

  it('discover_api finds APIs in the repo examples', async () => {
    const result = await handleDiscoverApi({
      workspaceRoot: path.resolve(workspaceRoot, 'examples'),
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.apiCount).toBeGreaterThan(0);
  });

  it('api_card returns compact summary without full content', async () => {
    const apiPath = 'examples/basic/01_simple_api/get_json.mmt';
    const result = await handleApiCard({workspaceRoot, apiPath});
    const payload = JSON.parse(result.content[0].text);
    expect(payload.filePath).toContain('get_json.mmt');
    expect(payload.method || payload.url).toBeTruthy();
    expect(payload.content).toBeUndefined();
    expect(payload.suggestedTestPath).toBeTruthy();
  });

  it('discover_api selectedApi omits content by default', async () => {
    const apiPath = 'examples/basic/01_simple_api/get_json.mmt';
    const result = await handleDiscoverApi({workspaceRoot, apiPath});
    const payload = JSON.parse(result.content[0].text);
    expect(payload.selectedApi.content).toBeUndefined();
    expect(payload.selectedApi.filePath).toContain('get_json.mmt');
  });

  it('scaffold_test returns valid smoke YAML from an example API', async () => {
    const apiPath = 'examples/basic/01_simple_api/get_json.mmt';
    const result = await handleScaffoldTest({
      workspaceRoot,
      apiPath,
      strategy: 'smoke',
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.yaml).toMatch(/^type:\s*test/m);
    expect(payload.validation.valid).toBe(true);
    expect(payload.suggestedPath).toContain('smoke');
    expect(payload.apiCard.filePath).toContain('get_json.mmt');
    expect(payload.alias).toBeTruthy();
    expect(payload.importPath).toBeTruthy();
  });

  it('suggest_assertions returns expect/assert patches from API outputs', async () => {
    const result = await handleSuggestAssertions({
      workspaceRoot,
      apiPath: 'examples/basic/05_basic_documentation/api/get_user.mmt',
      status: 200,
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.expect.status).toBe(200);
    expect(payload.expect.name).toBe('!= null');
    expect(payload.assertYaml).toContain('- assert:');
    expect(payload.patchHint).toContain('expect:');
  });

  it('validate rejects invalid test content on disk', async () => {
    const file = 'examples/basic/02_simple_test/echo_test.mmt';
    const result = await handleValidate({
      file,
      workspaceRoot,
      expectedType: 'test',
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.valid).toBe(true);
  });

  it('validates, formats, and describes a built-in gallery sample', async () => {
    const validated = JSON.parse((await handleValidate({
      file: 'mmt-gallery:simple_get_test.mmt',
      workspaceRoot: '/tmp',
      expectedType: 'test',
    })).content[0].text);
    expect(validated.valid).toBe(true);
    expect(validated.file).toBe('mmt-gallery:simple_get_test.mmt');

    const formatted = JSON.parse((await handleFormat({
      file: 'mmt-gallery:simple_get_api.mmt',
      workspaceRoot: '/tmp',
    })).content[0].text);
    expect(formatted.file).toBe('mmt-gallery:simple_get_api.mmt');
    expect(formatted.formatted).toContain('type: api');

    const card = JSON.parse((await handleApiCard({
      workspaceRoot: '/tmp',
      apiPath: 'mmt-gallery:simple_get_api.mmt',
    })).content[0].text);
    expect(card.filePath).toBe('mmt-gallery:simple_get_api.mmt');
    expect(card.url).toBe('https://test.mmt.dev/json');

    const missing = await handleValidate({
      file: 'mmt-gallery:missing.mmt',
      workspaceRoot: '/tmp',
    });
    expect(missing.content[0].text).toContain('File not found');
  });

  it('runs a built-in gallery sample via MCP handler', async () => {
    const result = await handleRun({
      file: 'mmt-gallery:simple_get_test.mmt',
      workspaceRoot: '/tmp',
      quiet: true,
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.file).toBe('mmt-gallery:simple_get_test.mmt');
    expect(payload.success).toBe(true);
    expect(payload.errors).toEqual([]);
  });

  it('writes suite export files after an MCP run', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-mcp-export-'));
    try {
      fs.cpSync(
          path.join(workspaceRoot, 'examples/professional/01_report_generation'),
          root,
          {recursive: true});
      fs.rmSync(path.join(root, 'reports'), {recursive: true, force: true});
      const result = await handleRun({
        file: 'suite.mmt',
        workspaceRoot: root,
        quiet: true,
      });
      const payload = JSON.parse(result.content[0].text);
      expect(payload.exports).toEqual(expect.arrayContaining([
        'reports/results.xml',
        'reports/results.html',
        'reports/results.mmt',
      ]));
      expect(fs.existsSync(path.join(root, 'reports', 'results.xml'))).toBe(true);
      expect(fs.existsSync(path.join(root, 'reports', 'results.html'))).toBe(true);
      expect(fs.existsSync(path.join(root, 'reports', 'results.mmt'))).toBe(true);
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });

  it('puts a failed check in failures', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-mcp-fail-'));
    try {
      fs.writeFileSync(path.join(root, 'fail.mmt'), [
        'type: test',
        'steps:',
        '  - check: 1 == 2',
        '    report: all',
        '',
      ].join('\n'));
      const result = await handleRun({
        file: 'fail.mmt',
        workspaceRoot: root,
        quiet: true,
      });
      const payload = JSON.parse(result.content[0].text);
      expect(payload.success).toBe(false);
      expect(payload.failures.some((entry: string) => entry.includes('\u00D7'))).toBe(true);
      expect(payload.errors.some((entry: string) => entry.includes('\u00D7'))).toBe(false);
      expect(isRunFailure('Error running test: pm is not defined')).toBe(false);
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });

  it('skips suite items by tag and runs a named API example', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mmt-mcp-tag-'));
    try {
      fs.writeFileSync(path.join(root, 'pass.mmt'), [
        'type: test',
        'steps:',
        '  - check: 1 == 1',
        '    report: all',
        '',
      ].join('\n'));
      fs.writeFileSync(path.join(root, 'fail.mmt'), [
        'type: test',
        'tags:',
        '  - skipme',
        'steps:',
        '  - check: 1 == 2',
        '    report: all',
        '',
      ].join('\n'));
      fs.writeFileSync(path.join(root, 'suite.mmt'), [
        'type: suite',
        'items:',
        '  - pass.mmt',
        '  - fail.mmt',
        '',
      ].join('\n'));
      const skipped = JSON.parse((await handleRun({
        file: 'suite.mmt',
        workspaceRoot: root,
        skipTag: 'skipme',
        quiet: true,
      })).content[0].text);
      expect(skipped.success).toBe(true);

      const example = JSON.parse((await handleRun({
        file: 'examples/professional/04_convert_to_mmt/openapi/converted/api/get-sample-json.mmt',
        workspaceRoot,
        example: '200',
        quiet: true,
      })).content[0].text);
      expect(example.success).toBe(true);
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });

  it('runs a local .mmt test via MCP handler', async () => {
    const file = 'examples/intermediate/14_javascript_helpers/js_test.mmt';
    const result = await handleRun({
      file,
      workspaceRoot,
      quiet: true,
    });
    const payload = JSON.parse(result.content[0].text);
    expect(payload.success).toBe(true);
    expect(Array.isArray(payload.logs)).toBe(true);
    expect(payload.errors).toEqual([]);
  });
});
