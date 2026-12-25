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


/** Loose `(...)` so display/parse accept any args on r:/c: keyword shapes. */
export const RUNTIME_TOKEN_ARGS_LOOSE_RE = '(?:\\([^)]*\\))?';
export const RUNTIME_TOKEN_SPEC_LOOSE_RE =
    `${TOKEN_NAME_RE}${RUNTIME_TOKEN_ARGS_LOOSE_RE}`;

export const WHOLE_PLAIN_RUNTIME_RE = new RegExp(
    `^(r|c):(${RUNTIME_TOKEN_SPEC_LOOSE_RE})${ACCESSOR_PATH_RE}$`,
);
/** Legacy editor/YAML angle form still accepted on parse. */
export const WHOLE_ANGLE_RUNTIME_RE = new RegExp(
    `^<<\\s*((?:r|c):(?:${RUNTIME_TOKEN_SPEC_LOOSE_RE})${ACCESSOR_PATH_RE})\\s*>>$`,
);
export const ANGLE_RUNTIME_GLOBAL_RE = new RegExp(
    `<<\\s*((?:r|c):(?:${RUNTIME_TOKEN_SPEC_LOOSE_RE})${ACCESSOR_PATH_RE})\\s*>>`,
    'g',
);

/**
 * Tester UI display form (integrity): `{{r:uuid}}` / `{{c:date(+1d)}}` /
 * `{{i:user}}` / `{{e:token}}`. Same prefix:name shape as YAML tokens.
 */
export const DISPLAY_PREFIXED_GLOBAL_RE =
    /\{\{\s*([ierceo]):((?:[^{}]|\([^)]*\))+?)\s*\}\}/gi;
export const WHOLE_DISPLAY_PREFIXED_RE =
    /^\{\{\s*([ierceo]):((?:[^{}]|\([^)]*\))+?)\s*\}\}$/i;
/** Match a display token at the start of a string (for JSON unquoted scan). */
export const DISPLAY_PREFIXED_AT_RE =
    /^\{\{\s*([ierceo]):((?:[^{}]|\([^)]*\))+?)\s*\}\}/i;

/**
 * Legacy long-form still accepted on parse only:
 * `{{random uuid}}` / `{{current date(+1d)}}`.
 */
export const LEGACY_DISPLAY_RUNTIME_GLOBAL_RE =
    /\{\{\s*(random|current)\s+((?:[^{}]|\([^)]*\))+?)\s*\}\}/gi;
export const WHOLE_LEGACY_DISPLAY_RUNTIME_RE =
    /^\{\{\s*(random|current)\s+((?:[^{}]|\([^)]*\))+?)\s*\}\}$/i;
export const LEGACY_DISPLAY_RUNTIME_AT_RE =
    /^\{\{\s*(random|current)\s+((?:[^{}]|\([^)]*\))+?)\s*\}\}/i;

/** Input/env angle forms in free text. */
export const ANGLE_IE_GLOBAL_RE = new RegExp(
    `<<\\s*((?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE})\\s*>>`,
    'g',
);
export const WHOLE_ANGLE_IE_RE = new RegExp(
    `^<<\\s*((?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE})\\s*>>$`,
);
/**
 * Unquoted YAML/plain-storage angle tokens in JSON text
 * (`<<i:yy>>`, `<<r:uuid>>`, …) — same scan as `{{…}}`.
 */
export const ANGLE_PREFIXED_AT_RE = new RegExp(
    `^<<\\s*((?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE}|` +
        `(?:r|c):(?:${RUNTIME_TOKEN_SPEC_LOOSE_RE})${ACCESSOR_PATH_RE})\\s*>>`,
    'i',
);
export const PLAIN_IE_GLOBAL_RE = new RegExp(
    `(?<![A-Za-z0-9_])((?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE})(?![A-Za-z0-9_])`,
    'g',
);

export const PLACEHOLDER_PREFIX = '__MMT_RT_';
export const PLACEHOLDER_RE = new RegExp(`^${PLACEHOLDER_PREFIX}(\\d+)__$`);

export function indexToPosition(text: string, index: number): {line: number, column: number} {
  let line = 1;
  let column = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return {line, column};
}

export function tokenKeyword(plainSpec: string): {prefix: string, name: string}|null {
  const m = /^(r|c):([A-Za-z_][A-Za-z0-9_-]*)/.exec(plainSpec.trim());
  if (!m) {
    return null;
  }
  return {prefix: m[1], name: m[2]};
}

/**
 * Optional maps used to decide JSON quoting for `{{i:…}}` / `{{e:…}}`.
 * Number/boolean resolved values → unquoted; everything else → quoted string.
 */
export type RuntimeTokenValueContext = {
  inputs?: Record<string, unknown>|null;
  env?: Record<string, unknown>|null;
};

export function lookupIeResolvedValue(
    plainSpec: string,
    ctx?: RuntimeTokenValueContext,
): unknown {
  if (!ctx) {
    return undefined;
  }
  const m = new RegExp(
      `^(i|e):(${TOKEN_NAME_RE})(${ACCESSOR_PATH_RE})$`,
      'i',
  ).exec(String(plainSpec ?? '').trim());
  if (!m) {
    return undefined;
  }
  const prefix = m[1].toLowerCase();
  const name = m[2];
  const accessor = m[3] || '';
  const map = prefix === 'i' ? ctx.inputs : ctx.env;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    return undefined;
  }
  if (!Object.prototype.hasOwnProperty.call(map, name)) {
    return undefined;
  }
  return applyValueAccessor(
      (map as Record<string, unknown>)[name],
      accessor,
  );
}

/**
 * True when this token should appear as a JSON string (quoted) in the body
 * editor. False for number/bool (and null) so the token stays unquoted.
 *
 * - `r:` / `c:` — from generator return-type metadata (`randomTokenValueType` /
 *   `currentTokenValueType`).
 * - `i:` / `e:` — from `typeof` of the active inputs/env value when `ctx` is set;
 *   missing values default to string (quoted).
 */
export function runtimeTokenEmitsJsonString(
    plainSpec: string,
    ctx?: RuntimeTokenValueContext,
): boolean {
  const trimmed = String(plainSpec ?? '').trim();
  if (/^[ie]:/i.test(trimmed)) {
    const val = lookupIeResolvedValue(trimmed, ctx);
    if (val === undefined) {
      return true;
    }
    if (val === null || typeof val === 'number' || typeof val === 'boolean') {
      return false;
    }
    return true;
  }
  const parsed = tokenKeyword(trimmed);
  if (!parsed) {
    return true;
  }
  let name = parsed.name;
  if (parsed.prefix === 'r') {
    const t = randomTokenValueType(name);
    if (!t) {
      return true;
    }
    return t === 'string';
  }
  const alias = CURRENT_FUTURE_PAST_ALIASES[name];
  if (alias) {
    name = alias.base;
  }
  const t = currentTokenValueType(name);
  if (!t &&
      !Object.prototype.hasOwnProperty.call(CURRENT_TOKEN_MAP, name)) {
    return true;
  }
  return (t || 'string') === 'string';
}

/** True when the whole string is a bare resolving r:/c: token. */
export function isWholeBareRuntimeToken(value: string): boolean {
  if (!value || isLiteralTokenValue(value)) {
    return false;
  }
  if (!WHOLE_PLAIN_RUNTIME_RE.test(value)) {
    return false;
  }
  return stringContainsRuntimeToken(value);
}

/** True when the whole string is a YAML-quoted (literal) r:/c: token. */
export function isWholeLiteralRuntimeToken(value: string): boolean {
  if (!isLiteralTokenValue(value)) {
    return false;
  }
  const inner = unwrapLiteralToken(value);
  const fromDisplay = displayTokenToPlain(inner);
  if (fromDisplay) {
    return true;
  }
  if (WHOLE_ANGLE_RUNTIME_RE.test(inner)) {
    const plain = angleToPlain(inner);
    return plain !== null && stringContainsRuntimeToken(plain);
  }
  if (!WHOLE_PLAIN_RUNTIME_RE.test(inner)) {
    return false;
  }
  return stringContainsRuntimeToken(inner);
}

export function angleToPlain(angled: string): string|null {
  const trimmed = angled.trim();
  const runtime = WHOLE_ANGLE_RUNTIME_RE.exec(trimmed);
  if (runtime) {
    return runtime[1];
  }
  const ie = WHOLE_ANGLE_IE_RE.exec(trimmed);
  return ie ? ie[1] : null;
}

/**
 * Display curly → plain token.
 * - `{{r:uuid}}` / `{{c:epoch_ms}}` / `{{i:user}}` / `{{e:token}}`
 * - Legacy: `{{random uuid}}` / `{{current epoch ms}}` → `r:uuid` / `c:epoch_ms`
 */
export function displayTokenToPlain(display: string): string|null {
  const trimmed = String(display ?? '').trim();
  const prefixed = WHOLE_DISPLAY_PREFIXED_RE.exec(trimmed);
  if (prefixed) {
    const prefix = prefixed[1].toLowerCase();
    const rest = prefixed[2].trim();
    if (!rest || !'ierceo'.includes(prefix)) {
      return null;
    }
    const plain = `${prefix}:${rest}`;
    if (prefix === 'r' || prefix === 'c') {
      return stringContainsRuntimeToken(plain) ? plain : null;
    }
    // i: / e: — accept any TOKEN_NAME-shaped rest (including accessors).
    return new RegExp(`^(?:i|e|o):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE}$`)
               .test(plain) ?
        plain :
        null;
  }
  const legacy = WHOLE_LEGACY_DISPLAY_RUNTIME_RE.exec(trimmed);
  if (!legacy) {
    return null;
  }
  const prefix = legacy[1].toLowerCase() === 'random' ? 'r' : 'c';
  const rest = legacy[2].trim();
  const argStart = rest.search(/[(\[]/);
  const rawName = (argStart >= 0 ? rest.slice(0, argStart) : rest).trim();
  const args = argStart >= 0 ? rest.slice(argStart).trim() : '';
  const name = rawName.replace(/\s+/g, '_');
  if (!name) {
    return null;
  }
  const plain = `${prefix}:${name}${args}`;
  return stringContainsRuntimeToken(plain) ? plain : null;
}

/** Plain `r:uuid` / `<<i:user>>` / already-display → `{{r:uuid}}` / `{{i:user}}`. */
export function toDisplayRuntimeToken(value: string): string {
  const text = isLiteralTokenValue(value) ? unwrapLiteralToken(value) : value;
  const trimmed = text.trim();
  const already = displayTokenToPlain(trimmed);
  if (already) {
    return `{{${already}}}`;
  }
  const fromRcAngle = angleToPlain(trimmed);
  if (fromRcAngle && stringContainsRuntimeToken(fromRcAngle)) {
    return `{{${fromRcAngle}}}`;
  }
  if (WHOLE_PLAIN_RUNTIME_RE.test(trimmed) && stringContainsRuntimeToken(trimmed)) {
    return `{{${trimmed}}}`;
  }
  const ieAngle = WHOLE_ANGLE_IE_RE.exec(trimmed);
  if (ieAngle) {
    return `{{${ieAngle[1]}}}`;
  }
  if (new RegExp(`^(?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE}$`).test(trimmed)) {
    return `{{${trimmed}}}`;
  }
  return trimmed;
}

/** @deprecated Use toDisplayRuntimeToken */
export const toAngleRuntimeToken = toDisplayRuntimeToken;

/** Plain `r:uuid` / `c:date` inside free text (not already `{{…}}` / `<<…>>`). */
export const PLAIN_RUNTIME_GLOBAL_RE = new RegExp(
    `(?<![A-Za-z0-9_])((?:r|c):(?:${RUNTIME_TOKEN_SPEC_LOOSE_RE})${ACCESSOR_PATH_RE})(?![A-Za-z0-9_])`,
    'g',
);

/**
 * Rewrite r:/c: tokens in free text to `{{r:…}}` / `{{c:…}}`
 * (plain, `<<…>>`, legacy long-form, or already-display). Does **not** rewrite
 * i:/e: (preview keeps those as resolved values).
 */
export function rewriteRuntimeTokensInText(text: string): string {
  let out = String(text ?? '');
  out = out.replace(LEGACY_DISPLAY_RUNTIME_GLOBAL_RE, (match) => {
    const plain = displayTokenToPlain(match);
    return plain && (plain.startsWith('r:') || plain.startsWith('c:')) ?
        toDisplayRuntimeToken(plain) :
        match;
  });
  out = out.replace(DISPLAY_PREFIXED_GLOBAL_RE, (match) => {
    const plain = displayTokenToPlain(match);
    return plain && (plain.startsWith('r:') || plain.startsWith('c:')) ?
        toDisplayRuntimeToken(plain) :
        match;
  });
  out = out.replace(ANGLE_RUNTIME_GLOBAL_RE, (_match, plain: string) => {
    if (!stringContainsRuntimeToken(plain)) {
      return _match;
    }
    return toDisplayRuntimeToken(plain);
  });
  out = out.replace(PLAIN_RUNTIME_GLOBAL_RE, (match, plain: string, offset: number) => {
    if (!stringContainsRuntimeToken(plain)) {
      return match;
    }
    // Bare r:/c: is a token only when it is the entire value.
    if (out.trim() !== plain) {
      return match;
    }
    // Do not rematch `r:…` / `c:…` already inside `{{r:…}}` / `{{c:…}}`.
    if (offset >= 2 && out.slice(offset - 2, offset) === '{{') {
      return match;
    }
    return toDisplayRuntimeToken(plain);
  });
  return out;
}

/**
 * Rewrite i:/e:/r:/c: tokens to uniform `{{prefix:…}}` for the edit buffer.
 */
export function rewriteAllTokensToDisplayText(text: string): string {
  let out = rewriteRuntimeTokensInText(text);
  out = out.replace(DISPLAY_PREFIXED_GLOBAL_RE, (match) => {
    const plain = displayTokenToPlain(match);
    return plain ? toDisplayRuntimeToken(plain) : match;
  });
  out = out.replace(ANGLE_IE_GLOBAL_RE, (_match, plain: string) => {
    return toDisplayRuntimeToken(plain);
  });
  out = out.replace(PLAIN_IE_GLOBAL_RE, (match, plain: string, offset: number) => {
    // Bare i:/e: is a token only when it is the entire value.
    if (out.trim() !== plain) {
      return match;
    }
    // Do not rematch `i:…` / `e:…` already inside `{{i:…}}` / `{{e:…}}`.
    if (offset >= 2 && out.slice(offset - 2, offset) === '{{') {
      return match;
    }
    return toDisplayRuntimeToken(plain);
  });
  return out;
}

/**
 * Convert body-editor display tokens to resolvable `<<…>>`
 * so Send / runner replaceAllRefs can expand them.
 */
export function displayRuntimeTokensToResolvableText(text: string): string {
  let out = String(text ?? '');
  out = out.replace(LEGACY_DISPLAY_RUNTIME_GLOBAL_RE, (match) => {
    const plain = displayTokenToPlain(match);
    return plain ? `<<${plain}>>` : match;
  });
  out = out.replace(DISPLAY_PREFIXED_GLOBAL_RE, (match) => {
    const plain = displayTokenToPlain(match);
    return plain ? `<<${plain}>>` : match;
  });
  return out;
}

/**
 * Keep r:/c: markers from YAML `source` while taking resolved e:/i:/static
 * leaves from `resolved` (the live preview object).
 */
export function projectBodyKeepingRuntimeTokens(
    source: unknown,
    resolved: unknown,
): unknown {
  if (typeof source === 'string') {
    if (isWholeBareRuntimeToken(source) || isWholeLiteralRuntimeToken(source)) {
      return source;
    }
    if (stringContainsRuntimeToken(source) ||
        (isLiteralTokenValue(source) &&
         stringContainsRuntimeToken(unwrapLiteralToken(source)))) {
      return source;
    }
    if (displayTokenToPlain(source) || angleToPlain(source.trim())) {
      return source;
    }
  }
  if (Array.isArray(source) && Array.isArray(resolved)) {
    const n = Math.min(source.length, resolved.length);
    const out: unknown[] = [];
    for (let i = 0; i < n; i++) {
      out.push(projectBodyKeepingRuntimeTokens(source[i], resolved[i]));
    }
    for (let i = n; i < resolved.length; i++) {
      out.push(resolved[i]);
    }
    return out;
  }
  if (
    source && typeof source === 'object' && !Array.isArray(source) &&
    resolved && typeof resolved === 'object' && !Array.isArray(resolved)
  ) {
    const srcObj = source as Record<string, unknown>;
    const resObj = resolved as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(resObj)) {
      if (Object.prototype.hasOwnProperty.call(srcObj, key)) {
        out[key] = projectBodyKeepingRuntimeTokens(srcObj[key], resObj[key]);
      } else {
        out[key] = resObj[key];
      }
    }
    return out;
  }
  return resolved;
}

/**
 * Rewrite whole-value r:/c: leaves to display text for XML / urlencoded / text
 * (`{{r:uuid}}`). Quotes are a JSON concern only. Does **not** rewrite i:/e:
 * (preview keeps those resolved).
 */
export function rewriteRuntimeLeavesToDisplayText(value: unknown): unknown {
  if (typeof value === 'string') {
    if (isLiteralTokenValue(value)) {
      return unwrapLiteralToken(value);
    }
    if (isWholeBareRuntimeToken(value) ||
        displayTokenToPlain(value) || angleToPlain(value.trim())) {
      return toDisplayRuntimeToken(value);
    }
    if (stringContainsRuntimeToken(value) || DISPLAY_PREFIXED_GLOBAL_RE.test(value) ||
        LEGACY_DISPLAY_RUNTIME_GLOBAL_RE.test(value)) {
      DISPLAY_PREFIXED_GLOBAL_RE.lastIndex = 0;
      LEGACY_DISPLAY_RUNTIME_GLOBAL_RE.lastIndex = 0;
      return rewriteRuntimeTokensInText(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteRuntimeLeavesToDisplayText(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          rewriteRuntimeLeavesToDisplayText(v),
        ]),
    );
  }
  return value;
}

/**
 * Edit-buffer projection: every i:/e:/r:/c: leaf becomes `{{prefix:…}}`.
 */
export function rewriteAllLeavesToDisplayText(value: unknown): unknown {
  if (typeof value === 'string') {
    if (isLiteralTokenValue(value)) {
      return value;
    }
    const trimmed = value.trim();
    const converted = toDisplayRuntimeToken(trimmed);
    if (converted !== trimmed || displayTokenToPlain(trimmed)) {
      return converted;
    }
    return rewriteAllTokensToDisplayText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteAllLeavesToDisplayText(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          rewriteAllLeavesToDisplayText(v),
        ]),
    );
  }
  return value;
}

/** @deprecated Use rewriteRuntimeLeavesToDisplayText */
export const rewriteRuntimeLeavesToAngleText = rewriteRuntimeLeavesToDisplayText;

/**
 * After packing XML/urlencoded/text structures, turn display (or legacy
 * angle) tokens back into bare `r:…` / `c:…` (whole value) or `<<r:…>>`
 * (embedded in larger text) for YAML / resolve.
 */
export function reviveDisplayRuntimeTokensInValue(value: unknown): unknown {
  if (typeof value === 'string') {
    // YAML-quoted token scalars stay literal (do not rewrite {{…}} inside).
    if (isLiteralTokenValue(value)) {
      return value;
    }
    // Editor text `"i:xxx"` / `'r:uuid'` is quoted text, same as YAML quotes.
    const quotedToken = unwrapQuotedTokenText(value);
    if (quotedToken) {
      return wrapLiteralToken(quotedToken);
    }
    const trimmed = value.trim();
    if (WHOLE_DISPLAY_PREFIXED_RE.test(trimmed) ||
        WHOLE_LEGACY_DISPLAY_RUNTIME_RE.test(trimmed) ||
        WHOLE_ANGLE_RUNTIME_RE.test(trimmed) ||
        WHOLE_ANGLE_IE_RE.test(trimmed)) {
      const fromDisplay = displayTokenToPlain(trimmed);
      if (fromDisplay) {
        return fromDisplay;
      }
      const fromAngle = angleToPlain(trimmed);
      if (fromAngle) {
        // Whole-value <<i:>> / <<e:>> / known <<r:>> / <<c:>> → bare YAML token.
        if (/^[ie]:/i.test(fromAngle) || stringContainsRuntimeToken(fromAngle)) {
          return fromAngle;
        }
      }
    }
    return displayRuntimeTokensToResolvableText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => reviveDisplayRuntimeTokensInValue(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          reviveDisplayRuntimeTokensInValue(v),
        ]),
    );
  }
  return value;
}

/** @deprecated Use reviveDisplayRuntimeTokensInValue */
export const reviveAngleRuntimeTokensInValue = reviveDisplayRuntimeTokensInValue;

/**
 * Editor body text → model. A whole leaf `i:xxx` was inside JSON/XML quotes,
 * so it stays quoted text. `{{i:xxx}}` and `<<i:xxx>>` stay live tokens.
 * YAML parse does not use this — a bare YAML token must stay live.
 */
export function reviveEditorBodyValue(value: unknown): unknown {
  if (typeof value === 'string') {
    if (isLiteralTokenValue(value)) {
      return value;
    }
    if (isPlainTokenScalar(value)) {
      return wrapLiteralToken(value);
    }
    return reviveDisplayRuntimeTokensInValue(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => reviveEditorBodyValue(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          reviveEditorBodyValue(v),
        ]),
    );
  }
  return value;
}

/**
 * Parse XML (or XML-like editor text) and revive `{{random …}}` leaves to
 * bare `r:`/`c:` markers. `{{}}` is valid in XML text, so no placeholders.
 */
export function parseXmlTextWithRuntimeTokens(
    text: string,
    parseXml: (xml: string) => unknown,
): unknown {
  const parsed = parseXml(text);
  return reviveEditorBodyValue(parsed);
}

/** No-op for `{{}}` (kept for call-site compatibility). */
export function unescapeAngleRuntimeTokensInXml(xml: string): string {
  return xml;
}

/**
 * URLSearchParams percent-encodes `{{r:uuid}}` (and legacy `{{random uuid}}`).
 * Restore known display tokens so the urlencoded editor keeps readable `{{…}}`.
 */
export function restoreAngleRuntimeTokensInUrlEncoded(text: string): string {
  // URLSearchParams encodes `{{` / `}}` / `:` as %7B%7B / %7D%7D / %3A.
  // A quoted literal keeps its marker, so do not turn that token back into
  // a resolving `{{…}}`.
  const encodedPrefix = encodeURIComponent(LITERAL_TOKEN_PREFIX);
  return String(text ?? '').replace(
      /%7B%7B(?:(?:random|current)(?:[A-Za-z0-9_\-().+\s]|%[0-9A-Fa-f]{2})*|[ierceo](?::|%3A)(?:[A-Za-z0-9_\-().+,]|%[0-9A-Fa-f]{2})*)%7D%7D/gi,
      (match, offset: number, source: string) => {
        if (source.slice(offset - encodedPrefix.length, offset) === encodedPrefix) {
          return match;
        }
        try {
          const decoded = decodeURIComponent(match.replace(/\+/g, '%20'));
          const plain = displayTokenToPlain(decoded);
          return plain ? toDisplayRuntimeToken(plain) : match;
        } catch {
          return match;
        }
      },
  );
}

/** Validate XML; `{{…}}` tokens are normal text. */
export function isXmlWithRuntimeTokensValid(
    text: string,
    parseXml: (xml: string) => unknown,
): boolean {
  if (text.trim() === '') {
    return true;
  }
  try {
    parseXml(text);
    return true;
  } catch {
    return false;
  }
}

