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
  countForComparison_,
  similarityForComparison_,
} from './testHelperCompare';

declare const __mmtReportStep:|((event: Record<string, any>) => void)|undefined;
declare const __mmtRunId: string|undefined;
declare const __mmtId: string|undefined;

export type StepType = 'check'|'assert'|'debug';
export type {CheckLogMode} from '../data/CommonData';

export const resolveReporter = () =>
    (typeof __mmtReportStep === 'function' ? __mmtReportStep : undefined);

export const ensurePayload = (event: Record<string, any>): Record<string, any> => {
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

export let lastRunId: string|undefined;
export let stepIndex = 0;
export const stepIndexByRunId = new Map<string, number>();
export const nextStepIndex = (): number => {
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

export const nextStepIndexFor = (runId: string): number => {
  if (!runId) {
    return nextStepIndex();
  }
  const current = stepIndexByRunId.get(runId) || 0;
  const next = current + 1;
  stepIndexByRunId.set(runId, next);
  return next;
};

export const normalizeComparison = (value: unknown): string => {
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

export const normalizeMessage = (value: unknown): string|undefined => {
  if (typeof value === 'string') {
    return value;
  }
  return undefined;
};

export const normalizeTitleDetails = (title: unknown, details: unknown): {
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
export function detailsIndicateCached_(details: unknown): boolean {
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

export const emitStep = (event: Record<string, any>) => {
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

