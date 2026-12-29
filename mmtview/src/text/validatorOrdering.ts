import {ROOT_KEY_ORDER} from 'mmt-core/parse/mmtFormatAst';
import {offsetToLineNumber} from './validatorShared';
import {extractRootKeyInfo} from './validatorLines';
import type {OrderingIssue, ProblemEntry} from './validatorTypes';

export function getCanonicalOrder(docType: string | null): string[] | null {
  if (!docType) {
    return null;
  }
  if (docType === "report") {
    return [
      "type",
      "kind",
      "name",
      "overview",
      "checks",
      "cancelled",
      "test",
      "config",
      "latency",
      "http",
      "thresholds",
      "errors",
      "snapshots",
      "timestamp",
      "duration",
      "summary",
      "suites",
    ];
  }
  const order = ROOT_KEY_ORDER[docType];
  return order ? [...order] : null;
}

export function detectOrderingIssue(doc: any, content: string, expectedOrder: string[]): OrderingIssue | null {
  const orderMap = new Map<string, number>();
  expectedOrder.forEach((key, idx) => orderMap.set(key, idx));
  const keys = extractRootKeyInfo(doc, content);
  let lastIdx = -1;
  let lastKey: string | undefined;
  for (const entry of keys) {
    if (!orderMap.has(entry.key)) {
      continue;
    }
    const currentIdx = orderMap.get(entry.key) ?? 0;
    if (currentIdx < lastIdx) {
      const message = lastKey
        ? `'${entry.key}' should appear before '${lastKey}' to follow the canonical order. Use Format Document (Shift+Alt+F) to fix it.`
        : `'${entry.key}' is out of order. Use Format Document (Shift+Alt+F) to fix it.`;
      return { line: entry.line, key: entry.key, prevKey: lastKey, message };
    }
    lastIdx = currentIdx;
    lastKey = entry.key;
  }
  return null;
}

/**
 * Canonical key orders for step types (must match core/testParsePack).
 */
const STEP_KEY_ORDER: Record<string, string[]> = {
  call:   ['call', 'id', 'title', 'inputs', 'outputs', 'expect', 'require', 'debug', 'report'],
  http:   ['http', 'id', 'title', 'query', 'method', 'timeout', 'format', 'headers', 'body', 'outputs', 'expect', 'require', 'debug', 'report'],
  check:  ['check', 'title', 'details', 'report'],
  assert: ['assert', 'title', 'details', 'report'],
  judge:  ['judge', 'id', 'title', 'context', 'expect', 'require', 'report'],
  if:     ['if', 'steps', 'else'],
  for:    ['for', 'steps'],
  repeat: ['repeat', 'steps'],
  delay:  ['delay'],
  js:     ['js'],
  print:  ['print'],
  run:    ['run'],
  set:    ['set'],
  var:    ['var'],
  const:  ['const'],
  let:    ['let'],
  data:   ['data'],
  setenv: ['setenv'],
};
const CHECK_ASSERT_VALUE_ORDER = ['title', 'actual', 'operator', 'expected', 'report', 'details'];
const STAGE_KEY_ORDER = ['id', 'title', 'condition', 'after', 'steps'];
const SERVER_ENDPOINT_KEY_ORDER = ['method', 'path', 'name', 'match', 'status', 'format', 'headers', 'body', 'delay', 'reflect', 'messages'];

/** Detect the step type from a YAML map node's key-value pairs. */
function detectStepTypeFromPairs(pairs: any[]): string | null {
  const stepTypes = Object.keys(STEP_KEY_ORDER);
  for (const pair of pairs) {
    const k = pair?.key?.value;
    if (typeof k === 'string' && stepTypes.includes(k)) {
      return k;
    }
  }
  return null;
}

/** Check if a map node's keys are out of canonical order, returning the first issue. */
function detectKeysOutOfOrder(
  pairs: any[],
  expectedOrder: string[],
  content: string,
  contextLabel: string
): OrderingIssue | null {
  const orderMap = new Map<string, number>();
  expectedOrder.forEach((key, idx) => orderMap.set(key, idx));
  let lastIdx = -1;
  let lastKey: string | undefined;
  for (const pair of pairs) {
    const key = pair?.key?.value;
    if (typeof key !== 'string' || !orderMap.has(key)) {
      continue;
    }
    const currentIdx = orderMap.get(key) ?? 0;
    if (currentIdx < lastIdx) {
      const offset = Array.isArray(pair?.key?.range) ? pair.key.range[0] : undefined;
      const line = typeof offset === 'number' ? offsetToLineNumber(content, offset) : 1;
      const message = lastKey
        ? `${contextLabel}: '${key}' should appear before '${lastKey}'. Use Format Document (Shift+Alt+F) to fix it.`
        : `${contextLabel}: '${key}' is out of order. Use Format Document (Shift+Alt+F) to fix it.`;
      return { line, key, prevKey: lastKey, message };
    }
    lastIdx = currentIdx;
    lastKey = key;
  }
  return null;
}

/**
 * Recursively detect ordering issues within step-level items.
 * Returns the first issue found, or null.
 */
function detectStepLevelOrderingIssue(seqItems: any[], content: string): OrderingIssue | null {
  for (const stepNode of seqItems) {
    const pairs: any[] = Array.isArray(stepNode?.items) ? stepNode.items : [];
    if (pairs.length === 0) {
      continue;
    }

    const stepType = detectStepTypeFromPairs(pairs);
    if (!stepType) {
      continue;
    }

    // Check step-level key order
    const stepOrder = STEP_KEY_ORDER[stepType];
    if (stepOrder && stepOrder.length > 1) {
      const issue = detectKeysOutOfOrder(pairs, stepOrder, content, `Step '${stepType}'`);
      if (issue) {
        return issue;
      }
    }

    // For check/assert with object-form value, check inner key order
    if (stepType === 'check' || stepType === 'assert') {
      const mainPair = pairs.find((p: any) => p?.key?.value === stepType);
      const innerPairs: any[] = Array.isArray(mainPair?.value?.items) ? mainPair.value.items : [];
      if (innerPairs.length > 1) {
        const issue = detectKeysOutOfOrder(innerPairs, CHECK_ASSERT_VALUE_ORDER, content, `${stepType} fields`);
        if (issue) {
          return issue;
        }
      }
    }

    // Recurse into nested steps
    const nestedStepsPair = pairs.find((p: any) => p?.key?.value === 'steps');
    const nestedSeq: any[] = Array.isArray(nestedStepsPair?.value?.items) ? nestedStepsPair.value.items : [];
    if (nestedSeq.length) {
      const issue = detectStepLevelOrderingIssue(nestedSeq, content);
      if (issue) {
        return issue;
      }
    }

    // Recurse into else branch
    const elsePair = pairs.find((p: any) => p?.key?.value === 'else');
    const elseSeq: any[] = Array.isArray(elsePair?.value?.items) ? elsePair.value.items : [];
    if (elseSeq.length) {
      const issue = detectStepLevelOrderingIssue(elseSeq, content);
      if (issue) {
        return issue;
      }
    }
  }
  return null;
}

/** Detect ordering issues inside stages (stage-level keys and their nested steps). */
function detectStageOrderingIssue(stagesSeq: any[], content: string): OrderingIssue | null {
  for (const stageNode of stagesSeq) {
    const pairs: any[] = Array.isArray(stageNode?.items) ? stageNode.items : [];
    if (pairs.length > 1) {
      const issue = detectKeysOutOfOrder(pairs, STAGE_KEY_ORDER, content, 'Stage');
      if (issue) {
        return issue;
      }
    }
    // Check nested steps within the stage
    const stepsPair = pairs.find((p: any) => p?.key?.value === 'steps');
    const stepsSeq: any[] = Array.isArray(stepsPair?.value?.items) ? stepsPair.value.items : [];
    if (stepsSeq.length) {
      const issue = detectStepLevelOrderingIssue(stepsSeq, content);
      if (issue) {
        return issue;
      }
    }
  }
  return null;
}

/**
 * Detect the first step-level or stage-level ordering issue in a test document.
 */
export function detectTestStepOrderingIssue(doc: any, content: string): OrderingIssue | null {
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];

  // Check steps
  const stepsPair = rootItems.find((item: any) => item?.key?.value === 'steps');
  if (stepsPair?.value?.items) {
    const stepsSeq: any[] = Array.isArray(stepsPair.value.items) ? stepsPair.value.items : [];
    const issue = detectStepLevelOrderingIssue(stepsSeq, content);
    if (issue) {
      return issue;
    }
  }

  // Check stages
  const stagesPair = rootItems.find((item: any) => item?.key?.value === 'stages');
  if (stagesPair?.value?.items) {
    const stagesSeq: any[] = Array.isArray(stagesPair.value.items) ? stagesPair.value.items : [];
    const issue = detectStageOrderingIssue(stagesSeq, content);
    if (issue) {
      return issue;
    }
  }

  return null;
}

/**
 * Detect the first endpoint-level ordering issue in a server document.
 */
function detectServerEndpointOrderingIssue(doc: any, content: string): OrderingIssue | null {
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const endpointsPair = rootItems.find((item: any) => item?.key?.value === 'endpoints');
  if (!endpointsPair?.value?.items) {
    return null;
  }
  const endpointsSeq: any[] = Array.isArray(endpointsPair.value.items) ? endpointsPair.value.items : [];
  for (const epNode of endpointsSeq) {
    const pairs: any[] = Array.isArray(epNode?.items) ? epNode.items : [];
    if (pairs.length > 1) {
      const issue = detectKeysOutOfOrder(pairs, SERVER_ENDPOINT_KEY_ORDER, content, 'Endpoint');
      if (issue) {
        return issue;
      }
    }
  }
  return null;
}

/** Canonical example entry key order (must match core/mmtFormatAst EXAMPLE_KEY_ORDER). */
export const API_EXAMPLE_KEY_ORDER = [
  'id', 'title', 'name', 'description', 'inputs', 'outputs', 'expect',
];

/**
 * Detect the first example-entry ordering issue in an API document.
 */
function detectApiExampleOrderingIssue(doc: any, content: string): OrderingIssue | null {
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const examplesPair = rootItems.find((item: any) => item?.key?.value === 'examples');
  if (!examplesPair?.value?.items) {
    return null;
  }
  const examplesSeq: any[] = Array.isArray(examplesPair.value.items) ? examplesPair.value.items : [];
  for (const exNode of examplesSeq) {
    const pairs: any[] = Array.isArray(exNode?.items) ? exNode.items : [];
    if (pairs.length > 1) {
      const issue = detectKeysOutOfOrder(pairs, API_EXAMPLE_KEY_ORDER, content, 'Example');
      if (issue) {
        return issue;
      }
    }
  }
  return null;
}

const VALID_REPORT_ROOT_KEYS = new Set(getCanonicalOrder('report') ?? []);

export function findReportUnknownRootKeyProblems(
  yamlDoc: any,
  content: string,
  docType: string | null,
): ProblemEntry[] {
  if (docType !== 'report' || !yamlDoc || !content.trim()) {
    return [];
  }
  return extractRootKeyInfo(yamlDoc, content)
    .filter(entry => !VALID_REPORT_ROOT_KEYS.has(entry.key))
    .map(entry => ({
      message: entry.key === 'steps'
        ? 'Report files do not have a root "steps" field. Use "checks" (nested step entries live under test rows).'
        : `Unknown report field "${entry.key}". Reports use overview and checks — see docs/files/report/reference.md.`,
      severity: 'warning' as const,
      line: entry.line,
      column: 1,
    }));
}

export function computeOrderingMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null
): { markers: any[]; problems: ProblemEntry[] } {
  const expectedOrder = getCanonicalOrder(docType);
  if (!expectedOrder || !content.trim() || !model || !yamlDoc) {
    return { markers: [], problems: [] };
  }

  const reportKeyProblems = findReportUnknownRootKeyProblems(yamlDoc, content, docType);

  // Check root-level key ordering first
  const issue = detectOrderingIssue(yamlDoc, content, expectedOrder);

  // If no root-level issue, check step/stage-level ordering for test documents
  const stepIssue = !issue && docType === 'test'
    ? detectTestStepOrderingIssue(yamlDoc, content)
    : null;

  // If no root-level issue, check endpoint-level ordering for server documents
  const endpointIssue = !issue && !stepIssue && docType === 'server'
    ? detectServerEndpointOrderingIssue(yamlDoc, content)
    : null;

  // If no root-level issue, check example-entry ordering for API documents
  const exampleIssue = !issue && !stepIssue && !endpointIssue && docType === 'api'
    ? detectApiExampleOrderingIssue(yamlDoc, content)
    : null;

  const effectiveIssue = issue || stepIssue || endpointIssue || exampleIssue;

  const markers = [
    ...reportKeyProblems.map(problem => ({
      startLineNumber: problem.line ?? 1,
      startColumn: 1,
      endLineNumber: problem.line ?? 1,
      endColumn: model.getLineMaxColumn(problem.line ?? 1),
      message: problem.message,
      severity: monaco.MarkerSeverity.Warning,
    })),
    ...(effectiveIssue
      ? [
          {
            startLineNumber: effectiveIssue.line,
            startColumn: 1,
            endLineNumber: effectiveIssue.line,
            endColumn: model.getLineMaxColumn(effectiveIssue.line),
            message: effectiveIssue.message,
            severity: monaco.MarkerSeverity.Warning,
          },
        ]
      : []),
  ];

  return {
    markers,
    problems: [
      ...reportKeyProblems,
      ...(effectiveIssue
        ? [{ message: effectiveIssue.message, severity: "warning" as const, line: effectiveIssue.line, column: 1 }]
        : []),
    ],
  };
}
