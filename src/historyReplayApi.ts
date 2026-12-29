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

function isMockItem(item: HistoryItem): boolean {
  return String(item.protocol || '').toLowerCase() === 'mock';
}

/** Pair a History request row with its response, newest-first list. */
export function pairHistoryRequest(
    history: HistoryItem[], idx: number): HistoryReplayPair|undefined {
  const item = history[idx];
  if (!item) {
    return undefined;
  }
  // Mock servers log the incoming request as recv, then the reply as send.
  if (isMockItem(item)) {
    if (item.type === 'recv') {
      const newer = history[idx - 1];
      return {
        request: item,
        response: newer && isMockItem(newer) &&
                (newer.type === 'send' || newer.type === 'error') &&
                sameHistoryCall(item, newer) ?
            newer :
            undefined,
      };
    }
    const older = history[idx + 1];
    if (older?.type === 'recv' && isMockItem(older) &&
        sameHistoryCall(item, older)) {
      return {request: older, response: item};
    }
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
  if (isMockItem(pair.request)) {
    return pair.request.type === 'recv';
  }
  return pair.request.type === 'send';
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
  const match = title.match(/((?:https?|wss?|grpcs?):\/\/\S+)/i);
  return match ? match[1] : title;
}

function replayProtocol(request: HistoryItem): string {
  const protocol = String(request.protocol || 'http').toLowerCase();
  if (protocol === 'mock') {
    return String(request.serverType || request.method || '').toLowerCase() ===
            'ws' ?
        'ws' :
        'http';
  }
  if (protocol === 'graphql' || protocol === 'grpc' || protocol === 'ws' ||
      protocol === 'http') {
    return protocol;
  }
  return 'http';
}

function withScheme(url: string, scheme: string): string {
  if (!url) {
    return url;
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    return url;
  }
  return `${scheme}://${url.replace(/^\/+/, '')}`;
}

function graphqlFromRequest(request: HistoryItem): {
  operation: string;
  variables?: unknown;
  operationName?: string;
}|undefined {
  const source = request.graphql?.operation && request.graphql.operation.trim() ?
      request.graphql :
      graphqlFromContent(request.content);
  if (!source?.operation || !source.operation.trim()) {
    return undefined;
  }
  const graphql: {
    operation: string;
    variables?: unknown;
    operationName?: string;
  } = {operation: source.operation};
  if (source.variables && typeof source.variables === 'object') {
    graphql.variables = source.variables;
  }
  if (source.operationName) {
    graphql.operationName = source.operationName;
  }
  return graphql;
}

function graphqlFromContent(content: string|undefined): {
  operation?: string;
  variables?: unknown;
  operationName?: string;
}|undefined {
  const body = parseBody(content);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const text = String(content || '').trim();
    return text ? {operation: text} : undefined;
  }
  const record = body as Record<string, unknown>;
  const operation = typeof record.query === 'string' ? record.query :
      typeof record.operation === 'string'              ? record.operation :
                                                          '';
  if (!operation.trim()) {
    return undefined;
  }
  const out: {operation: string; variables?: unknown; operationName?: string} =
      {operation};
  if (record.variables && typeof record.variables === 'object') {
    out.variables = record.variables;
  }
  if (typeof record.operationName === 'string' && record.operationName) {
    out.operationName = record.operationName;
  }
  return out;
}

function grpcParts(request: HistoryItem): {
  service: string;
  method: string;
  proto?: string;
  stream?: string;
  message?: unknown;
} {
  if (request.grpc?.service && request.grpc.method) {
    return {
      service: request.grpc.service,
      method: request.grpc.method,
      proto: request.grpc.proto,
      stream: request.grpc.stream,
      message: request.grpc.message,
    };
  }
  const raw = String(request.method || '');
  const slash = raw.indexOf('/');
  if (slash > 0) {
    return {service: raw.slice(0, slash), method: raw.slice(slash + 1)};
  }
  return {service: raw, method: raw};
}

/** Build a runnable `type: api` YAML file from a History request. */
export function historyRequestToApiYaml(pair: HistoryReplayPair): string {
  const request = pair.request;
  const protocol = replayProtocol(request);
  const method = String(request.method || 'get').trim().toLowerCase() || 'get';
  let url = requestUrl(request);
  if (protocol === 'grpc') {
    url = withScheme(url, 'grpc');
  } else if (protocol === 'ws') {
    url = withScheme(url, 'ws');
  }
  // Canonical API root order: url, query, protocol, method, headers, cookies,
  // body, graphql, grpc.
  const doc: Record<string, unknown> = {
    type: 'api',
    title: `Replay ${method.toUpperCase()} ${url}`.trim(),
    description: 'Created from a History request',
    url,
  };
  const headers = compactMap(request.headers);
  const query = compactMap(request.query);
  const cookies = compactMap(request.cookies);
  if (protocol !== 'grpc' && query) {
    doc.query = query;
  }
  if (protocol !== 'http') {
    doc.protocol = protocol;
  }
  if (protocol === 'http') {
    doc.method = method;
  }
  if (headers) {
    doc.headers = headers;
  }
  if (protocol === 'http' && cookies) {
    doc.cookies = cookies;
  }
  if (protocol === 'graphql') {
    const graphql = graphqlFromRequest(request);
    if (graphql) {
      doc.graphql = graphql;
    }
  } else if (protocol === 'grpc') {
    const parts = grpcParts(request);
    const message = parts.message !== undefined ? parts.message :
                                                  parseBody(request.content);
    const grpc: Record<string, unknown> = {};
    if (parts.proto) {
      grpc.proto = parts.proto;
    }
    grpc.service = parts.service;
    grpc.method = parts.method;
    if (parts.stream) {
      grpc.stream = parts.stream;
    }
    if (message !== undefined) {
      grpc.message = message;
    }
    doc.grpc = grpc;
  } else if (protocol === 'ws') {
    const body = parseBody(request.content);
    if (body !== undefined) {
      doc.body = body;
    }
  } else {
    const body = parseBody(request.content);
    if (body !== undefined && method !== 'get' && method !== 'head') {
      doc.body = body;
    }
  }
  return YAML.stringify(doc, {lineWidth: 0});
}

export function historyReplayTempName(pair: HistoryReplayPair): string {
  const protocol = replayProtocol(pair.request);
  const method = protocol === 'grpc' ?
      grpcParts(pair.request).method.toLowerCase() :
      String(pair.request.method || protocol).trim().toLowerCase() || protocol;
  const url = requestUrl(pair.request);
  let pathPart = 'request';
  try {
    const parsed = new URL(withScheme(url, protocol === 'grpc' ? 'grpc' : 'http'));
    pathPart = parsed.pathname.replace(/\/+/g, '_').replace(/^_|_$/g, '') ||
        parsed.hostname.replace(/\./g, '_');
  } catch {
    pathPart = url.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') ||
        'request';
  }
  return `replay_${method}_${pathPart}`.slice(0, 60);
}
