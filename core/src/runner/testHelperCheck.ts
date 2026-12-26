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

import {
  equals_,
} from './testHelperCompare';
import {
  report_,
} from './testHelperReport';
import {AssertionFailedError} from './testHelperErrors';

/**
 * Format check/assert details for readable log output.
 * Tries to parse as JSON and pretty-print, recursively expanding any
 * string values that are themselves JSON.  Falls back to the raw string
 * if parsing fails.
 */

export function displayValue(v: any): string {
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
export function operatorFromComparison_(comparison: string): string {
  const trimmed = String(comparison ?? '').trim();
  if (!trimmed) {
    return '==';
  }
  return parseComparisonLine(trimmed)?.operator || '==';
}

export function formatCheckLogLine_(
    passed: boolean, label: string, titlePart: string, raw: string, actual?: any,
    expected?: any): string {
  const base = `${passed ? '\u2713' : '\u00D7'} ${label} ${titlePart}"${raw}"`;
  if (passed) {
    return base;
  }
  const op = operatorFromComparison_(raw);
  return `${base} (${displayValue(actual)} ${op} ${displayValue(expected)})`;
}

export function formatCheckDetails(raw: string): string {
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
