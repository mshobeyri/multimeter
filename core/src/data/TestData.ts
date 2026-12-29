

import {FormatSpec, Method, MMTFile, Protocol} from './CommonData';
import {unsignedDurationMs} from '../util/durationParse';
import type {JudgeChecksMap} from './JudgeData';

export type Timestr = `${number}s`|`${number}m`|`${number}h`|'inf';
export type Repeat = `${number}`|'inf';
export type {JudgeChecksMap} from './JudgeData';
/** Report level for check/assert/call/http: 'all' (report pass+fail), 'fails' (fail only), 'none' (silent) */
export type ReportLevel = 'all' | 'fails' | 'none';

/** 
 * Report configuration for check/assert.
 * - internal: when running the test directly
 * - external: when the test is imported into another test file or added to a suite
 */
export interface ReportConfig {
  internal?: ReportLevel;
  external?: ReportLevel;
}

/**
 * Normalize report field from various formats:
 * - undefined → defaults
 * - string shorthand ('all'|'fails'|'none') → both internal and external same value
 * - object with internal/external
 */
export function normalizeReportConfig(
  report: ReportLevel | ReportConfig | undefined
): { internal: ReportLevel; external: ReportLevel } {
  const defaults = { internal: 'all' as ReportLevel, external: 'fails' as ReportLevel };
  if (!report) {
    return defaults;
  }
  if (typeof report === 'string') {
    return { internal: report, external: report };
  }
  return {
    internal: report.internal ?? defaults.internal,
    external: report.external ?? defaults.external,
  };
}

export interface ComparisonObject {
  actual: unknown;
  expected: unknown;
  operator?: string;
  title?: string;
  details?: string;
  report?: ReportLevel | ReportConfig;
}

export type Comparison = string | ComparisonObject;

export type ScalarExpectValue = string | number | boolean;

/**
 * A single expect value: operator + expected (e.g. '== 200', '!= 500'),
 * a plain scalar value (defaults to == equality), or a structured JSON value
 * for deep equality checks.
 */
export type ExpectValue = ScalarExpectValue | null | Record<string, any> | any[];

/**
 * Map of output field names to expected values.
 * Each value can be a single ExpectValue. Arrays of scalars (plain equality
 * values and/or operator-prefixed strings) are multiple checks on the same
 * field — not a single deep-equal against an array.
 * Examples:
 *   status_code: 200              → == 200 (default equality)
 *   status_code: == 200           → == 200
 *   status_code: [200, 201]       → two == checks
 *   status_code: [== 200, != 500] → two checks
 *   body.user.name: == John       → nested path access
 */
export type ExpectMap = Record<string, ExpectValue | ScalarExpectValue[]>;

/**
 * True when an expect map value is a list of per-check scalars (UI / YAML list
 * form), not one deep-equal array expectation.
 */
export function isExpectMultiCheckArray(value: unknown): value is ScalarExpectValue[] {
  return Array.isArray(value) &&
      value.length > 0 &&
      value.every(item => typeof item === 'string' || typeof item === 'number' ||
          typeof item === 'boolean');
}

export interface TestImportItem {
  [key: string]: string;
}

export type FlowType =
  'stages'|'steps'|'stage'|'step'|'call'|'http'|'run'|'check'|'assert'|
    'judge'|
    'if'|'for'|'repeat'|
    'delay'|'js'|'print'|'end'|'set'|'var'|'const'|'let'|'setenv';

export interface TestFlowBase {
  type?: FlowType;
}

export interface TestFlowCall extends TestFlowBase {
  call?: string;
  id?: string;
  title?: string;
  inputs?: Record<string, any>;
  outputs?: Record<string, any>;
  /** Soft inline validation (continue on fail). */
  expect?: ExpectMap;
  /** Hard inline validation (stop on fail) — same map shape as expect. */
  require?: ExpectMap;
  debug?: ExpectMap | true;
  report?: ReportLevel | ReportConfig;
}

export interface TestFlowHttp extends TestFlowBase {
  http?: string;
  id?: string;
  title?: string;
  query?: Record<string, string>;
  method?: Method;
  timeout?: number;
  format?: FormatSpec;
  headers?: Record<string, string>;
  body?: string|object|null;
  outputs?: Record<string, string>;
  /** Soft inline validation (continue on fail). */
  expect?: ExpectMap;
  /** Hard inline validation (stop on fail) — same map shape as expect. */
  require?: ExpectMap;
  debug?: ExpectMap | true;
  report?: ReportLevel | ReportConfig;
}

export interface TestFlowCallTest extends TestFlowCall {
  inputs?: Record<string, any>;
  outputs?: Record<string, any>;
}

export interface TestFlowCallAPI extends TestFlowCall {
  interface?: string;
  url?: string;
  headers?: Record<string, string>;
  inputs?: Record<string, any>;
  outputs?: Record<string, any>;
  body?: string;
}

export interface TestFlowCheck extends TestFlowBase {
  check: Comparison;
  title?: string;
  details?: string;
  report?: ReportLevel | ReportConfig;
}
export interface TestFlowAssert extends TestFlowBase {
  assert: Comparison;
  title?: string;
  details?: string;
  report?: ReportLevel | ReportConfig;
}

/**
 * Soft/hard evaluation block under a judge step.
 * Metric keys map to thresholds; optional `criteria` is a free-text list.
 */
export type JudgeEvalBlock = JudgeChecksMap & {
  criteria?: string[];
};

/** AI judge step — `context` + soft `expect` / hard `require` (like call expect + require). */
export interface TestFlowJudge extends TestFlowBase {
  judge: string;
  id?: string;
  title?: string;
  /** Data shown to the judge (actual, expected, policy, …). */
  context?: Record<string, any>;
  /** Soft evaluation (continue on failure) — metrics + optional criteria. */
  expect?: JudgeEvalBlock;
  /** Hard evaluation (stop on failure) — metrics + optional criteria. */
  require?: JudgeEvalBlock;
  report?: ReportLevel|ReportConfig;
}

export interface TestFlowCondition extends TestFlowBase {
  if: Comparison;
  steps: TestFlowSteps;
  else?: TestFlowSteps;
}
export interface TestFlowRepeat extends TestFlowBase {
  repeat: number|string;
  steps: TestFlowSteps;
}
export interface TestFlowLoop extends TestFlowBase {
  for: Repeat|Timestr|string;
  steps: TestFlowSteps;
}
export interface TestFlowJS extends TestFlowBase {
  js: string
}
export interface TestFlowPrint extends TestFlowBase {
  print: string
}
export interface TestFlowDelay extends TestFlowBase {
  // delay duration: supports numbers (ms) or string with units: ns, ms, s, m, h
  delay: number|string;
}

export interface TestFlowSet extends TestFlowBase {
  set: Record<string, any>;
}
export interface TestFlowVar extends TestFlowBase {
  var : Record<string, any>;
}
export interface TestFlowConst extends TestFlowBase {
  const : Record<string, any>;
}
export interface TestFlowLet extends TestFlowBase {
  let : Record<string, any>;
}
export interface TestFlowData extends TestFlowBase {
  data: string;  // alias of an imported CSV file
}
export interface TestFlowSetEnv extends TestFlowBase {
  setenv: Record<string, any>;  // Maps env var names to output keys or literal values
}
export interface TestFlowRun extends TestFlowBase {
  run: string;  // alias of an imported server file
}
export type TestFlowStep = TestFlowCallTest|TestFlowCallAPI|TestFlowHttp|TestFlowCheck|
    TestFlowAssert|TestFlowJudge|
    TestFlowCondition|TestFlowRepeat|TestFlowLoop|TestFlowJS|
    TestFlowPrint|TestFlowDelay|TestFlowSet|TestFlowVar|TestFlowConst|
    TestFlowLet|TestFlowData|TestFlowSetEnv|TestFlowRun;

export type TestFlowSteps = TestFlowStep[];

export type TestFlowStageId = string;

export interface TestFlowStage {
  id: TestFlowStageId;
  title?: string;
  condition?: Comparison;
  after?: TestFlowStageId|TestFlowStageId[];
  steps: TestFlowSteps;
}

export type TestFlowStages = TestFlowStage[];

export interface TestDataBase extends MMTFile {
  title: string;
  tags: string[];
  description: string;
import?: Record<string, string>;
  inputs?: Record<string, string>;
  outputs?: Record<string, string>;
  /**
   * Optional call-cache TTL/expiry for imported tests (phase 1).
   * Duration (`5m`), epoch number, or date/time text containing `:`.
   */
  cache?: number|string;
  steps?: TestFlowSteps;
  stages?: TestFlowStages;
}

export interface TestDataSteps extends TestDataBase {
  steps?: TestFlowSteps;
}
export interface TestDataStages extends TestDataBase {
  stages?: TestFlowStages;
}

export type TestData = TestDataSteps|TestDataStages;

export const flowTypeOptions = [
  'call', 'http', 'run', 'check', 'assert', 'judge',
  'if', 'for', 'repeat', 'delay', 'end', 'js',
  'print', 'set', 'var', 'const', 'let', 'setenv'
] as FlowType[];

// Flow types that the UI can add as individual steps/folders
export const addableFlowTypes = [
  'print', 'call', 'http', 'run', 'js', 'set', 'var', 'const', 'let', 'assert', 'check',
  'judge', 'if',
  'for', 'repeat', 'delay', 'setenv', 'stage'
] as FlowType[];
export type CheckOps =
    '<'|'>'|'<='|'>='|'=='|'!='|'=@'|'!@'|'=C'|'!C'|'=^'|'!^'|'=$'|'!$'|
    '=*'|'!*'|'=S'|'!S'|'=#'|'!#'|'<#'|'<=#'|'>#'|'>=#'|
    '=i'|'!i'|'=X'|'!X'|'=iX'|'!iX'|
    '>%'|'<%'|`>${number}%`|`<${number}%`|
    '=~'|'!~'|'=s~'|'!s~'|`=${string}~`|`!${string}~`;

export const DEFAULT_FUZZY_PERCENT = 80;
export const DEFAULT_TIME_VELOCITY = '1s';

/** Combined duration used by `=5s~` / `=1m30s~`. */
export const TIME_DURATION_PATTERN = '(?:\\d+(?:\\.\\d+)?(?:ms|s|m|h|d|w))+';
/** Time operator with a velocity (`=5s~`). Bare `=~` is the deprecated as-string operator. */
export const TIME_OPERATOR_WITH_DURATION_PATTERN = `[=!]${TIME_DURATION_PATTERN}~`;
/** Time operator with optional velocity (`=s~` or `=5s~`). */
export const TIME_OPERATOR_PATTERN = `[=!](?:s|${TIME_DURATION_PATTERN})~`;
export const FUZZY_PERCENT_OPERATOR_PATTERN = '[<>](?:0|[1-9][0-9]?|100)%';

export const opsList: CheckOps[] = [
  '<', '>', '<=', '>=', '==', '!=', '=@', '!@', '=C', '!C', '=^', '!^', '=$',
  '!$', '=*', '!*', '=S', '!S', '=#', '!#', '<#', '<=#', '>#', '>=#',
  '=i', '!i', '=X', '!X', '=iX', '!iX', '>%', '<%', '=s~', '!s~', '=~', '!~'
];

export const selectableOpsList: CheckOps[] = [
  '<', '>', '<=', '>=', '==', '!=', '=@', '!@', '=C', '!C', '=^', '!^', '=$',
  '!$', '=*', '!*', '=S', '!S', '=#', '!#', '<#', '<=#', '>#', '>=#',
  '=i', '!i', '=X', '!X', '=iX', '!iX', '>%', '<%', '=s~', '!s~'
];

export const opsNames = [
  'less than', 'greater than', 'less than or equal', 'greater than or equal',
  'equal', 'not equal', 'is in', 'is not in', 'contains', 'does not contain',
  'starts with', 'does not start with', 'ends with', 'does not end with',
  'matches regex', 'does not match regex',
  'equal (as string)', 'not equal (as string)',
  'length/count equals', 'length/count not equals',
  'length/count less than', 'length/count less or equal',
  'length/count greater than', 'length/count greater or equal',
  'equal (ignore case)', 'not equal (ignore case)',
  'equal (trim)', 'not equal (trim)',
  'equal (trim, ignore case)', 'not equal (trim, ignore case)',
  'fuzzy match at least percent', 'fuzzy match less than percent',
  'times within velocity', 'times not within velocity',
  'equal (as string, deprecated)', 'not equal (as string, deprecated)'
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Alternation for parsing `actual OP expected`, longest/parameterized first. */
export function comparisonOperatorPattern(): string {
  return [
    FUZZY_PERCENT_OPERATOR_PATTERN,
    TIME_OPERATOR_WITH_DURATION_PATTERN,
    ...opsList.slice().sort((a, b) => b.length - a.length).map(escapeRegExp),
  ].join('|');
}

/** Split `actual operator expected`. Returns null when no operator is found. */
export function parseComparisonLine(comp: string): {actual: string; operator: string; expected: string}|null {
  const trimmed = String(comp ?? '').trim();
  if (!trimmed) {
    return null;
  }
  const operatorRe = new RegExp(`(?:^|\\s)(${comparisonOperatorPattern()})(?=\\s|$)`, 'g');
  let match: RegExpExecArray|null;
  while ((match = operatorRe.exec(trimmed))) {
    const operator = match[1];
    const operatorStart = match.index + match[0].length - operator.length;
    const actual = trimmed.slice(0, operatorStart).trim();
    if (!actual) {
      continue;
    }
    const expected = trimmed.slice(operatorStart + operator.length).trim();
    return {actual, operator, expected};
  }
  return null;
}

export function isFuzzyPercentOperator(op: string): op is `>${number}%`|`<${number}%` {
  return /^[<>](0|[1-9][0-9]?|100)%$/.test(op);
}

export function isFuzzyPercentSelectOperator(op: string): op is '>%'|'<%' {
  return op === '>%' || op === '<%';
}

export function isFuzzyPercentAnyOperator(op: string): boolean {
  return isFuzzyPercentSelectOperator(op) || isFuzzyPercentOperator(op);
}

export function getFuzzyPercentOperatorBase(op: string): '>%'|'<%'|undefined {
  if (op === '>%' || (isFuzzyPercentOperator(op) && op.startsWith('>'))) {
    return '>%';
  }
  if (op === '<%' || (isFuzzyPercentOperator(op) && op.startsWith('<'))) {
    return '<%';
  }
  return undefined;
}

export function getFuzzyPercentOperatorValue(op: string): number {
  if (isFuzzyPercentOperator(op)) {
    return Number(op.slice(1, -1));
  }
  return DEFAULT_FUZZY_PERCENT;
}

export function makeFuzzyPercentOperator(base: '>%'|'<%', percent: number): `>${number}%`|`<${number}%` {
  const normalized = Math.max(0, Math.min(100, Math.round(Number(percent))));
  return `${base[0]}${normalized}%` as `>${number}%`|`<${number}%`;
}

const TIME_OPERATOR_RE = new RegExp(`^${TIME_OPERATOR_PATTERN}$`);
const TIME_OPERATOR_WITH_DURATION_RE = new RegExp(`^${TIME_OPERATOR_WITH_DURATION_PATTERN}$`);

export function isTimeOperator(op: string): op is `=${string}~`|`!${string}~` {
  return TIME_OPERATOR_WITH_DURATION_RE.test(op);
}

export function isTimeSelectOperator(op: string): op is '=s~'|'!s~' {
  return op === '=s~' || op === '!s~';
}

export function isTimeAnyOperator(op: string): boolean {
  return isTimeSelectOperator(op) || isTimeOperator(op);
}

export function getTimeOperatorBase(op: string): '=s~'|'!s~'|undefined {
  if (op === '=s~' || (isTimeOperator(op) && op.startsWith('='))) {
    return '=s~';
  }
  if (op === '!s~' || (isTimeOperator(op) && op.startsWith('!'))) {
    return '!s~';
  }
  return undefined;
}

export function normalizeTimeVelocity(raw: string): string|undefined {
  const trimmed = String(raw ?? '').trim().toLowerCase()
      .replace(/^[!=]/, '')
      .replace(/~$/, '');
  if (!trimmed) {
    return DEFAULT_TIME_VELOCITY;
  }
  if (unsignedDurationMs(trimmed) === undefined) {
    return undefined;
  }
  return trimmed;
}

export function getTimeOperatorVelocity(op: string): string {
  if (isTimeSelectOperator(op)) {
    return DEFAULT_TIME_VELOCITY;
  }
  if (isTimeOperator(op)) {
    return op.slice(1, -1);
  }
  return DEFAULT_TIME_VELOCITY;
}

export function makeTimeOperator(base: '=s~'|'!s~', velocity: string): `=${string}~`|`!${string}~` {
  const normalized = normalizeTimeVelocity(velocity) ?? DEFAULT_TIME_VELOCITY;
  return `${base[0]}${normalized}~` as `=${string}~`|`!${string}~`;
}

/** Longest-first so `<=` / `>=` / `!=` win over single-char prefixes. */
const OPS_BY_LENGTH = [...opsList].sort((a, b) => b.length - a.length);
const TIME_OPERATOR_PREFIX_RE = new RegExp(`^(${TIME_OPERATOR_PATTERN})(?:\\s+(.*)|$)`);

export function splitCheckOperatorPrefix(value: string): { operator: string; expected: string } | undefined {
  const trimmed = String(value).trim();
  const fuzzyMatch = trimmed.match(/^([<>](?:0|[1-9][0-9]?|100)%)(?:\s+(.*)|$)/);
  if (fuzzyMatch) {
    return { operator: fuzzyMatch[1], expected: (fuzzyMatch[2] || '').trim() };
  }
  const timeMatch = trimmed.match(TIME_OPERATOR_PREFIX_RE);
  if (timeMatch && TIME_OPERATOR_RE.test(timeMatch[1])) {
    return { operator: timeMatch[1], expected: (timeMatch[2] || '').trim() };
  }
  for (const op of OPS_BY_LENGTH) {
    if (trimmed.startsWith(op + ' ') || trimmed === op) {
      return { operator: op, expected: trimmed.slice(op.length).trim() };
    }
  }
  return undefined;
}

/**
 * Strip a single layer of matching quotes from an expect literal.
 * `''` / `""` → empty string; `"fail test"` → `fail test`.
 * Leaves unquoted text unchanged. Does not treat bare `omit` specially.
 */
export function unquoteExpectLiteral(value: string): string {
  const trimmed = String(value ?? '').trim();
  if (trimmed.length < 2) {
    return trimmed;
  }
  const quote = trimmed[0];
  if ((quote !== '"' && quote !== "'") || trimmed[trimmed.length - 1] !== quote) {
    return trimmed;
  }
  const inner = trimmed.slice(1, -1);
  if (quote === '"') {
    return inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return inner.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
}

/** True when the raw (pre-unquote) expected token is a quoted string literal. */
export function isQuotedExpectLiteral(value: string): boolean {
  const trimmed = String(value ?? '').trim();
  if (trimmed.length < 2) {
    return false;
  }
  const quote = trimmed[0];
  return (quote === '"' || quote === "'") && trimmed[trimmed.length - 1] === quote;
}

export function getOpOptionLabel(op: CheckOps): string {
  const idx = opsList.indexOf(op);
  if (idx < 0 && isFuzzyPercentOperator(op)) {
    const prefix = op.startsWith('<') ? 'fuzzy match less than' : 'fuzzy match at least';
    return `${op} — ${prefix} ${op.slice(1)}`;
  }
  if (idx < 0 && isTimeOperator(op)) {
    const prefix = op.startsWith('!') ? 'times not within' : 'times within';
    return `${op} — ${prefix} ${getTimeOperatorVelocity(op)}`;
  }
  return idx >= 0 ? `${op} — ${opsNames[idx]}` : op;
}