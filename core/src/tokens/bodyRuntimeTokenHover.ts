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
  DISPLAY_PREFIXED_GLOBAL_RE,
  LEGACY_DISPLAY_RUNTIME_GLOBAL_RE,
  RUNTIME_TOKEN_SPEC_LOOSE_RE,
  RuntimeTokenValueContext,
  WHOLE_DISPLAY_PREFIXED_RE,
  angleToPlain,
  displayRuntimeTokensToResolvableText,
  displayTokenToPlain,
  indexToPosition,
  lookupIeResolvedValue,
  reviveDisplayRuntimeTokensInValue,
  rewriteAllTokensToDisplayText,
  toDisplayRuntimeToken,
} from './bodyRuntimeTokenRewrite';
import {
  plainTokenFromLeaf,
} from './bodyRuntimeTokenJson';
import {
  BODY_DOCUMENT_CACHE_KEY,
  BodyTokenHoverRange,
  DisplayTokenMatch,
  TokenFieldSpan,
  TokenPreviewCacheScope,
  displayRuntimeString,
  ieResolvedToDisplayText,
  lookupCachedCurrentForFieldPreview,
  lookupCachedRandomForFieldPreview,
  resolvePreviewCacheKey,
  sourceToDisplayTokenTemplate,
} from './bodyRuntimeTokenPreview';

import {
  TokenResolvedLeaf,
  collectEmbeddedResolvedLeaves,
  collectTokenResolvedLeaves,
  peerStringToDisplay,
  splitEmbeddedTokenParts,
  walkTokenResolvedLeaves,
} from './bodyRuntimeTokenPreview';


/**
 * Every `{{i|e|r|c:…}}` (and legacy) in `text`, left to right.
 * Format-agnostic: JSON, XML, urlencoded, and plain text all go through here.
 */
export function collectDisplayTokenMatches(text: string): DisplayTokenMatch[] {
  if (!text) {
    return [];
  }
  const matches: DisplayTokenMatch[] = [];
  const patterns = [DISPLAY_PREFIXED_GLOBAL_RE, LEGACY_DISPLAY_RUNTIME_GLOBAL_RE];
  for (const base of patterns) {
    const re = new RegExp(base.source, 'gi');
    let match: RegExpExecArray|null;
    while ((match = re.exec(text)) !== null) {
      const plain = displayTokenToPlain(match[0]);
      if (!plain) {
        continue;
      }
      const start = match.index;
      const end = match.index + match[0].length;
      if (matches.some(m => !(end <= m.start || start >= m.end))) {
        continue;
      }
      matches.push({start, end, plain});
    }
  }
  matches.sort((a, b) => a.start - b.start);
  return matches;
}

/**
 * Char-offset ranges for `{{i|e|r|c:…}}` (and legacy) in edit-buffer text.
 * Tooltips for `r:`/`c:` use the field-preview cache, then the body-document
 * list from Send — format does not matter.
 */
export function findDisplayTokenCharRanges(
    text: string,
    ctx?: RuntimeTokenValueContext,
    scope?: TokenPreviewCacheScope,
    ): TokenFieldSpan[] {
  const matches = collectDisplayTokenMatches(text);
  const spans: TokenFieldSpan[] = [];
  const randomOccurrence = new Map<string, number>();
  const currentOccurrence = new Map<string, number>();
  for (const m of matches) {
    const cacheKey = resolvePreviewCacheKey(text, m.start, scope);
    const prefix = m.plain.charAt(0).toLowerCase();
    let resolved: unknown = undefined;
    if (prefix === 'r') {
      const occ = randomOccurrence.get(cacheKey) ?? 0;
      randomOccurrence.set(cacheKey, occ + 1);
      resolved =
          lookupCachedRandomForFieldPreview(cacheKey, m.plain, occ);
    } else if (prefix === 'c') {
      const occ = currentOccurrence.get(cacheKey) ?? 0;
      currentOccurrence.set(cacheKey, occ + 1);
      resolved = lookupCachedCurrentForFieldPreview(cacheKey, m.plain, occ);
    } else {
      resolved = lookupIeResolvedValue(m.plain, ctx);
    }
    const tooltip = resolved === undefined ?
      undefined :
      ieResolvedToDisplayText(resolved);
    spans.push({
      start: m.start,
      end: m.end,
      kind: 'token',
      tooltip: tooltip || undefined,
    });
  }
  return spans;
}

/**
 * Hover/underline spans for body text.
 * - Marks any `{{…}}` still visible (tooltip = resolved value when known).
 * - When `tokenSource` + `resolvedBody` are set, marks substituted i:/e:/r:/c:
 *   leaf values using the real resolved body (stable r:/c: UUIDs).
 * - Else when `tokenTemplate` is set, aligns template → display for i:/e:/r:/c:.
 */
export function findBodyTokenHoverSpans(
    displayText: string,
    options?: {
      tokenTemplate?: string;
      valueContext?: RuntimeTokenValueContext;
      tokenSource?: unknown;
      resolvedBody?: unknown;
    },
    ): TokenFieldSpan[] {
  const ctx = options?.valueContext;
  const fromDisplay = findDisplayTokenCharRanges(
      displayText, ctx, BODY_DOCUMENT_CACHE_KEY);
  const leaves = collectTokenResolvedLeaves(
      options?.tokenSource, options?.resolvedBody);
  const fromLeaves = leaves.length > 0 ?
    locateLeafSpansInDisplay(displayText, leaves) :
    locateTemplateSpansInDisplay(displayText, options?.tokenTemplate);

  const merged = [...fromLeaves];
  for (const span of fromDisplay) {
    const overlaps = merged.some(
        (s) => !(span.end <= s.start || span.start >= s.end));
    if (!overlaps) {
      merged.push(span);
    }
  }
  merged.sort((a, b) => a.start - b.start);
  return merged;
}


export function escapeRegExpLocal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Locate a resolved value under a specific JSON object key so short pieces
 * (e.g. `Ams`) are not painted inside longer siblings (`Amsterdam`).
 * When `fieldResolved` is set (embedded token), match the whole field value
 * and underline `piece` at `pieceOffset` inside it.
 */
export function indexOfKeyedJsonPiece(
    displayText: string,
    key: string,
    piece: string,
    fieldResolved?: string,
    pieceOffset?: number,
    ): {start: number; end: number}|null {
  if (!piece || !key) {
    return null;
  }
  const haystack = fieldResolved && fieldResolved.length > 0 ? fieldResolved : piece;
  const quoted = JSON.stringify(haystack);
  const keyedQuoted = new RegExp(
      `"${escapeRegExpLocal(key)}"\\s*:\\s*(${escapeRegExpLocal(quoted)})`,
  );
  const quotedMatch = keyedQuoted.exec(displayText);
  if (quotedMatch && quotedMatch.index != null) {
    const valueStart =
        quotedMatch.index + quotedMatch[0].length - quotedMatch[1].length;
    // Underline the string contents (not the surrounding JSON quotes).
    if (quoted.startsWith('"') && quoted.endsWith('"') && quoted.length >= 2) {
      const contentStart = valueStart + 1;
      if (fieldResolved && typeof pieceOffset === 'number' && pieceOffset >= 0) {
        return {
          start: contentStart + pieceOffset,
          end: contentStart + pieceOffset + piece.length,
        };
      }
      return {start: contentStart, end: contentStart + piece.length};
    }
    return {start: valueStart, end: valueStart + quotedMatch[1].length};
  }
  if (fieldResolved) {
    return null;
  }
  const keyedBare = new RegExp(
      `"${escapeRegExpLocal(key)}"\\s*:\\s*(${escapeRegExpLocal(piece)})(?=\\s*[,}\\]])`,
  );
  const bareMatch = keyedBare.exec(displayText);
  if (bareMatch && bareMatch.index != null) {
    const valueStart =
        bareMatch.index + bareMatch[0].length - bareMatch[1].length;
    return {start: valueStart, end: valueStart + bareMatch[1].length};
  }
  return null;
}

export function sameTokenPlain(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Tokens-mode body still shows `{{r:uuid}}` / `<<r:uuid>>` — find those
 * forms in the editor buffer (JSON, XML, urlencoded, text) and tip the
 * matching resolved leaf. Order follows unused matches of the same plain.
 */
export function takeDisplayTokenMatch(
    matches: DisplayTokenMatch[],
    used: Set<number>,
    plain: string,
    ): DisplayTokenMatch|null {
  const idx = matches.findIndex(
      (m, i) => !used.has(i) && sameTokenPlain(m.plain, plain));
  if (idx < 0) {
    return null;
  }
  used.add(idx);
  return matches[idx];
}

export function locateLeafSpansInDisplay(
    displayText: string,
    leaves: TokenResolvedLeaf[],
    ): TokenFieldSpan[] {
  const spans: TokenFieldSpan[] = [];
  const used = new Set<string>();
  const tokenMatches = collectDisplayTokenMatches(displayText);
  const usedTokenMatches = new Set<number>();
  let searchFrom = 0;
  for (const leaf of leaves) {
    let located: {start: number; end: number}|null = null;
    let tokensMode = false;
    const tokenHit = takeDisplayTokenMatch(
        tokenMatches, usedTokenMatches, leaf.plain);
    if (tokenHit) {
      located = {start: tokenHit.start, end: tokenHit.end};
      tokensMode = true;
    }
    if (!located && typeof leaf.key === 'string' && leaf.key.length > 0) {
      located = indexOfKeyedJsonPiece(
          displayText,
          leaf.key,
          leaf.piece,
          leaf.fieldResolved,
          leaf.pieceOffset,
      );
    }
    if (!located && leaf.fieldResolved && typeof leaf.pieceOffset === 'number') {
      // Unkeyed / non-JSON: find the full resolved field, then offset into it.
      const fieldIdx = displayText.indexOf(leaf.fieldResolved, searchFrom);
      if (fieldIdx >= 0) {
        located = {
          start: fieldIdx + leaf.pieceOffset,
          end: fieldIdx + leaf.pieceOffset + leaf.piece.length,
        };
      }
    }
    if (!located) {
      located = indexOfResolvedPiece(displayText, leaf.piece, searchFrom);
    }
    if (!located) {
      continue;
    }
    const spanKey = `${located.start}:${located.end}`;
    if (used.has(spanKey)) {
      continue;
    }
    used.add(spanKey);
    spans.push({
      start: located.start,
      end: located.end,
      kind: tokensMode ? 'token' : 'resolved',
      tooltip: tokensMode ?
        leaf.piece :
        toDisplayRuntimeToken(leaf.plain),
    });
    // Only advance the sequential cursor for unkeyed fallbacks so keyed hits
    // do not skip later fields that appear earlier in the document.
    if (typeof leaf.key !== 'string' || leaf.key.length === 0) {
      searchFrom = located.end;
    }
  }
  return spans;
}

export function locateTemplateSpansInDisplay(
    displayText: string,
    tokenTemplate: string|undefined,
    ): TokenFieldSpan[] {
  if (!tokenTemplate) {
    return [];
  }
  const parts: Array<{kind: 'text'|'token'; value: string; plain?: string}> = [];
  const re = new RegExp(DISPLAY_PREFIXED_GLOBAL_RE.source, 'gi');
  let last = 0;
  let match: RegExpExecArray|null;
  while ((match = re.exec(tokenTemplate)) !== null) {
    if (match.index > last) {
      parts.push({kind: 'text', value: tokenTemplate.slice(last, match.index)});
    }
    const plain = displayTokenToPlain(match[0]);
    if (plain) {
      parts.push({kind: 'token', value: match[0], plain});
    } else {
      parts.push({kind: 'text', value: match[0]});
    }
    last = match.index + match[0].length;
  }
  if (last < tokenTemplate.length) {
    parts.push({kind: 'text', value: tokenTemplate.slice(last)});
  }

  const spans: TokenFieldSpan[] = [];
  let searchFrom = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.kind === 'text') {
      if (!part.value) {
        continue;
      }
      const idx = displayText.indexOf(part.value, searchFrom);
      if (idx < 0) {
        return spans;
      }
      searchFrom = idx + part.value.length;
      continue;
    }
    let valueEnd = displayText.length;
    const nextText = parts.slice(i + 1).find((p) => p.kind === 'text' && p.value);
    if (nextText) {
      const nextIdx = displayText.indexOf(nextText.value, searchFrom);
      if (nextIdx < 0) {
        return spans;
      }
      valueEnd = nextIdx;
    }
    if (valueEnd > searchFrom && part.plain) {
      spans.push({
        start: searchFrom,
        end: valueEnd,
        kind: 'resolved',
        tooltip: toDisplayRuntimeToken(part.plain),
      });
    }
    searchFrom = valueEnd;
  }
  return spans;
}

export function indexOfResolvedPiece(
    displayText: string,
    piece: string,
    searchFrom: number,
    ): {start: number; end: number}|null {
  if (!piece) {
    return null;
  }
  // Prefer JSON-quoted form first so a short value like `Ams` is not found as
  // a prefix inside a longer sibling value like `Amsterdam`.
  const quoted = JSON.stringify(piece);
  let idx = displayText.indexOf(quoted, searchFrom);
  if (idx >= 0) {
    return {start: idx + 1, end: idx + 1 + piece.length};
  }
  idx = displayText.indexOf(piece, searchFrom);
  if (idx >= 0) {
    return {start: idx, end: idx + piece.length};
  }
  return null;
}

/** Monaco ranges for body token underlines + hover tooltips. */
export function findBodyTokenHoverRanges(
    displayText: string,
    options?: {
      tokenTemplate?: string;
      valueContext?: RuntimeTokenValueContext;
      tokenSource?: unknown;
      resolvedBody?: unknown;
    },
    ): BodyTokenHoverRange[] {
  return findBodyTokenHoverSpans(displayText, options).map((span) => {
    const start = indexToPosition(displayText, span.start);
    const end = indexToPosition(displayText, span.end);
    return {
      startLineNumber: start.line,
      startColumn: start.column,
      endLineNumber: end.line,
      endColumn: end.column,
      kind: span.kind,
      tooltip: span.tooltip,
    };
  });
}

/**
 * Pack a tester edit-buffer value back to YAML token forms
 * (`{{i:x}}` → `<<i:x>>` / bare, etc.).
 */
export function valueForYamlSave(uiValue: unknown): unknown {
  return reviveDisplayRuntimeTokensInValue(uiValue);
}

/**
 * Project a resolved string map for the tester UI, keeping r:/c: from `source`
 * as `{{…}}` (headers, query, cookies, GraphQL variables, …).
 */
export function displayRuntimeStringRecord(
    resolved?: Record<string, unknown>|null,
    source?: Record<string, unknown>|null,
): Record<string, string> {
  const res = resolved && typeof resolved === 'object' ? resolved : {};
  const src = source && typeof source === 'object' ? source : {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(res)) {
    const srcVal = Object.prototype.hasOwnProperty.call(src, key) ?
      src[key] :
      undefined;
    out[key] = displayRuntimeString(val, srcVal);
  }
  return out;
}

/** Walk a value tree and convert `{{…}}` display tokens to `<<r:/c:…>>`. */
export function displayTokensToResolvableDeep(value: unknown): unknown {
  if (typeof value === 'string') {
    return displayRuntimeTokensToResolvableText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => displayTokensToResolvableDeep(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          displayTokensToResolvableDeep(v),
        ]),
    );
  }
  return value;
}


/**
 * YAML string map → tester peer display map (`{{…}}` tokens).
 */
export function peerRecordToDisplay(
    yaml?: Record<string, unknown>|null,
): Record<string, string> {
  const src = yaml && typeof yaml === 'object' ? yaml : {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(src)) {
    out[key] = peerStringToDisplay(value);
  }
  return out;
}

/**
 * Tester peer string → YAML form.
 * Accepts bare `r:uuid`, `{{r:uuid}}`, or `<<r:uuid>>` → stores `r:uuid`
 * (or `<<…>>` when embedded in larger text).
 *
 * Incomplete / unknown whole `{{r:…}}` values strip to bare `r:…` so YAML does
 * not quote braces mid-keystroke (which would later stick as literal style).
 */
export function peerStringToYaml(ui: string): string {
  const normalized = rewriteAllTokensToDisplayText(String(ui ?? ''));
  const packed = valueForYamlSave(normalized);
  if (typeof packed !== 'string') {
    return String(packed ?? '');
  }
  const trimmed = packed.trim();
  const display = WHOLE_DISPLAY_PREFIXED_RE.exec(trimmed);
  if (display && packed === trimmed) {
    // Known tokens already revived above; this catches incomplete `{{r:u}}`.
    return `${display[1]}:${display[2].trim()}`;
  }
  return packed;
}

/**
 * Tester peer string map → YAML map. Empty maps become `undefined` so the
 * key is omitted from the file.
 */
export function peerRecordToYaml(
    ui?: Record<string, string>|null,
): Record<string, string>|undefined {
  if (!ui || typeof ui !== 'object') {
    return undefined;
  }
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(ui)) {
    if (!key.trim() && !(value ?? '').trim()) {
      continue;
    }
    out[key] = peerStringToYaml(value ?? '');
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
