// HTTPS over tls.connect. Used when VS Code's patched https.request hangs
// under extension-host network inspection.
import * as http from 'http';
import * as net from 'net';
import * as tls from 'tls';
import * as zlib from 'zlib';

import {
  findMatchingClientCertificate,
  HttpRequest,
  HttpResponse,
  NetworkConfig,
} from '../data/NetworkData';
import {TestAbortError} from '../runner/testHelper';
import {resolveApiHttpMethod} from './apiMethod';
import {normalizeHttpResponseBody} from './binaryBody';
import {attachAbortSignal, throwIfAborted} from './httpAbort';
import {
  applyTlsCompatibilityOptions,
  findUsableClientCertificateById,
  hasMatchingUsableClientCertificate,
} from './httpTls';

const MAX_REDIRECTS = 21;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type TlsHttpsSendOptions = {
  skipCertificateValidation?: boolean;
  fallbackClientCertId?: string;
  forceTls12?: boolean;
};

let tlsHttpsTransportOverride: boolean|undefined;

/** Test hook: force or restore the TLS HTTPS transport. */
export function setTlsHttpsTransportForTests(value?: boolean): void {
  tlsHttpsTransportOverride = value;
}

/**
 * VS Code debug hosts patch https.request and, with network inspection,
 * those requests can stay pending forever. tls.connect still completes.
 */
export function shouldUseTlsHttpsTransport(): boolean {
  if (typeof tlsHttpsTransportOverride === 'boolean') {
    return tlsHttpsTransportOverride;
  }
  if (typeof process === 'undefined' || !Array.isArray(process.execArgv)) {
    return false;
  }
  return process.execArgv.some(
      arg => String(arg).includes('experimental-network-inspection'));
}

function headerValue(
    headers: Record<string, string>, name: string): string|undefined {
  const key =
      Object.keys(headers).find(k => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

function setHeader(
    headers: Record<string, string>, name: string, value: string): void {
  const existing =
      Object.keys(headers).find(k => k.toLowerCase() === name.toLowerCase());
  if (existing) {
    delete headers[existing];
  }
  headers[name] = value;
}

function stringifyHeaders(headers: Record<string, string>):
    Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined || value === null) {
      continue;
    }
    out[key] = String(value);
  }
  return out;
}

function buildPath(parsedUrl: URL, query?: Record<string, string>): string {
  const urlForPath = new URL(parsedUrl.toString());
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      urlForPath.searchParams.set(key, value);
    }
  }
  return `${urlForPath.pathname}${urlForPath.search}`;
}

function requestBodyBuffer(body: HttpRequest['body']): Buffer|undefined {
  if (body === undefined || body === null) {
    return undefined;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(body)) {
    return body.length > 0 ? body : undefined;
  }
  if (typeof body === 'string' && body.length > 0) {
    return Buffer.from(body, 'utf8');
  }
  return undefined;
}

function decodeChunkedBody(buf: Buffer): Buffer {
  const parts: Buffer[] = [];
  let offset = 0;
  while (offset < buf.length) {
    const lineEnd = buf.indexOf('\r\n', offset);
    if (lineEnd < 0) {
      throw Object.assign(new Error('Invalid chunked encoding'), {
        code: 'HPE_INVALID_CHUNK_SIZE',
      });
    }
    const sizeLine = buf.slice(offset, lineEnd).toString('ascii');
    const size = parseInt(sizeLine.split(';')[0].trim(), 16);
    if (!Number.isFinite(size) || size < 0) {
      throw Object.assign(new Error('Invalid chunked encoding'), {
        code: 'HPE_INVALID_CHUNK_SIZE',
      });
    }
    offset = lineEnd + 2;
    if (size === 0) {
      break;
    }
    if (offset + size > buf.length) {
      throw Object.assign(new Error('Invalid chunked encoding'), {
        code: 'HPE_INVALID_CHUNK_SIZE',
      });
    }
    parts.push(buf.slice(offset, offset + size));
    offset += size;
    if (buf[offset] === 0x0d && buf[offset + 1] === 0x0a) {
      offset += 2;
    }
  }
  return Buffer.concat(parts);
}

function decompressBody(body: Buffer, encoding: string|undefined): Buffer {
  const enc = (encoding || '').trim().toLowerCase();
  if (!enc || enc === 'identity') {
    return body;
  }
  if (enc === 'gzip' || enc === 'x-gzip') {
    return zlib.gunzipSync(body);
  }
  if (enc === 'deflate') {
    try {
      return zlib.inflateSync(body);
    } catch {
      return zlib.inflateRawSync(body);
    }
  }
  if (enc === 'br') {
    return zlib.brotliDecompressSync(body);
  }
  return body;
}

function parseHeaderBlock(headerText: string): {
  status: number;
  statusText: string;
  headers: Record<string, string>;
} {
  const lines = headerText.split('\r\n');
  const statusLine = lines[0] || '';
  const match = statusLine.match(/^HTTP\/\d(?:\.\d)?\s+(\d{3})\s*(.*)$/i);
  if (!match) {
    throw Object.assign(new Error(`Invalid HTTP status line: ${statusLine}`), {
      code: 'HPE_INVALID_STATUS',
    });
  }
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    if (!line) {
      continue;
    }
    const sep = line.indexOf(':');
    if (sep <= 0) {
      continue;
    }
    const key = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();
    if (headers[key]) {
      headers[key] = `${headers[key]}, ${value}`;
    } else {
      headers[key] = value;
    }
  }
  return {
    status: Number(match[1]),
    statusText: match[2] || http.STATUS_CODES[Number(match[1])] || '',
    headers,
  };
}

function chunkedBodyComplete(buf: Buffer): boolean {
  let offset = 0;
  while (offset < buf.length) {
    const lineEnd = buf.indexOf('\r\n', offset);
    if (lineEnd < 0) {
      return false;
    }
    const size = parseInt(
        buf.slice(offset, lineEnd).toString('ascii').split(';')[0].trim(), 16);
    if (!Number.isFinite(size) || size < 0) {
      return true;
    }
    offset = lineEnd + 2;
    if (size === 0) {
      return true;
    }
    if (offset + size + 2 > buf.length) {
      return false;
    }
    offset += size + 2;
  }
  return false;
}

function bodyComplete(
    headers: Record<string, string>, bodyBuf: Buffer, ended: boolean,
    method: string, status: number): boolean {
  if (method === 'head' || status === 204 || status === 304) {
    return true;
  }
  const transfer = (headers['transfer-encoding'] || '').toLowerCase();
  if (transfer.includes('chunked')) {
    return chunkedBodyComplete(bodyBuf) || ended;
  }
  const lengthHeader = headers['content-length'];
  if (lengthHeader !== undefined) {
    const length = Number(lengthHeader);
    return Number.isFinite(length) ? bodyBuf.length >= length : ended;
  }
  return ended;
}

function finalizeBody(
    headers: Record<string, string>, bodyBuf: Buffer, method: string,
    status: number): Buffer {
  if (method === 'head' || status === 204 || status === 304) {
    return Buffer.alloc(0);
  }
  let body = bodyBuf;
  const transfer = (headers['transfer-encoding'] || '').toLowerCase();
  if (transfer.includes('chunked')) {
    body = decodeChunkedBody(bodyBuf);
  } else if (headers['content-length'] !== undefined) {
    const length = Number(headers['content-length']);
    if (Number.isFinite(length) && length >= 0) {
      body = bodyBuf.slice(0, length);
    }
  }
  return decompressBody(body, headers['content-encoding']);
}

function timeoutError(): Error {
  return Object.assign(new Error('HTTPS request timed out'), {code: 'TIMEOUT'});
}

function connectTlsSocket(
    parsedUrl: URL, config: NetworkConfig, opts: TlsHttpsSendOptions,
    timeoutMs: number, abortSignal?: AbortSignal): Promise<tls.TLSSocket> {
  const hostname = parsedUrl.hostname;
  const port = parsedUrl.port ? Number(parsedUrl.port) : 443;
  const skipValidation = opts.skipCertificateValidation ?? false;
  const forceTls12 = opts.forceTls12 ||
      hasMatchingUsableClientCertificate(
          config, hostname, parsedUrl.port, parsedUrl.protocol);
  const tlsOptions: tls.ConnectionOptions = {
    host: hostname,
    port,
    servername: net.isIP(hostname) ? undefined : hostname,
    rejectUnauthorized: skipValidation ? false : config.sslValidation,
  };
  applyTlsCompatibilityOptions(tlsOptions, {forceTls12});
  if (config.ca.enabled && config.ca.certData) {
    tlsOptions.ca = Array.isArray(config.ca.certData) ? config.ca.certData :
                                                       [config.ca.certData];
  }
  const matchingClient = opts.fallbackClientCertId ?
      findUsableClientCertificateById(config, opts.fallbackClientCertId) :
      findMatchingClientCertificate(
          config.clients, hostname, parsedUrl.port, parsedUrl.protocol);
  if (matchingClient) {
    if (matchingClient.pfxData) {
      tlsOptions.pfx = matchingClient.pfxData;
    } else if (matchingClient.certData && matchingClient.keyData) {
      tlsOptions.cert = matchingClient.certData;
      tlsOptions.key = matchingClient.keyData;
    }
    if (matchingClient.passphrase_plain) {
      tlsOptions.passphrase = matchingClient.passphrase_plain;
    }
  }
  return new Promise((resolve, reject) => {
    throwIfAborted(abortSignal);
    const socket = tls.connect(tlsOptions);
    let settled = false;
    let timer: NodeJS.Timeout|undefined;
    const finish = (fn: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      detachAbort();
      socket.removeListener('error', onError);
      fn();
    };
    const onError = (err: Error) => finish(() => reject(err));
    const detachAbort = attachAbortSignal(abortSignal, () => {
      socket.destroy();
      finish(() => reject(new TestAbortError()));
    });
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        socket.destroy();
        finish(() => reject(timeoutError()));
      }, timeoutMs);
    }
    socket.once('error', onError);
    socket.once('secureConnect', () => finish(() => resolve(socket)));
  });
}

function writeHttpRequest(
    socket: net.Socket, method: string, path: string, host: string,
    headers: Record<string, string>, body?: Buffer): void {
  const lines = [`${method.toUpperCase()} ${path} HTTP/1.1`, `Host: ${host}`];
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'host') {
      continue;
    }
    lines.push(`${key}: ${value}`);
  }
  socket.write(`${lines.join('\r\n')}\r\n\r\n`);
  if (body && method !== 'get' && method !== 'head') {
    socket.write(body);
  }
}

function readHttpResponse(
    socket: net.Socket, method: string, timeoutMs: number,
    abortSignal?: AbortSignal): Promise<{
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let settled = false;
    let timer: NodeJS.Timeout|undefined;
    const finish = (fn: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      detachAbort();
      socket.removeListener('data', onData);
      socket.removeListener('end', onEnd);
      socket.removeListener('error', onError);
      fn();
    };
    const tryComplete = (ended: boolean) => {
      const raw = Buffer.concat(chunks);
      const split = raw.indexOf('\r\n\r\n');
      if (split < 0) {
        if (ended) {
          finish(() => reject(Object.assign(
              new Error('Invalid HTTP response'), {code: 'HPE_INVALID_STATUS'})));
        }
        return;
      }
      const parsed = parseHeaderBlock(raw.slice(0, split).toString('latin1'));
      const bodyBuf = raw.slice(split + 4);
      if (!bodyComplete(parsed.headers, bodyBuf, ended, method, parsed.status)) {
        return;
      }
      try {
        const body = finalizeBody(
            parsed.headers, bodyBuf, method, parsed.status);
        finish(() => resolve({...parsed, body}));
      } catch (err) {
        finish(() => reject(err));
      }
    };
    const onData = (chunk: Buffer|string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      tryComplete(false);
    };
    const onEnd = () => tryComplete(true);
    const onError = (err: Error) => finish(() => reject(err));
    const detachAbort = attachAbortSignal(abortSignal, () => {
      socket.destroy();
      finish(() => reject(new TestAbortError()));
    });
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        socket.destroy();
        finish(() => reject(timeoutError()));
      }, timeoutMs);
    }
    socket.on('data', onData);
    socket.on('end', onEnd);
    socket.on('error', onError);
  });
}

function sendPlainHttpHop(
    parsedUrl: URL, method: string, headers: Record<string, string>,
    body: Buffer|undefined, timeoutMs: number,
    abortSignal?: AbortSignal): Promise<{
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    throwIfAborted(abortSignal);
    const req = http.request({
      protocol: 'http:',
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || 80,
      path: `${parsedUrl.pathname}${parsedUrl.search}`,
      method: method.toUpperCase(),
      headers,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      res.on('end', () => {
        detachAbort();
        const headersOut: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers)) {
          if (value !== undefined) {
            headersOut[key] =
                Array.isArray(value) ? value.join(', ') : String(value);
          }
        }
        try {
          const raw = Buffer.concat(chunks);
          resolve({
            status: res.statusCode || 0,
            statusText: res.statusMessage || '',
            headers: headersOut,
            body: decompressBody(raw, headersOut['content-encoding']),
          });
        } catch (err) {
          reject(err);
        }
      });
    });
    const detachAbort = attachAbortSignal(abortSignal, () => {
      req.destroy(new TestAbortError());
    });
    req.on('error', (err) => {
      detachAbort();
      reject(err);
    });
    if (timeoutMs > 0) {
      req.setTimeout(timeoutMs, () => {
        req.destroy(timeoutError());
      });
    }
    if (body && method !== 'get' && method !== 'head') {
      req.write(body);
    }
    req.end();
  });
}

async function sendOneHop(
    parsedUrl: URL, method: string, headers: Record<string, string>,
    body: Buffer|undefined, timeoutMs: number, config: NetworkConfig,
    opts: TlsHttpsSendOptions, abortSignal?: AbortSignal): Promise<{
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: Buffer;
}> {
  throwIfAborted(abortSignal);
  const hopHeaders = stringifyHeaders(headers);
  setHeader(hopHeaders, 'Connection', 'close');
  if (body && method !== 'get' && method !== 'head' &&
      !headerValue(hopHeaders, 'content-length') &&
      !headerValue(hopHeaders, 'transfer-encoding')) {
    setHeader(hopHeaders, 'Content-Length', String(body.length));
  }
  if (parsedUrl.protocol === 'http:') {
    return sendPlainHttpHop(
        parsedUrl, method, hopHeaders, body, timeoutMs, abortSignal);
  }
  const socket = await connectTlsSocket(
      parsedUrl, config, opts, timeoutMs, abortSignal);
  const detachAbort = attachAbortSignal(abortSignal, () => {
    socket.destroy();
  });
  try {
    const responsePromise =
        readHttpResponse(socket, method, timeoutMs, abortSignal);
    writeHttpRequest(
        socket, method, `${parsedUrl.pathname}${parsedUrl.search}`,
        parsedUrl.host, hopHeaders, body);
    return await responsePromise;
  } catch (err) {
    socket.destroy();
    throw err;
  } finally {
    detachAbort();
  }
}

function nextRedirectMethod(
    status: number, method: string): {method: string; dropBody: boolean} {
  if ((status === 301 || status === 302 || status === 303) &&
      method !== 'get' && method !== 'head') {
    return {method: 'get', dropBody: true};
  }
  return {method, dropBody: false};
}

/**
 * Send an HTTPS request with tls.connect + HTTP/1.1, following redirects.
 */
export async function sendHttpsOverTls(
    req: HttpRequest, config: NetworkConfig, reqHeaders: Record<string, string>,
    parsedUrl: URL, requestTimeout: number,
    opts: TlsHttpsSendOptions = {}): Promise<HttpResponse> {
  const start = Date.now();
  let url = new URL(parsedUrl.toString());
  const firstPath = buildPath(parsedUrl, req.query);
  url = new URL(firstPath, `${parsedUrl.protocol}//${parsedUrl.host}`);
  let method = resolveApiHttpMethod(req.method, req.body);
  let body = requestBodyBuffer(req.body);
  const headers = stringifyHeaders(reqHeaders);
  let hops = 0;

  while (hops < MAX_REDIRECTS) {
    throwIfAborted(req.abortSignal);
    const elapsed = Date.now() - start;
    if (requestTimeout > 0 && elapsed >= requestTimeout) {
      throw timeoutError();
    }
    const remaining =
        requestTimeout > 0 ? Math.max(1, requestTimeout - elapsed) : 0;
    const hop = await sendOneHop(
        url, method, headers, body, remaining, config, opts, req.abortSignal);
    const location = headerValue(hop.headers, 'location');
    if (REDIRECT_STATUSES.has(hop.status) && location &&
        hops < MAX_REDIRECTS - 1) {
      url = new URL(location, url);
      const next = nextRedirectMethod(hop.status, method);
      method = next.method as typeof method;
      if (next.dropBody) {
        body = undefined;
        for (const key of Object.keys(headers)) {
          const lower = key.toLowerCase();
          if (lower === 'content-length' || lower === 'content-type' ||
              lower === 'transfer-encoding') {
            delete headers[key];
          }
        }
      }
      hops += 1;
      continue;
    }
    if (REDIRECT_STATUSES.has(hop.status) && location &&
        hops >= MAX_REDIRECTS - 1) {
      return {
        body: '',
        headers: {},
        status: -1,
        statusText: 'Too many redirects',
        duration: Date.now() - start,
        autoformat: config.autoFormat,
      };
    }
    const responseHeaders = hop.headers;
    delete responseHeaders['content-encoding'];
    delete responseHeaders['transfer-encoding'];
    if (responseHeaders['content-length'] !== undefined) {
      responseHeaders['content-length'] = String(hop.body.length);
    }
    return {
      body: normalizeHttpResponseBody(hop.body, responseHeaders),
      headers: responseHeaders,
      status: hop.status,
      statusText: hop.statusText,
      duration: Date.now() - start,
      autoformat: config.autoFormat,
    };
  }

  return {
    body: '',
    headers: {},
    status: -1,
    statusText: 'Too many redirects',
    duration: Date.now() - start,
    autoformat: config.autoFormat,
  };
}
