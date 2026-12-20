import type {CheckLogMode} from '../data/CommonData';
import type {FileLoader} from '../jser/JSerFileLoader';
import {parseCacheExpiryAtMs} from '../jser/JSerHelper';
import {applyOmitToOutgoingRequest, isOmitSentinel, normalizeOmitToNull, OMIT_SENTINEL, restoreOmitKeyword, restoreOmitKeywordInText} from '../tokens/omitKeyword';
import {buildMultipartBodyFromParts} from '../network/multipartBody';
import {applyGraphqlWireRequest} from '../network/graphqlRequest';
import {comparisonOperatorPattern, DEFAULT_TIME_VELOCITY} from '../data/TestData';
import {unsignedDurationMs} from '../util/durationParse';
import {wrapJsHelperModuleSource} from './jsModuleExport';
import type {JudgeData, JudgeResult} from '../data/JudgeData';
import {
  normalizeJudgeCheckValue,
  splitJudgeEvalBlock,
  unionJudgeChecksForModel,
} from '../data/JudgeData';
import {evaluateJudge} from '../judge/judgeEngine';
import {resolveDeferredEnvTokens} from '../env/resolveDeferredEnvTokens';
import {resolveInputsMap, resolveInputsMapAsync} from '../tokens/variableReplacer';
import '../judge/judgeEngineOllama';
import '../judge/judgeEngineProviders';

/** Used by generated root wrappers to resolve e:/i: in inputs at runtime. */
export const resolveInputsMap_ = resolveInputsMap;
/** Await file-backed env getters, then resolve inputs. */
export const resolveInputsMapAsync_ = resolveInputsMapAsync;
/**
 * Unbound live-e: walker for UI Send overrides. jsRunner binds it as
 * `resolveDeferredEnvTokens_(value)` with the in-scope `mmtEnv_` reader —
 * do not export a `_` alias here or the Function body double-declares it.
 */
export {resolveDeferredEnvTokens};

/**
 * Abort signal for cooperative test cancellation.
 * Set via setAbortSignal_ before each run, checked by checkAbort_
 * which is injected between test steps.
 */
let __mmtAbortSignal: AbortSignal|undefined;

export class TestAbortError extends Error {
  readonly kind = 'test-abort' as const;
  constructor() {
    super('Test run was stopped');
    this.name = 'TestAbortError';
  }
}

export class AssertionFailedError extends Error {
  readonly kind = 'assertion-failed' as const;
  constructor() {
    super('Assertion failed');
    this.name = 'AssertionFailedError';
  }
}

export function isTestAbortError(e: unknown): e is TestAbortError {
  return e instanceof TestAbortError ||
      (!!e && typeof e === 'object' && (e as any).kind === 'test-abort');
}

export function isAssertionFailedError(e: unknown): e is AssertionFailedError {
  return e instanceof AssertionFailedError ||
      (!!e && typeof e === 'object' && (e as any).kind === 'assertion-failed');
}

export const setAbortSignal_ = (signal: AbortSignal|undefined) => {
  __mmtAbortSignal = signal;
};

/** Clear only if this run still owns the global signal (avoids wiping a newer run). */
export const clearAbortSignalIf_ = (signal: AbortSignal|undefined) => {
  if (__mmtAbortSignal === signal) {
    __mmtAbortSignal = undefined;
  }
};

export const checkAbort_ = () => {
  if (__mmtAbortSignal?.aborted) {
    throw new TestAbortError();
  }
};

export function less_(a: any, b: any) {
  return a < b;
}

export function greater_(a: any, b: any) {
  return a > b;
}

export function lessOrEqual_(a: any, b: any) {
  return a <= b;
}

export function greaterOrEqual_(a: any, b: any) {
  return a >= b;
}

function deepEquals_(a: any, b: any): boolean {
  if (a === b) {
    return true;
  }
  if (a === null || b === null || a === undefined || b === undefined) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!deepEquals_(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) {
      return false;
    }
    for (const key of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) {
        return false;
      }
      if (!deepEquals_(a[key], b[key])) {
        return false;
      }
    }
    return true;
  }
  return false;
}

export function equals_(a: any, b: any) {
  // If either side is the omit sentinel, treat as an omit/presence check so
  // callers that still pass `__MMT_OMIT__` as a value work correctly.
  if (b === OMIT_SENTINEL) {
    return isOmitted_(a);
  }
  if (a === OMIT_SENTINEL) {
    return isOmitted_(b);
  }
  return deepEquals_(normalizeOmitToNull(a), normalizeOmitToNull(b));
}

export function notEquals_(a: any, b: any) {
  return !equals_(a, b);
}

/** True when a value is missing / null / the omit sentinel. */
export function isOmitted_(value: any): boolean {
  return value === undefined || value === null || value === OMIT_SENTINEL;
}

export function isNotOmitted_(value: any): boolean {
  return !isOmitted_(value);
}

/**
 * Drop omit-marked fields from a request before it is sent. Generated API code
 * calls this because call-time inputs are only resolved at runtime.
 */
export function applyOmitToRequest_(req: any, format?: string): any {
  return applyOmitToOutgoingRequest(req, format);
}

export {resolveRequestFormat as resolveRequestFormat_} from '../tokens/formatResolve';

/** GraphQL Send snapshots carry `graphql`, not a wire `body`. */
export const applyGraphqlWireRequest_ = applyGraphqlWireRequest;

export async function buildMultipartBodyFromParts_(
    parts: unknown,
    readBinaryFile: (path: string) => Promise<Buffer | Uint8Array>,
) {
  return buildMultipartBodyFromParts(parts, readBinaryFile);
}

/**
 * Coerce any value to a string for substring / regex / prefix checks.
 * Objects and arrays become JSON so `body =C POST` works on parsed JSON bodies
 * (and XML/text already stored as strings stays unchanged).
 */
function asComparableString_(value: any): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Type-unsafe equality: compare `String(a)` to `String(b)` (XML string vs YAML bool/number). */
export function equalsAsString_(a: any, b: any) {
  if (b === OMIT_SENTINEL) {
    return isOmitted_(a);
  }
  if (a === OMIT_SENTINEL) {
    return isOmitted_(b);
  }
  return asComparableString_(normalizeOmitToNull(a)) ===
      asComparableString_(normalizeOmitToNull(b));
}

export function notEqualsAsString_(a: any, b: any) {
  return !equalsAsString_(a, b);
}

export function equalsIgnoreCase_(a: any, b: any) {
  return asComparableString_(a).toLowerCase() === asComparableString_(b).toLowerCase();
}

export function notEqualsIgnoreCase_(a: any, b: any) {
  return !equalsIgnoreCase_(a, b);
}

export function trimEquals_(a: any, b: any) {
  return asComparableString_(a).trim() === asComparableString_(b).trim();
}

export function notTrimEquals_(a: any, b: any) {
  return !trimEquals_(a, b);
}

export function trimEqualsIgnoreCase_(a: any, b: any) {
  return asComparableString_(a).trim().toLowerCase() === asComparableString_(b).trim().toLowerCase();
}

export function notTrimEqualsIgnoreCase_(a: any, b: any) {
  return !trimEqualsIgnoreCase_(a, b);
}

export function isAt_(a: any, b: any) {
  // Checks if a is in b (string compare; objects/arrays JSON-stringified)
  return asComparableString_(b).includes(asComparableString_(a));
}

export function isNotAt_(a: any, b: any) {
  return !isAt_(a, b);
}

export function contains_(a: any, b: any) {
  // Checks if a contains b (string compare; objects/arrays JSON-stringified)
  return asComparableString_(a).includes(asComparableString_(b));
}

export function notContains_(a: any, b: any) {
  return !contains_(a, b);
}

function regexFrom_(pattern: any): RegExp {
  const source = String(pattern ?? '');
  const literal = source.match(/^\/(.*)\/([dgimsuvy]*)$/);
  if (literal) {
    return new RegExp(literal[1], literal[2]);
  }
  return new RegExp(source);
}

export function matches_(a: any, b: any) {
  // b is a regex string, e.g. "^foo.*" or "/foo/i"
  try {
    const re = regexFrom_(b);
    return re.test(asComparableString_(a));
  } catch {
    return false;
  }
}

export function notMatches_(a: any, b: any) {
  try {
    const re = regexFrom_(b);
    return !re.test(asComparableString_(a));
  } catch {
    return true;
  }
}

export function lengthOf_(value: any): number {
  if (Array.isArray(value)) {
    return value.length;
  }
  if (value && typeof value === 'object') {
    // For plain objects, =# counts root-level entries only.
    return Object.keys(value).length;
  }
  return String(value ?? '').length;
}

export function lengthEquals_(actual: any, expected: any) {
  return lengthOf_(actual) === Number(expected);
}

export function notLengthEquals_(actual: any, expected: any) {
  return !lengthEquals_(actual, expected);
}

export function lengthLess_(actual: any, expected: any) {
  return lengthOf_(actual) < Number(expected);
}

export function lengthLessOrEqual_(actual: any, expected: any) {
  return lengthOf_(actual) <= Number(expected);
}

export function lengthGreater_(actual: any, expected: any) {
  return lengthOf_(actual) > Number(expected);
}

export function lengthGreaterOrEqual_(actual: any, expected: any) {
  return lengthOf_(actual) >= Number(expected);
}

function similarityRatio_(actual: any, expected: any): number {
  const actualText = asComparableString_(actual);
  const expectedText = asComparableString_(expected);
  const actualLength = actualText.length;
  const expectedLength = expectedText.length;
  const maxLength = Math.max(actualLength, expectedLength);
  if (maxLength === 0) {
    return 1;
  }
  const distances: number[][] = Array.from({ length: actualLength + 1 }, () => Array(expectedLength + 1).fill(0));
  for (let actualIndex = 0; actualIndex <= actualLength; actualIndex++) {
    distances[actualIndex][0] = actualIndex;
  }
  for (let expectedIndex = 0; expectedIndex <= expectedLength; expectedIndex++) {
    distances[0][expectedIndex] = expectedIndex;
  }
  for (let actualIndex = 1; actualIndex <= actualLength; actualIndex++) {
    for (let expectedIndex = 1; expectedIndex <= expectedLength; expectedIndex++) {
      const cost = actualText[actualIndex - 1] === expectedText[expectedIndex - 1] ? 0 : 1;
      distances[actualIndex][expectedIndex] = Math.min(
        distances[actualIndex - 1][expectedIndex] + 1,
        distances[actualIndex][expectedIndex - 1] + 1,
        distances[actualIndex - 1][expectedIndex - 1] + cost,
      );
    }
  }
  return (maxLength - distances[actualLength][expectedLength]) / maxLength;
}

export function similarityPercent_(actual: any, expected: any): number {
  return Math.round(similarityRatio_(actual, expected) * 100);
}

export function fuzzyMatch_(actual: any, expected: any, percent: any) {
  const threshold = Number(percent);
  if (!Number.isFinite(threshold)) {
    return false;
  }
  return similarityPercent_(actual, expected) >= threshold;
}

export function notFuzzyMatch_(actual: any, expected: any, percent: any) {
  return !fuzzyMatch_(actual, expected, percent);
}

const TIME_OF_DAY_RE = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

function timeOfDayMs_(value: string): number|undefined {
  const match = TIME_OF_DAY_RE.exec(value);
  if (!match) {
    return undefined;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  const millis = Number((match[4] || '0').padEnd(3, '0'));
  if (hours > 23 || minutes > 59 || seconds > 59) {
    return undefined;
  }
  return (((hours * 60) + minutes) * 60 + seconds) * 1000 + millis;
}

/** Convert a date, datetime, epoch, or `HH:mm[:ss]` value to milliseconds. */
export function toEpochMs_(value: any): number|undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : undefined;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return undefined;
    }
    return value < 1e12 ? Math.round(value * 1000) : Math.round(value);
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const timeOfDay = timeOfDayMs_(trimmed);
  if (timeOfDay !== undefined) {
    return timeOfDay;
  }
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    return toEpochMs_(Number(trimmed));
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function timeVelocityMs_(velocity: any): number {
  if (typeof velocity === 'number' && Number.isFinite(velocity) && velocity >= 0) {
    return Math.round(velocity);
  }
  const parsed = unsignedDurationMs(String(velocity ?? ''));
  if (parsed !== undefined) {
    return parsed;
  }
  return unsignedDurationMs(DEFAULT_TIME_VELOCITY) ?? 1000;
}

export function timeDeltaMs_(actual: any, expected: any): number|undefined {
  const actualKind = typeof actual === 'string' && timeOfDayMs_(actual.trim()) !== undefined;
  const expectedKind = typeof expected === 'string' && timeOfDayMs_(String(expected).trim()) !== undefined;
  if (actualKind !== expectedKind) {
    return undefined;
  }
  const left = toEpochMs_(actual);
  const right = toEpochMs_(expected);
  if (left === undefined || right === undefined) {
    return undefined;
  }
  return Math.abs(left - right);
}

export function timeEquals_(actual: any, expected: any, velocity: any) {
  const delta = timeDeltaMs_(actual, expected);
  if (delta === undefined) {
    return false;
  }
  return delta <= timeVelocityMs_(velocity);
}

export function notTimeEquals_(actual: any, expected: any, velocity: any) {
  const delta = timeDeltaMs_(actual, expected);
  if (delta === undefined) {
    return false;
  }
  return delta > timeVelocityMs_(velocity);
}

function extractComparisonOperator_(comparison: string): string | undefined {
  const trimmed = String(comparison ?? '').trim();
  const match = /(?:^|\s)([<>](?:%|0|[1-9][0-9]?|100)%)(?=\s|$)/.exec(trimmed);
  return match?.[1];
}

function similarityForComparison_(comparison: string, actual: any, expected: any): number | undefined {
  const operator = extractComparisonOperator_(comparison);
  if (!operator || !/^[<>](?:%|0|[1-9][0-9]?|100)%$/.test(operator)) {
    return undefined;
  }
  return similarityPercent_(actual, expected);
}

function countForComparison_(comparison: string, actual: any): number | undefined {
  if (!/(?:<=#|>=#|<#|>#|[=!]#)/.test(String(comparison ?? ''))) {
    return undefined;
  }
  return lengthOf_(actual);
}

export function startsWith_(a: any, b: any) {
  return asComparableString_(a).startsWith(asComparableString_(b));
}

export function notStartsWith_(a: any, b: any) {
  return !startsWith_(a, b);
}

export function endsWith_(a: any, b: any) {
  return asComparableString_(a).endsWith(asComparableString_(b));
}

export function notEndsWith_(a: any, b: any) {
  return !endsWith_(a, b);
}

let __mmtFileLoader: FileLoader|undefined;
const __mmtJsModuleCache = new Map<string, any>();

/** Runtime re-export so generated test JS can compute cache expiry at store time. */
export const parseCacheExpiryAtMs_ = parseCacheExpiryAtMs;

export const setFileLoader_ = (loader: FileLoader|undefined) => {
  __mmtFileLoader = loader;
};

export const importJsModule_ = async(
    resolvedPath: string,
    options?: {
      moduleId?: string;
      forceReload?: boolean;
    }): Promise<any> => {
  const path = String(resolvedPath ?? '');
  if (!path) {
    throw new Error('importJsModule_: empty path');
  }
  const forceReload = options?.forceReload === true;
  if (!forceReload && __mmtJsModuleCache.has(path)) {
    return __mmtJsModuleCache.get(path);
  }
  if (typeof __mmtFileLoader !== 'function') {
    throw new Error(
        'importJsModule_: fileLoader is not available in this runtime');
  }
  const source = await __mmtFileLoader(path);
  const sourceText = String(source ?? '');
  if (!sourceText.trim()) {
    throw new Error(`importJsModule_: empty module source for ${path}`);
  }
  const moduleObj: {exports: any} = {exports: {}};
  const moduleId = options?.moduleId || path;

  // Evaluate as CommonJS-like module. Top-level `function foo()` /
  // `const foo = () => {}` bindings are auto-attached onto module.exports
  // when not already exported (so helpers need not use module.exports).
  const wrapped = wrapJsHelperModuleSource(sourceText);
  const fn = new Function('module', '__filename', '__dirname', wrapped);
  const exported = fn(moduleObj, moduleId, '');

  // If the module reassigned module.exports, ensure our stored reference matches.
  moduleObj.exports = exported;

  __mmtJsModuleCache.set(path, exported);
  return exported;
};

// ---------------------------------------------------------------------------
// In-run test call cache (see AI/sdd/sdd-test-call-cache.md)
// ---------------------------------------------------------------------------

type TestCallCacheEntry = {
  title: string;
  inputs: Record<string, any>;
  outputs: any;
  expiresAt: number;
  filePath?: string;
};

const __mmtTestCallCache = new Map<string, TestCallCacheEntry>();

/** Read-only snapshot for the Cache panel (expired entries omitted). */
export type TestCallCacheSnapshot = {
  kind: 'test-call';
  title: string;
  filePath?: string;
  inputs: Record<string, any>;
  outputs: any;
  expiresAt: number;
  remainingMs: number;
};

function stableJsonForCache_(value: any): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(v => stableJsonForCache_(v)).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' +
      keys.map(k => JSON.stringify(k) + ':' + stableJsonForCache_(value[k]))
          .join(',') +
      '}';
}

function testCallCacheKey_(title: string, inputs: Record<string, any>): string {
  return String(title ?? '') + '\0' + stableJsonForCache_(inputs ?? {});
}

function deepCloneCacheValue_(value: any): any {
  if (value === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

/** Clear the in-run test call cache (outermost run start/end). */
export const clearTestCallCache_ = (): void => {
  __mmtTestCallCache.clear();
};

/**
 * Lookup a cached test return value. On hit, returns a clone marked with
 * `_.cached = true` for report UIs. Returns undefined on miss/expiry.
 */
export const getTestCallCache_ =
    (title: string, inputs: Record<string, any>): any|undefined => {
      const key = testCallCacheKey_(title, inputs);
      const entry = __mmtTestCallCache.get(key);
      if (!entry) {
        return undefined;
      }
      if (Date.now() >= entry.expiresAt) {
        __mmtTestCallCache.delete(key);
        return undefined;
      }
      const clone = deepCloneCacheValue_(entry.outputs);
      if (!clone || typeof clone !== 'object' || Array.isArray(clone)) {
        return {_ : {cached: true}, value: clone};
      }
      if (!clone._ || typeof clone._ !== 'object' || Array.isArray(clone._)) {
        clone._ = {cached: true};
      } else {
        clone._ = {...clone._, cached: true};
      }
      return clone;
    };

/** Store outputs for a title+inputs key until absolute expiry (ms epoch). */
export const setTestCallCache_ = (
    title: string, inputs: Record<string, any>, outputs: any,
    expiresAt: number, filePath?: string): void => {
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) {
    return;
  }
  const clone = deepCloneCacheValue_(outputs);
  if (clone && typeof clone === 'object' && !Array.isArray(clone) && clone._ &&
      typeof clone._ === 'object' && !Array.isArray(clone._) &&
      Object.prototype.hasOwnProperty.call(clone._, 'cached')) {
    const rest = {...clone._};
    delete rest.cached;
    clone._ = rest;
  }
  const path = typeof filePath === 'string' && filePath.trim() ?
      filePath.trim() :
      undefined;
  __mmtTestCallCache.set(testCallCacheKey_(title, inputs), {
    title: String(title ?? ''),
    inputs: deepCloneCacheValue_(inputs ?? {}) || {},
    outputs: clone,
    expiresAt,
    ...(path ? {filePath: path} : {}),
  });
};

/** List live test-call cache entries (view-only; does not change policy). */
export const listTestCallCacheEntries_ = (): TestCallCacheSnapshot[] => {
  const now = Date.now();
  const out: TestCallCacheSnapshot[] = [];
  for (const [key, entry] of __mmtTestCallCache.entries()) {
    if (now >= entry.expiresAt) {
      __mmtTestCallCache.delete(key);
      continue;
    }
    out.push({
      kind: 'test-call',
      title: entry.title,
      ...(entry.filePath ? {filePath: entry.filePath} : {}),
      inputs: deepCloneCacheValue_(entry.inputs) || {},
      outputs: deepCloneCacheValue_(entry.outputs),
      expiresAt: entry.expiresAt,
      remainingMs: entry.expiresAt - now,
    });
  }
  out.sort((a, b) => a.remainingMs - b.remainingMs);
  return out;
};

declare const __mmtReportStep:|((event: Record<string, any>) => void)|undefined;
declare const __mmtRunId: string|undefined;
declare const __mmtId: string|undefined;

type StepType = 'check'|'assert'|'debug';
export type {CheckLogMode} from '../data/CommonData';

const resolveReporter = () =>
    (typeof __mmtReportStep === 'function' ? __mmtReportStep : undefined);

const ensurePayload = (event: Record<string, any>): Record<string, any> => {
  const payload = {...event};
  if (typeof payload.timestamp !== 'number') {
    payload.timestamp = Date.now();
  }
  if (!payload.runId) {
    payload.runId = typeof __mmtRunId === 'string' ? __mmtRunId : '';
  }
  if (!payload.id && typeof __mmtId === 'string') {
    payload.id = __mmtId;
  }
  return payload;
};

let lastRunId: string|undefined;
let stepIndex = 0;
const stepIndexByRunId = new Map<string, number>();
const nextStepIndex = (): number => {
  const currentRunId = typeof __mmtRunId === 'string' ? __mmtRunId : '';
  if (currentRunId !== lastRunId) {
    lastRunId = currentRunId;
    stepIndex = 0;
    // Don't clear the map — other parallel tests may still be using their
    // entries.  The map is keyed by runId so stale entries from finished
    // runs are harmless and will be overwritten on the next suite run.
  }
  stepIndex += 1;
  return stepIndex;
};

const nextStepIndexFor = (runId: string): number => {
  if (!runId) {
    return nextStepIndex();
  }
  const current = stepIndexByRunId.get(runId) || 0;
  const next = current + 1;
  stepIndexByRunId.set(runId, next);
  return next;
};

const normalizeComparison = (value: unknown): string => {
  const normalizedValue = restoreOmitKeyword(value);
  if (typeof value === 'string') {
    return restoreOmitKeywordInText(value);
  }
  if (normalizedValue === null || normalizedValue === undefined) {
    return '';
  }
  try {
    return JSON.stringify(normalizedValue);
  } catch {
    return String(normalizedValue);
  }
};

const normalizeMessage = (value: unknown): string|undefined => {
  if (typeof value === 'string') {
    return value;
  }
  return undefined;
};

const normalizeTitleDetails = (title: unknown, details: unknown): {
  title?: string;
  details?: string;
} => {
  const t = normalizeMessage(title);
  const d = normalizeMessage(details);
  return {
    title: t,
    // Details carry the serialized call result, where a missing output is the
    // sentinel. Reports and panels must show `omit` instead of the marker.
    details: typeof d === 'string' ? restoreOmitKeywordInText(d) : d,
  };
};

/** True when call-result JSON details include `_.cached` from a test call cache hit. */
function detailsIndicateCached_(details: unknown): boolean {
  if (typeof details !== 'string' || !details.trim()) {
    return false;
  }
  try {
    const parsed = JSON.parse(details);
    return !!(parsed && typeof parsed === 'object' && parsed._ &&
              typeof parsed._ === 'object' && parsed._.cached === true);
  } catch {
    return false;
  }
}

const emitStep = (event: Record<string, any>) => {
  const reporter = resolveReporter();
  if (!reporter) {
    // No reporter — silently skip. This is normal for plain CLI runs
    // where no webview or test framework is listening for step events.
    return;
  }
  try {
    reporter(ensurePayload(event));
  } catch {
    // Ignore reporter errors so tests keep running
  }
};

export const report_ = (
    stepType: StepType, comparison: unknown, title: unknown,
    details: unknown, passed: boolean, actual?: any, expected?: any) => {
  reportWithContext_(undefined, undefined, undefined, stepType, comparison, title, details, passed, actual, expected);
};

export const reportWithContext_ = (
    reporter: ((event: Record<string, any>) => void)|undefined,
    runId: string|undefined,
    id: string|undefined,
    stepType: StepType, comparison: unknown, title: unknown,
    details: unknown, passed: boolean, actual?: any, expected?: any) => {
  const resolvedRunId = typeof runId === 'string' ? runId : '';

  // Build the expects array: either from an array (batched expects) or a
  // single comparison string (regular check/assert).
  const isExpectsArray = Array.isArray(comparison);
  const expects = isExpectsArray
      ? (comparison as any[]).map(i => ({
          comparison: normalizeComparison(i.comparison),
          actual: restoreOmitKeyword(i.actual),
          expected: restoreOmitKeyword(i.expected),
          status: i.passed ? 'passed' : 'failed',
          similarity: similarityForComparison_(normalizeComparison(i.comparison), i.actual, i.expected),
          count: countForComparison_(normalizeComparison(i.comparison), i.actual),
          ...(i.level === 'expect' || i.level === 'require' ? {level: i.level} : {}),
        }))
      : [{
          comparison: normalizeComparison(comparison),
          actual: restoreOmitKeyword(actual),
          expected: restoreOmitKeyword(expected),
          status: passed ? 'passed' : 'failed',
          similarity: similarityForComparison_(normalizeComparison(comparison), actual, expected),
          count: countForComparison_(normalizeComparison(comparison), actual),
        }];

  const payload: Record<string, any> = {
    scope: 'test-step',
    stepType,
    stepIndex: runId !== undefined ? nextStepIndexFor(resolvedRunId) : nextStepIndex(),
    status: passed ? 'passed' : 'failed',
    expects,
  };
  if (resolvedRunId) {
    payload.runId = resolvedRunId;
  }

  const normalized = normalizeTitleDetails(title, details);
  if (typeof normalized.title === 'string') {
    payload.title = normalized.title;
  }
  if (typeof normalized.details === 'string') {
    payload.details = normalized.details;
  }
  if (detailsIndicateCached_(details)) {
    payload.cached = true;
  }

  const resolvedId = (typeof id === 'string' && id) ? id :
      (typeof __mmtId === 'string' && __mmtId) ? __mmtId : undefined;
  if (resolvedId) {
    payload.id = resolvedId;
  }

  if (typeof reporter === 'function') {
    try {
      reporter(ensurePayload(payload));
    } catch {
      // Ignore reporter errors so tests keep running
    }
    return;
  }

  emitStep(payload);
};

/**
 * Keep only usable extracted API `setenv` values (same filtering as
 * resolveSetenvValues): drop empty/omitted entries, stringify objects.
 */
export const setenvValues_ = (extracted: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = {};
  for (const [name, raw] of Object.entries(extracted || {})) {
    if (!name || raw == null || raw === '' || isOmitSentinel(raw) ||
        raw === OMIT_SENTINEL) {
      continue;
    }
    out[name] = typeof raw === 'object' ? JSON.stringify(raw) : raw;
  }
  return out;
};

export const setenv_ = (variables: Record<string, any>) => {
  setenvWithContext_(undefined, undefined, undefined, variables);
};

export const setenvWithContext_ = (
    reporter: ((event: Record<string, any>) => void)|undefined,
    runId: string|undefined,
    id: string|undefined,
    variables: Record<string, any>) => {
  if (!variables || typeof variables !== 'object') {
    return;
  }
  const resolvedRunId = typeof runId === 'string' ? runId : '';
  const payload: Record<string, any> = {
    scope: 'setenv',
    variables: {...variables},
  };
  if (resolvedRunId) {
    payload.runId = resolvedRunId;
  }

  const resolvedId = (typeof id === 'string' && id) ? id :
      (typeof __mmtId === 'string' && __mmtId) ? __mmtId : undefined;
  if (resolvedId) {
    payload.id = resolvedId;
  }

  if (typeof reporter === 'function') {
    try {
      reporter(ensurePayload(payload));
    } catch {
      // Ignore reporter errors so tests keep running
    }
    return;
  }

  emitStep(payload);
};

/**
 * Server runner callback type.
 * Returns a cleanup function that stops the server when called.
 */
export type ServerRunner = (alias: string, filePath: string) => Promise<() => void>;

let __mmtServerRunner: ServerRunner | undefined;
/** Public running-server list for the current outermost suite/test run. */
const __mmtStartedServers = new Map<string, () => void>();
const __mmtPendingServers = new Map<string, Promise<'started'|'already-running'>>();
/** Nested tests/suites join this session; only depth 0 stops the list. */
let __mmtServerSessionDepth = 0;

function normalizeServerKey(alias: string): string {
  return String(alias || '').trim().replace(/\\/g, '/');
}

function uniqueServerKeys(aliases: Array<string|undefined>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const alias of aliases) {
    const key = normalizeServerKey(alias || '');
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(key);
  }
  return out;
}

export const setServerRunner_ = (runner: ServerRunner | undefined) => {
  __mmtServerRunner = runner;
};

/**
 * Join the public running-server session.
 * Returns true when this caller opened the outermost session.
 */
export const beginServerSession_ = (): boolean => {
  __mmtServerSessionDepth += 1;
  return __mmtServerSessionDepth === 1;
};

/**
 * Leave the public running-server session.
 * The outermost leave stops every mock on the list.
 */
export const endServerSession_ = (): {outermost: boolean; stopErrors: string[]} => {
  if (__mmtServerSessionDepth <= 1) {
    __mmtServerSessionDepth = 0;
    return {outermost: true, stopErrors: stopAllServers_()};
  }
  __mmtServerSessionDepth -= 1;
  return {outermost: false, stopErrors: []};
};

export const isServerSessionActive_ = (): boolean => {
  return __mmtServerSessionDepth > 0;
};

/**
 * Shared start for tests (`run:`) and suites (`servers:` / item servers).
 * If any alias is already on the public running-server list (or a start is in
 * flight), this is a no-op. Otherwise the mock is started once and registered
 * under every alias.
 */
export const ensureServerStarted_ = async (
    aliases: Array<string|undefined>,
    start: () => Promise<() => void>,
): Promise<'started'|'already-running'> => {
  const keys = uniqueServerKeys(aliases);
  if (keys.length === 0) {
    return 'already-running';
  }
  for (const key of keys) {
    if (__mmtStartedServers.has(key)) {
      return 'already-running';
    }
  }
  for (const key of keys) {
    const pending = __mmtPendingServers.get(key);
    if (pending) {
      return pending;
    }
  }
  const job = (async (): Promise<'started'|'already-running'> => {
    try {
      const cleanup = await start();
      for (const key of keys) {
        __mmtStartedServers.set(key, cleanup);
      }
      return 'started';
    } finally {
      for (const key of keys) {
        __mmtPendingServers.delete(key);
      }
    }
  })();
  for (const key of keys) {
    __mmtPendingServers.set(key, job);
  }
  return job;
};

/**
 * Start a mock server by alias. The alias must correspond to an imported server file.
 * If the server is already running, this is a no-op.
 */
export const startServer_ = async (alias: string): Promise<void> => {
  await ensureServerStarted_([alias], async () => {
    if (!__mmtServerRunner) {
      throw new Error(`Cannot start server "${alias}": no server runner configured`);
    }
    return __mmtServerRunner(alias, alias);
  });
};

/**
 * Register a server that was started externally (e.g. suite-level servers).
 * This prevents `startServer_` from trying to start a duplicate.
 * @param alias The server alias/path
 * @param cleanup The cleanup function to stop the server
 */
export const registerServer_ = (alias: string, cleanup: () => void): void => {
  const key = normalizeServerKey(alias);
  if (!key) {
    return;
  }
  __mmtStartedServers.set(key, cleanup);
};

/**
 * Aliases currently on the public running-server list.
 */
export const listRunningServers_ = (): string[] => {
  return Array.from(__mmtStartedServers.keys());
};

/**
 * Stop all servers started during this test/suite run.
 * Returns cleanup error messages (cleanup failures are otherwise ignored).
 */
export const stopAllServers_ = (): string[] => {
  const unique = new Set<() => void>();
  for (const cleanup of __mmtStartedServers.values()) {
    unique.add(cleanup);
  }
  __mmtStartedServers.clear();
  __mmtPendingServers.clear();
  __mmtServerSessionDepth = 0;
  const errors: string[] = [];
  for (const cleanup of unique) {
    try {
      cleanup();
    } catch (e: any) {
      errors.push(e?.message || String(e));
    }
  }
  return errors;
};

/**
 * Check if a server is running (or a start is in flight) by alias.
 */
export const isServerRunning_ = (alias: string): boolean => {
  const key = normalizeServerKey(alias);
  return __mmtStartedServers.has(key) || __mmtPendingServers.has(key);
};

/**
 * Infer the network protocol from a URL string.
 * Returns 'ws' for WebSocket URLs (ws:// or wss://), 'http' otherwise.
 */
export const protocolFromUrl_ = (url: string): string => {
  const t = (url || '').trim().toLowerCase();
  return t.startsWith('ws://') || t.startsWith('wss://') ? 'ws' : 'http';
};

/**
 * Format check/assert details for readable log output.
 * Tries to parse as JSON and pretty-print, recursively expanding any
 * string values that are themselves JSON.  Falls back to the raw string
 * if parsing fails.
 */

function displayValue(v: any): string {
  const normalized = restoreOmitKeyword(v);
  if (normalized === null || normalized === undefined) {
    return String(normalized);
  }
  if (typeof normalized === 'object') {
    try {
      return JSON.stringify(normalized);
    } catch {
      return String(normalized);
    }
  }
  return String(normalized);
}

/** Extract comparison operator from a raw check string like `status == 201`. */
function operatorFromComparison_(comparison: string): string {
  const trimmed = String(comparison ?? '').trim();
  if (!trimmed) {
    return '==';
  }
  const pattern = comparisonOperatorPattern();
  const operatorRe = new RegExp(`(?:^|\\s)(${pattern})(?=\\s|$)`, 'g');
  let match: RegExpExecArray|null;
  while ((match = operatorRe.exec(trimmed))) {
    const operator = match[1];
    const operatorStart = match.index + match[0].length - operator.length;
    const actual = trimmed.slice(0, operatorStart).trim();
    if (actual) {
      return operator;
    }
  }
  return '==';
}

function formatCheckLogLine_(
    passed: boolean, label: string, titlePart: string, raw: string, actual?: any,
    expected?: any): string {
  const base = `${passed ? '\u2713' : '\u00D7'} ${label} ${titlePart}"${raw}"`;
  if (passed) {
    return base;
  }
  const op = operatorFromComparison_(raw);
  return `${base} (${displayValue(actual)} ${op} ${displayValue(expected)})`;
}

function formatCheckDetails(raw: string): string {
  const sanitizedRaw = restoreOmitKeywordInText(raw);
  try {
    const expandJsonStrings = (obj: any): any => {
      if (typeof obj === 'string') {
        const trimmed = obj.trim();
        if ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
            (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
          try {
            return expandJsonStrings(JSON.parse(trimmed));
          } catch {
            return obj;
          }
        }
        return obj;
      }
      if (Array.isArray(obj)) {
        return obj.map(expandJsonStrings);
      }
      if (obj && typeof obj === 'object') {
        const result: Record<string, any> = {};
        for (const [k, v] of Object.entries(obj)) {
          result[k] = expandJsonStrings(v);
        }
        return result;
      }
      return obj;
    };
    const parsed = JSON.parse(sanitizedRaw);
    const expanded = restoreOmitKeyword(expandJsonStrings(parsed));
    return JSON.stringify(expanded, null, 2);
  } catch {
    return sanitizedRaw;
  }
}

/**
 * Unified check/assert helper. Handles logging, reporting, and throwing.
 *
 * @param passed    - result of the comparison (e.g. equals_(...))
 * @param type      - 'check' or 'assert'
 * @param raw       - the expression string, e.g. "foo == bar"
 * @param reportLevel - 'all' | 'fails' | 'none'
 * @param title     - optional check title
 * @param details   - optional details string
 * @param actual    - runtime actual value (for reporting and fail message)
 * @param expected  - runtime expected value (for reporting and fail message)
 * @param reportFn  - optional report function override (used by suite parallel
 *                    execution to inject a closure-based reporter instead of
 *                    relying on the module-level report_ which uses globals)
 */
export const check_ = (
    passed: boolean,
    type: 'check' | 'assert',
    raw: string,
    reportLevel: string,
    title?: string,
    details?: string,
    actual?: any,
    expected?: any,
    reportFn?: (...args: any[]) => void,
    consoleFn?: {log: (...a: any[]) => void; debug: (...a: any[]) => void; error: (...a: any[]) => void; trace: (...a: any[]) => void},
    checkLogMode: CheckLogMode = 'default',
): void => {
  const doReport = typeof reportFn === 'function' ? reportFn : report_;
  const c = consoleFn || console;
  const label = type === 'assert' ? 'Assert' : 'Check';
  const titlePart = title ? `"${title}" - ` : '';
  if (passed) {
    const msg = formatCheckLogLine_(true, label, titlePart, raw);
    if (checkLogMode === 'none') {
      if (reportLevel === 'all') {
        doReport(type, raw, title, details, true);
      }
    } else if (checkLogMode === 'failures-only') {
      if (reportLevel === 'all') {
        doReport(type, raw, title, details, true);
      }
    } else if (reportLevel === 'all') {
      c.log(msg);
      doReport(type, raw, title, details, true);
    } else if (reportLevel === 'fails') {
      c.debug(msg);
    } else {
      // reportLevel === 'none'
      c.trace(msg);
    }
  } else {
    const shortMsg =
        formatCheckLogLine_(false, label, titlePart, raw, actual, expected);
    if (checkLogMode === 'none') {
      if (reportLevel !== 'none') {
        doReport(type, raw, title, details, false, actual, expected);
      }
    } else if (reportLevel === 'none') {
      c.debug(shortMsg);
    } else {
      c.error(shortMsg);
      if (details) {
        c.debug(formatCheckDetails(details));
      }
      doReport(type, raw, title, details, false, actual, expected);
    }
    if (type === 'assert') {
      throw new AssertionFailedError();
    }
  }
};

/**
 * Batched expect check: evaluates a list of expect items and emits a single
 * report event with an `expects` array. The overall status is 'passed' only if
 * every individual item passes.
 *
 * @param items       - Array of { passed, comparison, actual, expected }
 * @param type        - 'check' (expects are non-throwing)
 * @param reportLevel - 'all' | 'fails' | 'none'
 * @param title       - shared title (typically the call name)
 * @param details     - shared details (typically the JSON result)
 * @param reportFn    - optional report function override
 * @param consoleFn   - optional console override
 */
export const checkExpects_ = (
    items: Array<{
      passed: boolean;
      comparison: string;
      actual?: any;
      expected?: any;
      level?: 'expect'|'require';
    }>,
    type: 'check' | 'assert' | 'debug',
    reportLevel: string,
    title?: string,
    details?: string,
    reportFn?: (...args: any[]) => void,
    consoleFn?: {log: (...a: any[]) => void; debug: (...a: any[]) => void; error: (...a: any[]) => void; trace: (...a: any[]) => void},
    checkLogMode: CheckLogMode = 'default',
): void => {
  const doReport = typeof reportFn === 'function' ? reportFn : report_;
  const c = consoleFn || console;
  const label = type === 'check' ? 'Check' : type === 'debug' ? 'Debug' : 'Assert';
  const titlePart = title ? `"${title}" - ` : '';
  const allPassed = items.every(i => i.passed);

  // Log each individual item
  for (const item of items) {
    if (type === 'debug') {
      const icon = item.passed ? '\u2713' : '\u00D7';
      if (checkLogMode !== 'none') {
        c.debug(`\u{1F41E} ${label} ${titlePart}"${item.comparison}" ${item.passed ? 'passed' : 'failed'}: actual=${displayValue(item.actual)}, expected=${displayValue(item.expected)}`);
      }
    } else if (item.passed) {
      const msg = formatCheckLogLine_(true, label, titlePart, item.comparison);
      if (checkLogMode === 'none' || checkLogMode === 'failures-only') {
        // Keep passed checks available to reporters below, but do not emit
        // per-check success lines to the console/log stream.
      } else if (reportLevel === 'all') {
        c.log(msg);
      } else if (reportLevel === 'fails') {
        c.debug(msg);
      } else {
        c.trace(msg);
      }
    } else {
      const shortMsg = formatCheckLogLine_(
          false, label, titlePart, item.comparison, item.actual, item.expected);
      if (checkLogMode === 'none') {
        // Keep failed checks available to reporters below, but do not emit
        // per-check failure lines to the console/log stream.
      } else if (reportLevel === 'none') {
        c.debug(shortMsg);
      } else {
        c.error(shortMsg);
      }
    }
  }

  // Debug always reports and never throws
  if (type === 'debug') {
    doReport(type, items, title, details, allPassed);
    return;
  }

  // Report as a single event
  if (allPassed) {
    if (reportLevel === 'all') {
      doReport(type, items, title, details, true);
    }
  } else {
    if (details && reportLevel !== 'none' && checkLogMode !== 'none') {
      c.debug(formatCheckDetails(details));
    }
    if (reportLevel !== 'none') {
      doReport(type, items, title, details, false);
    }
    if (type === 'assert') {
      throw new AssertionFailedError();
    }
  }
};

/**
 * Run an AI judge step.
 * - `expect:` soft metrics + criteria (continue on fail)
 * - `require:` hard metrics + criteria (stop on fail)
 * Same metric may appear in both; each level is scored against its own threshold.
 * Emits **one** batched report box (like call expects). Throws only if a
 * require item fails.
 */
export const judge_ = async (
    judgeDef: JudgeData,
    step: {
      context?: Record<string, unknown>;
      expect?: Record<string, any>;
      require?: Record<string, any>;
    },
    reportLevel: string = 'all',
    title?: string,
    reportFn?: (...args: any[]) => void,
    consoleFn?: {log: (...a: any[]) => void; debug: (...a: any[]) => void; error: (...a: any[]) => void; trace: (...a: any[]) => void},
    checkLogMode: CheckLogMode = 'default',
    ): Promise<JudgeResult & {hardFailed?: boolean}> => {
  const failHard = (msg: string): JudgeResult & {hardFailed: boolean} => {
    const result: JudgeResult & {hardFailed: boolean} = {
      passed: false,
      hardFailed: true,
      checks: [],
      criteria: [{index: 0, text: '', passed: false, reason: msg}],
    };
    checkExpects_(
        [{passed: false, comparison: 'judge', actual: undefined, expected: msg}],
        'assert', reportLevel, title, msg, reportFn, consoleFn, checkLogMode);
    return result;
  };

  if (!judgeDef || typeof judgeDef !== 'object' || (judgeDef as any).type !== 'judge') {
    return failHard('judge_ requires a type: judge import');
  }

  const soft = splitJudgeEvalBlock(step?.expect);
  const hard = splitJudgeEvalBlock(step?.require);
  const modelChecks = unionJudgeChecksForModel(soft.metrics, hard.metrics);
  const criteria = [...soft.criteria, ...hard.criteria];

  if (Object.keys(modelChecks).length === 0 && criteria.length === 0) {
    return failHard('Judge step requires expect and/or require');
  }

  const result = await evaluateJudge(judgeDef, {
    inputs: step?.context ?? {},
    checks: modelChecks,
    criteria,
  });

  const scoreByName = new Map(result.checks.map(c => [c.name, c]));
  // Criteria from the model are in order: soft criteria first, then hard.
  const softCriteriaCount = soft.criteria.length;

  type ExpectItem = {
    passed: boolean;
    comparison: string;
    actual?: any;
    expected?: any;
    hard: boolean;
    level: 'expect'|'require';
  };
  const items: ExpectItem[] = [];

  const pushMetricItems = (
      metrics: Record<string, any>,
      level: 'expect'|'require',
      hardLevel: boolean,
      ) => {
    for (const [name, value] of Object.entries(metrics)) {
      const spec = normalizeJudgeCheckValue(value);
      const threshold =
          typeof spec.threshold === 'number' ? spec.threshold : undefined;
      const fromModel = scoreByName.get(name);
      const score = fromModel?.score;
      let passed = fromModel?.passed ?? false;
      if (threshold != null && score != null) {
        passed = score >= threshold;
      }
      const comparison = threshold != null ?
          `${name} >= ${threshold}` :
          name;
      const details = [
        score != null ? `score=${score}` : '',
        fromModel?.details || '',
      ].filter(Boolean).join('; ');
      items.push({
        passed,
        comparison: details ? `${comparison} (${details})` : comparison,
        actual: score,
        expected: threshold,
        hard: hardLevel,
        level,
      });
    }
  };

  pushMetricItems(soft.metrics, 'expect', false);
  pushMetricItems(hard.metrics, 'require', true);

  for (let i = 0; i < result.criteria.length; i++) {
    const criterion = result.criteria[i];
    const hardLevel = i >= softCriteriaCount;
    const level: 'expect'|'require' = hardLevel ? 'require' : 'expect';
    items.push({
      passed: criterion.passed,
      comparison: criterion.text || `criteria[${criterion.index}]`,
      actual: criterion.passed,
      expected: true,
      hard: hardLevel,
      level,
    });
    if (!criterion.passed && criterion.reason) {
      const last = items[items.length - 1];
      last.comparison = `${last.comparison} — ${criterion.reason}`;
    }
  }

  const hardFailed = items.some(i => i.hard && !i.passed);
  const reportType: 'check'|'assert' = hardFailed ? 'assert' : 'check';
  const reportItems = items.map(({passed, comparison, actual, expected, level}) => ({
    passed, comparison, actual, expected, level,
  }));

  // Overall passed only if every reported item passed
  const allPassed = items.every(i => i.passed);

  checkExpects_(
      reportItems, reportType, reportLevel, title, undefined, reportFn, consoleFn,
      checkLogMode);

  return {
    ...result,
    passed: allPassed,
    hardFailed,
  };
};
