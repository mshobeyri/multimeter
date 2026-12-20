import {APIData} from '../data/APIData';
import {resolveApiHttpMethod} from '../network/apiMethod';
import {apiToJSfunc} from './JSerAPI';
import {
  durationToJsMsExpr,
  indentLines,
  PARSE_DURATION_JS_FN,
  parseDurationString,
  toInputsParams,
} from './JSerHelper';
import {Comparison, ComparisonObject, comparisonOperatorPattern, DEFAULT_FUZZY_PERCENT, ExpectMap, ExpectValue, getTimeOperatorBase, getTimeOperatorVelocity, isExpectMultiCheckArray, isFuzzyPercentOperator, isFuzzyPercentSelectOperator, isQuotedExpectLiteral, isTimeAnyOperator, normalizeReportConfig, ReportConfig, ReportLevel, ScalarExpectValue, splitCheckOperatorPrefix, TestData, TestFlowAssert, TestFlowCall, TestFlowCheck, TestFlowCondition, TestFlowHttp, TestFlowJudge, TestFlowLoop, TestFlowRepeat, TestFlowRun, TestFlowStages, TestFlowStep, TestFlowSteps, unquoteExpectLiteral} from '../data/TestData';
import {getTestFlowStepType} from '../parse/testParsePack';
import {DEFAULT_OUTPUT_KEYS} from '../extract/outputExtractor';
import {isLiteralTokenValue, unwrapLiteralToken} from '../tokens/literalToken';
import {isOmitSentinel, normalizeOmitToNull, OMIT_KEYWORD, OMIT_SENTINEL} from '../tokens/omitKeyword';
import {replaceEnvTokensToJs, replaceOutputTokensToJs, rewriteOutputSetKey, toTemplateValueJs, toTemplateWithEnvVars, unwrapWholeValueDollarRef} from '../tokens/variableReplacer';
import * as YAML from 'yaml';

function randomName(): string {
  // Generate a random stage name like "stage_xxxxx"
  return 'stage_' + Math.random().toString(36).substr(2, 8);
}

const toTemplateWithVars = toTemplateWithEnvVars;

function jsTokenOptions(knownInputNames?: ReadonlySet<string>) {
  return knownInputNames ? {knownInputNames} : undefined;
}
const DEFAULT_OUTPUT_KEY_SET = new Set(DEFAULT_OUTPUT_KEYS);

/** Parse a comparison string "actual operator expected" where either side may contain spaces. */
export const parseComparisonParts = (comp: string): { actual: string; operator: string; expected: string } | null => {
  const trimmed = comp.trim();
  const operatorRe = new RegExp(`(?:^|\\s)(${comparisonOperatorPattern()})(?=\\s|$)`, 'g');
  let match: RegExpExecArray | null;
  while ((match = operatorRe.exec(trimmed))) {
    const operator = match[1];
    const operatorStart = match.index + match[0].length - operator.length;
    const actual = trimmed.slice(0, operatorStart).trim();
    if (!actual) {
      continue;
    }
    const expected = trimmed.slice(operatorStart + operator.length).trim();
    return { actual, operator, expected };
  }
  return null;
};

/** JS expression for if/condition operands.
 * `${…}` is a JS reference; everything else is parsed as a YAML value
 * (number / bool / null / string / object / array).
 */
const toConditionJsExpr = (
    value: string, knownInputNames?: ReadonlySet<string>): string => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return 'undefined';
  }
  const wholeRef = unwrapWholeValueDollarRef(trimmed);
  if (wholeRef !== undefined) {
    return normalizeRuntimeActualExpression(wholeRef) || 'undefined';
  }
  try {
    const parsed = YAML.parse(trimmed);
    if (parsed === null) {
      return 'null';
    }
    if (typeof parsed === 'number' || typeof parsed === 'boolean') {
      return String(parsed);
    }
    if (typeof parsed === 'string') {
      const templated = toTemplateValueJs(parsed, jsTokenOptions(knownInputNames));
      if (templated.startsWith('`') && templated.endsWith('`') && !templated.includes('${')) {
        return JSON.stringify(parsed);
      }
      return templated;
    }
    if (typeof parsed === 'object') {
      return JSON.stringify(parsed);
    }
  } catch {
    // Fall through to string.
  }
  return JSON.stringify(trimmed);
};

const toRuntimeArg = (
    value: string, knownInputNames?: ReadonlySet<string>): string =>
    toConditionJsExpr(value, knownInputNames);

/** Convert a single comparison (no && / ||) into a JS boolean expression. */
const singleComparisonToJSfunc = (
    check: string, knownInputNames?: ReadonlySet<string>): string => {
  const parsed = parseComparisonParts(check);
  if (!parsed) {
    return 'true';
  }
  const { actual, operator } = parsed;
  const expectedRaw = parsed.expected.trim();
  // Bare `omit` (unquoted) is the omit keyword; `"omit"` stays a literal string.
  if (!isQuotedExpectLiteral(expectedRaw) &&
      (expectedRaw === OMIT_KEYWORD || isOmitSentinel(expectedRaw))) {
    if (operator === '==') {
      return `isOmitted_(${toRuntimeArg(actual, knownInputNames)})`;
    }
    if (operator === '!=') {
      return `isNotOmitted_(${toRuntimeArg(actual, knownInputNames)})`;
    }
  }
  const actualExpr = toConditionJsExpr(actual, knownInputNames);
  const expectedExpr = toConditionJsExpr(expectedRaw, knownInputNames);

  if (isFuzzyPercentOperator(operator) || isFuzzyPercentSelectOperator(operator)) {
    const percent = isFuzzyPercentOperator(operator) ? Number(operator.slice(1, -1)) : DEFAULT_FUZZY_PERCENT;
    const helper = operator.startsWith('<') ? 'notFuzzyMatch_' : 'fuzzyMatch_';
    return `${helper}(${actualExpr}, ${expectedExpr}, ${percent})`;
  }
  if (isTimeAnyOperator(operator)) {
    const helper = getTimeOperatorBase(operator) === '!s~' ? 'notTimeEquals_' : 'timeEquals_';
    return `${helper}(${actualExpr}, ${expectedExpr}, ${JSON.stringify(getTimeOperatorVelocity(operator))})`;
  }
  switch (operator) {
    case '<':
      return `less_(${actualExpr}, ${expectedExpr})`;
    case '>':
      return `greater_(${actualExpr}, ${expectedExpr})`;
    case '<=':
      return `lessOrEqual_(${actualExpr}, ${expectedExpr})`;
    case '>=':
      return `greaterOrEqual_(${actualExpr}, ${expectedExpr})`;
    case '==':
      return `equals_(${actualExpr}, ${expectedExpr})`;
    case '!=':
      return `notEquals_(${actualExpr}, ${expectedExpr})`;
    case '=i':
      return `equalsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '!i':
      return `notEqualsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '=X':
      return `trimEquals_(${actualExpr}, ${expectedExpr})`;
    case '!X':
      return `notTrimEquals_(${actualExpr}, ${expectedExpr})`;
    case '=iX':
      return `trimEqualsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '!iX':
      return `notTrimEqualsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '=@':
      return `isAt_(${actualExpr}, ${expectedExpr})`;
    case '!@':
      return `isNotAt_(${actualExpr}, ${expectedExpr})`;
    case '=C':
      return `contains_(${actualExpr}, ${expectedExpr})`;
    case '!C':
      return `notContains_(${actualExpr}, ${expectedExpr})`;
    case '=*':
      return `matches_(${actualExpr}, ${expectedExpr})`;
    case '!*':
      return `notMatches_(${actualExpr}, ${expectedExpr})`;
    case '=S':
    case '=~':
      return `equalsAsString_(${actualExpr}, ${expectedExpr})`;
    case '!S':
    case '!~':
      return `notEqualsAsString_(${actualExpr}, ${expectedExpr})`;
    case '=^':
      return `startsWith_(${actualExpr}, ${expectedExpr})`;
    case '!^':
      return `notStartsWith_(${actualExpr}, ${expectedExpr})`;
    case '=$':
      return `endsWith_(${actualExpr}, ${expectedExpr})`;
    case '!$':
      return `notEndsWith_(${actualExpr}, ${expectedExpr})`;
    case '=#':
      return `lengthEquals_(${actualExpr}, ${expectedExpr})`;
    case '!#':
      return `notLengthEquals_(${actualExpr}, ${expectedExpr})`;
    case '<#':
      return `lengthLess_(${actualExpr}, ${expectedExpr})`;
    case '<=#':
      return `lengthLessOrEqual_(${actualExpr}, ${expectedExpr})`;
    case '>#':
      return `lengthGreater_(${actualExpr}, ${expectedExpr})`;
    case '>=#':
      return `lengthGreaterOrEqual_(${actualExpr}, ${expectedExpr})`;
    default:
      return 'true';
  }
};

export type LogicalJoin = '&&' | '||';

/**
 * Split a condition on top-level `&&` / `||` (whitespace-required).
 * `&&` binds tighter than `||` (standard precedence).
 */
export const parseLogicalCondition = (
  expr: string,
): { clauses: string[]; joins: LogicalJoin[] } => {
  const trimmed = expr.trim();
  if (!trimmed) {
    return { clauses: [], joins: [] };
  }
  // Split OR first (lower precedence), then AND within each OR branch.
  const orParts = trimmed.split(/\s+\|\|\s+/);
  const clauses: string[] = [];
  const joins: LogicalJoin[] = [];
  for (let i = 0; i < orParts.length; i++) {
    const andParts = orParts[i].split(/\s+&&\s+/).map(p => p.trim()).filter(Boolean);
    for (let j = 0; j < andParts.length; j++) {
      if (clauses.length > 0) {
        joins.push(j === 0 ? '||' : '&&');
      }
      clauses.push(andParts[j]);
    }
  }
  return { clauses, joins };
};

export const formatLogicalCondition = (
  clauses: Array<{ actual: string; operator: string; expected: string }>,
  joins: LogicalJoin[],
): string => {
  if (clauses.length === 0) {
    return '';
  }
  let out = `${clauses[0].actual} ${clauses[0].operator} ${clauses[0].expected}`.trim();
  for (let i = 1; i < clauses.length; i++) {
    const join = joins[i - 1] || '&&';
    const c = clauses[i];
    out += ` ${join} ${`${c.actual} ${c.operator} ${c.expected}`.trim()}`;
  }
  return out.trim();
};

export const conditionalStatementToJSfunc = (
    check: string, knownInputNames?: ReadonlySet<string>): string => {
  // e:/o: → ${…}; each comparison side is then a YAML value or ${expr}.
  const normalized = replaceOutputTokensToJs(replaceEnvTokensToJs(String(check ?? '')));
  const { clauses, joins } = parseLogicalCondition(normalized);
  if (clauses.length === 0) {
    return 'true';
  }
  if (clauses.length === 1) {
    return singleComparisonToJSfunc(clauses[0], knownInputNames);
  }
  // Rebuild with standard precedence: group AND chains, join groups with OR.
  const orGroups: string[] = [];
  let currentAnd: string[] = [singleComparisonToJSfunc(clauses[0], knownInputNames)];
  for (let i = 0; i < joins.length; i++) {
    const next = singleComparisonToJSfunc(clauses[i + 1], knownInputNames);
    if (joins[i] === '&&') {
      currentAnd.push(next);
    } else {
      orGroups.push(currentAnd.join(' && '));
      currentAnd = [next];
    }
  }
  orGroups.push(currentAnd.join(' && '));
  if (orGroups.length === 1) {
    return orGroups[0];
  }
  return orGroups
    .map(group => (group.includes(' && ') ? `(${group})` : group))
    .join(' || ');
};

interface NormalizedComparison {
  actual: string;
  operator: string;
  expected: ExpectValue;
  title?: string;
  details?: string;
  raw: string;
}

/** Parse the expected side of a comparison string into a typed scalar when possible. */
const parseScalarComparisonExpected = (raw: string): ExpectValue => {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === 'null') {
    return null;
  }
  if (trimmed === 'true') {
    return true;
  }
  if (trimmed === 'false') {
    return false;
  }
  if (isOmitSentinel(trimmed)) {
    return OMIT_SENTINEL;
  }
  if (isQuotedExpectLiteral(trimmed)) {
    return unquoteExpectLiteral(trimmed);
  }
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isNaN(num)) {
      return num;
    }
  }
  return trimmed;
};

const expectValueToDisplay = (value: ExpectValue): string => {
  if (isLiteralTokenValue(value)) {
    return unwrapLiteralToken(String(value));
  }
  if (isOmitSentinel(value)) {
    return 'omit';
  }
  const normalized = normalizeOmitToNull(value);
  return typeof normalized === 'string' ? normalized : JSON.stringify(normalized);
};

const normalizeComparison =
    (comp: Comparison, kind: 'check'|'assert'): NormalizedComparison|null => {
      if (!comp || (typeof comp === 'string' && comp.trim() === '')) {
        return null;
      }
      if (typeof comp === 'string') {
        const parsed = parseComparisonParts(comp);
        if (!parsed) {
          throw new Error(`Invalid ${kind} format: ${comp}`);
        }
        const { actual, operator } = parsed;
        const expectedRaw = String(parsed.expected ?? '').trim();
        let expected: ExpectValue;
        if (!isQuotedExpectLiteral(expectedRaw) &&
            (expectedRaw === OMIT_KEYWORD || isOmitSentinel(expectedRaw))) {
          expected = (operator === '==' || operator === '!=') ? OMIT_SENTINEL : OMIT_KEYWORD;
        } else {
          expected = parseScalarComparisonExpected(parsed.expected);
        }
        const raw = `${actual} ${operator} ${expectValueToDisplay(expected)}`;
        return {actual, operator, expected, raw};
      }

      const actual: unknown = (comp as any).actual;
      const expected: unknown = (comp as any).expected;
      if (typeof (comp as any) !== 'object' || actual === undefined ||
          expected === undefined) {
        throw new Error(
            `Invalid ${kind} object: "actual" and "expected" are required`);
      }
      const operator = (comp as any).operator || '==';
      const actualStr = typeof actual === 'string' ? actual : JSON.stringify(actual, null, 2);
      const expectedValue = isOmitSentinel(expected)
          ? (expected as ExpectValue)
          : (normalizeOmitToNull(expected) as ExpectValue);
      const expectedStr = expectValueToDisplay(expectedValue);
      const raw = `${actualStr} ${operator} ${expectedStr}`;
      const title = typeof (comp as any).title === 'string' ? (comp as any).title : undefined;
      const details = typeof (comp as any).details === 'string' ? (comp as any).details : undefined;
      return {actual: actualStr, operator, expected: expectedValue, raw, title, details};
    };

export const ifToJSfunc = async (
    condition: TestFlowCondition, useExternalReport: boolean,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  const cond = typeof condition.if === 'string' ? condition.if : '';
  const conditionStatement = conditionalStatementToJSfunc(cond, knownInputNames);
  const thenBlock = await flowStepsToJsfunc(
      condition.steps, true, useExternalReport, importTitleMap, true, hoistedIds,
      knownInputNames);
  const elseBlock =
      condition.else ? await flowStepsToJsfunc(
          condition.else, true, useExternalReport, importTitleMap, true, hoistedIds,
          knownInputNames) :
                       undefined;

  if (!elseBlock) {
    return `if (${conditionStatement}) {
  ${indentLines(thenBlock)}
}`;
  } else {
    return `if (${conditionStatement}) {
  ${indentLines(thenBlock)}
} else {
  ${indentLines(elseBlock)}
}`;
  }
};

export const repeatToJSfunc = async (
    loop: TestFlowRepeat, useExternalReport: boolean,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  const loopCondition = typeof loop.repeat === 'string' ? loop.repeat.trim() :
                                                          String(loop.repeat);
  const loopBody = await flowStepsToJsfunc(
      loop.steps, true, useExternalReport, importTitleMap, true, hoistedIds,
      knownInputNames);

  const durationMs = parseDurationString(loopCondition);
  if (durationMs !== undefined) {
    return `for (const start = Date.now(); Date.now() < start + ${durationMs}; ) {
  ${indentLines(loopBody)}
}`;
  }

  if (loopCondition.toLowerCase() === 'inf') {
    return `for (;;) {
  ${indentLines(loopBody)}
}`;
  }

  // Static count (number or bare digits).
  if (typeof loop.repeat === 'number' || /^\d+$/.test(loopCondition)) {
    return `for (let i = 0; i < ${loopCondition}; i++) {
  ${indentLines(loopBody)}
}`;
  }

  // Dynamic e:/i:/… — decide count vs duration vs inf at runtime.
  const rawExpr = toTemplateValueJs(
      loopCondition, jsTokenOptions(knownInputNames));
  const indentedBody = indentLines(loopBody);
  return `{
  const __repeatRaw = ${rawExpr};
  const __repeatStr = String(__repeatRaw ?? '').trim();
  const __repeatLower = __repeatStr.toLowerCase();
  if (__repeatLower === 'inf') {
    for (;;) {
      ${indentedBody}
    }
  } else if (/^((?:\\d+(?:\\.\\d+)?)(?:ns|ms|s|m|h))+$/i.test(__repeatLower)) {
    const __repeatMs = ${PARSE_DURATION_JS_FN}(__repeatStr);
    for (const __repeatStart = Date.now(); Date.now() < __repeatStart + __repeatMs; ) {
      ${indentedBody}
    }
  } else {
    const __repeatN = Number(__repeatRaw);
    for (let i = 0; i < __repeatN; i++) {
      ${indentedBody}
    }
  }
}`;
};

/** Max uninterrupted delay wait so Stop can be observed during long delays. */
export const DELAY_ABORT_CHECK_MS = 2000;

/**
 * Generate an awaitable delay that cooperatively checks abort about every 2s.
 * Short delays still wait once; longer ones are split into ≤2s chunks.
 * Resolves `e:` / `i:` (and other) tokens before parsing the duration.
 */
export function delayToJSfunc(
    d: string|number, knownInputNames?: ReadonlySet<string>): string {
  // Use a block so locals don't leak; checkAbort_ is the run-scoped helper
  // injected by jsRunner (correct under parallel suite execution).
  return `{
  let __delayLeft = ${durationToJsMsExpr(d, jsTokenOptions(knownInputNames))};
  while (__delayLeft > 0) {
    await checkAbort_();
    const __wait = Math.min(__delayLeft, ${DELAY_ABORT_CHECK_MS});
    await new Promise(r => setTimeout(r, __wait));
    __delayLeft -= __wait;
  }
}`;
}

export const forToJSfunc = async (
    loop: TestFlowLoop, useExternalReport: boolean,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  const loopBody = await flowStepsToJsfunc(
      loop.steps, true, useExternalReport, importTitleMap, true, hoistedIds,
      knownInputNames);
  // Ensure the loop variable is declared with `const` so it is block-scoped.
  // Without a declaration keyword, `for (x of y)` creates an implicit global,
  // which causes race conditions when tests run in parallel (suite without `then`).
  const loopExpr = /^\s*(const|let|var)\s/.test(loop.for) ? loop.for : `const ${loop.for}`;
  return `
for (${loopExpr}) {
  ${indentLines(loopBody)}
}`;
};

export const setToJSfunc = (set: Record<string, any>): string => {
  return `${set} = ${set.value};`;
};


type CheckStepFields = {
  title?: string;
  details?: string;
  report?: ReportLevel|ReportConfig;
};

const comparisonToJSfunc = (
    type: 'check'|'assert', comparison: Comparison, useExternalReport: boolean,
    knownInputNames?: ReadonlySet<string>,
    stepFields?: CheckStepFields): string => {
  const normalized = normalizeComparison(comparison, type);
  if (!normalized) {
    return '';
  }
  const {actual, operator, expected, raw} = normalized;
  const title = normalized.title ?? stepFields?.title;
  const details = normalized.details ?? stepFields?.details;
  // Determine report level: internal (useExternalReport=false, direct run) vs external (useExternalReport=true, imported or in suite)
  const objectReport = (comparison && typeof comparison === 'object') ?
      (comparison as ComparisonObject).report :
      undefined;
  const reportCfg = normalizeReportConfig(objectReport ?? stepFields?.report);
  const reportLevel = useExternalReport ? reportCfg.external : reportCfg.internal;
  const actualTrimmed = typeof actual === 'string' ? actual.trim() : '';
  const actualWholeRef = actualTrimmed ? unwrapWholeValueDollarRef(actualTrimmed) : undefined;
  const actualRuntimeExpr = actualWholeRef !== undefined
    ? normalizeRuntimeActualExpression(actualWholeRef)
    : undefined;
  const conditionStatement = actualRuntimeExpr
    ? comparisonFromPartsToJSfunc(actualRuntimeExpr, operator, expected, knownInputNames)
    : conditionalStatementToJSfunc(raw, knownInputNames);
  const finalTitle = typeof title === 'string' ? toTemplateWithVars(title) : undefined;
  const finalDetails = typeof details === 'string' ? toTemplateWithVars(details) : undefined;
  // For actual: if it's a ${...} variable reference, pass the raw JS expression so
  // objects preserve their type; otherwise keep as template literal for plain strings.
  const finalActual = actualRuntimeExpr
    ? actualRuntimeExpr
    : (typeof actual === 'string' ? toTemplateWithVars(actual) : undefined);
  const finalExpected = isOmitSentinel(expected)
    ? JSON.stringify('omit')
    : expectValueToJs(expected, knownInputNames);
  // Strip ${...} from comparison display string so UI shows clean field names
  const displayRaw = raw.replace(/\$\{([^}]+)\}/g, '$1')
                         .split(OMIT_SENTINEL)
                         .join(OMIT_KEYWORD);
  return `check_(${conditionStatement}, '${type}', ${JSON.stringify(displayRaw)}, '${reportLevel}', ${finalTitle}, ${finalDetails}, ${finalActual}, ${finalExpected});\n`;
};

function normalizeRuntimeActualExpression(expression: string): string {
  const trimmed = String(expression || '').trim();
  if (!trimmed) {
    return trimmed;
  }
  const dotAccessMatch = trimmed.match(/^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)(.*)$/);
  if (!dotAccessMatch) {
    return trimmed;
  }
  const [, resultVar, root, rest] = dotAccessMatch;
  if (!DEFAULT_OUTPUT_KEY_SET.has(root)) {
    return trimmed;
  }
  return outputAccessExpression(resultVar, `${root}${rest}`);
}

export const checkToJSfunc = (
    check: Comparison, useExternalReport: boolean,
    knownInputNames?: ReadonlySet<string>,
    stepFields?: CheckStepFields): string =>
  comparisonToJSfunc('check', check, useExternalReport, knownInputNames, stepFields);

export const assertToJSfunc = (
    assert: Comparison, useExternalReport: boolean,
    knownInputNames?: ReadonlySet<string>,
    stepFields?: CheckStepFields): string =>
  comparisonToJSfunc('assert', assert, useExternalReport, knownInputNames, stepFields);

/** Serialize a YAML value for judge step fields (context / expect / require), preserving ${} refs. */
const judgeValueToJs = (
    value: unknown, knownInputNames?: ReadonlySet<string>): string => {
  if (typeof value === 'string') {
    const wholeRef = unwrapWholeValueDollarRef(value);
    if (wholeRef !== undefined) {
      return normalizeRuntimeActualExpression(wholeRef) || 'undefined';
    }
    return toTemplateValueJs(value, jsTokenOptions(knownInputNames));
  }
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => judgeValueToJs(item, knownInputNames)).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
        .map(([k, v]) => `${JSON.stringify(k)}: ${judgeValueToJs(v, knownInputNames)}`);
    return `{${entries.join(', ')}}`;
  }
  return JSON.stringify(value);
};

const judgeStepToJSfunc = (
    step: TestFlowJudge,
    useExternalReport: boolean,
    stepIdx: number,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>,
    ): string => {
  const alias = step.judge;
  if (typeof alias !== 'string' || !alias.trim()) {
    return '';
  }

  const reportCfg = normalizeReportConfig(step.report);
  const reportLevel = useExternalReport ? reportCfg.external : reportCfg.internal;
  const title = step.title ?
      toTemplateValueJs(step.title, jsTokenOptions(knownInputNames)) :
      'undefined';

  const contextJs = judgeValueToJs(step.context ?? {}, knownInputNames);
  const expectJs = step.expect ? judgeValueToJs(step.expect, knownInputNames) : 'undefined';
  const requireJs = step.require ? judgeValueToJs(step.require, knownInputNames) : 'undefined';

  const safeName = alias.replace(/[^a-zA-Z0-9_]/g, '_') || 'judge';
  const resultVar = step.id || `_${safeName}_${stepIdx}`;
  const awaitExpr =
      `await judge_(${alias}, { context: ${contextJs}, expect: ${expectJs}, require: ${requireJs} }, '${reportLevel}', ${title})`;
  const hoisted = !!(step.id && hoistedIds?.has(step.id));
  return assignResultVar(resultVar, awaitExpr, hoisted) + ';';
};

/**
 * Parse a single expect value into operator + expected parts.
 * - String starting with a known operator (e.g. '== 200', '!= 500'): split into operator + expected.
 * - Plain string without operator prefix (e.g. 'hello', 'omit', 'null'): keep as string.
 * - Number / boolean / null / omit-sentinel: keep typed from YAML.
 *
 * Operator suffixes use the same YAML scalar rules as `if` / `check`:
 * `== 200` → number, `== "200"` / `== "omit"` / `== "null"` → strings.
 * Plain map values are already YAML-typed, so `'omit'` / `'null'` stay literals
 * (unquoted `omit` / `null` arrive as the omit sentinel / JS null).
 */
export const parseExpectValue = (value: ExpectValue): { operator: string; expected: ExpectValue } => {
  // A YAML-quoted token stays marked here. Codegen stringifies that marker as
  // text (`"<<e:name>>"`). Runtime compare and the check label unwrap it.
  if (isOmitSentinel(value)) {
    return {operator: '==', expected: null};
  }
  const normalizedValue = normalizeOmitToNull(value);
  if (normalizedValue === null || Array.isArray(normalizedValue) || typeof normalizedValue === 'object') {
    return { operator: '==', expected: normalizedValue };
  }
  if (typeof normalizedValue === 'number' || typeof normalizedValue === 'boolean') {
    return { operator: '==', expected: normalizedValue };
  }
  const trimmed = String(normalizedValue).trim();
  const prefixed = splitCheckOperatorPrefix(trimmed);
  if (prefixed) {
    const expectedRaw = prefixed.expected.trim();
    if (!isQuotedExpectLiteral(expectedRaw) &&
        (expectedRaw === OMIT_KEYWORD || isOmitSentinel(expectedRaw)) &&
        (prefixed.operator === '==' || prefixed.operator === '!=')) {
      return { operator: prefixed.operator, expected: null };
    }
    return { operator: prefixed.operator, expected: parseScalarComparisonExpected(expectedRaw) };
  }
  // YAML already typed omit/null/numbers. Quoted scalars still need unquoting
  // when the value is a fully quoted string with no operator prefix.
  if (isQuotedExpectLiteral(trimmed)) {
    return { operator: '==', expected: unquoteExpectLiteral(trimmed) };
  }
  return { operator: '==', expected: trimmed };
};

const isExplicitMultiCheckArray = isExpectMultiCheckArray;

const expectValueToJs = (
    value: ExpectValue, knownInputNames?: ReadonlySet<string>): string => {
  const normalized = normalizeOmitToNull(value);
  if (typeof normalized === 'string') {
    // Whole-value `${…}` is a typed JS reference (same as actual / judge),
    // not a string template — preserves numbers/bools/objects from prior steps.
    // Mixed `${a}_${b}` / `<<i:a>>_<<i:b>>` stay string templates.
    const wholeRef = unwrapWholeValueDollarRef(normalized);
    if (wholeRef !== undefined) {
      return normalizeRuntimeActualExpression(wholeRef) || 'undefined';
    }
    return toTemplateValueJs(normalized, jsTokenOptions(knownInputNames));
  }
  return JSON.stringify(normalized);
};

const comparisonFromPartsToJSfunc = (
    actualExpr: string, operator: string, expected: ExpectValue,
    knownInputNames?: ReadonlySet<string>): string => {
  // Only sentinel / null mean omit. The literal string "omit" (from `"omit"`) compares as text.
  if (isOmitSentinel(expected) || expected === null) {
    switch (operator) {
      case '==':
        return `isOmitted_(${actualExpr})`;
      case '!=':
        return `isNotOmitted_(${actualExpr})`;
      default:
        break;
    }
  }
  const expectedExpr = expectValueToJs(expected, knownInputNames);
  if (isFuzzyPercentOperator(operator) || isFuzzyPercentSelectOperator(operator)) {
    const percent = isFuzzyPercentOperator(operator) ? Number(operator.slice(1, -1)) : DEFAULT_FUZZY_PERCENT;
    const helper = operator.startsWith('<') ? 'notFuzzyMatch_' : 'fuzzyMatch_';
    return `${helper}(${actualExpr}, ${expectedExpr}, ${percent})`;
  }
  if (isTimeAnyOperator(operator)) {
    const helper = getTimeOperatorBase(operator) === '!s~' ? 'notTimeEquals_' : 'timeEquals_';
    return `${helper}(${actualExpr}, ${expectedExpr}, ${JSON.stringify(getTimeOperatorVelocity(operator))})`;
  }
  switch (operator) {
    case '<':
      return `less_(${actualExpr}, ${expectedExpr})`;
    case '>':
      return `greater_(${actualExpr}, ${expectedExpr})`;
    case '<=':
      return `lessOrEqual_(${actualExpr}, ${expectedExpr})`;
    case '>=':
      return `greaterOrEqual_(${actualExpr}, ${expectedExpr})`;
    case '==':
      return `equals_(${actualExpr}, ${expectedExpr})`;
    case '!=':
      return `notEquals_(${actualExpr}, ${expectedExpr})`;
    case '=i':
      return `equalsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '!i':
      return `notEqualsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '=X':
      return `trimEquals_(${actualExpr}, ${expectedExpr})`;
    case '!X':
      return `notTrimEquals_(${actualExpr}, ${expectedExpr})`;
    case '=iX':
      return `trimEqualsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '!iX':
      return `notTrimEqualsIgnoreCase_(${actualExpr}, ${expectedExpr})`;
    case '=@':
      return `isAt_(${actualExpr}, ${expectedExpr})`;
    case '!@':
      return `isNotAt_(${actualExpr}, ${expectedExpr})`;
    case '=C':
      return `contains_(${actualExpr}, ${expectedExpr})`;
    case '!C':
      return `notContains_(${actualExpr}, ${expectedExpr})`;
    case '=*':
      return `matches_(${actualExpr}, ${expectedExpr})`;
    case '!*':
      return `notMatches_(${actualExpr}, ${expectedExpr})`;
    case '=S':
    case '=~':
      return `equalsAsString_(${actualExpr}, ${expectedExpr})`;
    case '!S':
    case '!~':
      return `notEqualsAsString_(${actualExpr}, ${expectedExpr})`;
    case '=^':
      return `startsWith_(${actualExpr}, ${expectedExpr})`;
    case '!^':
      return `notStartsWith_(${actualExpr}, ${expectedExpr})`;
    case '=$':
      return `endsWith_(${actualExpr}, ${expectedExpr})`;
    case '!$':
      return `notEndsWith_(${actualExpr}, ${expectedExpr})`;
    case '=#':
      return `lengthEquals_(${actualExpr}, ${expectedExpr})`;
    case '!#':
      return `notLengthEquals_(${actualExpr}, ${expectedExpr})`;
    case '<#':
      return `lengthLess_(${actualExpr}, ${expectedExpr})`;
    case '<=#':
      return `lengthLessOrEqual_(${actualExpr}, ${expectedExpr})`;
    case '>#':
      return `lengthGreater_(${actualExpr}, ${expectedExpr})`;
    case '>=#':
      return `lengthGreaterOrEqual_(${actualExpr}, ${expectedExpr})`;
    default:
      return 'true';
  }
};

/**
 * Transform a single expect map entry into a ComparisonObject.
 * The field key becomes the actual expression (prefixed with resultVar),
 * and the value is parsed for operator + expected.
 */
const transformExpectEntry = (
    field: string, value: ExpectValue, resultVar: string,
    defaultTitle: string, defaultDetails: string,
    report?: ReportLevel | ReportConfig): ComparisonObject => {
  const { operator, expected } = parseExpectValue(value);
  return {
    actual: `\${${resultVar}.${field}}`,
    expected,
    operator,
    title: defaultTitle,
    details: defaultDetails,
    report,
  };
};

const collectHttpOutputPaths = (step: TestFlowHttp): Record<string, string> => {
  const outputs: Record<string, string> = {};
  const addMapKeys = (map: ExpectMap | true | undefined) => {
    if (!map || map === true) {
      return;
    }
    for (const key of Object.keys(map)) {
      const root = key.split('.', 1)[0];
      if (DEFAULT_OUTPUT_KEY_SET.has(root) || root === '_') {
        continue;
      }
      outputs[key] = key;
    }
  };
  for (const [key, value] of Object.entries(step.outputs || {})) {
    outputs[key] = value;
  }
  addMapKeys(step.expect);
  addMapKeys(step.require);
  addMapKeys(step.debug);
  return outputs;
};

const httpStepToApiData = (step: TestFlowHttp): APIData => ({
  type: 'api',
  title: step.title,
  outputs: collectHttpOutputPaths(step),
  url: step.http || '',
  query: step.query,
  protocol: 'http',
  format: step.format,
  method: resolveApiHttpMethod(step.method, step.body),
  timeout: step.timeout,
  headers: step.headers,
  body: step.body,
});

const buildExpectMapItems = (
    map: ExpectMap | undefined,
    level: 'expect' | 'require',
    resultVar: string,
    actualForField: (resultVar: string, field: string) => string,
    knownInputNames?: ReadonlySet<string>,
    ): string[] => {
  if (!map) {
    return [];
  }
  const items: string[] = [];
  for (const [field, val] of Object.entries(map)) {
    const values = isExplicitMultiCheckArray(val) ? val : [val];
    for (const v of values) {
      const {operator, expected} = parseExpectValue(v);
      const actualExpr = actualForField(resultVar, field);
      const displayExpected = isOmitSentinel(v) ? 'omit' : expectValueToDisplay(expected);
      const displayComparison = `${field} ${operator} ${displayExpected}`;
      const conditionStatement = comparisonFromPartsToJSfunc(
          actualExpr, operator, expected, knownInputNames);
      const expectedExpr = expectValueToJs(expected, knownInputNames);
      items.push(
          `  { passed: ${conditionStatement}, comparison: ${JSON.stringify(displayComparison)}, actual: ${actualExpr}, expected: ${expectedExpr}, level: ${JSON.stringify(level)} }`);
    }
  }
  return items;
};

const appendExpectAndDebugChecks = (
    result: string,
    step: {
      expect?: ExpectMap;
      require?: ExpectMap;
      debug?: ExpectMap|true;
      report?: ReportLevel|ReportConfig;
      title?: string;
      id?: string;
    },
    resultVar: string|undefined, title: string, useExternalReport: boolean,
    actualForField: (resultVar: string, field: string) => string = outputAccessExpression,
    knownInputNames?: ReadonlySet<string>):
    string => {
  if (!resultVar) {
    return result;
  }
  // Always emit a call/http report row (even with no expect/require). Presence
  // of expects must not gate whether the step appears in the Report list —
  // `report:` still controls all / fails / none for that row.
  const softItems = buildExpectMapItems(
      step.expect, 'expect', resultVar, actualForField, knownInputNames);
  const hardItems = buildExpectMapItems(
      step.require, 'require', resultVar, actualForField, knownInputNames);
  const details = `\${JSON.stringify(${resultVar})}`;
  const reportCfg = normalizeReportConfig(step.report);
  const reportLevel = useExternalReport ? reportCfg.external : reportCfg.internal;
  const finalTitle = toTemplateWithVars(title);
  const finalDetails = toTemplateWithVars(details);
  const allItems = [...softItems, ...hardItems];
  result += '\nawait checkAbort_();\n';
  result += `{\n`;
  result += `  const __mmtExpectItems = [\n${allItems.join(',\n')}\n  ];\n`;
  result += `  const __mmtHardFailed = __mmtExpectItems.some(i => i.level === 'require' && !i.passed);\n`;
  result += `  checkExpects_(__mmtExpectItems, __mmtHardFailed ? 'assert' : 'check', '${reportLevel}', ${finalTitle}, ${finalDetails});\n`;
  result += `}\n`;

  if (step.debug) {
    const details = `\${JSON.stringify(${resultVar})}`;
    const finalTitle = toTemplateWithVars(title);
    const finalDetails = toTemplateWithVars(details);

    if (step.debug === true) {
      result += '\nawait checkAbort_();\n';
      result += `checkExpects_(Object.keys(${resultVar}).filter(k => k !== '_').map(k => ({ passed: true, comparison: k + ' = ' + JSON.stringify(${resultVar}[k]), actual: ${resultVar}[k], expected: undefined })), 'debug', 'all', ${finalTitle}, ${finalDetails});\n`;
    } else {
      const debugItems: string[] = [];
      for (const [field, val] of Object.entries(step.debug as Record<string, any>)) {
        const values = isExplicitMultiCheckArray(val) ? val : [val];
        for (const v of values) {
          const {operator, expected} = parseExpectValue(v);
          const actualExpr = actualForField(resultVar, field);
          const displayExpected = isOmitSentinel(v) ? 'omit' : expectValueToDisplay(expected);
          const displayComparison = `${field} ${operator} ${displayExpected}`;
          const conditionStatement = comparisonFromPartsToJSfunc(
              actualExpr, operator, expected, knownInputNames);
          const expectedExpr = expectValueToJs(expected, knownInputNames);
          debugItems.push(
              `  { passed: ${conditionStatement}, comparison: ${JSON.stringify(displayComparison)}, actual: ${actualExpr}, expected: ${expectedExpr} }`);
        }
      }

      result += '\nawait checkAbort_();\n';
      result += `checkExpects_([\n${debugItems.join(',\n')}\n], 'debug', 'all', ${finalTitle}, ${finalDetails});\n`;
    }
  }

  return result;
};

function outputAccessExpression(resultVar: string, field: string): string {
  const normalized = String(field || '');
  if (!normalized) {
    return resultVar;
  }
  const dotIndex = normalized.indexOf('.');
  const root = dotIndex >= 0 ? normalized.slice(0, dotIndex) : normalized;
  const accessor = dotIndex >= 0 ? normalized.slice(dotIndex) : '';
  if (DEFAULT_OUTPUT_KEY_SET.has(root)) {
    const rootLiteral = JSON.stringify(root);
    const base = `(Object.prototype.hasOwnProperty.call(${resultVar}, ${rootLiteral}) ? ${resultVar}[${rootLiteral}] : (${resultVar}._ ? ${resultVar}._[${rootLiteral}] : undefined))`;
    return accessor ? `mmtAccess_(${base}, ${JSON.stringify(accessor)})` : base;
  }
  return `${resultVar}.${normalized}`;
}

/** Collect call/http step ids recursively (if/else/repeat/for nested steps). */
export function collectCallHttpIds(steps: TestFlowSteps | undefined): string[] {
  const ids: string[] = [];
  for (const step of (steps ?? [])) {
    const s = step as any;
    if ((s.call || s.http) && typeof s.id === 'string' && s.id) {
      ids.push(s.id);
    }
    if (Array.isArray(s.steps)) {
      ids.push(...collectCallHttpIds(s.steps));
    }
    if (Array.isArray(s.else)) {
      ids.push(...collectCallHttpIds(s.else));
    }
  }
  return ids;
}

function assignResultVar(resultVar: string, awaitExpr: string, hoisted: boolean): string {
  return hoisted ? `${resultVar} = ${awaitExpr}` : `const ${resultVar} = ${awaitExpr}`;
}

/** Copy default response fields onto the step result so `${id.body.name}` works. */
function exposeDefaultStepOutputs(resultVar: string): string {
  return `
for (const __mmtOutKey of ['body', 'headers', 'cookies', 'status', 'duration']) {
  if (${resultVar}[__mmtOutKey] === undefined && ${resultVar}._ && ${resultVar}._[__mmtOutKey] !== undefined) {
    ${resultVar}[__mmtOutKey] = ${resultVar}._[__mmtOutKey];
  }
}`;
}

const callToJSfunc = async (
    step: TestFlowCall, useExternalReport: boolean, stepIdx: number,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  // Guard against incomplete/partial YAML (e.g. `- call:` while the user is typing)
  // where `step.call` is null/undefined. Emit nothing so code generation doesn't crash.
  if (typeof step.call !== 'string' || !step.call.trim()) {
    return '';
  }
  let inputParams = toInputsParams(step.inputs || {}, ': ', knownInputNames);
  if (inputParams.length > 0) {
    inputParams = ' ' + inputParams + ' ';
  }

  const callName = step.call || step.title || step.id || 'call';
  const safeName = callName.replace(/[^a-zA-Z0-9_]/g, '_') || 'call';
  // Always bind a result var so every call can emit a report row (with or without expect).
  const resultVar = step.id || `_${safeName}_${stepIdx}`;
  const hoisted = !!(step.id && hoistedIds?.has(step.id));
  const callExpr = assignResultVar(resultVar, `await ${step.call}({${inputParams}});`, hoisted);

  let result = callExpr + exposeDefaultStepOutputs(resultVar);
  const title = step.title || importTitleMap?.[step.call] || step.call || step.id || 'call';
  result = appendExpectAndDebugChecks(
      result, step, resultVar, title, useExternalReport, undefined, knownInputNames);

  return result;
};

const httpToJSfunc = async (
    step: TestFlowHttp, useExternalReport: boolean, stepIdx: number,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  if (typeof step.http !== 'string' || !step.http.trim()) {
    return '';
  }
  // Always bind a result var so every http step can emit a report row (with or without expect).
  const resultVar = step.id || `_http_${stepIdx}`;
  const httpFunctionName = `__http_${stepIdx}`;
  const httpFunction = await apiToJSfunc({
    api: httpStepToApiData(step),
    name: httpFunctionName,
    inputs: {},
    envVars: {},
    reportOutputKeys: Object.keys(step.outputs || {}),
  }) + '\n';
  const hoisted = !!(step.id && hoistedIds?.has(step.id));
  const callExpr = assignResultVar(resultVar, `await ${httpFunctionName}({});`, hoisted);
  let result = httpFunction + callExpr;
  result += `
if (!${resultVar}._ || typeof ${resultVar}._ !== 'object') {
  ${resultVar}._ = {};
}
${resultVar}._.stepKind = 'http';${exposeDefaultStepOutputs(resultVar)}
try {
  if (typeof ${resultVar}.body === 'string') {
    ${resultVar}.body = JSON.parse(${resultVar}.body);
  }
  if (${resultVar}._ && typeof ${resultVar}._.body === 'string') {
    ${resultVar}._.body = JSON.parse(${resultVar}._.body);
  }
} catch {}`;
  const title = step.title || step.id ||
      `${resolveApiHttpMethod(step.method, step.body)} ${step.http}`;
  result = appendExpectAndDebugChecks(
      result, step, resultVar, title, useExternalReport, undefined, knownInputNames);
  return result;
};

const varToJSfunc = (
    decl: string, step: any, rewriteOutputKeys = false,
    knownInputNames?: ReadonlySet<string>): string => {
  return Object.entries(step)
      .map(([varName, value]) => {
        const lhs = rewriteOutputKeys ? (rewriteOutputSetKey(varName) ?? varName) : varName;
        if (typeof value === 'string') {
          return `${decl}${lhs} = ${
            toTemplateValueJs(value, jsTokenOptions(knownInputNames))};`;
        } else {
          return `${decl}${lhs} = ${value};`;
        }
      })
      .join('\n');
};

export const setenvToJSfunc = (
    setenv: Record<string, any>, enabled: boolean,
    knownInputNames?: ReadonlySet<string>): string => {
  if (!enabled) {
    return '';
  }
  const entries = Object.entries(setenv || {});
  if (entries.length === 0) {
    return '';
  }
  const objEntries = entries.map(([envKey, outputKeyOrValue]) => {
    const valueExpr = typeof outputKeyOrValue === 'string' ?
        toTemplateValueJs(
            outputKeyOrValue, jsTokenOptions(knownInputNames)) :
        JSON.stringify(outputKeyOrValue);
    return `${JSON.stringify(envKey)}: ${valueExpr}`;
  });
  return `setenv_({ ${objEntries.join(', ')} });`;
};

export const runToJSfunc = (step: TestFlowRun): string => {
  const alias = step.run;
  if (!alias) {
    return '';
  }
  // startServer_ is a runtime helper that starts the imported server.
  // The alias is a variable that was assigned by the import system:
  // const mock = mock_server_;  // where mock_server_ = "/path/to/server.mmt"
  // So we emit the alias as a variable reference, not a string literal.
  return `await startServer_(${alias});`;
};

export const flowStepsToJsfunc = async (
    flow: TestFlowSteps, root: boolean, useExternalReport: boolean = !root,
    importTitleMap?: Record<string, string>, emitSetenv: boolean = root,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
      const generated: string[] = [];
      for (let idx = 0; idx < (flow ?? []).length; idx++) {
            const step = (flow ?? [])[idx];
            let stepJs: string;
            switch (getTestFlowStepType(step)) {
              case 'call':
                stepJs = await callToJSfunc(
                    step as TestFlowCall, useExternalReport, idx, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'http':
                stepJs = await httpToJSfunc(
                    step as TestFlowHttp, useExternalReport, idx, hoistedIds,
                    knownInputNames);
                break;
              case 'run':
                stepJs = runToJSfunc(step as TestFlowRun);
                break;
              case 'check':
                stepJs = checkToJSfunc(
                    (step as TestFlowCheck).check, useExternalReport, knownInputNames,
                    step as TestFlowCheck);
                break;
              case 'assert':
                stepJs = assertToJSfunc(
                    (step as TestFlowAssert).assert, useExternalReport, knownInputNames,
                    step as TestFlowAssert);
                break;
              case 'judge':
                stepJs = judgeStepToJSfunc(
                    step as TestFlowJudge, useExternalReport, idx, hoistedIds,
                    knownInputNames);
                break;
              case 'if':
                stepJs = await ifToJSfunc(
                    step as TestFlowCondition, useExternalReport, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'repeat':
                stepJs = await repeatToJSfunc(
                    step as TestFlowRepeat, useExternalReport, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'delay':
                stepJs = delayToJSfunc((step as any).delay, knownInputNames);
                break;
              case 'for':
                stepJs = await forToJSfunc(
                    step as TestFlowLoop, useExternalReport, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'js':
                stepJs = (step as any).js;
                break;
              case 'print':
                {
                  const printExpr = toTemplateValueJs(
                      String((step as any).print ?? ''), jsTokenOptions(knownInputNames));
                  stepJs = root ? `console.log(${printExpr});` : `console.debug(${printExpr});`;
                }
                break;
              case 'set':
                stepJs = varToJSfunc(
                    '', (step as any).set, true, knownInputNames);
                break;
              case 'var':
                stepJs = varToJSfunc(
                    'var ', (step as any).var, false, knownInputNames);
                break;
              case 'const':
                stepJs = varToJSfunc(
                    'const ', (step as any).const, false, knownInputNames);
                break;
              case 'let':
                stepJs = varToJSfunc(
                    'let ', (step as any).let, false, knownInputNames);
                break;
              case 'setenv':
                stepJs = setenvToJSfunc(
                    (step as any).setenv, emitSetenv, knownInputNames);
                break;
              default:
                stepJs = '';
                break;
            }
            // Inject cooperative abort/pause check before each step so Stop
            // and Pause can take effect between steps.
            generated.push(stepJs ? `await checkAbort_();\n${stepJs}` : stepJs);
          }
      return generated.join('\n');
    };

export const flowStagesToJsfunc = async (
    flow: TestFlowStages, root: boolean, useExternalReport: boolean = !root,
  importTitleMap?: Record<string, string>, emitSetenv: boolean = root,
  knownInputNames?: ReadonlySet<string>): Promise<string> => {
      if (!Array.isArray(flow) || flow.length === 0) {
        return '';
      };

      // Hoist call/http step ids to the test function scope so ${id.field}
      // works across stages and nested if/for/repeat. Stage bodies assign
      // into those lets inside each promise (no ids_ map). Parallel stages
      // are async IIFEs on one JS thread — writes do not tear. Cross-stage
      // *reads* still require `after`. Duplicate ids last-write-wins.
      const hoistedIds = new Set<string>();
      for (const stage of flow) {
        for (const id of collectCallHttpIds(stage.steps ?? [])) {
          hoistedIds.add(id);
        }
      }

      // Map stage name to its code and dependencies
      const stageMap = new Map < string, {
        code: string;
        dependsOn?: string[]
      }
      > ();

      for (const stage of flow) {
        const stageName = stage.id || randomName();
        const dependsOn = Array.isArray(stage.after) ? stage.after :
            stage.after                              ? [stage.after] :
                                                            [];
        // Build stage code with optional early-return condition
        let code = '';
        if (stage.condition && String(stage.condition).trim().length > 0) {
          const cond = conditionalStatementToJSfunc(
              String(stage.condition), knownInputNames);
          code += `if (!(${cond})) {\n  return;\n}\n`;
        }
        code += await flowStepsToJsfunc(
            stage.steps ?? [], root, useExternalReport, importTitleMap, emitSetenv,
            hoistedIds, knownInputNames);
        stageMap.set(stageName, {code, dependsOn});
      }

      // Validate that all `after` dependencies reference existing stage IDs
      const allStageIds = new Set(stageMap.keys());
      for (const [stageName, stage] of stageMap) {
        if (stage.dependsOn) {
          for (const dep of stage.dependsOn) {
            if (!allStageIds.has(dep)) {
              throw new Error(
                  `Stage "${stageName}": after references "${dep}" which is not a valid stage id`);
            }
          }
        }
      }

      // Helper to generate code for each stage with dependency handling
      const generated: string[] = [];

      // Hoist call step IDs to the outer scope so dependent stages can
      // access results from earlier stages (e.g. condition: ${doLogin.status_code} == 200).
      for (const id of hoistedIds) {
        generated.push(`let ${id};`);
      }

      const launched = new Set<string>();
      const processed = new Set<string>();

      function genStage(stageName: string) {
        if (processed.has(stageName)) {
          return;
        }
        const stage = stageMap.get(stageName);
        if (!stage) {
          return;
        }
        // Ensure dependencies are processed first
        if (stage.dependsOn && stage.dependsOn.length > 0) {
          for (const dep of stage.dependsOn) {
            genStage(dep);
          }
          // Wait for dependencies before launching this stage
          generated.push(`await Promise.all([${
              stage.dependsOn.map(dep => `${dep}Promise`).join(', ')}]);`);
        }
        // Launch this stage as a promise
        generated.push(`const ${stageName}Promise = (async () => {${
            indentLines(stage.code)}})();`);
        launched.add(stageName);
        processed.add(stageName);
      }

      // Launch all stages
      for (const stageName of stageMap.keys()) {
        genStage(stageName);
      }

      // Wait for all launched stages to finish
      generated.push(`await Promise.all([${
          Array.from(launched).map(name => `${name}Promise`).join(', ')}]);`);

      return generated.join('\n');
    };

export const flowToJsFunc = async (testData: TestData, root: boolean, useExternalReport: boolean = !root, importTitleMap?: Record<string, string>, emitSetenv: boolean = root, knownInputNames?: ReadonlySet<string>): Promise<string> => {
  let flow = '';
  if (Array.isArray(testData.stages) && testData.stages.length > 0) {
    flow += await flowStagesToJsfunc(
        testData.stages, root, useExternalReport, importTitleMap, emitSetenv,
        knownInputNames);
  } else if (Array.isArray(testData.steps) && testData.steps.length > 0) {
    // Same high-scope lets as stages: ids stay reachable from later steps,
    // js, and after leaving if/for/repeat blocks.
    const hoistedIds = new Set(collectCallHttpIds(testData.steps));
    for (const id of hoistedIds) {
      flow += `let ${id};\n`;
    }
    flow += await flowStepsToJsfunc(
        testData.steps, root, useExternalReport, importTitleMap, emitSetenv,
        hoistedIds, knownInputNames);
  }
  return flow;
};