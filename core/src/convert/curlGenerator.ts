import {Format, FormatSpec, requestFormat} from '../data/CommonData';
import {resolveApiHttpMethod} from '../network/apiMethod';
import {
  contentTypeForFormat,
  formatBody,
} from '../parse/markupConvertor';
import {resolveRequestFormat} from '../tokens/formatResolve';

export type CurlShellKind = 'posix' | 'powershell' | 'cmd';

export interface CurlCertificateOptions {
  insecure?: boolean;
  caPath?: string;
  certType?: 'P12';
  cert?: string;
  key?: string;
  pass?: string;
}

export interface CurlRequestInput {
  method?: string;
  url: string;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  cookies?: Record<string, unknown>;
  body?: unknown;
  /** Request body format (`xml`, `json`, …). Used when `body` is still structured. */
  format?: Format | FormatSpec | null;
}

type CurlPart =
  | {kind: 'flag'; text: string} |
  {kind: 'pair'; flag: string; value: string} |
  {kind: 'url'; value: string};

export interface CurlCommandSet {
  posix: string;
  powershell: string;
  cmd: string;
}

function stringifyCurlValue(value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return '';
  }
  return String(value);
}

function headerMapHasContentType(headers: Record<string, unknown>): boolean {
  return Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
}

/**
 * Turn a Multimeter request body into the wire string curl should send.
 * Structured YAML objects (xml/json/urlencoded/…) are encoded via formatBody —
 * never JSON.stringify for non-json formats.
 */
export function stringifyCurlBody(body: unknown, format: Format): string {
  if (body === undefined || body === null || body === '') {
    return '';
  }
  if (format === 'multipart') {
    // Multipart uses -F parts; callers should not pass the array as --data-raw.
    return typeof body === 'string' ? body : '';
  }
  if (format === 'binary') {
    return typeof body === 'string' ? body.trim() : String(body);
  }
  if (typeof body === 'string') {
    // Already wire text from resolveApiRequest / Send snapshot.
    return body;
  }
  if (format === 'none') {
    return formatBody('text', body as object, false);
  }
  return formatBody(format, body as string | object, false);
}

type MultipartPart = {name: string; value?: string; file?: string};

function multipartPartsFromBody(body: unknown): MultipartPart[] {
  if (!Array.isArray(body)) {
    if (body && typeof body === 'object') {
      return Object.entries(body as Record<string, unknown>).map(([name, value]) => ({
        name,
        value: value == null ? '' : String(value),
      }));
    }
    return [];
  }
  const parts: MultipartPart[] = [];
  for (const row of body) {
    if (!row || typeof row !== 'object') {
      continue;
    }
    const part = row as Record<string, unknown>;
    const name = String(part.name ?? part.key ?? '');
    if (!name) {
      continue;
    }
    if (typeof part.file === 'string' && part.file) {
      parts.push({name, file: part.file});
    } else {
      parts.push({name, value: part.value == null ? '' : String(part.value)});
    }
  }
  return parts;
}

function ensureCurlContentType(
    headers: Record<string, unknown>,
    format: Format,
    hasBody: boolean): Record<string, unknown> {
  if (!hasBody || format === 'none' || format === 'multipart') {
    return headers;
  }
  if (headerMapHasContentType(headers)) {
    return headers;
  }
  const value = contentTypeForFormat(format);
  if (!value) {
    return headers;
  }
  return {...headers, 'Content-Type': value};
}

/** Normalize body/headers so curl matches Multimeter Send wire encoding. */
export function prepareCurlRequestInput(input: CurlRequestInput): CurlRequestInput {
  const format = resolveRequestFormat(
      requestFormat(input.format),
      input.headers as Record<string, string> | undefined,
      input.method,
  );
  const headers = {...(input.headers || {})};
  const hasBody = input.body !== undefined && input.body !== null && input.body !== '';

  if (format === 'multipart') {
    return {
      ...input,
      format,
      headers: ensureCurlContentType(headers, format, hasBody),
      body: input.body,
    };
  }

  if (format === 'binary' && typeof input.body === 'string') {
    return {
      ...input,
      format,
      headers: ensureCurlContentType(headers, format, hasBody),
      body: input.body.trim(),
    };
  }

  const body = stringifyCurlBody(input.body, format);
  return {
    ...input,
    format,
    headers: ensureCurlContentType(headers, format, !!body),
    body,
  };
}

export function buildCurlUrl(url: string, query: Record<string, unknown>): string {
  const queryPairs = Object.entries(query)
      .map(([key, value]) => [key, stringifyCurlValue(value)] as const)
      .filter(([, value]) => value);
  if (!queryPairs.length) {
    return url;
  }

  try {
    const parsed = new URL(url);
    queryPairs.forEach(([key, value]) => parsed.searchParams.set(key, value));
    return parsed.toString();
  } catch {
    const params = new URLSearchParams();
    queryPairs.forEach(([key, value]) => params.set(key, value));
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}${params.toString()}`;
  }
}

function buildCurlParts(
    input: CurlRequestInput,
    certificates?: CurlCertificateOptions): CurlPart[] {
  const prepared = prepareCurlRequestInput(input);
  const format = resolveRequestFormat(
      requestFormat(prepared.format),
      prepared.headers as Record<string, string> | undefined,
      prepared.method,
  );
  const parts: CurlPart[] = [];
  const method = resolveApiHttpMethod(prepared.method, prepared.body).toUpperCase();
  if (method !== 'GET') {
    parts.push({kind: 'pair', flag: '-X', value: method});
  }

  Object.entries(prepared.headers || {}).forEach(([key, value]) => {
    // Multipart Content-Type without boundary is wrong for curl -F; omit it.
    if (format === 'multipart' && key.toLowerCase() === 'content-type') {
      return;
    }
    const headerValue = stringifyCurlValue(value);
    if (headerValue) {
      parts.push({kind: 'pair', flag: '-H', value: `${key}: ${headerValue}`});
    }
  });

  const cookiePairs = Object.entries(prepared.cookies || {})
      .map(([key, value]) => {
        const cookieValue = stringifyCurlValue(value);
        return cookieValue ? `${key}=${cookieValue}` : '';
      })
      .filter(Boolean);
  if (cookiePairs.length) {
    parts.push({
      kind: 'pair',
      flag: '-H',
      value: `Cookie: ${cookiePairs.join('; ')}`,
    });
  }

  if (method !== 'GET') {
    if (format === 'multipart') {
      for (const part of multipartPartsFromBody(input.body)) {
        if (part.file) {
          parts.push({kind: 'pair', flag: '-F', value: `${part.name}=@${part.file}`});
        } else {
          parts.push({
            kind: 'pair',
            flag: '-F',
            value: `${part.name}=${part.value ?? ''}`,
          });
        }
      }
    } else if (format === 'binary' && typeof prepared.body === 'string' && prepared.body) {
      const path = prepared.body;
      // File path → @file; otherwise send literal bytes as --data-binary.
      if (/^[./~]/.test(path) || /^[A-Za-z]:[\\/]/.test(path)) {
        parts.push({kind: 'pair', flag: '--data-binary', value: `@${path}`});
      } else {
        parts.push({kind: 'pair', flag: '--data-binary', value: path});
      }
    } else {
      const body = stringifyCurlValue(prepared.body);
      if (body) {
        parts.push({kind: 'pair', flag: '--data-raw', value: body});
      }
    }
  }

  const url = buildCurlUrl(prepared.url || '', prepared.query || {});
  if (!url) {
    return parts;
  }

  if (certificates?.insecure) {
    parts.push({kind: 'flag', text: '--insecure'});
  }
  if (certificates?.caPath) {
    parts.push({kind: 'pair', flag: '--cacert', value: certificates.caPath});
  }
  if (certificates?.certType === 'P12' && certificates.cert) {
    parts.push({kind: 'pair', flag: '--cert-type', value: 'P12'});
    parts.push({kind: 'pair', flag: '--cert', value: certificates.cert});
  } else if (certificates?.cert && certificates.key) {
    parts.push({kind: 'pair', flag: '--cert', value: certificates.cert});
    parts.push({kind: 'pair', flag: '--key', value: certificates.key});
    if (certificates.pass) {
      parts.push({kind: 'pair', flag: '--pass', value: certificates.pass});
    }
  }

  parts.push({kind: 'url', value: url});
  return parts;
}

/**
 * Quote a value for pasting into cmd.exe (Chrome DevTools “Copy as cURL (cmd)” rules).
 * Order matters: cmd.exe and the MS CRT argv parser share escape characters.
 */
export function quoteCurlArgumentCmd(value: string): string {
  const encaps = '^"';
  return encaps +
      value
          .replace(/\\/g, '\\\\')
          .replace(/"/g, '""')
          .replace(/[^a-zA-Z0-9\s_\-:=+~'\/.',?;*]/g, '^$&')
          .replace(/%(?=[a-zA-Z0-9_])/g, '%^')
          .replace(/[^ -~\r\n]/g, ' ')
          .replace(/\r?\n|\r/g, '^\n\n') +
      encaps;
}

export function quoteCurlArgument(shell: CurlShellKind, value: string): string {
  if (shell === 'powershell') {
    return `'${value.replace(/'/g, "''")}'`;
  }
  if (shell === 'cmd') {
    return quoteCurlArgumentCmd(value);
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/**
 * Quote one argv token for a native Win32 program (CommandLineToArgvW rules).
 * Used after PowerShell `--%`, which forwards the rest of the line unparsed.
 * Only backslashes that precede a double-quote (or the closing quote) are special —
 * do not blindly double every `\`, or Windows paths and JSON `\\` break.
 */
export function quoteWin32Argv(value: string): string {
  let out = '"';
  let backslashes = 0;
  for (const ch of value) {
    if (ch === '\\') {
      backslashes++;
      continue;
    }
    if (ch === '"') {
      out += '\\'.repeat(backslashes * 2 + 1) + '"';
      backslashes = 0;
      continue;
    }
    out += '\\'.repeat(backslashes) + ch;
    backslashes = 0;
  }
  // Trailing backslashes sit before the closing quote — double them.
  out += '\\'.repeat(backslashes * 2) + '"';
  return out;
}

function shouldQuoteCurlPairValue(flag: string): boolean {
  return flag !== '-X' && flag !== '--request' && flag !== '--cert-type';
}

function formatPairValue(
    shell: CurlShellKind,
    flag: string,
    value: string): string {
  if (!shouldQuoteCurlPairValue(flag)) {
    return value;
  }
  if (shell === 'powershell') {
    return quoteWin32Argv(value);
  }
  return quoteCurlArgument(shell, value);
}

function renderPosixLine(parts: CurlPart[]): string {
  const segments: string[] = [];
  for (const part of parts) {
    if (part.kind === 'flag') {
      segments.push(part.text);
      continue;
    }
    if (part.kind === 'pair') {
      segments.push(part.flag, formatPairValue('posix', part.flag, part.value));
      continue;
    }
    segments.push(quoteCurlArgument('posix', part.value));
  }
  return ['curl', ...segments].join(' ');
}

function renderPosixParts(parts: CurlPart[], multiline: boolean): string {
  if (!multiline) {
    return renderPosixLine(parts);
  }
  const chunks: string[] = [];
  for (const part of parts) {
    if (part.kind === 'flag') {
      chunks.push(part.text);
      continue;
    }
    if (part.kind === 'pair') {
      chunks.push(`${part.flag} ${formatPairValue('posix', part.flag, part.value)}`);
      continue;
    }
    chunks.push(quoteCurlArgument('posix', part.value));
  }
  const lines = [`curl ${chunks[0]}`];
  for (let i = 1; i < chunks.length; i++) {
    lines.push(`  ${chunks[i]}`);
  }
  return lines.map((line, index) => index < lines.length - 1 ? `${line} \\` : line).join('\n');
}

function renderCmdParts(parts: CurlPart[]): string {
  const segments: string[] = [];
  for (const part of parts) {
    if (part.kind === 'flag') {
      segments.push(part.text);
      continue;
    }
    if (part.kind === 'pair') {
      segments.push(part.flag, formatPairValue('cmd', part.flag, part.value));
      continue;
    }
    segments.push(quoteCurlArgument('cmd', part.value));
  }
  return ['curl', ...segments].join(' ');
}

function renderPowerShellParts(parts: CurlPart[]): string {
  const args: string[] = [];
  for (const part of parts) {
    if (part.kind === 'flag') {
      args.push(part.text);
      continue;
    }
    if (part.kind === 'pair') {
      args.push(part.flag, formatPairValue('powershell', part.flag, part.value));
      continue;
    }
    args.push(quoteWin32Argv(part.value));
  }
  return `curl.exe --% ${args.join(' ')}`;
}

export function buildCurlCommand(
    input: CurlRequestInput,
    shell: CurlShellKind,
    certificates?: CurlCertificateOptions): string {
  const parts = buildCurlParts(input, certificates);
  if (shell === 'powershell') {
    return renderPowerShellParts(parts);
  }
  if (shell === 'cmd') {
    return renderCmdParts(parts);
  }
  return renderPosixParts(parts, false);
}

export function buildCurlCommandSet(
    input: CurlRequestInput,
    certificates?: CurlCertificateOptions): CurlCommandSet {
  const parts = buildCurlParts(input, certificates);
  return {
    posix: renderPosixParts(parts, true),
    powershell: renderPowerShellParts(parts),
    cmd: renderCmdParts(parts),
  };
}

export function formatCurlCommandSet(set: CurlCommandSet): string {
  return [
    '# Bash / macOS / Linux / Git Bash / WSL',
    set.posix,
    '',
    '# PowerShell (Windows)',
    '# Use curl.exe — "curl" is an alias for Invoke-WebRequest',
    set.powershell,
    '',
    '# CMD (Windows)',
    set.cmd,
  ].join('\n');
}
