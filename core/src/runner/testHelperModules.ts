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


export let __mmtFileLoader: FileLoader|undefined;
export const __mmtJsModuleCache = new Map<string, any>();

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
      fileLoader?: FileLoader;
    }): Promise<any> => {
  const path = String(resolvedPath ?? '');
  if (!path) {
    throw new Error('importJsModule_: empty path');
  }
  const forceReload = options?.forceReload === true;
  if (!forceReload && __mmtJsModuleCache.has(path)) {
    return __mmtJsModuleCache.get(path);
  }
  const fileLoader = typeof options?.fileLoader === 'function' ?
      options.fileLoader :
      __mmtFileLoader;
  if (typeof fileLoader !== 'function') {
    throw new Error(
        'importJsModule_: fileLoader is not available in this runtime');
  }
  const source = await fileLoader(path);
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

export type TestCallCacheEntry = {
  title: string;
  inputs: Record<string, any>;
  outputs: any;
  expiresAt: number;
  filePath?: string;
};

export const __mmtTestCallCache = new Map<string, TestCallCacheEntry>();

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

export function stableJsonForCache_(value: any): string {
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

export function testCallCacheKey_(title: string, inputs: Record<string, any>): string {
  return String(title ?? '') + '\0' + stableJsonForCache_(inputs ?? {});
}

export function deepCloneCacheValue_(value: any): any {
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
