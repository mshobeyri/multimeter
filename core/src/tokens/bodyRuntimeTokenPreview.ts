import {
  CURRENT_FUTURE_PAST_ALIASES,
  CURRENT_TOKEN_MAP,
  currentTokenValueType,
} from './Current';
import {
  isLiteralTokenValue,
  isPlainTokenScalar,
  LITERAL_TOKEN_PREFIX,
  unwrapLiteralToken,
  unwrapQuotedTokenText,
  wrapLiteralToken,
} from './literalToken';
import {isOmitSentinel, OMIT_SENTINEL} from './omitKeyword';
import {randomTokenValueType} from './Random';
import {
  ACCESSOR_PATH_RE,
  TOKEN_NAME_RE,
  applyValueAccessor,
  replaceAllRefs,
} from './variableReplacer';
import {
  stringContainsRuntimeToken,
  type TextPositionRange,
} from './runtimeTokenUi';

import {
  ANGLE_IE_GLOBAL_RE,
  DISPLAY_PREFIXED_GLOBAL_RE,
  RuntimeTokenValueContext,
  angleToPlain,
  displayTokenToPlain,
  lookupIeResolvedValue,
  rewriteAllLeavesToDisplayText,
  rewriteAllTokensToDisplayText,
  rewriteRuntimeTokensInText,
  toDisplayRuntimeToken,
  RUNTIME_TOKEN_SPEC_LOOSE_RE,
} from './bodyRuntimeTokenRewrite';
import {
  plainTokenFromLeaf,
} from './bodyRuntimeTokenJson';

/**
 * Tester UI string for a single field (preview):
 * - Prefer YAML `source` r:/c: markers as `{{r:…}}` / `{{c:…}}`
 * - Otherwise show `resolved` as-is (so idle preview shows resolved input/env)
 * Quoted YAML literals stay literal.
 */
export function displayRuntimeString(
    resolved: unknown,
    source?: unknown,
): string {
  if (typeof source === 'string') {
    if (isLiteralTokenValue(source)) {
      return `"${unwrapLiteralToken(source)}"`;
    }
    // Preview keeps r:/c: as display tokens; i:/e: use resolved values.
    const angled = angleToPlain(source.trim());
    if (stringContainsRuntimeToken(source) || displayTokenToPlain(source) ||
        (angled != null && stringContainsRuntimeToken(angled))) {
      return rewriteRuntimeTokensInText(source);
    }
  }
  if (typeof resolved === 'string') {
    if (isLiteralTokenValue(resolved)) {
      return `"${unwrapLiteralToken(resolved)}"`;
    }
    const rewritten = rewriteAllTokensToDisplayText(resolved);
    // A missing token's value is the plain text (`i:name`). Do not show that
    // fallback as the editor form `{{i:name}}`.
    if (displayTokenToPlain(rewritten.trim()) === resolved.trim()) {
      return resolved;
    }
    return rewritten;
  }
  if (resolved == null) {
    return '';
  }
  if (typeof resolved === 'number' || typeof resolved === 'boolean') {
    return String(resolved);
  }
  try {
    return JSON.stringify(resolved);
  } catch {
    return String(resolved);
  }
}

/**
 * Full YAML/source template projected to edit-buffer display tokens
 * (`{{i:…}}` / `{{e:…}}` / `{{r:…}}` / `{{c:…}}`).
 */
export function sourceToDisplayTokenTemplate(source: unknown): string {
  if (source == null) {
    return '';
  }
  if (typeof source === 'string') {
    if (isLiteralTokenValue(source)) {
      return `"${unwrapLiteralToken(source)}"`;
    }
    return rewriteAllTokensToDisplayText(source);
  }
  if (typeof source === 'object') {
    try {
      return JSON.stringify(rewriteAllLeavesToDisplayText(source));
    } catch {
      return rewriteAllTokensToDisplayText(String(source));
    }
  }
  return rewriteAllTokensToDisplayText(String(source));
}

/**
 * While typing, wrap a bare `i:` / `e:` / `r:` / `c:` token when it is the
 * entire value. `i:x` becomes `{{i:x}}` and the caret stays just after `x`.
 * Mixed text (`Bearer i:x`, `"i:x"`) stays literal — embed those with `<<…>>`.
 * Tokens already inside `{{…}}` or `<<…>>` are left alone.
 */
export function wrapTypedTokenAtCursor(
    text: string,
    cursor: number,
): {text: string, cursor: number} {
  const source = String(text ?? '');
  const rawCaret = Number.isFinite(cursor) ? cursor : source.length;
  const caret = Math.max(0, Math.min(rawCaret, source.length));
  const re = new RegExp(
      `(?<![A-Za-z0-9_{<])([riec]):(${TOKEN_NAME_RE}(?:\\([^)]*\\))?${ACCESSOR_PATH_RE})`,
      'g',
  );
  let match: RegExpExecArray|null;
  while ((match = re.exec(source)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const afterColon = start + match[1].length + 1;
    // Need at least one character after the colon, and the caret in that name.
    if (caret <= afterColon || caret > end) {
      continue;
    }
    // Only the whole value is a bare token.
    if (source.trim() !== match[0]) {
      continue;
    }
    const wrapped =
        source.slice(0, start) + '{{' + match[0] + '}}' + source.slice(end);
    return {text: wrapped, cursor: caret + 2};
  }
  return {text: source, cursor: caret};
}

/**
 * Map a single-field edit from preview text onto the token template.
 * Falls back to the template when positions cannot be transferred (typical
 * when resolved lengths differ from `{{i:…}}` / `{{e:…}}`).
 */
export function enterEditStringBuffer(
    preview: string,
    edited: string,
    yamlSource: unknown,
): string {
  const template = sourceToDisplayTokenTemplate(yamlSource);
  if (edited === preview) {
    return template;
  }
  // Already showing the template — keep the user's edit.
  if (preview === template) {
    return edited;
  }
  // Large replace / paste into preview: keep edited text, normalize tokens.
  if (Math.abs(edited.length - preview.length) > 1) {
    return rewriteAllTokensToDisplayText(edited);
  }
  // First keystroke: enter edit mode on the template (key consumed as switch).
  return template;
}

/**
 * Enter edit mode for a string record (headers / query / cookies / …).
 * Untouched keys become display-token templates from YAML `source`.
 */
export function enterEditStringRecord(
    preview: Record<string, string>,
    edited: Record<string, string>,
    yamlSource?: Record<string, unknown>|null,
): Record<string, string> {
  const src = yamlSource && typeof yamlSource === 'object' ? yamlSource : {};
  const out: Record<string, string> = {};
  const keys = new Set([...Object.keys(edited), ...Object.keys(preview)]);
  for (const key of keys) {
    const next = edited[key];
    if (next === undefined) {
      continue;
    }
    const prev = preview[key] ?? '';
    const srcVal = Object.prototype.hasOwnProperty.call(src, key) ?
      src[key] :
      undefined;
    if (srcVal === undefined) {
      out[key] = next;
      continue;
    }
    out[key] = enterEditStringBuffer(prev, next, srcVal);
  }
  return out;
}

/**
 * True when a field string contains any i:/e:/r:/c: token
 * (display `{{}}`, angle `<<>>`, or bare forms).
 */
export function stringContainsFieldToken(value: unknown): boolean {
  if (typeof value !== 'string' || !value) {
    return false;
  }
  if (isLiteralTokenValue(value)) {
    return stringContainsFieldToken(unwrapLiteralToken(value));
  }
  if (displayTokenToPlain(value.trim())) {
    return true;
  }
  if (stringContainsRuntimeToken(value)) {
    return true;
  }
  const angledIe = new RegExp(ANGLE_IE_GLOBAL_RE.source, 'g');
  if (angledIe.test(value)) {
    return true;
  }
  const displayRe = new RegExp(DISPLAY_PREFIXED_GLOBAL_RE.source, 'gi');
  let match: RegExpExecArray|null;
  while ((match = displayRe.exec(value)) !== null) {
    if (displayTokenToPlain(match[0])) {
      return true;
    }
  }
  return new RegExp(
             `^(?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE}$`,
             )
             .test(value.trim());
}

export type TokenFieldSpanKind = 'resolved'|'token';

export type TokenFieldSpan = {
  start: number;
  end: number;
  kind: TokenFieldSpanKind;
  /**
   * Hover label: display token (`{{i:name}}`) when `kind` is `resolved`,
   * or the resolved value when `kind` is `token`.
   */
  tooltip?: string;
};

/** Monaco-style range plus optional hover tooltip for body token underlines. */
export type BodyTokenHoverRange = TextPositionRange & {
  kind: TokenFieldSpanKind;
  tooltip?: string;
};

export function ieResolvedToDisplayText(resolved: unknown): string {
  if (resolved === undefined) {
    return '';
  }
  if (isOmitSentinel(resolved)) {
    return 'omit';
  }
  if (resolved === null) {
    return 'null';
  }
  if (typeof resolved === 'string') {
    if (isLiteralTokenValue(resolved)) {
      return `"${unwrapLiteralToken(resolved)}"`;
    }
    // Nested tokens (i:age → r:int) use UI display form, not bare YAML.
    return rewriteAllTokensToDisplayText(resolved);
  }
  if (typeof resolved === 'number' || typeof resolved === 'boolean') {
    return String(resolved);
  }
  try {
    return JSON.stringify(resolved);
  } catch {
    return String(resolved);
  }
}

/** Resolve a bare `r:…` / `c:…` token for idle field preview. */
export function lookupRuntimeResolvedValue(plainSpec: string): unknown {
  const trimmed = String(plainSpec ?? '').trim();
  if (!/^[rc]:/i.test(trimmed) || !stringContainsRuntimeToken(trimmed)) {
    return undefined;
  }
  try {
    const out = replaceAllRefs(
        {v: `<<${trimmed}>>`},
        {},
        {},
        {},
        new Set(),
        {resolveRuntimeTokens: true},
    );
    return out?.v;
  } catch {
    return undefined;
  }
}

/**
 * Frozen runtime samples for telescope field preview.
 * Keyed by field display/source string → r: (and optional seeded c:) values
 * in encounter order. Cleared on telescope-on / open; replaced by seed after
 * a coherent resolve or Send (wire values).
 */
export type TokenFieldPreviewCacheEntry = {
  r: unknown[];
  /** When set, `c:` uses these instead of live current values. */
  c?: unknown[];
};

export const tokenFieldPreviewRandomCache =
    new Map<string, TokenFieldPreviewCacheEntry>();

/**
 * Same frozen r:/c: samples as {@link tokenFieldPreviewRandomCache}, indexed
 * by plain token (`r:uuid`) in seed / first-mint order. Telescope and YAML
 * hover both read/write this store so the first painter wins.
 */
export const tokenFieldPreviewByPlain = new Map<string, unknown[]>();

/**
 * How many by-plain slots for each `r:` plain have been claimed into a field
 * cache entry. Lets hover mint first and telescope reuse that sample.
 */
export const tokenFieldPreviewPlainClaimed = new Map<string, number>();

/**
 * Ordered r:/c: values for the whole request body (any format).
 * Body editors pass a JSON / XML / urlencoded / text buffer as the lookup
 * key, which will not match per-field seeds — this sentinel is format-free.
 */
export const TOKEN_FIELD_PREVIEW_BODY_SCOPE = '\0mmt.body';
export const BODY_DOCUMENT_CACHE_KEY = TOKEN_FIELD_PREVIEW_BODY_SCOPE;

export function normalizePreviewPlainKey(plain: string): string {
  return String(plain || '').trim().toLowerCase();
}

export function rememberTokenFieldPreviewPlain(plain: string, value: unknown): void {
  const key = normalizePreviewPlainKey(plain);
  if (!key || value === undefined) {
    return;
  }
  let list = tokenFieldPreviewByPlain.get(key);
  if (!list) {
    list = [];
    tokenFieldPreviewByPlain.set(key, list);
  }
  list.push(value);
}

/** After a seed, mark all by-plain r: slots claimed so new fields mint fresh. */
export function syncTokenFieldPreviewPlainClaimed(): void {
  for (const [key, list] of tokenFieldPreviewByPlain) {
    if (key.startsWith('r:')) {
      tokenFieldPreviewPlainClaimed.set(key, list.length);
    }
  }
}

/**
 * Peek a frozen r:/c: preview by plain token without reminting.
 * `occurrenceIndex` is among prior seeds/mints of the same plain (0-based).
 */
export function peekTokenFieldPreviewByPlain(
    plain: string,
    occurrenceIndex = 0,
    ): unknown {
  const list = tokenFieldPreviewByPlain.get(normalizePreviewPlainKey(plain));
  if (!list || occurrenceIndex < 0 || occurrenceIndex >= list.length) {
    return undefined;
  }
  return list[occurrenceIndex];
}

/**
 * Single source for idle r: samples (telescope + YAML hover).
 * Returns the frozen value at `occurrenceIndex`, minting only missing slots.
 */
export function ensureTokenFieldPreviewByPlain(
    plain: string,
    occurrenceIndex = 0,
    ): unknown {
  const key = normalizePreviewPlainKey(plain);
  if (!key || occurrenceIndex < 0) {
    return undefined;
  }
  let list = tokenFieldPreviewByPlain.get(key);
  if (!list) {
    list = [];
    tokenFieldPreviewByPlain.set(key, list);
  }
  while (list.length <= occurrenceIndex) {
    list.push(lookupRuntimeResolvedValue(plain));
  }
  return list[occurrenceIndex];
}

/**
 * How many times `plain` appears as an e:/r:/c: token in `content` before
 * `offset` (bare, `<< >>`, or `{{ }}`). Used so YAML hover picks the matching
 * seeded sample when the same token appears more than once.
 */
export function countPlainTokenOccurrencesBefore(
    content: string,
    offset: number,
    plain: string,
    ): number {
  const target = normalizePreviewPlainKey(plain);
  if (!target || !content || offset <= 0) {
    return 0;
  }
  const head = content.slice(0, Math.min(offset, content.length));
  const re = new RegExp(
      `(?:<<\\s*|\\{\\{\\s*)?([erc]):((?:${TOKEN_NAME_RE}(?:\\([^)]*\\))?)|(?:${TOKEN_NAME_RE}))(${ACCESSOR_PATH_RE})\\s*(?:>>|\\}\\})?`,
      'gi');
  let count = 0;
  let match: RegExpExecArray|null;
  while ((match = re.exec(head)) !== null) {
    const prefix = (match[1] || '').toLowerCase();
    const spec = match[2] || '';
    const accessor = match[3] || '';
    const found = prefix === 'e' ? `e:${spec}${accessor}` : `${prefix}:${spec}`;
    if (normalizePreviewPlainKey(found) === target) {
      count += 1;
    }
  }
  return count;
}

/** Drop frozen field-preview samples (telescope on / open / before re-seed). */
export function clearTokenFieldPreviewRandomCache(): void {
  tokenFieldPreviewRandomCache.clear();
  tokenFieldPreviewByPlain.clear();
  tokenFieldPreviewPlainClaimed.clear();
}

export function cacheKeyForFieldSource(source: string): string {
  const raw = String(source ?? '');
  if (isLiteralTokenValue(raw)) {
    return `"${unwrapLiteralToken(raw)}"`;
  }
  return peerStringToDisplay(raw);
}

/**
 * Cache key for a token field. `scope` disambiguates identical templates
 * (`{{r:uuid}}` on a header vs a query param vs a cookie).
 * Pass {@link BODY_DOCUMENT_CACHE_KEY} to read the format-free body list.
 */
export function tokenPreviewCacheKey(source: string, scope?: string): string {
  if (scope === BODY_DOCUMENT_CACHE_KEY) {
    return BODY_DOCUMENT_CACHE_KEY;
  }
  const field = cacheKeyForFieldSource(source);
  return scope ? `${scope}\0${field}` : field;
}

/** Scope for a headers/query/cookies row so identical `{{r:uuid}}` values do not collide. */
export function tokenFieldPreviewScope(namespace: string, key: string): string {
  return `${namespace}\0${key}`;
}

export type TokenPreviewCacheScope =
    string|((source: string, tokenStart: number) => string);

export function resolvePreviewCacheKey(
    source: string,
    tokenStart: number,
    scope?: TokenPreviewCacheScope,
    ): string {
  if (typeof scope === 'function') {
    return scope(source, tokenStart);
  }
  return tokenPreviewCacheKey(source, scope);
}

/**
 * Cache key for a token inside the URL bar (`path?k=v`). Path tokens use the
 * seeded URL template; query values use the same `query\0name` scope as Params.
 */
export function urlBarTokenPreviewCacheKey(
    urlWithQuery: string,
    tokenStart: number,
    ): string {
  const text = String(urlWithQuery ?? '');
  const q = text.indexOf('?');
  const base = q < 0 ? text : text.slice(0, q);
  if (q < 0 || tokenStart <= q) {
    return tokenPreviewCacheKey(base);
  }
  let i = q + 1;
  while (i <= text.length) {
    const amp = text.indexOf('&', i);
    const pairEnd = amp < 0 ? text.length : amp;
    const eq = text.indexOf('=', i);
    const hasEq = eq >= 0 && eq < pairEnd;
    const key = hasEq ? text.slice(i, eq) : text.slice(i, pairEnd);
    const value = hasEq ? text.slice(eq + 1, pairEnd) : '';
    const valueStart = hasEq ? eq + 1 : pairEnd;
    if (tokenStart >= valueStart && tokenStart < pairEnd && key) {
      return tokenPreviewCacheKey(value, tokenFieldPreviewScope('query', key));
    }
    if (amp < 0) {
      break;
    }
    i = amp + 1;
  }
  return tokenPreviewCacheKey(base);
}

export function lookupCachedRandomForFieldPreview(
    sourceKey: string,
    plain: string,
    occurrenceIndex: number,
    ): unknown {
  let entry = tokenFieldPreviewRandomCache.get(sourceKey);
  if (entry && occurrenceIndex < entry.r.length) {
    return entry.r[occurrenceIndex];
  }
  if (!entry) {
    entry = {r: []};
    tokenFieldPreviewRandomCache.set(sourceKey, entry);
  }
  // Same store as YAML hover: reuse hover-minted slots, else mint once here.
  const plainKey = normalizePreviewPlainKey(plain);
  const claimed = tokenFieldPreviewPlainClaimed.get(plainKey) ?? 0;
  const existingLen =
      tokenFieldPreviewByPlain.get(plainKey)?.length ?? 0;
  const plainOcc = claimed < existingLen ? claimed : existingLen;
  const resolved = ensureTokenFieldPreviewByPlain(plain, plainOcc);
  tokenFieldPreviewPlainClaimed.set(plainKey, claimed + 1);
  entry.r.push(resolved);
  return resolved;
}

export function lookupCachedCurrentForFieldPreview(
    sourceKey: string,
    plain: string,
    occurrenceIndex: number,
    ): unknown {
  const entry = tokenFieldPreviewRandomCache.get(sourceKey);
  if (entry?.c && occurrenceIndex < entry.c.length) {
    return entry.c[occurrenceIndex];
  }
  return lookupRuntimeResolvedValue(plain);
}

/**
 * Seed frozen `r:` / `c:` preview values from a field's YAML (or display)
 * source and the matching resolved value (wire or `resolveApiRequest`).
 * Cache key matches {@link projectTokenFieldPreview} / TokenFieldInput.
 */
export function seedTokenFieldPreviewFromResolved(
    source: unknown,
    resolved: unknown,
    scope?: string,
    options?: {rememberPlain?: boolean},
    ): void {
  if (source == null || typeof source === 'object') {
    return;
  }
  const sourceText = String(source);
  if (!sourceText || isLiteralTokenValue(sourceText)) {
    return;
  }
  const rememberPlain = options?.rememberPlain !== false;
  const cacheKey = tokenPreviewCacheKey(sourceText, scope);
  const leaves: TokenResolvedLeaf[] = [];
  walkTokenResolvedLeaves(sourceText, resolved, leaves);
  const rList: unknown[] = [];
  const cList: unknown[] = [];
  let sawCurrent = false;
  for (const leaf of leaves) {
    const prefix = leaf.plain.charAt(0).toLowerCase();
    if (prefix === 'r') {
      rList.push(leaf.piece);
      if (rememberPlain) {
        rememberTokenFieldPreviewPlain(leaf.plain, leaf.piece);
      }
    } else if (prefix === 'c') {
      sawCurrent = true;
      cList.push(leaf.piece);
      if (rememberPlain) {
        rememberTokenFieldPreviewPlain(leaf.plain, leaf.piece);
      }
    }
  }
  if (rList.length === 0 && !sawCurrent) {
    return;
  }
  tokenFieldPreviewRandomCache.set(cacheKey, {
    r: rList,
    ...(sawCurrent ? {c: cList} : {}),
  });
  if (rememberPlain) {
    syncTokenFieldPreviewPlainClaimed();
  }
}

/**
 * Adopt `candidate` into the by-plain store at `occurrenceIndex`, or reuse an
 * existing frozen sample (hover / earlier reconcile wins over remints).
 */
export function adoptTokenFieldPreviewByPlain(
    plain: string,
    occurrenceIndex: number,
    candidate: unknown,
    ): unknown {
  const existing = peekTokenFieldPreviewByPlain(plain, occurrenceIndex);
  if (existing !== undefined) {
    return existing;
  }
  const key = normalizePreviewPlainKey(plain);
  if (!key || occurrenceIndex < 0 || candidate === undefined) {
    return candidate;
  }
  let list = tokenFieldPreviewByPlain.get(key);
  if (!list) {
    list = [];
    tokenFieldPreviewByPlain.set(key, list);
  }
  while (list.length < occurrenceIndex) {
    list.push(lookupRuntimeResolvedValue(plain));
  }
  if (list.length === occurrenceIndex) {
    list.push(candidate);
  }
  return list[occurrenceIndex];
}

export function nextPlainOccurrence(
    plainOcc: Map<string, number>,
    plain: string,
    ): number {
  const key = normalizePreviewPlainKey(plain);
  const occ = plainOcc.get(key) ?? 0;
  plainOcc.set(key, occ + 1);
  return occ;
}

export function reconcileStringField(
    source: string,
    resolved: unknown,
    plainOcc: Map<string, number>,
    ): unknown {
  if (isLiteralTokenValue(source)) {
    return resolved;
  }
  const whole = plainTokenFromLeaf(source);
  if (whole) {
    const prefix = whole.charAt(0).toLowerCase();
    if (prefix === 'r') {
      return adoptTokenFieldPreviewByPlain(
          whole, nextPlainOccurrence(plainOcc, whole), resolved);
    }
    if (prefix === 'c') {
      const occ = nextPlainOccurrence(plainOcc, whole);
      const peeked = peekTokenFieldPreviewByPlain(whole, occ);
      return peeked !== undefined ? peeked : resolved;
    }
    return resolved;
  }
  const parts = splitEmbeddedTokenParts(source);
  if (!parts) {
    return resolved;
  }
  const leaves: TokenResolvedLeaf[] = [];
  collectEmbeddedResolvedLeaves(source, resolved, leaves);
  let leafIdx = 0;
  let out = '';
  for (const part of parts) {
    if (part.kind === 'text') {
      out += part.value;
      continue;
    }
    const leaf = leaves[leafIdx++];
    const candidate = leaf?.piece ?? '';
    const prefix = part.plain.charAt(0).toLowerCase();
    if (prefix === 'r') {
      const adopted = adoptTokenFieldPreviewByPlain(
          part.plain, nextPlainOccurrence(plainOcc, part.plain), candidate);
      out += ieResolvedToDisplayText(adopted);
    } else if (prefix === 'c') {
      const occ = nextPlainOccurrence(plainOcc, part.plain);
      const peeked = peekTokenFieldPreviewByPlain(part.plain, occ);
      out += ieResolvedToDisplayText(
          peeked !== undefined ? peeked : candidate);
    } else {
      out += candidate;
    }
  }
  return out;
}

export function reconcileRuntimeNode(
    source: unknown,
    resolved: unknown,
    plainOcc: Map<string, number>,
    ): unknown {
  if (typeof source === 'string') {
    return reconcileStringField(source, resolved, plainOcc);
  }
  if (Array.isArray(source)) {
    const resolvedArr = Array.isArray(resolved) ? resolved : [];
    return source.map(
        (item, i) => reconcileRuntimeNode(item, resolvedArr[i], plainOcc));
  }
  if (source && typeof source === 'object') {
    const srcObj = source as Record<string, unknown>;
    const resObj =
        resolved && typeof resolved === 'object' && !Array.isArray(resolved) ?
          resolved as Record<string, unknown> :
          {};
    const out: Record<string, unknown> = {...resObj};
    for (const key of Object.keys(srcObj)) {
      out[key] = reconcileRuntimeNode(srcObj[key], resObj[key], plainOcc);
    }
    return out;
  }
  return resolved;
}

export function rebindFieldPreviewCachesFromRequest(
    source: {
      url?: unknown;
      headers?: Record<string, unknown>|null;
      query?: Record<string, unknown>|null;
      cookies?: Record<string, unknown>|null;
      body?: unknown;
      graphql?: {operation?: unknown}|null;
    },
    resolved: {
      url?: unknown;
      headers?: Record<string, unknown>|null;
      query?: Record<string, unknown>|null;
      cookies?: Record<string, unknown>|null;
      body?: unknown;
      graphql?: {operation?: unknown}|null;
    },
    ): void {
  const noRemember = {rememberPlain: false};
  if (source.url != null) {
    seedTokenFieldPreviewFromResolved(
        source.url, resolved.url, undefined, noRemember);
  }
  if (source.headers && typeof source.headers === 'object') {
    const res = resolved.headers && typeof resolved.headers === 'object' ?
      resolved.headers :
      {};
    for (const key of Object.keys(source.headers)) {
      if (!Object.prototype.hasOwnProperty.call(res, key)) {
        continue;
      }
      seedTokenFieldPreviewFromResolved(
          source.headers[key], res[key],
          tokenFieldPreviewScope('headers', key), noRemember);
    }
  }
  if (source.query && typeof source.query === 'object') {
    const res = resolved.query && typeof resolved.query === 'object' ?
      resolved.query :
      {};
    for (const key of Object.keys(source.query)) {
      if (!Object.prototype.hasOwnProperty.call(res, key)) {
        continue;
      }
      seedTokenFieldPreviewFromResolved(
          source.query[key], res[key],
          tokenFieldPreviewScope('query', key), noRemember);
    }
  }
  if (source.cookies && typeof source.cookies === 'object') {
    const res = resolved.cookies && typeof resolved.cookies === 'object' ?
      resolved.cookies :
      {};
    for (const key of Object.keys(source.cookies)) {
      if (!Object.prototype.hasOwnProperty.call(res, key)) {
        continue;
      }
      seedTokenFieldPreviewFromResolved(
          source.cookies[key], res[key],
          tokenFieldPreviewScope('cookies', key), noRemember);
    }
  }
  if (source.body != null) {
    seedTokenFieldPreviewDeepNoRemember(source.body, resolved.body);
    seedTokenFieldPreviewBodyDocument(source.body, resolved.body);
  }
  if (source.graphql?.operation != null) {
    seedTokenFieldPreviewFromResolved(
        source.graphql.operation, resolved.graphql?.operation, undefined,
        noRemember);
  }
  syncTokenFieldPreviewPlainClaimed();
}

export function seedTokenFieldPreviewDeepNoRemember(
    source: unknown,
    resolved: unknown,
    ): void {
  if (source == null) {
    return;
  }
  if (typeof source === 'string') {
    seedTokenFieldPreviewFromResolved(
        source, resolved, undefined, {rememberPlain: false});
    return;
  }
  if (Array.isArray(source)) {
    const resolvedArr = Array.isArray(resolved) ? resolved : [];
    for (let i = 0; i < source.length; i++) {
      seedTokenFieldPreviewDeepNoRemember(source[i], resolvedArr[i]);
    }
    return;
  }
  if (typeof source === 'object') {
    const srcObj = source as Record<string, unknown>;
    const resObj =
        resolved && typeof resolved === 'object' && !Array.isArray(resolved) ?
          resolved as Record<string, unknown> :
          {};
    for (const key of Object.keys(srcObj)) {
      if (!Object.prototype.hasOwnProperty.call(resObj, key)) {
        continue;
      }
      seedTokenFieldPreviewDeepNoRemember(srcObj[key], resObj[key]);
    }
  }
}

/**
 * Bind a freshly reminted resolveApiRequest result to the field-preview store
 * (same samples telescope + YAML hover use). Existing cache wins; new tokens
 * adopt the reminted value into the cache.
 */
export function reconcileResolvedRequestWithFieldPreview<T extends {
  url?: unknown;
  headers?: Record<string, unknown>|null;
  query?: Record<string, unknown>|null;
  cookies?: Record<string, unknown>|null;
  body?: unknown;
  graphql?: {operation?: unknown}|null;
}>(
    source: {
      url?: unknown;
      headers?: Record<string, unknown>|null;
      query?: Record<string, unknown>|null;
      cookies?: Record<string, unknown>|null;
      body?: unknown;
      graphql?: {operation?: unknown}|null;
    }|null|undefined,
    resolved: T,
    ): T {
  if (!source || !resolved) {
    return resolved;
  }
  const plainOcc = new Map<string, number>();
  const out = {...resolved} as T;
  if (source.url != null) {
    (out as {url?: unknown}).url =
        reconcileRuntimeNode(source.url, resolved.url, plainOcc);
  }
  if (source.headers && typeof source.headers === 'object') {
    (out as {headers?: unknown}).headers =
        reconcileRuntimeNode(source.headers, resolved.headers, plainOcc) as
            Record<string, unknown>;
  }
  if (source.query && typeof source.query === 'object') {
    (out as {query?: unknown}).query =
        reconcileRuntimeNode(source.query, resolved.query, plainOcc) as
            Record<string, unknown>;
  }
  if (source.cookies && typeof source.cookies === 'object') {
    (out as {cookies?: unknown}).cookies =
        reconcileRuntimeNode(source.cookies, resolved.cookies, plainOcc) as
            Record<string, unknown>;
  }
  if (source.body != null) {
    (out as {body?: unknown}).body =
        reconcileRuntimeNode(source.body, resolved.body, plainOcc);
  }
  if (source.graphql?.operation != null) {
    const op = reconcileRuntimeNode(
        source.graphql.operation, resolved.graphql?.operation, plainOcc);
    (out as {graphql?: {operation?: unknown}}).graphql = {
      ...(resolved.graphql || {}),
      operation: op,
    };
  }
  rebindFieldPreviewCachesFromRequest(source, out);
  return out;
}

export function seedTokenFieldPreviewRecord(
    source?: Record<string, unknown>|null,
    resolved?: Record<string, unknown>|null,
    namespace?: string,
    ): void {
  if (!source || typeof source !== 'object') {
    return;
  }
  const res = resolved && typeof resolved === 'object' ? resolved : {};
  for (const key of Object.keys(source)) {
    if (!Object.prototype.hasOwnProperty.call(res, key)) {
      continue;
    }
    const scope = namespace ? `${namespace}\0${key}` : undefined;
    seedTokenFieldPreviewFromResolved(source[key], res[key], scope);
  }
}

/**
 * Seed every string leaf in a structured body (or a plain string body) from
 * the matching resolved value (telescope snapshot / resolveApiRequest).
 */
export function seedTokenFieldPreviewDeep(
    source: unknown,
    resolved: unknown,
    ): void {
  if (source == null) {
    return;
  }
  if (typeof source === 'string') {
    seedTokenFieldPreviewFromResolved(source, resolved);
    return;
  }
  if (Array.isArray(source)) {
    const resolvedArr = Array.isArray(resolved) ? resolved : [];
    for (let i = 0; i < source.length; i++) {
      seedTokenFieldPreviewDeep(source[i], resolvedArr[i]);
    }
    return;
  }
  if (typeof source === 'object') {
    const srcObj = source as Record<string, unknown>;
    const resObj =
        resolved && typeof resolved === 'object' && !Array.isArray(resolved) ?
          resolved as Record<string, unknown> :
          {};
    for (const key of Object.keys(srcObj)) {
      if (!Object.prototype.hasOwnProperty.call(resObj, key)) {
        continue;
      }
      seedTokenFieldPreviewDeep(srcObj[key], resObj[key]);
    }
  }
}

/**
 * Seed ordered body r:/c: values from YAML source + resolved snapshot.
 * Independent of JSON / XML / urlencoded / text serialization — hover looks
 * tokens up by occurrence in the editor buffer, then reads this list.
 */
export function seedTokenFieldPreviewBodyDocument(
    sourceBody: unknown,
    resolvedBody: unknown,
    ): void {
  if (sourceBody == null || resolvedBody == null) {
    return;
  }
  const leaves: TokenResolvedLeaf[] = [];
  walkTokenResolvedLeaves(sourceBody, resolvedBody, leaves);
  const rList: unknown[] = [];
  const cList: unknown[] = [];
  let sawCurrent = false;
  for (const leaf of leaves) {
    const prefix = leaf.plain.charAt(0).toLowerCase();
    if (prefix === 'r') {
      rList.push(leaf.piece);
    } else if (prefix === 'c') {
      sawCurrent = true;
      cList.push(leaf.piece);
    }
  }
  if (rList.length === 0 && !sawCurrent) {
    return;
  }
  tokenFieldPreviewRandomCache.set(BODY_DOCUMENT_CACHE_KEY, {
    r: rList,
    ...(sawCurrent ? {c: cList} : {}),
  });
}

/**
 * Clear and re-seed field-preview caches from an API YAML model + resolved
 * request so telescope fields / tokens-mode tips match wire values (Send,
 * open, telescope-on).
 */
export function seedTokenFieldPreviewFromRequest(
    source: {
      url?: unknown;
      headers?: Record<string, unknown>|null;
      query?: Record<string, unknown>|null;
      cookies?: Record<string, unknown>|null;
      body?: unknown;
      graphql?: {operation?: unknown}|null;
    }|null|undefined,
    resolved: {
      url?: unknown;
      headers?: Record<string, unknown>|null;
      query?: Record<string, unknown>|null;
      cookies?: Record<string, unknown>|null;
      body?: unknown;
      graphql?: {operation?: unknown}|null;
    }|null|undefined,
    ): void {
  clearTokenFieldPreviewRandomCache();
  if (!source || !resolved) {
    return;
  }
  if (source.url != null) {
    seedTokenFieldPreviewFromResolved(source.url, resolved.url);
  }
  seedTokenFieldPreviewRecord(source.headers, resolved.headers, 'headers');
  seedTokenFieldPreviewRecord(source.query, resolved.query, 'query');
  seedTokenFieldPreviewRecord(source.cookies, resolved.cookies, 'cookies');
  if (source.body != null) {
    seedTokenFieldPreviewDeep(source.body, resolved.body);
    seedTokenFieldPreviewBodyDocument(source.body, resolved.body);
  }
  if (source.graphql?.operation != null) {
    seedTokenFieldPreviewFromResolved(
        source.graphql.operation, resolved.graphql?.operation);
  }
}

/**
 * True when a request leaf is / resolves to the omit sentinel (Send drops it).
 * Literal `"omit"` strings are not omit.
 */
export function leafResolvesToOmit(
    value: unknown,
    ctx?: RuntimeTokenValueContext,
): boolean {
  if (isOmitSentinel(value)) {
    return true;
  }
  if (typeof value !== 'string' || !value) {
    return false;
  }
  if (!ctx) {
    return false;
  }
  if (!stringContainsFieldToken(value) && !stringContainsRuntimeToken(value)) {
    return false;
  }
  try {
    const out = replaceAllRefs(
        {v: value},
        {},
        (ctx.inputs || {}) as Record<string, any>,
        (ctx.env || {}) as Record<string, any>,
        new Set(),
    );
    const resolved = out?.v;
    if (isOmitSentinel(resolved)) {
      return true;
    }
    if (typeof resolved === 'string' && resolved.includes(OMIT_SENTINEL)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Idle preview for a token-capable field (telescope / resolved mode):
 * - `{{i:}}` / `{{e:}}` → resolved values (span kind `resolved`)
 * - `{{c:}}` → live current values, or seeded wire/resolve snapshot when
 *   {@link seedTokenFieldPreviewFromResolved} ran
 * - `{{r:}}` → frozen samples (stable until
 *   {@link clearTokenFieldPreviewRandomCache} — telescope on / open)
 * - Unresolved i:/e: stay as the plain token text `i:name` / `e:name`
 */
export function projectTokenFieldPreview(
    source: string,
    ctx?: RuntimeTokenValueContext,
    scope?: TokenPreviewCacheScope,
    ): {text: string; spans: TokenFieldSpan[]} {
  const raw = String(source ?? '');
  if (isLiteralTokenValue(raw)) {
    const inner = `"${unwrapLiteralToken(raw)}"`;
    return {text: inner, spans: []};
  }
  const template = rewriteAllTokensToDisplayText(raw);
  let text = '';
  const spans: TokenFieldSpan[] = [];
  const re = new RegExp(DISPLAY_PREFIXED_GLOBAL_RE.source, 'gi');
  let last = 0;
  let match: RegExpExecArray|null;
  const randomOccurrence = new Map<string, number>();
  const currentOccurrence = new Map<string, number>();
  while ((match = re.exec(template)) !== null) {
    if (match.index > last) {
      text += template.slice(last, match.index);
    }
    const plain = displayTokenToPlain(match[0]);
    if (!plain) {
      text += match[0];
      last = match.index + match[0].length;
      continue;
    }
    const cacheKey = resolvePreviewCacheKey(template, match.index, scope);
    const prefix = plain.charAt(0).toLowerCase();
    let resolved: unknown = undefined;
    if (prefix === 'r') {
      const occ = randomOccurrence.get(cacheKey) ?? 0;
      randomOccurrence.set(cacheKey, occ + 1);
      resolved = lookupCachedRandomForFieldPreview(cacheKey, plain, occ);
    } else if (prefix === 'c') {
      const occ = currentOccurrence.get(cacheKey) ?? 0;
      currentOccurrence.set(cacheKey, occ + 1);
      resolved = lookupCachedCurrentForFieldPreview(cacheKey, plain, occ);
    } else {
      resolved = lookupIeResolvedValue(plain, ctx);
    }
    if (resolved === undefined) {
      // Same fallback as a run: the plain token text, not {{…}} and not blank.
      const piece = (prefix === 'c' || prefix === 'r') ?
        toDisplayRuntimeToken(plain) :
        plain;
      const start = text.length;
      text += piece;
      spans.push({start, end: text.length, kind: 'token'});
    } else {
      const piece = ieResolvedToDisplayText(resolved);
      const start = text.length;
      text += piece;
      if (piece.length > 0) {
        spans.push({
          start,
          end: text.length,
          kind: 'resolved',
          tooltip: toDisplayRuntimeToken(plain),
        });
      }
    }
    last = match.index + match[0].length;
  }
  text += template.slice(last);
  return {text, spans};
}

export type DisplayTokenMatch = {start: number; end: number; plain: string};

export type TokenResolvedLeaf = {
  plain: string;
  piece: string;
  /** Object key when known — pins JSON highlights to the matching field. */
  key?: string|number;
  /**
   * Full resolved field string when the token was embedded
   * (`asda<<c:day>>asas` → `asdaWednesdayasas`).
   */
  fieldResolved?: string;
  /** Index of `piece` inside `fieldResolved` (embedded tokens). */
  pieceOffset?: number;
};

export type EmbedPart =
    {kind: 'text'; value: string}|
    {kind: 'token'; plain: string};

/** Split a mixed string into literal + token parts (`<<…>>` / `{{…}}`). */
export function splitEmbeddedTokenParts(source: string): EmbedPart[]|null {
  const text = String(source ?? '');
  if (!text) {
    return null;
  }
  const parts: EmbedPart[] = [];
  const angleRe = new RegExp(
      `<<\\s*((?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE}|` +
          `(?:r|c):(?:${RUNTIME_TOKEN_SPEC_LOOSE_RE})${ACCESSOR_PATH_RE})\\s*>>`,
      'gi',
  );
  const displayRe = new RegExp(DISPLAY_PREFIXED_GLOBAL_RE.source, 'gi');
  type Hit = {start: number; end: number; plain: string};
  const hits: Hit[] = [];
  let match: RegExpExecArray|null;
  while ((match = angleRe.exec(text)) !== null) {
    const plain = String(match[1] ?? '').trim();
    if (!plain) {
      continue;
    }
    const prefix = plain.charAt(0).toLowerCase();
    if (prefix !== 'i' && prefix !== 'e' && prefix !== 'r' && prefix !== 'c') {
      continue;
    }
    hits.push({start: match.index, end: match.index + match[0].length, plain});
  }
  while ((match = displayRe.exec(text)) !== null) {
    const plain = displayTokenToPlain(match[0]);
    if (!plain) {
      continue;
    }
    const prefix = plain.charAt(0).toLowerCase();
    if (prefix !== 'i' && prefix !== 'e' && prefix !== 'r' && prefix !== 'c') {
      continue;
    }
    hits.push({start: match.index, end: match.index + match[0].length, plain});
  }
  if (hits.length === 0) {
    return null;
  }
  hits.sort((a, b) => a.start - b.start);
  // Drop overlapping hits (prefer earlier / longer).
  const picked: Hit[] = [];
  for (const hit of hits) {
    const last = picked[picked.length - 1];
    if (last && hit.start < last.end) {
      continue;
    }
    picked.push(hit);
  }
  let cursor = 0;
  for (const hit of picked) {
    if (hit.start > cursor) {
      parts.push({kind: 'text', value: text.slice(cursor, hit.start)});
    }
    parts.push({kind: 'token', plain: hit.plain});
    cursor = hit.end;
  }
  if (cursor < text.length) {
    parts.push({kind: 'text', value: text.slice(cursor)});
  }
  return parts.some((p) => p.kind === 'token') ? parts : null;
}

/**
 * Recover each embedded token's resolved slice by aligning literal prefix/suffix
 * against the fully resolved field string.
 */
export function collectEmbeddedResolvedLeaves(
    source: string,
    resolvedNode: unknown,
    out: TokenResolvedLeaf[],
    key?: string|number,
    ): boolean {
  const parts = splitEmbeddedTokenParts(source);
  if (!parts) {
    return false;
  }
  // Prefer the raw resolved string so offsets match the JSON display value.
  const resolvedText = typeof resolvedNode === 'string' ?
    resolvedNode :
    ieResolvedToDisplayText(resolvedNode);
  if (resolvedText === '') {
    return false;
  }
  let cursor = 0;
  let found = false;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.kind === 'text') {
      if (!part.value) {
        continue;
      }
      if (!resolvedText.startsWith(part.value, cursor)) {
        return found;
      }
      cursor += part.value.length;
      continue;
    }
    const nextText = parts.slice(i + 1).find(
        (p): p is {kind: 'text'; value: string} =>
          p.kind === 'text' && Boolean(p.value),
    );
    const restAfterNext = nextText ?
      parts.slice(parts.indexOf(nextText) + 1) :
      [];
    const nextIsTrailingLiteral = Boolean(nextText) &&
        restAfterNext.every((p) => p.kind === 'text');
    let end = resolvedText.length;
    if (nextText) {
      let nextIdx = -1;
      if (nextIsTrailingLiteral &&
          resolvedText.endsWith(nextText.value) &&
          resolvedText.length - nextText.value.length >= cursor) {
        // Pin trailing literals from the end so a suffix like `asas` is not
        // found inside `…Amsterdamasas` at an earlier overlapping offset.
        nextIdx = resolvedText.length - nextText.value.length;
      } else {
        nextIdx = resolvedText.indexOf(nextText.value, cursor);
      }
      if (nextIdx < 0) {
        return found;
      }
      end = nextIdx;
    }
    const piece = resolvedText.slice(cursor, end);
    if (piece.length > 0) {
      out.push({
        plain: part.plain,
        piece,
        key,
        fieldResolved: resolvedText,
        pieceOffset: cursor,
      });
      found = true;
    }
    cursor = end;
  }
  return found;
}

export function collectTokenResolvedLeaves(
    tokenSource: unknown,
    resolvedBody: unknown,
    ): TokenResolvedLeaf[] {
  if (tokenSource === undefined || resolvedBody === undefined) {
    return [];
  }
  const out: TokenResolvedLeaf[] = [];
  walkTokenResolvedLeaves(tokenSource, resolvedBody, out);
  return out;
}

export function walkTokenResolvedLeaves(
    tokenNode: unknown,
    resolvedNode: unknown,
    out: TokenResolvedLeaf[],
    key?: string|number,
    ): void {
  if (typeof tokenNode === 'string') {
    if (isLiteralTokenValue(tokenNode)) {
      return;
    }
    const plain = plainTokenFromLeaf(tokenNode) ||
        displayTokenToPlain(tokenNode.trim()) ||
        angleToPlain(tokenNode.trim());
    if (plain) {
      const prefix = plain.charAt(0).toLowerCase();
      if (prefix !== 'i' && prefix !== 'e' && prefix !== 'r' && prefix !== 'c') {
        return;
      }
      const piece = ieResolvedToDisplayText(resolvedNode);
      if (!piece) {
        return;
      }
      out.push({plain, piece, key});
      return;
    }
    // Mixed literals + <<…>> / {{…}} (e.g. asda<<c:day>>asas).
    collectEmbeddedResolvedLeaves(tokenNode, resolvedNode, out, key);
    return;
  }
  if (Array.isArray(tokenNode)) {
    const resolvedArr = Array.isArray(resolvedNode) ? resolvedNode : [];
    for (let i = 0; i < tokenNode.length; i++) {
      walkTokenResolvedLeaves(tokenNode[i], resolvedArr[i], out, i);
    }
    return;
  }
  if (tokenNode && typeof tokenNode === 'object') {
    const tokenObj = tokenNode as Record<string, unknown>;
    const resolvedObj =
        resolvedNode && typeof resolvedNode === 'object' &&
                !Array.isArray(resolvedNode) ?
        resolvedNode as Record<string, unknown> :
        {};
    for (const objKey of Object.keys(tokenObj)) {
      walkTokenResolvedLeaves(tokenObj[objKey], resolvedObj[objKey], out, objKey);
    }
  }
}

/**
 * YAML → tester peer display for a single string field.
 * `r:uuid` / `<<i:x>>` → `{{r:uuid}}` / `{{i:x}}`.
 */
export function peerStringToDisplay(yaml: unknown): string {
  if (yaml == null) {
    return '';
  }
  if (typeof yaml === 'string') {
    return sourceToDisplayTokenTemplate(yaml);
  }
  return sourceToDisplayTokenTemplate(String(yaml));
}
