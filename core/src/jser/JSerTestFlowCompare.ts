import {Comparison, ComparisonObject, DEFAULT_FUZZY_PERCENT, ExpectValue, getTimeOperatorBase, getTimeOperatorVelocity, isExpectMultiCheckArray, isFuzzyPercentOperator, isFuzzyPercentSelectOperator, isQuotedExpectLiteral, isTimeAnyOperator, normalizeReportConfig, parseComparisonLine, ReportConfig, ReportLevel, splitCheckOperatorPrefix, unquoteExpectLiteral} from '../data/TestData';
import {isLiteralTokenValue, unwrapLiteralToken} from '../tokens/literalToken';
import {isOmitSentinel, normalizeOmitToNull, OMIT_KEYWORD, OMIT_SENTINEL} from '../tokens/omitKeyword';
import {replaceEnvTokensToJs, replaceOutputTokensToJs, toTemplateValueJs, unwrapWholeValueDollarRef} from '../tokens/variableReplacer';
import * as YAML from 'yaml';
import {
  jsTokenOptions,
  normalizeRuntimeActualExpression,
  toTemplateWithVars,
} from './JSerTestFlowShared';

export const parseComparisonParts = (comp: string): { actual: string; operator: string; expected: string } | null => {
  return parseComparisonLine(comp);
};

/** JS expression for if/condition operands.
 * `${…}` is a JS reference; everything else is parsed as a YAML value
 * (number / bool / null / string / object / array).
 */
export const toConditionJsExpr = (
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

export const toRuntimeArg = (
    value: string, knownInputNames?: ReadonlySet<string>): string =>
    toConditionJsExpr(value, knownInputNames);

/** Convert a single comparison (no && / ||) into a JS boolean expression. */
export const singleComparisonToJSfunc = (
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
export const parseScalarComparisonExpected = (raw: string): ExpectValue => {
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

export const expectValueToDisplay = (value: ExpectValue): string => {
  if (isLiteralTokenValue(value)) {
    return unwrapLiteralToken(String(value));
  }
  if (isOmitSentinel(value)) {
    return 'omit';
  }
  const normalized = normalizeOmitToNull(value);
  return typeof normalized === 'string' ? normalized : JSON.stringify(normalized);
};

export const normalizeComparison =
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


export type CheckStepFields = {
  title?: string;
  details?: string;
  report?: ReportLevel|ReportConfig;
};

export const comparisonToJSfunc = (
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

export const isExplicitMultiCheckArray = isExpectMultiCheckArray;

export const expectValueToJs = (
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

export const comparisonFromPartsToJSfunc = (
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
