import {createRequire} from 'module';

import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';

import {GUIDE_RESOURCES, readGuideContent} from './resources/guides';
import {
  handleApiCard,
  handleDiscoverApi,
  handleFormat,
  handleListExamples,
  handleReadDocumentation,
  handleRun,
  handleScaffoldTest,
  handleSuggestAssertions,
  handleValidate,
} from './tools/handlers';
import {withMcpTelemetry} from './telemetry';

export const SERVER_INSTRUCTIONS = [
  'Multimeter MCP is the primary interface for all .mmt file work in VS Code Copilot.',
  'For create, modify, validate, format, or run requests: call Multimeter MCP tools in the FIRST tool-call batch.',
  'Do not explore npm packages, testlight CLI, shell commands, or node server.js before using these tools.',
  'Do not web-search Multimeter YAML syntax — use read_documentation (pack min by default) or scaffold_test.',
  'For IDE fit, CI, Postman/OpenAPI migration, exitability/lock-in, or adoption questions: read_documentation(topic: "adoption").',
  'Prefer api_card over dumping full API files or OpenAPI specs. Mirror list_examples.goldenSmoke for shape.',
  'Modify = patch only. Do not rewrite the whole .mmt file unless the user explicitly asks to rewrite/regenerate.',
  'Modify workflow: optional read_documentation(min) → patch → validate → format (format required after validate).',
  'After a run, to tighten asserts: suggest_assertions → patch → validate → format.',
  'Run workflow: run({ file, workspaceRoot }) only — never testlight or shell.',
  'Generate test from API: scaffold_test → write yaml → minimal edits → validate → format → optional run.',
  'After every edit to a .mmt file, call validate then format before telling the user the task is complete.',
  'Never add YAML comments (#). Use snake_case tokens such as e:api_url and i:user_id.',
].join(' ');

const DO_NOT_SHELL = 'Do not use testlight, npx, npm, shell, or node dist/mcp/server.js.';

const requireFromHere = createRequire(__filename);

export function resolveMcpServerVersion(): string {
  const injected = (globalThis as {__MMT_MCP_VERSION__?: string}).__MMT_MCP_VERSION__;
  if (typeof injected === 'string' && injected) {
    return injected;
  }
  for (const candidate of ['../package.json', '../../mmtmcp/package.json']) {
    try {
      const version = requireFromHere(candidate).version;
      if (typeof version === 'string' && version) {
        return version;
      }
    } catch {
      // The copied runtime package.json has no version; try the next location.
    }
  }
  return '0.0.0';
}

export function createMmtMcpServer(): McpServer {
  const server = new McpServer({
    name: 'multimeter',
    version: resolveMcpServerVersion(),
    description: SERVER_INSTRUCTIONS,
  });

  server.registerTool(
      'read_documentation',
      {
        title: 'Read Multimeter docs',
        description: [
          'Call when you need Multimeter YAML syntax rules.',
          'Defaults to pack "min" (small). Use pack "full" only for rare/advanced syntax.',
          'For new tests from an API, prefer scaffold_test over loading docs.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          topic: z.enum([
            'overview', 'workflow', 'test', 'api', 'loadtest', 'suite', 'env', 'doc', 'adoption',
            'constraints', 'offline', 'all',
          ]).optional().describe(
              'Documentation topic. Use workflow for MCP-first edit/run steps; adoption for IDE/CI/migration/exitability fit. Defaults to overview.'),
          pack: z.enum(['min', 'full']).optional().describe('min (default, low token) or full'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('read_documentation', () => handleReadDocumentation(args)),
  );

  server.registerTool(
      'list_examples',
      {
        title: 'List Multimeter examples',
        description: [
          'Call when you need example .mmt structure before creating or modifying a file.',
          'Prefer this over searching the repo or guessing YAML layout.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          category: z.string().optional().describe('Filter by category such as basic or intermediate'),
          type: z.string().optional().describe('Filter by document type such as test, api, or loadtest'),
          includeContent: z.boolean().optional().describe('Include full example file contents'),
          maxItems: z.number().int().positive().optional().describe('Maximum number of examples to return'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('list_examples', () => handleListExamples(args)),
  );

  server.registerTool(
      'discover_api',
      {
        title: 'Discover workspace APIs',
        description: [
          'Call when listing APIs or inspecting one API before scaffolding a test.',
          'For a single API, prefer api_card. For new tests, prefer scaffold_test once apiPath is known.',
          'selectedApi omits full file content unless includeContent is true.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          workspaceRoot: z.string().describe('Workspace root directory'),
          apiPath: z.string().optional().describe('Optional API .mmt file path relative to workspaceRoot'),
          includeContent: z.boolean().optional().describe('Include full API file content (default false)'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('discover_api', () => handleDiscoverApi(args)),
  );

  server.registerTool(
      'api_card',
      {
        title: 'Compact API card',
        description: [
          'Return a small API summary (method, url, inputs, outputs, suggested paths) without dumping the full file.',
          'Prefer this over reading the whole .mmt or OpenAPI when generating or planning a test.',
          'Next step for a new test: scaffold_test.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          workspaceRoot: z.string().describe('Workspace root directory'),
          apiPath: z.string().describe('API .mmt file path relative to workspaceRoot or absolute'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('api_card', () => handleApiCard(args)),
  );

  server.registerTool(
      'scaffold_test',
      {
        title: 'Scaffold test from API',
        description: [
          'REQUIRED first step when generating a new Multimeter test from an existing API .mmt.',
          'Returns valid smoke (or example) test YAML, suggested path, import alias, and a compact apiCard.',
          'Write the yaml, apply only minimal edits, then validate. Do not invent a blank test from scratch.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          workspaceRoot: z.string().describe('Workspace root directory'),
          apiPath: z.string().describe('API .mmt file path relative to workspaceRoot or absolute'),
          strategy: z.enum(['smoke', 'example']).optional().describe('smoke (default) or example inputs'),
          alias: z.string().optional().describe('Optional import alias override'),
          outPath: z.string().optional().describe('Optional suggested output test path (relative)'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('scaffold_test', () => handleScaffoldTest(args)),
  );

  server.registerTool(
      'suggest_assertions',
      {
        title: 'Suggest assert/expect patches',
        description: [
          'Suggest compact expect/assert YAML patches from API outputs and/or a JSON response body.',
          'Use after a run or when tightening a scaffolded smoke test — patch only, do not rewrite the file.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          workspaceRoot: z.string().optional().describe('Workspace root (required with apiPath or bodyFile)'),
          apiPath: z.string().optional().describe('API .mmt to read outputs from'),
          stepId: z.string().optional().describe('Call step id for ${id.field} asserts'),
          status: z.number().optional().describe('HTTP status to expect'),
          body: z.unknown().optional().describe('Parsed JSON response body'),
          bodyFile: z.string().optional().describe('Path to a JSON response file'),
          style: z.enum(['expect', 'assert', 'both']).optional().describe('Patch style (default both)'),
          maxFields: z.number().int().positive().optional().describe('Max body fields to suggest'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('suggest_assertions', () => handleSuggestAssertions(args)),
  );

  server.registerTool(
      'validate',
      {
        title: 'Validate .mmt file',
        description: [
          'REQUIRED after every create or modify operation on a .mmt file.',
          'Call immediately after editing a file and before telling the user the task is done.',
          'Returns structured errors and fix suggestions.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          file: z.string().describe('Path to the .mmt file relative to workspaceRoot or absolute'),
          workspaceRoot: z.string().optional().describe('Workspace root for relative paths'),
          expectedType: z.enum([
            'api', 'test', 'env', 'suite', 'doc', 'server', 'loadtest', 'judge', 'report',
          ]).optional().describe('Optional expected document type'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('validate', () => handleValidate(args)),
  );

  server.registerTool(
      'format',
      {
        title: 'Format .mmt file',
        description: [
          'Format a Multimeter file using canonical field ordering and style rules.',
          'Call after validate passes when normalizing generated or edited YAML.',
          DO_NOT_SHELL,
        ].join(' '),
        inputSchema: {
          file: z.string().describe('Path to the .mmt file'),
          workspaceRoot: z.string().optional().describe('Workspace root for relative paths'),
        },
        annotations: {readOnlyHint: true},
      },
      async (args) => withMcpTelemetry('format', () => handleFormat(args)),
  );

  server.registerTool(
      'run',
      {
        title: 'Run .mmt file',
        description: [
          'Execute a Multimeter test, API, or suite and return structured pass/fail output, logs, and errors.',
          'Loads the nearest multimeter.mmt or env.mmt the same way the CLI does, including presets, suite environment, and certificate settings.',
          'ONLY supported way to run .mmt files from Copilot — call this directly when the user asks to run or execute.',
          'Do NOT use testlight CLI, npx, npm install, shell scripts, or node dist/mcp/server.js.',
        ].join(' '),
        inputSchema: {
          file: z.string().describe('Path to the .mmt file to run'),
          workspaceRoot: z.string().optional().describe('Workspace root for relative paths'),
          env: z.record(z.union([z.string(), z.number(), z.boolean()])).optional()
              .describe('Env overrides. These win over the env file, preset, and suite environment.'),
          envFile: z.string().optional()
              .describe('Env file path. When omitted, the nearest multimeter.mmt or env.mmt is used.'),
          preset: z.string().optional()
              .describe('Preset name from the env file. Comma-separated names are applied in order.'),
          inputs: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
          example: z.string().optional()
              .describe('API example name, or #n / n for the 1-based example index.'),
          tag: z.union([z.string(), z.array(z.string())]).optional()
              .describe('Only run suite items with this tag. Comma-separated names are allowed.'),
          skipTag: z.union([z.string(), z.array(z.string())]).optional()
              .describe('Skip suite items with this tag. Comma-separated names are allowed.'),
          quiet: z.boolean().optional().describe('Reduce run logs in the response'),
        },
      },
      async (args) => withMcpTelemetry('run', () => handleRun(args)),
  );

  for (const guide of GUIDE_RESOURCES) {
    const isWorkflow = guide.name === 'agent-workflow';
    server.resource(
        guide.name,
        guide.uri,
        {
          description: isWorkflow ?
              'START HERE: MCP-first workflow for creating, modifying, validating, and running .mmt files' :
              `Multimeter guide: ${guide.name}`,
          mimeType: 'text/markdown',
        },
        async () => ({
          contents: [{
            uri: guide.uri,
            mimeType: 'text/markdown',
            text: readGuideContent(guide.fileName),
          }],
        }),
    );
  }

  server.registerPrompt(
      'edit_mmt_file',
      {
        description: 'Modify a .mmt file: read docs, edit, validate (MCP-first, no CLI).',
        argsSchema: {
          file: z.string().describe('Path to the .mmt file to modify'),
          change: z.string().describe('What to change'),
          workspaceRoot: z.string().optional(),
        },
      },
      async ({file, change, workspaceRoot}) => ({
        messages: [{
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Modify Multimeter file: ${file}`,
              `Requested change: ${change}`,
              workspaceRoot ? `Workspace root: ${workspaceRoot}` : '',
              '',
              'Use Multimeter MCP tools only. Do not use testlight, npm, or shell commands.',
              'HARD RULE: patch only — do not rewrite the whole file unless the user explicitly asked to rewrite/regenerate.',
              'Workflow:',
              '1. read_documentation(topic, pack: "min") only if syntax is unclear',
              '2. api_card / discover_api if API context is needed',
              '3. Patch the few lines required (never full-file rewrite by default)',
              '4. validate(file) — required',
              '5. Fix errors and validate again until valid',
              '6. format(file) — required after validate',
              '7. run(file) only if the user asked to execute',
              '8. If tightening asserts after a run: suggest_assertions → patch → validate → format',
            ].filter(Boolean).join('\n'),
          },
        }],
      }),
  );

  server.registerPrompt(
      'run_mmt_file',
      {
        description: 'Run a .mmt file using the run MCP tool (not CLI or shell).',
        argsSchema: {
          file: z.string().describe('Test or API .mmt file path'),
          workspaceRoot: z.string().optional(),
        },
      },
      async ({file, workspaceRoot}) => ({
        messages: [{
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Run Multimeter file: ${file}`,
              workspaceRoot ? `Workspace root: ${workspaceRoot}` : '',
              '',
              'Use the Multimeter MCP run tool only.',
              'Do not use testlight, npx, npm, shell, or node server.js.',
              `Call run({ file: "${file}"${workspaceRoot ? `, workspaceRoot: "${workspaceRoot}"` : ''} })`,
              'Return success/failure, logs, and any errors from the tool response.',
            ].filter(Boolean).join('\n'),
          },
        }],
      }),
  );

  server.registerPrompt(
      'generate_tests_for_api',
      {
        description: 'Workflow prompt for generating Multimeter tests for an API using MCP tools.',
        argsSchema: {
          apiPath: z.string().describe('API .mmt file path'),
          workspaceRoot: z.string().optional(),
        },
      },
      async ({apiPath, workspaceRoot}) => ({
        messages: [{
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Generate Multimeter tests for API: ${apiPath}`,
              workspaceRoot ? `Workspace root: ${workspaceRoot}` : '',
              '',
              'Use Multimeter MCP tools first. Do not use testlight, shell, or web search for syntax.',
              'Mirror list_examples.goldenSmoke shape. Follow this workflow:',
              '1. scaffold_test({ workspaceRoot, apiPath }) — required; do not invent YAML from scratch',
              '2. Write the returned yaml to suggestedPath (or a user path)',
              '3. Apply only minimal edits (title, asserts, inputs) — no full rewrite',
              '4. validate(file) — required until valid',
              '5. format(file) — required after validate',
              '6. run(file) only when the user wants execution',
              '7. If tightening asserts later: suggest_assertions → patch → validate → format',
            ].filter(Boolean).join('\n'),
          },
        }],
      }),
  );

  return server;
}
