import {builtinJudgeCheckIdsCsv, builtinJudgeEvalSuggestions} from 'mmt-core/judge/judgeChecks';
import {buildOperatorSuggestions, operatorListText} from './operatorSuggestions';

export function buildStepKeySuggestions(monaco: any) {
    const builtinJudgeIds = builtinJudgeCheckIdsCsv();
    const builtinJudgeEvalRows = builtinJudgeEvalSuggestions();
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

    return {
        stepsSuggestions,
        checkAssertObjectKeySuggestions,
        operatorValueSuggestions,
        expectValueOperatorSuggestions,
        callSiblings,
        httpSiblings,
        checkAssertSiblings,
        ifSiblings,
        forRepeatSiblings,
        dataSiblings,
        judgeSiblings,
        judgeEvalSiblings,
        judgeContextSiblings,
        stepReportSuggestions,
        reportLevelValues,
    };
}
