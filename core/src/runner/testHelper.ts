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
import {TestAbortError} from './testHelperErrors';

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

export {
  AssertionFailedError,
  TestAbortError,
  isAssertionFailedError,
  isTestAbortError,
} from './testHelperErrors';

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

export {
  applyGraphqlWireRequest_,
  applyOmitToRequest_,
  buildMultipartBodyFromParts_,
  contains_,
  endsWith_,
  equals_,
  equalsAsString_,
  equalsIgnoreCase_,
  fuzzyMatch_,
  greater_,
  greaterOrEqual_,
  isAt_,
  isNotAt_,
  isNotOmitted_,
  isOmitted_,
  lengthEquals_,
  lengthGreater_,
  lengthGreaterOrEqual_,
  lengthLess_,
  lengthLessOrEqual_,
  lengthOf_,
  less_,
  lessOrEqual_,
  matches_,
  notContains_,
  notEquals_,
  notEqualsAsString_,
  notEqualsIgnoreCase_,
  notFuzzyMatch_,
  notLengthEquals_,
  notMatches_,
  notStartsWith_,
  notEndsWith_,
  notTimeEquals_,
  notTrimEquals_,
  notTrimEqualsIgnoreCase_,
  resolveRequestFormat_,
  similarityPercent_,
  startsWith_,
  timeDeltaMs_,
  timeEquals_,
  toEpochMs_,
  trimEquals_,
  trimEqualsIgnoreCase_,
} from './testHelperCompare';
export type {TestCallCacheSnapshot} from './testHelperModules';
export {
  clearTestCallCache_,
  getTestCallCache_,
  importJsModule_,
  listTestCallCacheEntries_,
  parseCacheExpiryAtMs_,
  setFileLoader_,
  setTestCallCache_,
} from './testHelperModules';
export type {CheckLogMode} from './testHelperReport';
export {
  report_,
  reportWithContext_,
  setenv_,
  setenvValues_,
  setenvWithContext_,
} from './testHelperReport';
export type {ServerRunner} from './testHelperServers';
export {
  beginServerSession_,
  endServerSession_,
  ensureServerStarted_,
  isServerRunning_,
  isServerSessionActive_,
  listRunningServers_,
  protocolFromUrl_,
  registerServer_,
  setServerRunner_,
  startServer_,
  stopAllServers_,
} from './testHelperServers';
export {
  check_,
  checkExpects_,
  judge_,
} from './testHelperCheck';
