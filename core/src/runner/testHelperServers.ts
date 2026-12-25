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


/**
 * Server runner callback type.
 * Returns a cleanup function that stops the server when called.
 */
export type ServerRunner = (alias: string, filePath: string) => Promise<() => void>;

export let __mmtServerRunner: ServerRunner | undefined;
/** Public running-server list for the current outermost suite/test run. */
export const __mmtStartedServers = new Map<string, () => void>();
export const __mmtPendingServers = new Map<string, Promise<'started'|'already-running'>>();
/** Nested tests/suites join this session; only depth 0 stops the list. */
export let __mmtServerSessionDepth = 0;

export function normalizeServerKey(alias: string): string {
  return String(alias || '').trim().replace(/\\/g, '/');
}

export function uniqueServerKeys(aliases: Array<string|undefined>): string[] {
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
