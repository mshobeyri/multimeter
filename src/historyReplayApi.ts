import YAML from 'yaml';

import type {HistoryItem} from './historyManager';

export type HistoryReplayPair = {
  request: HistoryItem;
  response?: HistoryItem;
};

function sameHistoryCall(a: HistoryItem, b: HistoryItem): boolean {
  return String(a.method || '') === String(b.method || '') &&
      String(a.title || '') === String(b.title || '') &&
      String(a.protocol || 'http') === String(b.protocol || 'http');
}

function isResponseItem(item: HistoryItem|undefined): boolean {
  return !!item && (item.type === 'recv' || item.type === 'error');
}

/** Pair a History request row with its response, newest-first list. */
export function pairHistoryRequest(
    history: HistoryItem[], idx: number): HistoryReplayPair|undefined {
  const item = history[idx];
  if (!item) {
    return undefined;
  }
  if (item.type === 'send') {
    const newer = history[idx - 1];
    return {
      request: item,
      response: isResponseItem(newer) && sameHistoryCall(item, newer) ?
          newer :
          undefined,
    };
  }
  if (isResponseItem(item)) {
    const older = history[idx + 1];
    if (older?.type === 'send' && sameHistoryCall(item, older)) {
      return {request: older, response: item};
    }
  }
  return undefined;
}

export function canReplayHistoryPair(
    pair: HistoryReplayPair|undefined): pair is HistoryReplayPair {
  if (!pair) {
    return false;
  }
  const protocol = String(pair.request.protocol || 'http').toLowerCase();
  return protocol === 'http' || protocol === '';
}

export function canReplayHistoryItem(
    history: HistoryItem[], idx: number): boolean {
  return canReplayHistoryPair(pairHistoryRequest(history, idx));
}

function parseBody(content: string|undefined): unknown {
  const text = String(content || '').trim();
  if (!text) {
    return undefined;
  }
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      return JSON.parse(text);
    } catch {
      return content;
    }
  }
  return content;
}

function compactMap(
    value: Record<string, string>|undefined): Record<string, string>|undefined {
  if (!value) {
    return undefined;
  }
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!key) {
      continue;
    }
    out[key] = entry;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function requestUrl(request: HistoryItem): string {
  const title = String(request.title || '').trim();
  const match = title.match(/((?:https?|wss?):\/\/\S+)/i);
  return match ? match[1] : title;
}

/** Build a runnable `type: api` YAML file from a History request. */
export function historyRequestToApiYaml(pair: HistoryReplayPair): string {
  const request = pair.request;
  const method = String(request.method || 'get').trim().toLowerCase() || 'get';
  const url = requestUrl(request);
  const doc: Record<string, unknown> = {
    type: 'api',
    title: `Replay ${method.toUpperCase()} ${url}`.trim(),
    description: 'Created from a History request',
    url,
    method,
  };
  const query = compactMap(request.query);
  const headers = compactMap(request.headers);
  const cookies = compactMap(request.cookies);
  if (query) {
    doc.query = query;
  }
  if (headers) {
    doc.headers = headers;
  }
  if (cookies) {
    doc.cookies = cookies;
  }
  const body = parseBody(request.content);
  if (body !== undefined && method !== 'get' && method !== 'head') {
    doc.body = body;
  }
  return YAML.stringify(doc, {lineWidth: 0});
}

export function historyReplayTempName(pair: HistoryReplayPair): string {
  const method = String(pair.request.method || 'get').trim().toLowerCase() ||
      'get';
  const url = requestUrl(pair.request);
  let pathPart = 'request';
  try {
    const parsed = new URL(url);
    pathPart = parsed.pathname.replace(/\/+/g, '_').replace(/^_|_$/g, '') ||
        parsed.hostname.replace(/\./g, '_');
  } catch {
    pathPart = url.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') ||
        'request';
  }
  return `replay_${method}_${pathPart}`.slice(0, 60);
}
