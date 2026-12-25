import { loadEnvVariables } from '../workspaceStorage';
import { JSONValue } from 'mmt-core/data/CommonData';
import { Random, Current } from 'mmt-core';
import {
    builtinJudgeCheckIdsCsv,
    builtinJudgeDefaultsChecksYaml,
    builtinJudgeEvalSuggestions,
} from 'mmt-core/judge/judgeChecks';
import { buildOperatorSuggestions, operatorListText } from './operatorSuggestions';

export const KeySuggestionsByParent = (monaco: any) => {
    const variablesSuggestions: any[] = [];
    const builtinJudgeIds = builtinJudgeCheckIdsCsv();
    const builtinJudgeEvalRows = builtinJudgeEvalSuggestions();

    // Dynamic random token suggestions sourced from Random.RANDOM_TOKEN_MAP (single source of truth)
    const randomTokenSuggestions = Object.keys(Random.RANDOM_TOKEN_MAP)
        .sort()
        .map(name => ({
            label: 'r:' + name,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ' r:' + name,
            detail: `Random ${name} value`,
            documentation: `Generates a random ${name} at runtime. Token form r:${name}.`
        }));
    variablesSuggestions.push(...randomTokenSuggestions);
    const parameterizedRandomSuggestions = Object.entries(
        Random.RANDOM_TOKEN_PARAMETER_ARITY).map(([name, arity]) => {
            return {
                label: `r:${name}(${arity.signature})`,
                kind: monaco.languages.CompletionItemKind.Function,
                insertText: ` r:${name}(${arity.snippet})`,
                insertTextRules:
                    monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                detail: `Parameterized random ${name}`,
                documentation:
                    `Generates r:${name} using ${arity.description}.`,
            };
        });
    variablesSuggestions.push(...parameterizedRandomSuggestions);

    // Dynamic current token suggestions sourced from Current.CURRENT_TOKEN_MAP
    const currentTokenSuggestions = Object.keys(Current.CURRENT_TOKEN_MAP)
        .sort()
        .map(name => ({
            label: 'c:' + name,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ' c:' + name,
            detail: `Current ${name} value`,
            documentation: `Inserts current ${name} at runtime. Token form c:${name}.`
        }));
    variablesSuggestions.push(...currentTokenSuggestions);
    const offsetCurrentSuggestions = Current.CURRENT_TOKEN_OFFSET_NAMES.map(
        name => ({
            label: `c:${name}(offset)`,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ` c:${name}(\${1:+1h1m})`,
            insertTextRules:
                monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: `Current ${name} with signed offset`,
            documentation:
                `Shifts c:${name} by a signed duration such as +1h1m or -1d2m1s.`,
        }));
    variablesSuggestions.push(...offsetCurrentSuggestions);
    const aliasCurrentSuggestions = Object.entries(
        Current.CURRENT_FUTURE_PAST_ALIASES).map(([name, alias]) => ({
            label: `c:${name}(duration)`,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ` c:${name}(\${1:1h})`,
            insertTextRules:
                monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: `Current ${alias.base} shifted ${alias.direction}`,
            documentation:
                `Shifts c:${alias.base} ${alias.direction} by an unsigned duration such as 1h or 2d4h.`,
        }));
    variablesSuggestions.push(...aliasCurrentSuggestions);

    // Env suggestions are rebuilt on every storage load (panel refresh, add,
    // setenv). Replace the e: slice instead of appending or duplicates pile up.
    const envSuggestionsStart = variablesSuggestions.length;
    loadEnvVariables((variables: { name: string; label: string; value: JSONValue }[]) => {
        variablesSuggestions.length = envSuggestionsStart;
        const seen = new Set<string>();
        for (const envVar of variables || []) {
            const name = typeof envVar?.name === 'string' ? envVar.name : '';
            if (!name || seen.has(name)) {
                continue;
            }
            seen.add(name);
            variablesSuggestions.push({
                label: 'e:' + name,
                kind: monaco.languages.CompletionItemKind.Variable,
                insertText: ' e:' + name,
                documentation: envVar.label || `Environment variable: ${name}`,
                detail: `${name}: ${envVar.value || 'undefined'}`,
            });
        }
    });

    const rootSuggestions = [
        {
            label: "type",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "type: ",
            detail: 'Type of mmt file [api, env, doc, test, suite, loadtest, server, report]',
            documentation: 'Type of mmt file, must be one of: api, env, doc, test, suite, loadtest, server, judge, report\n\t- api: Define an API\n\t- env: Define environment variables\n\t- doc: Define a documentation page (title/description/sources/theme)\n\t- test: Define a functional test (steps/stages)\n\t- suite: Orchestrate multiple .mmt files; parallel by default, sequential with mode, or then between groups\n\t- loadtest: Run one test file with load configuration\n\t- server: Define a mock server\n\t- judge: AI judge resource (BYO model / Ollama)\n\t- report: Test/suite run results\nExample: type: loadtest',
        }];

    const dataImportSuggestion = {
        label: "import",
        kind: monaco.languages.CompletionItemKind.Property,
        insertText: "import:\n\talias: ./data.json",
        detail: 'Data file imports [object]',
        documentation: [
            'Import external data files with alias -> path entries.',
            'Supported data files: .json, .yaml, .yml, .csv.',
            `Use values with \${alias.path}, \${alias[0].field}, or \${alias}.`,
            'Example:',
            'import:',
            '  fixture: ./fixture.json',
            `body: \${fixture.payload}`,
        ].join('\n')
    };

    const typeSuggestions = [
        {
            label: "API",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " api",
            detail: 'Define an API',
            documentation: 'WS, HTTP, or other API definitions. This is the main type for defining APIs in MMT',
        },
        {
            label: "Environment variables",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " env",
            detail: 'Define environment variables',
            documentation: 'Environment variables used across multiple APIs. This allows you to define reusable variables that can be referenced in API definitions',
        },
        {
            label: "Doc",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " doc",
            detail: 'Define a documentation page',
            documentation: 'Documentation definition that aggregates APIs into a styled page. Supports title, description, sources/files/folders, and theme (logo/colors).',
        },
        {
            label: "Test",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " test",
            detail: 'Define a test suite',
            documentation: 'Test definition using steps or stages. Supports steps like call, data, check, assert, if/for/repeat, delay, js, print, set, var, const, let, setenv. The top-level import section supports importing other .mmt tests/APIs/CSV; it can also import .js/.cjs/.mjs helper modules and bind them to an alias.',
        },
        {
            label: "Suite",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " suite",
            detail: 'Define a suite runner',
            documentation: 'Suite definition that runs referenced .mmt files. Uses items: [path | then | path], runs items in a group in parallel and groups sequentially.',
        },
        {
            label: "Load Test",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " loadtest",
            detail: 'Define a load test runner',
            documentation: 'Loadtest definition that runs a single test file with load configuration such as threads, repeat, and rampup.',
        },
        {
            label: "Server",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " server",
            detail: 'Define a mock server',
            documentation: 'Local mock server with configurable endpoints, route matching, conditional responses, and dynamic tokens. Supports HTTP, HTTPS, mTLS, and WebSocket protocols.',
        },
        {
            label: "Judge",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " judge",
            detail: 'Define an AI judge',
            documentation: 'Judge resource for evaluating non-deterministic responses (Ollama / cloud engines). Used from tests via the judge step with check/assert blocks.',
        },
        {
            label: "Report",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " report",
            detail: 'Test/suite run results',
            documentation: 'Report file generated from test or suite runs. Contains summary (tests, passed, failed, errors, skipped), started_at, duration, and per-suite/test step results.',
        },
    ];
    const judgeSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Judge title [string]',
            documentation: 'Display name for this judge resource.'
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Judge description [string]',
            documentation: 'Optional description of what this judge evaluates.'
        },
        {
            label: "engine",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "engine: ",
            detail: 'Judge engine [ollama|openai|…]',
            documentation: 'Engine adapter id: ollama, openai, anthropic, google, azure-openai.'
        },
        {
            label: "model",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "model: ",
            detail: 'Model name',
            documentation: 'Model id for the engine (e.g. qwen2.5:3b, gpt-4o-mini).'
        },
        {
            label: "url",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "url: ",
            detail: 'Engine base URL [string]',
            documentation: 'Required base URL for the engine HTTP API.\nOllama: url: e:ollama_url\nOpenAI: url: https://api.openai.com/v1'
        },
        {
            label: "auth",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "auth:\n\ttype: bearer\n\ttoken: e:openai_api_key\n",
            detail: 'Auth (same shape as API)',
            documentation: 'Optional auth for cloud engines. Same shape as API auth.\nOpenAI example:\nauth:\n  type: bearer\n  token: e:openai_api_key'
        },
        {
            label: "options",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "options:\n\ttemperature: 0\n\ttimeout: 30s\n",
            detail: 'Model/execution options',
            documentation: 'Common options: temperature, timeout (e.g. 30s).'
        },
        {
            label: "defaults",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: `defaults:\n\tchecks:\n${builtinJudgeDefaultsChecksYaml(2)}\n`,
            detail: 'Default checks/criteria',
            documentation: `Optional defaults merged into judge steps (step wins on conflict).\nBuilt-in checks: ${builtinJudgeIds}.`
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'Tags [array]',
            documentation: 'Optional tags for organizing judge files.'
        },
    ];
    const engineValueSuggestions = [
        { label: 'ollama', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'ollama', detail: 'Local Ollama', documentation: 'Local Ollama HTTP API (default for development).' },
        { label: 'openai', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'openai', detail: 'OpenAI', documentation: 'OpenAI chat completions API.' },
        { label: 'anthropic', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'anthropic', detail: 'Anthropic', documentation: 'Anthropic Messages API.' },
        { label: 'google', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'google', detail: 'Google AI', documentation: 'Google Gemini generateContent API.' },
        { label: 'azure-openai', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'azure-openai', detail: 'Azure OpenAI', documentation: 'Azure OpenAI deployment chat completions.' },
    ];
    const testSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Test title [string]',
            documentation: 'A descriptive title for the test suite.'
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Test description [string]',
            documentation: 'Optional description shown under the title.'
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'Test tags [array of strings]',
            documentation: 'Tags for categorizing tests.'
        },
        {
            label: "import",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "import:\n\t",
            detail: 'Import external parameters [object of key: value]',
            documentation: [
                'Import map used in this test (alias -> path).',
                'Supports importing other .mmt files, data files (.json/.yaml/.yml/.csv), and JS helper modules by extension (.js/.cjs/.mjs).',
                'Examples:',
                'import:',
                '  common: ./common.test.mmt',
                '  fixture: ./fixture.json',
                '  helpers: ./helpers/myHelpers.js',
                '',
                `Use data values with \${fixture.path}. In steps JS you can call: helpers.someFn()`,
            ].join('\n')
        },
        {
            label: "inputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "inputs:\n\t",
            detail: 'Input variables [object]',
            documentation: 'Input variables available to steps.'
        },
        {
            label: "outputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "outputs:\n\t",
            detail: 'Output variables [object]',
            documentation: 'Values produced by the test to be reused.'
        },
        {
            label: "cache",
            kind: monaco.languages.CompletionItemKind.Property,
            // Monaco snippet placeholders intentionally use ${n:default} in a normal string.
            // eslint-disable-next-line no-template-curly-in-string
            insertText: "cache: ${1:5m}",
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: 'Call cache TTL [number | string]',
            documentation: [
                'When this test is imported and called again in the same top-level run',
                '(test, suite, or nested suite hierarchy) with the same title + inputs,',
                'reuse previous outputs and skip the callee body (no nested HTTP).',
                'Caller expect/check/assert still run. Reports show a database icon on cache hits.',
                'Valid until TTL expires or the outermost run finishes.',
                '',
                'Examples:',
                'cache: 5m',
                'cache: 1h5m',
                'cache: 1735689600',
                'cache: 2026-12-31T23:59:59Z',
            ].join('\n')
        },
        {
            label: "steps",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "steps:\n\t",
            detail: 'Linear steps [array]',
            documentation: 'Define a sequence of steps (call, data, check, assert, if, for, repeat, delay, js, print, set, var, const, let, setenv).'
        },
        {
            label: "stages",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "stages:\n\t",
            detail: 'Stage-based steps [array]',
            documentation: 'Define named stages with their own steps and optional dependencies.'
        },
    ];

    const suiteSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Suite title [string]',
            documentation: 'A descriptive title for the suite.',
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Suite description [string]',
            documentation: 'Optional description shown under the title.',
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'Suite tags [array of strings]',
            documentation: 'Tags for categorizing suites.',
        },
        {
            label: "mode",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "mode: sequential",
            detail: 'Suite run mode [sequential, parallel]',
            documentation: 'parallel (default): items in a group run together; then starts the next group. sequential: each item waits for the previous one; then is not allowed. Nested suites keep their own mode.',
        },
        {
            label: "filter",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "filter:\n\tonly:\n\t\t- \n\tskip:\n\t\t- ",
            detail: 'Suite tag filter [object]',
            documentation: 'only: run only tests/suites with these tags (OR). skip: do not run tagged tests/suites. Nested running suites AND only-lists and OR skip-lists.',
        },
        dataImportSuggestion,
        {
            label: "environment",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "environment:\n\tpreset: ",
            detail: 'Suite environment [object]',
            documentation: 'Optional root-only environment configuration (preset, file, variables) applied when this suite is run directly.',
        },
        {
            label: "servers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "servers:\n\t- ",
            detail: 'Suite servers [array]',
            documentation: 'List of mock server .mmt file paths to start before the suite runs and keep running throughout.',
        },
        {
            label: "export",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "export:\n\t- ",
            detail: 'Report export paths [array]',
            documentation: 'Optional root-only report file paths to generate after the suite finishes (.html, .md, .xml, .mmt). Supports c: tokens in paths.',
        },
        {
            label: "params",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "params:\n\tversion: e:version",
            detail: 'Report overview params [object]',
            documentation: 'Optional root-only key/value overview parameters for generated reports. Appends after defaults and can override keys like commit/branch. Values are string/number/bool; strings may use e: env tokens.',
        },
        {
            label: "items",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "items:\n\t- ",
            detail: 'Suite items [array]',
            documentation: 'List of .mmt paths. In parallel mode, items in a group run together and the literal "then" starts the next group. In sequential mode, each item waits for the previous one and "then" is not allowed.',
        },
    ];
    const loadtestSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Load test title [string]',
            documentation: 'A descriptive title for the load test.',
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Load test description [string]',
            documentation: 'Optional description shown under the title.',
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'Load test tags [array of strings]',
            documentation: 'Tags for categorizing load tests.',
        },
        dataImportSuggestion,
        {
            label: "environment",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "environment:\n\tpreset: ",
            detail: 'Load test environment [object]',
            documentation: 'Optional environment configuration applied when running the referenced test.',
        },
        {
            label: "threads",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "threads: 100",
            detail: 'Concurrent workers [number]',
            documentation: 'Target concurrency for the load test.',
        },
        {
            label: "repeat",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "repeat: 1m",
            detail: 'Duration or iteration limit [string | number]',
            documentation: 'How long or how many iterations to run. Examples: repeat: 1m or repeat: 1000',
        },
        {
            label: "rampup",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "rampup: 10s",
            detail: 'Ramp-up duration [string]',
            documentation: 'How long to take to reach the target thread count.',
        },
        {
            label: "export",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "export:\n\t- ",
            detail: 'Report export paths [array]',
            documentation: 'Optional report file paths to generate after the load test completes.',
        },
        {
            label: "test",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "test: ",
            detail: 'Referenced test file [string]',
            documentation: 'Path to the single test file executed by this load test.',
        },
    ];
    const reportSuggestions = [
        {
            label: "kind",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "kind: functional",
            detail: 'Report kind [functional|load]',
            documentation: 'functional for test/suite runs; load for load-test runs. Reports are usually generated by runs, not hand-authored.',
        },
        {
            label: "name",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "name: ",
            detail: 'Report name [string]',
            documentation: 'Source file or run title.',
        },
        {
            label: "overview",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "overview:\n\ttimestamp: \n\tduration: \n\tchecks: \n\tpassed: \n\tfailed: \n",
            detail: 'Run summary [object]',
            documentation: 'Timing and aggregate counts. Load reports add iterations, throughput, and related metrics here.',
        },
        {
            label: "checks",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "checks:\n\t- name: \n\t  type: test\n\t  result: passed\n\t  checks:\n\t    - name: \n\t      type: check\n\t      result: passed\n",
            detail: 'Suite and test entries [array]',
            documentation: 'Functional reports list suite/test rows here. Step results are nested under each test row in checks — there is no root steps field.',
        },
        {
            label: "cancelled",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cancelled: true",
            detail: 'Whether run was cancelled [boolean]',
            documentation: 'Set to true if the run was cancelled before completion.',
        },
    ];
    const stepsSuggestions = [
        {
            label: "call",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- call: ",
            detail: 'Call an API by name',
            documentation: [
                'Executes an API and optionally captures its result.',
                'Fields:',
                '  - id: optional variable name to assign the output',
                '  - inputs: overrides for API inputs',
                '  - expect: map of output fields to expected values (non-throwing)',
                '  - debug: like expect, but for debugging (not included in exports)',
                'Example:',
                '- call: get_user',
                '  id: user',
                '  inputs:',
                '    userId: "u-123"',
                '  expect:',
                '    status_code: 200',
                'Note: Outputs are defined in the API file\'s outputs section using extraction keywords (body, header, status, details, duration).'
            ].join('\n')
        },
        {
            label: "http",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- http: ",
            detail: 'Direct HTTP request',
            documentation: [
                'Sends an HTTP request directly from the test without importing an API.',
                'Fields:',
                '  - id: optional variable name to assign the output',
                '  - method: HTTP method (defaults to post when body is set, otherwise get)',
                '  - timeout: optional per-request timeout in milliseconds',
                '  - query, headers, body: request details',
                '  - expect/debug/report: validation and reporting',
                'Example:',
                '- http: https://test.mmt.dev/echo',
                '  id: users',
                '  method: get',
                '  timeout: 5000',
                '  expect:',
                '    status: 200'
            ].join('\n')
        },
        {
            label: "check",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- check: ",
            detail: 'Check expression',
            documentation: [
                'Evaluates a boolean condition and logs an error if false.',
                'Supported operators: ' + operatorListText(),
                'Env tokens: use e:NAME or <<e:NAME>> which resolve to envVariables.NAME',
                'Examples:',
                '- check: response.status_code == 200',
                '',
                '# Object form:',
                '- check:',
                '    actual: response.status_code',
                '    expected: 200',
                '    operator: "=="',
                '    title: "Unexpected status"',
                '    details: "Status code should be 200"',
                '    report: all  # or: fails, none, or object with internal/external'
            ].join('\n')
        },
        {
            label: "assert",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- assert: ",
            detail: 'Assert expression',
            documentation: [
                'Evaluates a boolean condition and throws if false (fails the test).',
                'Same operators as check.',
                'Examples:',
                '- assert: total_users >= 1',
                '',
                '# Object form:',
                '- assert:',
                '    actual: total_users',
                '    expected: 1',
                '    operator: ">="',
                '    title: "User count too low"',
                '    details: "Expected at least one user"',
                '    report: all  # or: fails, none, or object with internal/external'
            ].join('\n')
        },
        {
            label: "judge",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: [
                "- judge: ",
                "\tid: ",
                "\tcontext:",
                "\t\tactual: ",
                "\t\tquestion: ",
                "\texpect:",
                "\t\tanswerRelevance: 0.8",
                "\t\tsemanticSimilarity: 0.9",
                "\t\tcriteria:",
                "\t\t\t- ",
            ].join('\n'),
            detail: 'AI judge (context + expect / require; one report box)',
            documentation: [
                'Evaluates non-deterministic responses via an imported type: judge resource.',
                'Emits one report box (like call expect) with multiple items.',
                'context: data for the judge (actual, expected, policy, question, …).',
                'expect: soft metrics + criteria (continue on fail).',
                'require: hard metrics + criteria (stop on fail).',
                `Built-in metrics: ${builtinJudgeIds}.`,
                'Same metric can appear in both; each level uses its own threshold.',
                'Example:',
                '- judge: gemini',
                '  context:',
                // Literal Multimeter tokens in docs (not JS template interpolation).
                `    actual: \${reply}`,
                `    expected: \${expected}`,
                '  expect:',
                '    answerRelevance: 0.8',
                '    semanticSimilarity: 0.9',
                '  require:',
                '    contextFaithfulness: 0.5',
            ].join('\n')
        },
        {
            label: "if",
            kind: monaco.languages.CompletionItemKind.Property,
            // Monaco snippet placeholders intentionally use ${n:default} in a normal string.
            // eslint-disable-next-line no-template-curly-in-string
            insertText: "- if: ${1:condition}\n\tsteps:\n\t\t- print: then branch\n\telse:\n\t\t- print: else branch",
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: 'Conditional block',
            documentation: [
                'Runs nested steps only when the condition is true. Optional else with its own steps.',
                'Combine comparisons with && or || (spaces required).',
                'Example:',
                // Literal example text for docs; not a JS template literal.
                // eslint-disable-next-line no-template-curly-in-string
                '- if: ${user.role} == admin && ${user.active} == true',
                '  steps:',
                '    - print: "Admin access granted"',
                '  else:',
                '    - print: "Limited access"'
            ].join('\n')
        },
        {
            label: "for",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- for: ",
            detail: 'Loop over collection',
            documentation: [
                'Executes nested steps for each item in an iterable.',
                'Use native JS for clause.',
                'Example:',
                '- for: const user of users',
                '  steps:',
                '    - print: Hi'
            ].join('\n')
        },
        {
            label: "repeat",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- repeat: ",
            detail: 'Repeat steps N times or for duration',
            documentation: [
                'Repeats nested steps a fixed number of times, or for a duration.',
                'Count example:',
                '- repeat: 3',
                '    steps:',
                '        - print: "loop"',
                'Duration example (supports ns, ms, s, m, h):',
                '- repeat: 2s',
                '    steps:',
                '        - call: ping'
            ].join('\n')
        },
        {
            label: "delay",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- delay: 1000",
            detail: 'Delay in time units',
            documentation: [
                'Pauses execution. Accepts number (ms) or duration with units ns|ms|s|m|h.',
                'Examples:',
                '- delay: 500',
                '- delay: 1.5s'
            ].join('\n')
        },
        {
            label: "js",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- js: ",
            detail: 'Run JavaScript',
            documentation: [
                'Executes inline JavaScript in the test context.',
                'Access variables, envVariables, and prior step outputs.',
                'Example:',
                '- js: total = users.length'
            ].join('\n')
        },
        {
            label: "print",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- print: ",
            detail: 'Print message',
            documentation: [
                'Logs a message for debugging.',
                'Template strings supported.',
                'Example:',
                '- print: Hi'
            ].join('\n')
        },
        {
            label: "set",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- set: ",
            detail: 'Set variables',
            documentation: [
                'Assign values to existing variables.',
                'Example:',
                '- set:',
                '    response_time: 0'
            ].join('\n')
        },
        {
            label: "var",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- var: ",
            detail: 'Define variables',
            documentation: [
                'Declare variables available to subsequent steps. Strings are template-enabled; objects and numbers are inserted directly.',
                'Examples:',
                '- var:',
                '    baseUrl: `https://test.mmt.dev`',
                '    threshold: 10'
            ].join('\n')
        },
        {
            label: "const",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- const: ",
            detail: 'Define constants',
            documentation: [
                'Declare immutable values for the test context.',
                'Example:',
                '- const:',
                '    roles: [`admin`, `user`]'
            ].join('\n')
        },
        {
            label: "let",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- let: ",
            detail: 'Define lexical variables',
            documentation: [
                'Declare mutable values in the test context.',
                'Example:',
                '- let:',
                '    counter: 0'
            ].join('\n')
        },
        {
            label: "setenv",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- setenv:\n\t",
            detail: 'Set environment variables',
            documentation: [
                'Promotes values to environment variables at runtime.',
                'Only takes effect when running the test directly (not when imported).',
                'Example:',
                '- setenv:',
                `    TOKEN: \${login.token}`,
                `    USER_ID: \${user.id}`
            ].join('\n')
        },
        {
            label: "run",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- run: ",
            detail: 'Start a mock server',
            documentation: [
                'Starts a mock server from a .mmt server file.',
                'The server runs for the duration of the test and stops automatically.',
                'Example:',
                '- run: ./mocks/user-service.mmt',
                '',
                'The path is relative to the test file.'
            ].join('\n')
        },
        {
            label: "id",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "- id: ",
            detail: 'Optional step identifier',
            documentation: [
                'Identifier to capture a step result or refer to a stage.',
                'Example (call capture):',
                '- call: get_user',
                '  id: user'
            ].join('\n')
        },
        {
            label: "inputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "inputs:\n\t",
            detail: 'Inputs for step',
            documentation: [
                'Key-value inputs specific to a step (commonly for call).',
                'Non-string inputs are injected without extra quoting.',
                'Example:',
                '- call: add_item',
                '  inputs:',
                '    count: 2',
                '    note: `hello`'
            ].join('\n')
        },
        {
            label: "steps",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "steps:\n\t",
            detail: 'Nested steps',
            documentation: [
                'Container for nested steps inside control-flow constructs like if/for/repeat and stages.',
                'Example:',
                '- if: total > 0',
                '  steps:',
                '    - print: Hi'
            ].join('\n')
        },
    ];
    const stageSuggestions = [
        {
            label: "id",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "id: ",
            detail: 'Stage identifier',
            documentation: [
                'Unique name for the stage. Used for dependencies and internal promises.',
                'Example:',
                '- id: prepare'
            ].join('\n')
        },
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Stage title',
            documentation: [
                'Human-friendly title shown in docs or logs.',
                'Example:',
                '- title: Prepare test data'
            ].join('\n')
        },
        {
            label: "condition",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "condition: ",
            detail: 'Conditional expression',
            documentation: [
                'Only runs the stage when the condition is true; otherwise returns early.',
                'Supports the same operators and env tokens as check/assert.',
                'Example:',
                '- condition: e:RUN_PREP == true'
            ].join('\n')
        },
        {
            label: "after",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "after: ",
            detail: 'Stage dependencies',
            documentation: [
                'Single name or list of stage names that must finish before this stage starts.',
                'Example:',
                '- after: prepare',
                'or',
                '- after:',
                '  - prepare',
                '  - seed'
            ].join('\n')
        },
        {
            label: "steps",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "steps:\n\t",
            detail: 'Stage steps',
            documentation: [
                'Steps executed in this stage. Stages run concurrently by default and are synchronized by after.',
                'Example:',
                '- steps:',
                '  - call: get_user'
            ].join('\n')
        },
    ];
    const docSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Doc title [string]',
            documentation: 'Title of the documentation page. Shown at the top.'
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Doc description [string]',
            documentation: 'Optional description shown under the title.'
        },
        dataImportSuggestion,
        {
            label: "sources",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "sources:\n\t- ",
            detail: 'List of .mmt files or folders [array of strings]',
            documentation: 'Files or folders to scan for API definitions. Folders are scanned recursively.'
        },
        {
            label: "services",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "services:\n\t- name: \n\t  description: \n\t  sources:\n\t    - ",
            detail: 'Service groups [array]',
            documentation: 'Optional grouping of sources by service. Each item has name, optional description, and sources (folders or files).'
        },
        {
            label: "logo",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "logo: ",
            detail: 'Logo URL/path [string]',
            documentation: 'Path or URL to a logo image shown next to the title.'
        },
        {
            label: "html",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "html:\n\ttriable: true",
            detail: 'HTML output options [object]',
            documentation: 'Options for the generated HTML doc page. Enable triable to add interactive "Try" buttons for testing endpoints directly from the browser (like Swagger Try It Out).'
        },
        {
            label: "env",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "env:\n\t",
            detail: 'Environment variables [object]',
            documentation: 'Key-value pairs that resolve e:key placeholders in URLs, headers, bodies, and descriptions across all API endpoints.\nExample:\nenv:\n  url: http://localhost:8080\n  token: my-secret-token'
        }
    ];
    const apiSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'API title [string]',
            documentation: 'A descriptive title for your API. This helps identify and organize your APIs.\nExample: title: User Management API',
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'API description [string]',
            documentation: 'A detailed description of what this API does, its purpose, and usage notes.\nExample: description: This API handles user authentication and profile management',
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'API tags [array of strings]',
            documentation: 'Tags for categorizing and organizing APIs. Helps with searchability and filtering.\nExample:\ntags:\n\t- user\n\t- authentication\n\t- v1',
        },
        dataImportSuggestion,
        {
            label: "inputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "inputs:\n\t",
            detail: 'Input parameters [object of key: value]',
            documentation: 'Define input parameters that can be used throughout the API definition. These are variables that can be referenced in URLs, headers, and body.\nExample:\ninputs:\n\tuserId: "123"\n\tapiKey: "{{env.API_KEY}}"',
        },
        {
            label: "outputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "outputs:\n\t",
            detail: 'Output extraction [object of key: expression]',
            documentation: 'Define how to extract values from API responses. Keys are exported names, values are extraction expressions.\nValid keywords: body, headers, cookies, status, duration, details\nExample:\noutputs:\n\tmessage: body[data][message]\n\tstatus_code: status\n\tresponse_time: duration',
        },
        {
            label: "setenv",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "setenv:\n\t",
            detail: 'Set environment variables [object of key: value]',
            documentation: 'Promote response values into environment variables after an API run. Values use the same extraction expressions as outputs (paths, regex, keywords).\nExample:\nsetenv:\n\tTOKEN: body.access_token\n\tUSER_ID: body.user.id\nDeprecated: referencing an outputs key name (TOKEN: token) still works; click the struck-through value to replace it with the output expression.',
        },
        {
            label: "protocol",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "protocol: ",
            detail: 'Communication protocol [http, ws, graphql, grpc] (optional)',
            documentation: 'The protocol used for communication (optional - inferred from URL if not specified).\nOptions:\n\t- http: Standard HTTP/HTTPS requests (default)\n\t- ws: WebSocket connections\n\t- graphql: GraphQL queries/mutations over HTTP\n\t- grpc: gRPC remote procedure calls\nNote: If URL starts with ws:// or wss://, protocol defaults to ws. If URL starts with grpc:// or grpcs://, protocol defaults to grpc.\nExample: protocol: graphql',
        },
        {
            label: "method",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "method: ",
            detail: 'HTTP method [get, post, put, patch, delete, head, options, trace]',
            documentation: 'The HTTP method for the request. Defines the type of operation to perform.\nWhen omitted: post if a body is present, otherwise get.\nOptions:\n\t- get: Retrieve data\n\t- post: Create new resource\n\t- put: Update entire resource\n\t- patch: Partial update\n\t- delete: Remove resource\n\t- head: Get headers only\n\t- options: Get allowed methods\n\t- trace: Debug request path\nExample: method: post',
        },
        {
            label: "timeout",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "timeout: 5000",
            detail: 'Request timeout override [number, ms]',
            documentation: 'Overrides the default network timeout for this request only, in milliseconds.\nExample: timeout: 5000',
        },
        {
            label: "format",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "format: ",
            detail: 'Data format [none, json, xml, xmle, text, html, urlencoded, binary, multipart] or { request, response }',
            documentation: 'Request/response body format. A scalar pins the request; response defaults to auto.\nOptions:\n\t- none, json, xml, xmle, text, html, urlencoded, binary, multipart\nSplit when response should differ:\nformat:\n  request: json\n  response: xml\nExample: format: json',
        },
        {
            label: "url",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "url: ",
            detail: 'Endpoint URL [string]',
            documentation: 'The complete URL or URL template for the API endpoint. Can include variables using {{variable}} syntax.\nExample: url: "{{baseUrl}}/api/v1/users/{{userId}}"',
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'HTTP headers [object of key: value]',
            documentation: 'Key-value pairs for HTTP headers to include in the request. Common headers include Authorization, Content-Type, Accept, etc.\nExample:\nheaders:\n  Authorization: "Bearer {{token}}"\n  Content-Type: "application/json"\n  Accept: "application/json"',
        },
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body: ",
            detail: 'Request body [string or object]',
            documentation: 'The request payload/body content. Can be a string, object, or template with variables. Used primarily with POST, PUT, PATCH methods.\nExample:\nbody:\n  username: "{{username}}"\n  email: "{{email}}"\n  password: "{{password}}"',
        },
        {
            label: "graphql",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "graphql:\n\toperation: |\n\t\t",
            detail: 'GraphQL query/mutation [object]',
            documentation: 'GraphQL-specific configuration. Used with protocol: graphql.\nFields:\n\t- operation: GraphQL query/mutation/subscription string (required)\n\t- variables: Variables passed to the operation\n\t- operationName: Named operation selector\nExample:\ngraphql:\n  operation: |\n    query GetUsers($limit: Int) {\n      users(limit: $limit) { id name }\n    }\n  variables:\n    limit: 10',
        },
        {
            label: "graphql",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "graphql:\n\toperation: |\n\t\t",
            detail: 'GraphQL query/mutation [object]',
            documentation: 'GraphQL-specific configuration. Used with protocol: graphql.\nFields:\n\t- operation: GraphQL query/mutation/subscription string (required)\n\t- variables: Variables passed to the operation\n\t- operationName: Named operation selector\nExample:\ngraphql:\n  operation: |\n    query GetUsers($limit: Int) {\n      users(limit: $limit) { id name }\n    }\n  variables:\n    limit: 10',
        },
        {
            label: "grpc",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "grpc:\n\tservice: \n\tmethod: ",
            detail: 'gRPC call configuration [object]',
            documentation: 'gRPC-specific configuration. Used with protocol: grpc.\nFields:\n\t- proto: Path to .proto file or "reflect" for server reflection (default: reflect)\n\t- service: Fully-qualified gRPC service name (required)\n\t- method: RPC method name (required)\n\t- stream: Streaming mode (server, client, bidi)\n\t- message: Request message object\nExample:\ngrpc:\n  service: helloworld.Greeter\n  method: SayHello\n  message:\n    name: "World"',
        },
        {
            label: "grpc",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "grpc:\n\tservice: \n\tmethod: ",
            detail: 'gRPC call configuration [object]',
            documentation: 'gRPC-specific configuration. Used with protocol: grpc.\nFields:\n\t- proto: Path to .proto file or "reflect" for server reflection (default: reflect)\n\t- service: Fully-qualified gRPC service name (required)\n\t- method: RPC method name (required)\n\t- stream: Streaming mode (server, client, bidi)\n\t- message: Request message object\nExample:\ngrpc:\n  service: helloworld.Greeter\n  method: SayHello\n  message:\n    name: "World"',
        },
        {
            label: "query",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "query:\n\t",
            detail: 'Query parameters [object of key: value]',
            documentation: 'URL query parameters as key-value pairs. These are appended to the URL after the ? symbol.\nExample:\nquery:\n  page: "1"\n  limit: "10"',
        },
        {
            label: "cookies",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cookies:\n\t",
            detail: 'HTTP cookies [object of key: value]',
            documentation: 'Cookies to include in the request as key-value pairs. These are sent in the Cookie header.\nExample:\ncookies:\n  sessionId: "{{sessionId}}"',
        },
        {
            label: "auth",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "auth:\n\ttype: ",
            detail: 'Authentication [bearer, basic, api-key, oauth2]',
            documentation: 'Configure authentication for this API request.\nSupported types:\n\t- bearer: Token-based auth\n\t- basic: Username/password auth\n\t- api-key: API key via header or query\n\t- oauth2: OAuth 2.0 client credentials\nExample:\nauth:\n  type: bearer\n  token: <<e:token>>',
        },
        {
            label: "examples",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "examples:\n\t- id: example1\n\t\ttitle: Example 1\n\t\tdescription: desc\n\t\tinputs:\n\t\t\tkey1: value1\n\t\texpect:\n\t\t\tstatus_code: 200\n\t\trequire:\n\t\t\tstatus_code: == 200\n",
            detail: 'Usage examples [array of key: value]',
            documentation: 'Concrete examples with id/title, inputs, and optional soft/hard checks.\n`name` is deprecated — use `id` + `title` (click struck-through `name:` to expand).\nExample `outputs:` is deprecated — use `expect:` (click to rename).\nExample:\nexamples:\n\t- id: admin\n\t\ttitle: Get Admin User\n\t\tinputs:\n\t\t\tuserId: "admin123"\n\t\texpect:\n\t\t\tstatus_code: 200\n\t\trequire:\n\t\t\tstatus_code: == 200',
        }
    ];
    const envSuggestions = [
        {
            label: "variables",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "variables:\n\t",
            detail: 'Environment variables [object of key: value]',
            documentation: 'Define variables that can be used throughout the API definition. These are placeholders that can be replaced with actual values at runtime.\nExample:\nvariables:\n\turl: \n\t\tdevelopment: "https://test.mmt.dev"\n\t\tproduction: "http://localhost:3000"',
        },
        dataImportSuggestion,
        {
            label: "presets",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "presets:\n\t",
            detail: 'API presets [object of key: value]',
            documentation: 'Presets for commonly used environment variable values. Helps with reusability and consistency.\nExample:\npresets:\n\t- name: "production"\n\t  value: "prod"\n\t- name: "staging"\n\t  value: "staging"\n\t- name: "development"\n\t  value: "dev"',
        },
        {
            label: "setting",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "setting:\n\thttp:\n\t\tversion: \"auto\"\n\t\ttimeout: 30000",
            detail: 'Runtime settings [object]',
            documentation: 'Configure project-level runtime settings.\nExample:\nsetting:\n\thttp:\n\t\tversion: "auto"\n\t\ttimeout: 30000',
        },
        {
            label: "certificates",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "certificates:\n\t",
            detail: 'Certificate settings [object]',
            documentation: 'Configure SSL/TLS certificates for secure API connections.\nExample:\ncertificates:\n\tserver_ca: ./certs/ca.pem\n\tclients:\n\t\t- name: api-cert\n\t\t\thost: "*.api.example.com"\n\t\t\tcert: ./certs/client.pem\n\t\t\tkey: ./certs/client.key',
        },
    ];
    const envSettingSuggestions = [
        {
            label: "http",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "http:\n\t\tversion: \"auto\"\n\t\ttimeout: 30000",
            detail: 'HTTP defaults [object]',
            documentation: 'Project-level HTTP defaults used by API and test HTTP requests.\nExample:\nhttp:\n\tversion: "auto"\n\ttimeout: 30000',
        },
    ];
    const envHttpSettingSuggestions = [
        {
            label: "version",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "version: \"2\"",
            detail: 'HTTP version ["auto"|"1"|"1.1"|"2"]',
            documentation: 'Preferred HTTP version for project HTTP requests. HTTP/2 uses a basic request-response transport when supported by Node.\nExample: version: "2"',
        },
        {
            label: "timeout",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "timeout: 30000",
            detail: 'Default HTTP timeout [number, ms]',
            documentation: 'Default timeout for HTTP requests in milliseconds. Per-request timeout still overrides this value.\nExample: timeout: 30000',
        },
    ];
    const envCertificatesSuggestions = [
        {
            label: "server_ca",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "server_ca: ",
            detail: 'Server CA certificate [string]',
            documentation: 'Configure the Certificate Authority certificate used to verify servers.\nExample:\nserver_ca: ./certs/ca.pem',
        },
        {
            label: "clients",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "clients:\n\t\t- name: \n\t\t\thost: \"*\"\n\t\t\tcert: \n\t\t\tkey: ",
            detail: 'Client certificates [array]',
            documentation: 'Configure client certificates for mutual TLS.\nExample:\nclients:\n\t- name: api-cert\n\t\thost: "*.api.example.com"\n\t\tcert: ./certs/client.pem\n\t\tkey: ./certs/client.key',
        },
    ];
    const envCaClientSuggestions = [
        {
            label: "name",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "name: ",
            detail: 'Certificate name [string]',
            documentation: 'A descriptive name for this client certificate.',
        },
        {
            label: "host",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "host: ",
            detail: 'Host pattern [string]',
            documentation: 'Host pattern to match for this certificate. Use * for wildcard.\nExample: *.api.example.com',
        },
        {
            label: "cert",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cert: ",
            detail: 'Certificate file path [string]',
            documentation: 'Path to the client certificate file (.pem, .crt, .cer). Use with key. Do not set pfx on the same client.',
        },
        {
            label: "key",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "key: ",
            detail: 'Private key file path [string]',
            documentation: 'Path to the private key file (.key, .pem). Use with cert. Do not set pfx on the same client.',
        },
        {
            label: "pfx",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "pfx: ",
            detail: 'PFX file path [string]',
            documentation: 'Path to PKCS#12 bundle file (.pfx, .p12). Alternative to cert+key; do not set cert or key on the same client.',
        },
        {
            label: "passphrase_plain",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "passphrase_plain: ",
            detail: 'Passphrase (plain text) [string]',
            documentation: 'Plain text passphrase for encrypted private key. Alternative to passphrase_env; do not set both. Avoid committing to version control.',
        },
        {
            label: "passphrase_env",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "passphrase_env: ",
            detail: 'Passphrase env var [string]',
            documentation: 'Name of environment variable containing the passphrase. Alternative to passphrase_plain; do not set both.\nExample: passphrase_env: MY_CERT_PASS',
        },
    ];
    const protocolSuggestion = [
        {
            label: "http",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " http",
            detail: 'HTTP protocol',
            documentation: 'Standard HTTP protocol.',
        },
        {
            label: "https",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " https",
            detail: 'HTTPS protocol (requires tls)',
            documentation: 'HTTPS protocol. For mock servers, requires tls.cert and tls.key configuration.',
        },
        {
            label: "ws",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " ws",
            detail: 'WebSocket protocol',
            documentation: 'WebSocket protocol for bidirectional communication.',
        }, {
            label: "wss",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " wss",
            detail: 'WebSocket secure protocol',
            documentation: 'WebSocket protocol for bidirectional communication.',
        },
        {
            label: "graphql",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " graphql",
            detail: 'GraphQL protocol',
            documentation: 'GraphQL queries/mutations over HTTP. Use with the graphql block to define operation, variables, and operationName.',
        },
        {
            label: "grpc",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " grpc",
            detail: 'gRPC protocol',
            documentation: 'gRPC remote procedure calls. Use with the grpc block to define service, method, and message. URL should use grpc:// or grpcs:// scheme.',
        }, {
            label: "grpcs",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " grpcs",
            detail: 'gRPC secure protocol',
            documentation: 'gRPC remote procedure calls over TLS. Use with the grpc block to define service, method, and message. URL should use grpcs:// scheme.',
        },
    ]
    const formatValueSuggestion = [
        {
            label: "none",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " none",
            detail: 'No request body',
            documentation: 'Send the request without a body. Same as Postman none.\nExample:\nformat: none',
            sortText: '0none',
        },
        {
            label: "json",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " json",
            detail: 'Define a JSON API',
            documentation: 'JSON format for data exchange.',
            sortText: '1json',
        },
        {
            label: "xml",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " xml",
            detail: 'XML with self-closing empty tags',
            documentation: 'XML format using self-closing empty tags for empty elements.\nExample: <item/>',
            sortText: '1xml',
        },
        {
            label: "xmle",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " xmle",
            detail: 'Expanded XML with explicit closing tags',
            documentation: 'XML format using explicit closing tags for empty elements.\nExample: <item></item>',
            sortText: '1xmle',
        },
        {
            label: "text",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " text",
            detail: 'Define a text API',
            documentation: 'Text format for data exchange.',
            sortText: '1text',
        },
        {
            label: "html",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " html",
            detail: 'HTML body',
            documentation: 'Raw HTML body with HTML highlighting.\nDefault Content-Type: text/html.\nExample:\nformat: html\nbody: |\n  <html><body>hello</body></html>',
            sortText: '1html',
        },
        {
            label: "urlencoded",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " urlencoded",
            detail: 'Form URL-encoded body',
            documentation: 'application/x-www-form-urlencoded body. YAML object fields become key=value pairs joined by &.\nSpecial characters are percent-encoded (spaces as +).\nExample:\nformat: urlencoded\nbody:\n  username: mehrdad\n  password: secret\n# → username=mehrdad&password=secret',
            sortText: '1urlencoded',
        },
        {
            label: "binary",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " binary",
            detail: 'Binary file body',
            documentation: 'Send a file as the request body. Set body to a relative path.\nDefault Content-Type: application/octet-stream (override with headers).\nExample:\nformat: binary\nbody: ./payload.bin\n\nBinary/image responses are preserved as base64 and can use raw + preview when the image type is detected.',
            sortText: '1binary',
        },
        {
            label: "multipart",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " multipart",
            detail: 'Multipart form-data body',
            documentation: 'multipart/form-data body with text and file parts.\nExample:\nformat: multipart\nbody:\n  - name: description\n    value: hello\n  - name: file\n    file: ./payload.bin',
            sortText: '1multipart',
        },
    ];
    const formatAutoValueSuggestion = [
        {
            label: "auto",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " auto",
            detail: 'Detect format automatically',
            documentation: 'Default format. Request auto uses Content-Type, else json. Response auto uses response Content-Type, else request format, then body sniffing.',
            sortText: '0auto',
        },
    ];
    const formatRequestValueSuggestion = [
        ...formatAutoValueSuggestion,
        ...formatValueSuggestion,
    ];
    const formatResponseValueSuggestion = [
        ...formatAutoValueSuggestion,
        ...formatValueSuggestion.filter(suggestion => suggestion.label !== 'none'),
    ];
    const formatSuggestion = [
        ...formatAutoValueSuggestion,
        ...formatValueSuggestion,
        {
            label: "request/response",
            kind: monaco.languages.CompletionItemKind.Snippet,
            // Monaco snippet placeholders intentionally use ${n:default} in a normal string.
            // eslint-disable-next-line no-template-curly-in-string
            insertText: "\n\trequest: ${1:auto}\n\tresponse: ${2:auto}",
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: 'Split request and response formats',
            documentation: 'Use different formats for request body vs response body.\nExample:\nformat:\n  request: json\n  response: auto\n\nResponse accepts auto (default), json, xml, xmle, text, html, urlencoded, binary, or multipart.',
            sortText: '0split',
        },
    ];
    const formatKeySuggestions = [
        {
            label: "request",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "request: ",
            detail: 'Request body format',
            documentation: 'Format used to encode the request body.\nValues: none, json, xml, xmle, text, html, urlencoded, binary, multipart\nExample:\nformat:\n  request: json\n  response: xml',
        },
        {
            label: "response",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "response: ",
            detail: 'Response body format',
            documentation: 'Format used for the response body.\nValues: auto (default), json, xml, xmle, text, html, urlencoded, binary, multipart\nExample:\nformat:\n  request: json\n  response: auto',
        },
    ];
    const methodSuggestions = [
        {
            label: "get",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " get",
            detail: 'Define a GET API',
            documentation: 'GET method for retrieving data from the server. Used for read-only operations',
        },
        {
            label: "post",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " post",
            detail: 'Define a POST API',
            documentation: 'POST method for creating new resources on the server. Used for submitting data',
        },
        {
            label: "put",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " put",
            detail: 'Define a PUT API',
            documentation: 'PUT method for updating existing resources on the server. Replaces the entire resource',
        },
        {
            label: "patch",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " patch",
            detail: 'Define a PATCH API',
            documentation: 'PATCH method for partially updating existing resources on the server. Only updates specified fields',
        },
        {
            label: "delete",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " delete",
            detail: 'Define a DELETE API',
            documentation: 'DELETE method for removing resources from the server',
        },
        {
            label: "head",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " head",
            detail: 'Define a HEAD API',
            documentation: 'HEAD method for retrieving headers without the response body. Used to check resource existence or metadata',
        },
        {
            label: "options",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " options",
            detail: 'Define an OPTIONS API',
            documentation: 'OPTIONS method for retrieving allowed methods and other options for a resource. Used for CORS preflight requests',
        },
        {
            label: "trace",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " trace",
            detail: 'Define a TRACE API',
            documentation: 'TRACE method for diagnostic purposes. Returns the request as received by the server',
        }
    ];
    const outputsSuggestions = [
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " body",
            detail: 'Response body (full or path)',
            documentation: 'Extract values from the response body.\nPlain: body (returns full body)\nPath: body[field], body.field.subfield\nExample:\n  message: body[data][message]\n  full_body: body',
            sortText: '0body',
        },
        {
            label: "body.*",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " body.",
            detail: 'Response body path',
            documentation: 'Access a field from the response body.\nExample:\n  user_id: body.user.id',
            sortText: '0bodypath',
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " headers",
            detail: 'Response headers (full or specific)',
            documentation: 'Extract values from response headers.\nPlain: headers (returns all headers)\nPath: headers[Content-Type], headers.Content-Type\nExample:\n  content_type: headers[Content-Type]\n  all_headers: headers',
            sortText: '1header',
        },
        {
            label: "headers.*",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " headers.",
            detail: 'Response header path',
            documentation: 'Access a response header by name.\nExample:\n  content_type: headers.Content-Type',
            sortText: '1headerspath',
        },
        {
            label: "cookies",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " cookies",
            detail: 'Response cookies',
            documentation: 'Returns response cookies.\nExample:\n  session: cookies.sessionId',
            sortText: '1cookies',
        },
        {
            label: "cookies.*",
            kind: monaco.languages.CompletionItemKind.EnumMember,
            insertText: " cookies.",
            detail: 'Response cookie path',
            documentation: 'Access a response cookie by name.\nExample:\n  session: cookies.sessionId',
            sortText: '1cookiespath',
        },
        {
            label: "header",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " header",
            detail: 'Legacy response header alias',
            documentation: 'Legacy alias for response headers in extraction expressions. Prefer headers for default exported outputs.',
            sortText: '1legacyheader',
        },
        {
            label: "status",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " status",
            detail: 'HTTP status code (number)',
            documentation: 'Returns the HTTP status code of the response (e.g. 200, 404, 500).\nExample:\n  status_code: status',
            sortText: '2status',
        },
        {
            label: "details",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " details",
            detail: 'Full request/response details (JSON string)',
            documentation: 'Returns a JSON string containing the full request and response details.\nExample:\n  req_res: details',
            sortText: '3details',
        },
        {
            label: "duration",
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: " duration",
            detail: 'Response time in milliseconds (number)',
            documentation: 'Returns the response duration in milliseconds.\nExample:\n  response_time: duration',
            sortText: '4duration',
        },
        {
            label: "regex ",
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: " regex ",
            detail: 'regex expression to extract data from response body [regex]',
            documentation: 'Extracts data from the response body using a regular expression. The regex should match the desired content and can include capture groups to extract specific values.\nExample: regex <data>(.*)</data>',
        },
    ];

    const checkAssertObjectKeySuggestions = [
        {
            label: 'actual',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'actual: ',
            detail: 'Actual value [expr]',
            documentation: 'Expression/value to compare.'
        },
        {
            label: 'expected',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'expected: ',
            detail: 'Expected value [expr]',
            documentation: 'Expected value for comparison.'
        },
        {
            label: 'operator',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'operator: "=="',
            detail: 'Comparison operator [string]',
            documentation: 'Operator used to compare actual and expected.'
        },
        {
            label: 'title',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'title: ',
            detail: 'Short title [string]',
            documentation: 'Short summary shown inline in reports/UI.'
        },
        {
            label: 'details',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'details: ',
            detail: 'Details [string]',
            documentation: 'Long description shown in the details panel.'
        },
        {
            label: 'report',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'report: ',
            detail: 'Report level [string | object]',
            documentation: [
                'Controls when check/assert results are reported.',
                '',
                'Values: all, fails, none',
                '  - all: report both passes and failures',
                '  - fails: report only failures (default for external)',
                '  - none: silent, no reporting',
                '',
                'Shorthand: report: all',
                '',
                'Object form (different levels for direct vs imported/suite):',
                '  report:',
                '    internal: all   # when running directly',
                '    external: fails # when imported or in a suite'
            ].join('\n')
        },
    ];

    const operatorValueSuggestions = buildOperatorSuggestions('quoted').map(item => ({
        ...item,
        kind: monaco.languages.CompletionItemKind.Operator,
    }));

    // Operator suggestions for inline expect/debug values (no quotes, e.g. status_code: == 200)
    // Leading space in insertText preserves the space after the colon (range starts at that space).
    const expectValueOperatorSuggestions = buildOperatorSuggestions('inline').map(item => ({
        ...item,
        kind: monaco.languages.CompletionItemKind.Operator,
    }));

    const exampleSuggestions = [
        {
            label: "id",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "id: ",
            detail: 'Example id [string]',
            documentation: 'Stable identifier for this example (preferred).\nExample: id: create-admin',
        },
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Example title [string]',
            documentation: 'Display label for this example.\nExample: title: Create Admin User',
        },
        {
            label: "name",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "name: ",
            detail: 'Deprecated — use id + title',
            documentation: 'Deprecated alias for both id and title. Click struck-through `name:` to expand to id/title.',
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Example description [string]',
            documentation: 'A detailed description of what this example demonstrates.\nExample: description: "Create a new admin user"',
        },
        {
            label: "inputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "inputs:\n\t",
            detail: 'Input parameters [object]',
            documentation: 'Input values for this example (override API defaults).\nExample:\ninputs:\n\tusername: "admin123"',
        },
        {
            label: "expect",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "expect:\n\t",
            detail: 'Soft checks [object]',
            documentation: 'Soft checks on run outputs (same operators as call expect).\nExample:\nexpect:\n\tstatus_code: 200',
        },
        {
            label: "require",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "require:\n\t",
            detail: 'Hard checks [object]',
            documentation: 'Hard checks on run outputs (same operators as call require).\nExample:\nrequire:\n\tstatus_code: == 200',
        },
        {
            label: "outputs",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "outputs:\n\t",
            detail: 'Deprecated — use expect',
            documentation: 'Deprecated alias for soft expect. Click struck-through `outputs:` to rename to expect.',
        }
    ];
    const authSuggestions = [
        { label: 'type', kind: monaco.languages.CompletionItemKind.Property, insertText: 'type: ', detail: 'Auth type [bearer, basic, api-key, oauth2]', documentation: 'The authentication type.\nOptions:\n\t- bearer: Token-based (Authorization: Bearer <token>)\n\t- basic: Username/password (Authorization: Basic <base64>)\n\t- api-key: API key via header or query parameter\n\t- oauth2: OAuth 2.0 client credentials flow' },
        { label: 'token', kind: monaco.languages.CompletionItemKind.Property, insertText: 'token: ', detail: 'Bearer token [string]', documentation: 'Token value for bearer auth. Supports env variables: <<e:token>>' },
        { label: 'username', kind: monaco.languages.CompletionItemKind.Property, insertText: 'username: ', detail: 'Basic auth username [string]', documentation: 'Username for basic auth.' },
        { label: 'password', kind: monaco.languages.CompletionItemKind.Property, insertText: 'password: ', detail: 'Basic auth password [string]', documentation: 'Password for basic auth.' },
        { label: 'header', kind: monaco.languages.CompletionItemKind.Property, insertText: 'header: ', detail: 'API key header name [string]', documentation: 'Header name for api-key auth (e.g. X-API-Key).' },
        { label: 'query', kind: monaco.languages.CompletionItemKind.Property, insertText: 'query: ', detail: 'API key query param name [string]', documentation: 'Query parameter name for api-key auth.' },
        { label: 'value', kind: monaco.languages.CompletionItemKind.Property, insertText: 'value: ', detail: 'API key value [string]', documentation: 'The API key value.' },
        { label: 'grant', kind: monaco.languages.CompletionItemKind.Property, insertText: 'grant: client_credentials', detail: 'OAuth2 grant type', documentation: 'OAuth2 grant type. Currently only client_credentials is supported.' },
        { label: 'token_url', kind: monaco.languages.CompletionItemKind.Property, insertText: 'token_url: ', detail: 'OAuth2 token URL [string]', documentation: 'URL to request the access token from.' },
        { label: 'client_id', kind: monaco.languages.CompletionItemKind.Property, insertText: 'client_id: ', detail: 'OAuth2 client ID [string]', documentation: 'Client ID for OAuth2 client credentials flow.' },
        { label: 'client_secret', kind: monaco.languages.CompletionItemKind.Property, insertText: 'client_secret: ', detail: 'OAuth2 client secret [string]', documentation: 'Client secret for OAuth2 client credentials flow.' },
        { label: 'scope', kind: monaco.languages.CompletionItemKind.Property, insertText: 'scope: ', detail: 'OAuth2 scope [string]', documentation: 'Space-separated list of scopes (optional).' },
    ];
    const authTypeSuggestions = [
        { label: 'bearer', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: ' bearer', detail: 'Bearer token auth' },
        { label: 'basic', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: ' basic', detail: 'Basic username/password auth' },
        { label: 'api-key', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: ' api-key', detail: 'API key via header or query' },
        { label: 'oauth2', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: ' oauth2', detail: 'OAuth 2.0 client credentials' },
    ];
    const servicesSuggestions = [
        { label: 'name', kind: monaco.languages.CompletionItemKind.Property, insertText: 'name: ', detail: 'Service name', documentation: 'Section title for a group of APIs.' },
        { label: 'description', kind: monaco.languages.CompletionItemKind.Property, insertText: 'description: ', detail: 'Service description', documentation: 'Shown under the section title.' },
        { label: 'sources', kind: monaco.languages.CompletionItemKind.Property, insertText: 'sources:\n\t- ', detail: 'Service sources', documentation: 'Folders or .mmt files for this group.' },
    ];
    const htmlSuggestions = [
        {
            label: 'triable',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'triable: true',
            detail: 'Enable Try It button [boolean]',
            documentation: 'When true, adds a "Try" button to each endpoint in the HTML doc. Clicking it opens an interactive panel to send requests and view responses (like Swagger Try It Out).'
        },
        {
            label: 'cors_proxy',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'cors_proxy: ',
            detail: 'CORS proxy URL [string]',
            documentation: 'Optional CORS proxy prefix for Try It requests. Prepended to the API URL when the browser blocks cross-origin requests.\nExample: cors_proxy: https://corsproxy.io/?'
        }
    ];

    // Mock server suggestions
    const mockSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Mock server title [string]',
            documentation: 'A descriptive title for this mock server.'
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Mock server description [string]',
            documentation: 'Optional description of the mock server.'
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'Mock server tags [array of strings]',
            documentation: 'Tags for categorizing mock servers.'
        },
        dataImportSuggestion,
        {
            label: "protocol",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "protocol: ",
            detail: 'Server protocol [http, https, ws]',
            documentation: 'Server protocol. Defaults to http. Use protocol: https with connection.mode for TLS or mTLS.\nOptions:\n\t- http: Plain HTTP server\n\t- https: HTTPS server\n\t- ws: WebSocket server'
        },
        {
            label: "port",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "port: ",
            detail: 'Listen port [number, 1-65535]',
            documentation: 'Port number the mock server will listen on.\nExample: port: 3000'
        },
        {
            label: "connection",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "connection:\n\tmode: tls\n\tcert: ./certs/server.crt\n\tkey: ./certs/server.key",
            detail: 'Connection security [object]',
            documentation: 'Connection security configuration. mode can be plain, tls, or mtls. cert, key, and client_ca are file paths resolved relative to the server .mmt file. TLS can use built-in self-signed certs when cert/key are omitted. mTLS requires client_ca.\nExample:\nconnection:\n  mode: mtls\n  cert: ./certs/server.crt\n  key: ./certs/server.key\n  client_ca: ./certs/ca.crt'
        },
        {
            label: "cors",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cors: true",
            detail: 'Enable CORS [boolean]',
            documentation: 'When true, adds Access-Control-Allow-Origin: * and related CORS headers to all responses.'
        },
        {
            label: "delay",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "delay: ",
            detail: 'Global response delay [number, ms]',
            documentation: 'Global response delay in milliseconds applied to all endpoints. Can be overridden per endpoint.\nExample: delay: 200'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Global response headers [object]',
            documentation: 'Default response headers applied to all endpoints. Per-endpoint headers are merged on top.\nExample:\nheaders:\n  X-Powered-By: multimeter-mock'
        },
        {
            label: "endpoints",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "endpoints:\n\t- path: /\n\t  status: 200\n\t  body: ",
            detail: 'Endpoint definitions [array]',
            documentation: 'Array of endpoint definitions. First matching endpoint wins.\nEach endpoint defines a path, optional method/match, and a response (status, headers, body).\nExample:\nendpoints:\n  - path: /users\n    method: get\n    status: 200\n    format: json\n    body:\n      users: []'
        },
        {
            label: "proxy",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "proxy: ",
            detail: 'Proxy URL for unmatched requests [string]',
            documentation: 'Forward unmatched requests to this URL. Useful for partial mocking.\nExample: proxy: https://test.mmt.dev'
        },
        {
            label: "fallback",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "fallback:\n\tstatus: 404\n\tbody: ",
            detail: 'Default response for unmatched routes [object]',
            documentation: 'Response returned when no endpoint matches and no proxy is configured.\nExample:\nfallback:\n  status: 404\n  format: json\n  body:\n    error: "Not found"'
        },
    ];
    const mockEndpointSuggestions = [
        {
            label: "method",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "method: ",
            detail: 'HTTP method [string]',
            documentation: 'HTTP method to match. If omitted, matches any method.\nOptions: get, post, put, delete, patch, head, options'
        },
        {
            label: "path",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "path: ",
            detail: 'URL path pattern [string]',
            documentation: 'URL path to match. Supports Express-style parameters.\nExamples:\n  path: /users\n  path: /users/:id\n  path: /files/:folder/:name'
        },
        {
            label: "name",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "name: ",
            detail: 'Endpoint name [string]',
            documentation: 'Optional name for this endpoint. Callers can select it via the x-mock-example header.\nExample: name: admin-user'
        },
        {
            label: "match",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "match:\n\t",
            detail: 'Conditional matching [object]',
            documentation: 'Additional match criteria beyond method+path. Supports partial body, headers, and query matching.\nExample:\nmatch:\n  headers:\n    Authorization: Bearer admin-token\n  query:\n    page: "1"'
        },
        {
            label: "status",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "status: ",
            detail: 'HTTP status code [number, 100-599]',
            documentation: 'Response status code. Defaults to 200.\nExample: status: 201'
        },
        {
            label: "format",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "format: ",
            detail: 'Response format [json, xml, text]',
            documentation: 'Response body format. Auto-detected from body if not specified.'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Response headers [object]',
            documentation: 'Response headers for this endpoint. Merged with global headers.\nExample:\nheaders:\n  Cache-Control: no-cache'
        },
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body: ",
            detail: 'Response body [any]',
            documentation: 'Response body content. Supports JSON objects, strings, or any YAML value.\nTokens like <<r:uuid>>, <<c:timestamp>>, <<e:VAR>> are resolved at runtime.\n' +
                `Echo request data with \${url.id}, \${body.name}, \${header.authorization}, or \${query.page}.`
        },
        {
            label: "delay",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "delay: ",
            detail: 'Response delay [number, ms]',
            documentation: 'Per-endpoint response delay in milliseconds. Overrides the global delay.\nExample: delay: 500'
        },
        {
            label: "reflect",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "reflect: true",
            detail: 'Echo request body [boolean]',
            documentation: 'When true, echoes the request body back as the response body. Useful for testing.'
        },
    ];
    const mockMatchSuggestions = [
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body:\n\t",
            detail: 'Partial body match [object]',
            documentation: 'Partial JSON match against the request body. All specified keys must match (deep partial).\nExample:\nmatch:\n  body:\n    action: create'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Header match [object]',
            documentation: 'Match specific request headers (case-insensitive values).\nExample:\nmatch:\n  headers:\n    Authorization: Bearer admin-token'
        },
        {
            label: "query",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "query:\n\t",
            detail: 'Query parameter match [object]',
            documentation: 'Match specific query string parameters.\nExample:\nmatch:\n  query:\n    page: "1"\n    sort: name'
        },
    ];
    const mockConnectionSuggestions = [
        {
            label: "mode",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "mode: tls",
            detail: 'Connection mode [plain, tls, mtls]',
            documentation: 'plain is the default. tls starts an HTTPS server. mtls starts an HTTPS server and requires client_ca.'
        },
        {
            label: "cert",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cert: ",
            detail: 'Certificate path [string]',
            documentation: 'Optional path to the server certificate file (PEM format). If omitted for TLS, Multimeter uses built-in self-signed certs.\nExample: cert: ./certs/server.crt'
        },
        {
            label: "key",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "key: ",
            detail: 'Private key path [string]',
            documentation: 'Optional path to the server private key file (PEM format). Must be provided with cert.\nExample: key: ./certs/server.key'
        },
        {
            label: "client_ca",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "client_ca: ",
            detail: 'CA certificate path [string]',
            documentation: 'Path to the CA certificate used to verify client certificates. Required when mode is mtls.\nExample: client_ca: ./certs/ca.pem'
        },
    ];
    const mockFallbackSuggestions = [
        {
            label: "status",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "status: ",
            detail: 'Fallback status code [number]',
            documentation: 'Status code for unmatched routes. Defaults to 404.\nExample: status: 404'
        },
        {
            label: "format",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "format: ",
            detail: 'Fallback format [json, xml, text]',
            documentation: 'Response format for the fallback response.'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Fallback headers [object]',
            documentation: 'Headers returned with the fallback response.'
        },
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body: ",
            detail: 'Fallback body [any]',
            documentation: 'Body content for the fallback response.\nExample:\nfallback:\n  body:\n    error: "Not found"'
        },
    ];
    // Sibling property suggestions for step list items (shown without leading dash)
    const callSiblings = [
        { label: 'id', kind: monaco.languages.CompletionItemKind.Property, insertText: 'id: ', detail: 'Capture call result', documentation: 'Variable name to capture the call output.\nExample:\n- call: login\n  id: loginResult' },
        { label: 'title', kind: monaco.languages.CompletionItemKind.Property, insertText: 'title: ', detail: 'Call step title', documentation: 'Short summary shown inline in reports/UI.\nExample:\n- call: login\n  title: Authenticate user' },
        { label: 'inputs', kind: monaco.languages.CompletionItemKind.Property, insertText: 'inputs:\n\t', detail: 'Override call inputs', documentation: 'Key-value inputs to pass to the called API/test.\nExample:\n- call: login\n  inputs:\n    username: alice' },
        { label: 'expect', kind: monaco.languages.CompletionItemKind.Property, insertText: 'expect:\n\t', detail: 'Soft output validation (continue on fail)', documentation: 'Map of output field names to expected values (non-throwing).\nDefault operator is ==.\nExamples:\n- call: login\n  expect:\n    status_code: 200\n    token: != null\n\nWith explicit operator:\n  expect:\n    status_code: == 200\n\nMultiple checks on same field:\n  expect:\n    status_code:\n      - == 200\n      - != 500' },
        { label: 'require', kind: monaco.languages.CompletionItemKind.Property, insertText: 'require:\n\t', detail: 'Hard output validation (stop on fail)', documentation: 'Same map shape as expect, but failures stop the test (like assert).\nExpect and require share one report box; soft fails continue, hard fails stop.\nExample:\n- call: login\n  expect:\n    status_code: 200\n  require:\n    token: != null' },
        { label: 'debug', kind: monaco.languages.CompletionItemKind.Property, insertText: 'debug: ', detail: 'Debug output inspection', documentation: 'Inspect call outputs for debugging (not included in exports).\nUse `debug: true` to show all outputs, or specify fields:\n\nExample (all outputs):\n- call: login\n  debug: true\n\nExample (specific fields):\n- call: login\n  debug:\n    status_code: 200\n    body.token: != null' },
        { label: 'report', kind: monaco.languages.CompletionItemKind.Property, insertText: 'report: ', detail: 'Report level', documentation: 'Controls when expect/require results are reported.\nValues: all, fails, none\nOr object form:\n  report:\n    internal: all\n    external: fails' },
    ];
    const httpSiblings = [
        { label: 'id', kind: monaco.languages.CompletionItemKind.Property, insertText: 'id: ', detail: 'Capture HTTP result', documentation: 'Variable name to capture the HTTP step output.\nExample:\n- http: https://test.mmt.dev/echo\n  id: users' },
        { label: 'title', kind: monaco.languages.CompletionItemKind.Property, insertText: 'title: ', detail: 'HTTP step title', documentation: 'Short summary shown inline in reports/UI.\nExample:\n- http: https://test.mmt.dev/echo\n  title: Fetch users' },
        { label: 'method', kind: monaco.languages.CompletionItemKind.Property, insertText: 'method: ', detail: 'HTTP method', documentation: 'HTTP method for this request. Defaults to post when body is set, otherwise get.\nExample: method: post' },
        { label: 'timeout', kind: monaco.languages.CompletionItemKind.Property, insertText: 'timeout: 5000', detail: 'Request timeout override [number, ms]', documentation: 'Overrides the default network timeout for this HTTP step only, in milliseconds.\nExample: timeout: 5000' },
        { label: 'format', kind: monaco.languages.CompletionItemKind.Property, insertText: 'format: ', detail: 'Body format', documentation: 'Request and response format.\nScalar: none (request only), json, xml, xmle, text, html, urlencoded, binary, multipart\nOr choose request/response to set them separately:\nformat:\n  request: json\n  response: auto' },
        { label: 'query', kind: monaco.languages.CompletionItemKind.Property, insertText: 'query:\n\t', detail: 'Query parameters', documentation: 'Query parameters for this request.\nExample:\nquery:\n  page: "1"' },
        { label: 'headers', kind: monaco.languages.CompletionItemKind.Property, insertText: 'headers:\n\t', detail: 'Request headers', documentation: 'Headers for this request.\nExample:\nheaders:\n  Authorization: Bearer <<e:token>>' },
        { label: 'body', kind: monaco.languages.CompletionItemKind.Property, insertText: 'body: ', detail: 'Request body', documentation: 'Request body for post, put, or patch requests.' },
        { label: 'outputs', kind: monaco.languages.CompletionItemKind.Property, insertText: 'outputs:\n\t', detail: 'Output extraction', documentation: 'Map output names to extraction paths.\nExample:\noutputs:\n  token: body.token' },
        { label: 'expect', kind: monaco.languages.CompletionItemKind.Property, insertText: 'expect:\n\t', detail: 'Soft response validation (continue on fail)', documentation: 'Map of response fields to expected values (non-throwing).\nExample:\nexpect:\n  status: 200\n  body.ok: true' },
        { label: 'require', kind: monaco.languages.CompletionItemKind.Property, insertText: 'require:\n\t', detail: 'Hard response validation (stop on fail)', documentation: 'Same map shape as expect, but failures stop the test.\nExample:\nrequire:\n  status: 200' },
        { label: 'debug', kind: monaco.languages.CompletionItemKind.Property, insertText: 'debug: ', detail: 'Debug output inspection', documentation: 'Inspect HTTP outputs for debugging.\nUse debug: true to show all outputs.' },
        { label: 'report', kind: monaco.languages.CompletionItemKind.Property, insertText: 'report: ', detail: 'Report level', documentation: 'Controls when expect/require results are reported.\nValues: all, fails, none' },
    ];
    const checkAssertSiblings = [
        { label: 'title', kind: monaco.languages.CompletionItemKind.Property, insertText: 'title: ', detail: 'Check title', documentation: 'Short summary shown inline in reports/UI.' },
        { label: 'details', kind: monaco.languages.CompletionItemKind.Property, insertText: 'details: ', detail: 'Check details', documentation: 'Long description shown in the details panel.' },
        { label: 'report', kind: monaco.languages.CompletionItemKind.Property, insertText: 'report: ', detail: 'Report level', documentation: 'Controls when check/assert results are reported.\nValues: all, fails, none\nOr object form: { internal: all, external: fails }' },
    ];
    const ifSiblings = [
        { label: 'steps', kind: monaco.languages.CompletionItemKind.Property, insertText: 'steps:\n\t', detail: 'Conditional steps', documentation: 'Steps to execute when the condition is true.' },
        { label: 'else', kind: monaco.languages.CompletionItemKind.Property, insertText: 'else:\n\t', detail: 'Else steps', documentation: 'Steps to execute when the condition is false.' },
    ];
    const forRepeatSiblings = [
        { label: 'steps', kind: monaco.languages.CompletionItemKind.Property, insertText: 'steps:\n\t', detail: 'Loop body steps', documentation: 'Steps to execute in each iteration.' },
    ];
    const dataSiblings = [
        { label: 'id', kind: monaco.languages.CompletionItemKind.Property, insertText: 'id: ', detail: 'Data variable name', documentation: 'Variable name to access loaded data in subsequent steps.' },
    ];
    const judgeSiblings = [
        { label: 'id', kind: monaco.languages.CompletionItemKind.Property, insertText: 'id: ', detail: 'Capture judge result', documentation: `Variable for the judge result (\${id.passed}, \${id.checks}, \${id.criteria}).` },
        { label: 'title', kind: monaco.languages.CompletionItemKind.Property, insertText: 'title: ', detail: 'Judge step title', documentation: 'Label shown in reports.' },
        { label: 'context', kind: monaco.languages.CompletionItemKind.Property, insertText: 'context:\n\tactual: ', detail: 'Data for the judge', documentation: 'Flexible map (actual, expected, policy, retrievedContext, …).' },
        { label: 'expect', kind: monaco.languages.CompletionItemKind.Property, insertText: 'expect:\n\tanswerRelevance: 0.8\n\tsemanticSimilarity: 0.9\n\tcriteria:\n\t\t- ', detail: 'Soft evaluation (continue on fail)', documentation: `Metrics + optional criteria. Soft: report and continue. Built-ins: ${builtinJudgeIds}.` },
        { label: 'require', kind: monaco.languages.CompletionItemKind.Property, insertText: 'require:\n\tcontextFaithfulness: 0.5\n\tsemanticSimilarity: 0.5\n', detail: 'Hard evaluation (stop on fail)', documentation: 'Metrics + optional criteria. Hard: report and stop the test.' },
        { label: 'report', kind: monaco.languages.CompletionItemKind.Property, insertText: 'report: ', detail: 'Report level', documentation: 'all | fails | none (or internal/external object).' },
    ];
    const judgeEvalSiblings = [
        ...builtinJudgeEvalRows.map(row => ({
            label: row.id,
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: row.insertText,
            detail: row.detail,
            documentation: `${row.documentation} Soft under expect:, hard under require:.`,
        })),
        { label: 'criteria', kind: monaco.languages.CompletionItemKind.Property, insertText: 'criteria:\n\t- ', detail: 'Free-text criteria', documentation: 'Natural-language requirements. Soft under expect:, hard under require:.' },
    ];
    const judgeContextSiblings = [
        { label: 'actual', kind: monaco.languages.CompletionItemKind.Property, insertText: 'actual: ', detail: 'Text under evaluation', documentation: 'Primary response / reply text for the judge.' },
        { label: 'expected', kind: monaco.languages.CompletionItemKind.Property, insertText: 'expected: ', detail: 'Reference text', documentation: 'Optional expected / golden answer (semanticSimilarity, factuality).' },
        { label: 'policy', kind: monaco.languages.CompletionItemKind.Property, insertText: 'policy: ', detail: 'Policy text', documentation: 'Optional policy or rules (contextFaithfulness, factuality).' },
        { label: 'question', kind: monaco.languages.CompletionItemKind.Property, insertText: 'question: ', detail: 'User question', documentation: 'Optional original question / prompt (answerRelevance).' },
        { label: 'retrievedContext', kind: monaco.languages.CompletionItemKind.Property, insertText: 'retrievedContext: ', detail: 'RAG context', documentation: 'Optional retrieved context (contextFaithfulness).' },
    ];
    const stepReportSuggestions = [
        { label: 'internal', kind: monaco.languages.CompletionItemKind.Property, insertText: 'internal: ', detail: 'Report level when running directly', documentation: 'Report level when the test is run directly.\nValues: all (default), fails, none' },
        { label: 'external', kind: monaco.languages.CompletionItemKind.Property, insertText: 'external: ', detail: 'Report level when imported/suite', documentation: 'Report level when the test is imported or run as part of a suite.\nValues: all, fails (default), none' },
    ];
    const reportLevelValues = [
        { label: 'all', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'all', detail: 'Report all', documentation: 'Report both passed and failed checks/asserts.' },
        { label: 'fails', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'fails', detail: 'Report failures only', documentation: 'Only report failed checks/asserts (default for external runs).' },
        { label: 'none', kind: monaco.languages.CompletionItemKind.EnumMember, insertText: 'none', detail: 'No reporting', documentation: 'Suppress all check/assert reporting.' },
    ];

    const graphqlSuggestions = [
        {
            label: "operation",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "operation: |\n\t\t",
            detail: 'GraphQL query/mutation string (required)',
            documentation: 'The GraphQL query, mutation, or subscription string.\nExample:\noperation: |\n  query GetUsers($limit: Int) {\n    users(limit: $limit) { id name email }\n  }',
        },
        {
            label: "variables",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "variables:\n\t\t",
            detail: 'GraphQL variables [object]',
            documentation: 'Variables passed to the GraphQL operation.\nExample:\nvariables:\n  limit: 10\n  offset: 0',
        },
        {
            label: "operationName",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "operationName: ",
            detail: 'Named operation selector [string]',
            documentation: 'Selects the named operation when the operation string contains multiple queries/mutations.\nExample: operationName: GetUsers',
        },
    ];

    const grpcSuggestions = [
        {
            label: "proto",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "proto: ",
            detail: 'Proto file path or "reflect" [string]',
            documentation: 'Path to .proto file for service definition, or "reflect" to use gRPC server reflection (default: reflect).\nExample: proto: ./protos/greeter.proto',
        },
        {
            label: "service",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "service: ",
            detail: 'Fully-qualified service name (required) [string]',
            documentation: 'The fully-qualified gRPC service name including package.\nExample: service: helloworld.Greeter',
        },
        {
            label: "method",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "method: ",
            detail: 'RPC method name (required) [string]',
            documentation: 'The RPC method name to call.\nExample: method: SayHello',
        },
        {
            label: "stream",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "stream: ",
            detail: 'Streaming mode [server|client|bidi]',
            documentation: 'The streaming mode for the RPC call.\nOptions:\n\t- server: Server-side streaming\n\t- client: Client-side streaming\n\t- bidi: Bidirectional streaming\nOmit for unary (request-response) calls.',
        },
        {
            label: "message",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "message:\n\t\t",
            detail: 'Request message [object]',
            documentation: 'The request message object to send to the gRPC service.\nExample:\nmessage:\n  name: "World"\n  greeting: "Hello"',
        },
    ];

    const keySuggestionsByParent: Record<string, any[]> = {
        root: rootSuggestions,
        general: variablesSuggestions,
        api: apiSuggestions,
        test: testSuggestions,
        suite: suiteSuggestions,
        doc: docSuggestions,
        loadtest: loadtestSuggestions,
        report: reportSuggestions,
        mock: mockSuggestions,
        judge: judgeSuggestions,
        engine: engineValueSuggestions,
        'suite-mode': [
            {
                label: 'sequential',
                kind: monaco.languages.CompletionItemKind.EnumMember,
                insertText: ' sequential',
                detail: 'Run suite items one after another',
                documentation: 'Each item waits for the previous one, as if then sat between every item. then is not allowed.',
                sortText: '0sequential',
            },
            {
                label: 'parallel',
                kind: monaco.languages.CompletionItemKind.EnumMember,
                insertText: ' parallel',
                detail: 'Default suite mode',
                documentation: 'Items in a group run together. Use then to start the next group.',
                sortText: '1parallel',
            },
        ],
        services: servicesSuggestions,
        html: htmlSuggestions,
        env: envSuggestions,
        setting: envSettingSuggestions,
        http: envHttpSettingSuggestions,
        certificates: envCertificatesSuggestions,
        clients: envCaClientSuggestions,
        type: typeSuggestions,
        examples: exampleSuggestions,
        steps: stepsSuggestions,
        stages: stageSuggestions,
        protocol: protocolSuggestion,
        method: methodSuggestions,
        auth: authSuggestions,
        'auth-type': authTypeSuggestions,
        format: formatSuggestion,
        'format-value': formatRequestValueSuggestion,
        'format-response-value': formatResponseValueSuggestion,
        'format-keys': formatKeySuggestions,
        graphql: graphqlSuggestions,
        grpc: grpcSuggestions,
        outputs: outputsSuggestions,
        check: checkAssertObjectKeySuggestions,
        assert: checkAssertObjectKeySuggestions,
        operator: operatorValueSuggestions,
        endpoints: mockEndpointSuggestions,
        match: mockMatchSuggestions,
        connection: mockConnectionSuggestions,
        fallback: mockFallbackSuggestions,
        'step-call': callSiblings,
        'step-http': httpSiblings,
        'step-check': checkAssertSiblings,
        'step-assert': checkAssertSiblings,
        'step-if': ifSiblings,
        'step-for': forRepeatSiblings,
        'step-repeat': forRepeatSiblings,
        'step-data': dataSiblings,
        'step-judge': judgeSiblings,
        'judge-eval': judgeEvalSiblings,
        'judge-context': judgeContextSiblings,
        'step-report': stepReportSuggestions,
        'report-level': reportLevelValues,
        'expect-value': expectValueOperatorSuggestions,
    };

    return keySuggestionsByParent;
}