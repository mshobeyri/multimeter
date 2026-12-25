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

export * from './testHelperCompare';
export * from './testHelperModules';
export * from './testHelperReport';
export * from './testHelperServers';
export * from './testHelperCheck';
