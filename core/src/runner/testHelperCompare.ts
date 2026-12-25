import type {CheckLogMode} from '../data/CommonData';
import type {FileLoader} from '../jser/JSerFileLoader';
import {parseCacheExpiryAtMs} from '../jser/JSerHelper';
import {applyOmitToOutgoingRequest, isOmitSentinel, normalizeOmitToNull, OMIT_SENTINEL, restoreOmitKeyword, restoreOmitKeywordInText} from '../tokens/omitKeyword';
import {buildMultipartBodyFromParts} from '../network/multipartBody';
import {applyGraphqlWireRequest} from '../network/graphqlRequest';
import {DEFAULT_TIME_VELOCITY, parseComparisonLine} from '../data/TestData';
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

export function deepEquals_(a: any, b: any): boolean {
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
export function asComparableString_(value: any): string {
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

export function regexFrom_(pattern: any): RegExp {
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

export function similarityRatio_(actual: any, expected: any): number {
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

export const TIME_OF_DAY_RE = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

export function timeOfDayMs_(value: string): number|undefined {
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

export function timeVelocityMs_(velocity: any): number {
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

export function extractComparisonOperator_(comparison: string): string | undefined {
  const trimmed = String(comparison ?? '').trim();
  const match = /(?:^|\s)([<>](?:%|0|[1-9][0-9]?|100)%)(?=\s|$)/.exec(trimmed);
  return match?.[1];
}

export function similarityForComparison_(comparison: string, actual: any, expected: any): number | undefined {
  const operator = extractComparisonOperator_(comparison);
  if (!operator || !/^[<>](?:%|0|[1-9][0-9]?|100)%$/.test(operator)) {
    return undefined;
  }
  return similarityPercent_(actual, expected);
}

export function countForComparison_(comparison: string, actual: any): number | undefined {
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
