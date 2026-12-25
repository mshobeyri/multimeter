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
  ANGLE_PREFIXED_AT_RE,
  DISPLAY_PREFIXED_AT_RE,
  DISPLAY_PREFIXED_GLOBAL_RE,
  LEGACY_DISPLAY_RUNTIME_AT_RE,
  LEGACY_DISPLAY_RUNTIME_GLOBAL_RE,
  PLACEHOLDER_PREFIX,
  PLACEHOLDER_RE,
  RuntimeTokenValueContext,
  angleToPlain,
  displayTokenToPlain,
  indexToPosition,
  isWholeBareRuntimeToken,
  isWholeLiteralRuntimeToken,
  lookupIeResolvedValue,
  reviveDisplayRuntimeTokensInValue,
  rewriteRuntimeTokensInText,
  runtimeTokenEmitsJsonString,
  toDisplayRuntimeToken,
} from './bodyRuntimeTokenRewrite';

export function plainTokenFromLeaf(value: string): string|null {
  const trimmed = value.trim();
  const fromDisplay = displayTokenToPlain(trimmed);
  if (fromDisplay) {
    return fromDisplay;
  }
  const fromRcAngle = angleToPlain(trimmed);
  if (fromRcAngle) {
    return fromRcAngle;
  }
  if (isWholeBareRuntimeToken(trimmed)) {
    return trimmed;
  }
  const ie = new RegExp(
      `^(?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE}$`,
      'i',
  ).exec(trimmed);
  if (ie) {
    return trimmed;
  }
  const ieAngle = new RegExp(
      `^<<\\s*((?:i|e):(?:${TOKEN_NAME_RE})${ACCESSOR_PATH_RE})\\s*>>$`,
      'i',
  ).exec(trimmed);
  return ieAngle ? ieAngle[1] : null;
}

/** True when the leaf is still the token text, not a substituted value. */
export function isUnresolvedTokenLeaf(plain: string, resolvedLeaf: unknown): boolean {
  if (typeof resolvedLeaf !== 'string') {
    return false;
  }
  const leaf = resolvedLeaf.trim();
  return leaf === plain ||
      leaf === `{{${plain}}}` ||
      leaf === `<<${plain}>>`;
}

export function jsonLeafIsString(val: unknown): boolean {
  if (val === null || typeof val === 'number' || typeof val === 'boolean') {
    return false;
  }
  return true;
}

/**
 * Quote i:/e: from the live inputs/env type when that value is known.
 * A leaf that is still the token text (`e:name`) is not a string value.
 * Otherwise use the resolved leaf, then default to a string.
 */
export function tokenEmitsJsonStringForLeaf(
    plain: string,
    resolvedLeaf: unknown,
    ctx?: RuntimeTokenValueContext,
    forceBarePlains?: ReadonlySet<string>,
): boolean {
  if (/^[ie]:/i.test(plain)) {
    const fromCtx = lookupIeResolvedValue(plain, ctx);
    if (fromCtx !== undefined) {
      return jsonLeafIsString(fromCtx);
    }
    if (resolvedLeaf !== undefined && !isUnresolvedTokenLeaf(plain, resolvedLeaf)) {
      return jsonLeafIsString(resolvedLeaf);
    }
  }
  // Beautify round-trip without ctx: keep i:/e: unquoted when source was bare.
  if (forceBarePlains && forceBarePlains.has(plain) && /^[ie]:/i.test(plain)) {
    return false;
  }
  return runtimeTokenEmitsJsonString(plain, ctx);
}

export function jsonFormForRuntimePlain(
    plain: string,
    ctx?: RuntimeTokenValueContext,
    resolvedLeaf?: unknown,
    forceBarePlains?: ReadonlySet<string>,
): string {
  const display = toDisplayRuntimeToken(plain);
  if (tokenEmitsJsonStringForLeaf(plain, resolvedLeaf, ctx, forceBarePlains)) {
    return JSON.stringify(display);
  }
  return display;
}

export function isIdentChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9_]/.test(ch);
}

/** Unquoted JSON `omit` is the keyword, same as YAML. Quoted `"omit"` stays text. */
export function mapUnquotedOmitKeywords(
    text: string,
    onOmit: () => string,
): string {
  let out = '';
  let i = 0;
  let inString = false;
  let escape = false;
  while (i < text.length) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (text.startsWith('omit', i) &&
        !isIdentChar(i > 0 ? text[i - 1] : undefined) &&
        !isIdentChar(text[i + 4])) {
      out += onOmit();
      i += 4;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function writeJsonWithRuntimeTokens(
    value: unknown,
    space: number,
    level: number,
    ctx?: RuntimeTokenValueContext,
    resolvedHint?: unknown,
    forceBarePlains?: ReadonlySet<string>,
    keepLiteralMarkers = false,
): string {
  if (isOmitSentinel(value)) {
    return 'omit';
  }
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'null';
  }
  if (typeof value === 'string') {
    if (isLiteralTokenValue(value)) {
      return JSON.stringify(
          keepLiteralMarkers ? value : unwrapLiteralToken(value));
    }
    const plain = plainTokenFromLeaf(value);
    if (plain && (stringContainsRuntimeToken(plain) || /^[ie]:/i.test(plain))) {
      return jsonFormForRuntimePlain(plain, ctx, resolvedHint, forceBarePlains);
    }
    if (isWholeLiteralRuntimeToken(value)) {
      return JSON.stringify(toDisplayRuntimeToken(value));
    }
    return JSON.stringify(rewriteRuntimeTokensInText(value));
  }
  if (Array.isArray(value)) {
    const hintArr = Array.isArray(resolvedHint) ? resolvedHint : undefined;
    if (value.length === 0) {
      return '[]';
    }
    if (space <= 0) {
      return `[${
        value
            .map((item, i) => writeJsonWithRuntimeTokens(
                item, 0, 0, ctx, hintArr ? hintArr[i] : undefined,
                forceBarePlains, keepLiteralMarkers))
            .join(',')
      }]`;
    }
    const innerIndent = ' '.repeat(space * (level + 1));
    const outerIndent = ' '.repeat(space * level);
    const parts = value.map(
        (item, i) => `${innerIndent}${
          writeJsonWithRuntimeTokens(
              item, space, level + 1, ctx, hintArr ? hintArr[i] : undefined,
              forceBarePlains, keepLiteralMarkers)}`,
    );
    return `[\n${parts.join(',\n')}\n${outerIndent}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const hintObj =
        resolvedHint && typeof resolvedHint === 'object' &&
            !Array.isArray(resolvedHint) ?
          resolvedHint as Record<string, unknown> :
          undefined;
    if (entries.length === 0) {
      return '{}';
    }
    if (space <= 0) {
      return `{${
        entries
            .map(([k, v]) =>
              `${JSON.stringify(k)}:${
                writeJsonWithRuntimeTokens(
                    v, 0, 0, ctx, hintObj ? hintObj[k] : undefined,
                    forceBarePlains, keepLiteralMarkers)}`)
            .join(',')
      }}`;
    }
    const innerIndent = ' '.repeat(space * (level + 1));
    const outerIndent = ' '.repeat(space * level);
    const parts = entries.map(
        ([k, v]) =>
          `${innerIndent}${JSON.stringify(k)}: ${
            writeJsonWithRuntimeTokens(
                v, space, level + 1, ctx, hintObj ? hintObj[k] : undefined,
                forceBarePlains, keepLiteralMarkers)}`,
    );
    return `{\n${parts.join(',\n')}\n${outerIndent}}`;
  }
  return 'null';
}

/**
 * Pretty/compact JSON: string tokens as `"{{r:uuid}}"`, number/bool as
 * bare `{{r:int}}` / `{{i:yy}}` (from resolved leaf type and/or value context).
 * `forceBarePlains` keeps listed i:/e: tokens unquoted (beautify round-trip).
 */
export function stringifyJsonWithRuntimeTokens(
    value: unknown,
    pretty: boolean = true,
    ctx?: RuntimeTokenValueContext,
    resolvedHint?: unknown,
    forceBarePlains?: ReadonlySet<string>,
    keepLiteralMarkers = false,
): string {
  return writeJsonWithRuntimeTokens(
      value, pretty ? 2 : 0, 0, ctx, resolvedHint, forceBarePlains,
      keepLiteralMarkers);
}

/**
 * Replace unquoted `{{…}}` / `<<…>>` runtime tokens outside JSON strings.
 * `onToken` receives the plain `i:` / `e:` / `r:` / `c:` spec.
 */
export function mapUnquotedDisplayRuntimeTokens(
    text: string,
    onToken: (plainSpec: string) => string,
): string {
  let out = '';
  let i = 0;
  let inString = false;
  let escape = false;
  while (i < text.length) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '{' && text.startsWith('{{', i)) {
      const slice = text.slice(i);
      const m = DISPLAY_PREFIXED_AT_RE.exec(slice) ||
          LEGACY_DISPLAY_RUNTIME_AT_RE.exec(slice);
      if (m) {
        const plain = displayTokenToPlain(m[0]);
        if (plain) {
          out += onToken(plain);
          i += m[0].length;
          continue;
        }
      }
    }
    // Plain-storage YAML bodies keep unquoted <<i:yy>> / <<r:int>> in JSON.
    if (ch === '<' && text.startsWith('<<', i)) {
      const m = ANGLE_PREFIXED_AT_RE.exec(text.slice(i));
      if (m && m[1]) {
        out += onToken(m[1]);
        i += m[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** @deprecated Use mapUnquotedDisplayRuntimeTokens */
export const mapUnquotedAngleRuntimeTokens = mapUnquotedDisplayRuntimeTokens;

export function reviveRuntimeTokenPlaceholders(
    value: unknown,
    map: string[],
): unknown {
  if (typeof value === 'string') {
    const placeholder = PLACEHOLDER_RE.exec(value);
    if (placeholder) {
      return map[Number(placeholder[1])] ?? value;
    }
    // A JSON string whose whole value is i:xxx was written as "i:xxx".
    // That is quoted text. {{i:xxx}} still revives to a live token below.
    if (isPlainTokenScalar(value)) {
      return wrapLiteralToken(value);
    }
    return reviveDisplayRuntimeTokensInValue(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => reviveRuntimeTokenPlaceholders(item, map));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          reviveRuntimeTokenPlaceholders(v, map),
        ]),
    );
  }
  return value;
}

/**
 * Parse JSON that may contain unquoted `{{random …}}` / `{{current …}}`.
 * Quoted or bare whole-value display tokens revive to plain `r:…` / `c:…`.
 */
export function parseJsonWithRuntimeTokens(text: string): unknown {
  const map: string[] = [];
  const withOmit = mapUnquotedOmitKeywords(text, () => {
    const id = map.length;
    map.push(OMIT_SENTINEL);
    return `"${PLACEHOLDER_PREFIX}${id}__"`;
  });
  const replaced = mapUnquotedDisplayRuntimeTokens(withOmit, (plain) => {
    const id = map.length;
    map.push(plain);
    return `"${PLACEHOLDER_PREFIX}${id}__"`;
  });
  const parsed = JSON.parse(replaced);
  return reviveRuntimeTokenPlaceholders(parsed, map);
}

/** Validate JSON allowing unquoted display runtime tokens. */
export function isJsonWithRuntimeTokensValid(text: string): boolean {
  if (text.trim() === '') {
    return true;
  }
  try {
    const replaced = mapUnquotedDisplayRuntimeTokens(text, () => 'null');
    JSON.parse(replaced);
    return true;
  } catch {
    return false;
  }
}

/**
 * Find highlight ranges for `{{r:…}}` / `{{c:…}}` / `{{i:…}}` / `{{e:…}}`
 * (and legacy `{{random …}}` / `{{current …}}`) in body text.
 */
export function findDisplayRuntimeTokenRanges(text: string): TextPositionRange[] {
  if (!text) {
    return [];
  }
  const ranges: TextPositionRange[] = [];
  const patterns = [DISPLAY_PREFIXED_GLOBAL_RE, LEGACY_DISPLAY_RUNTIME_GLOBAL_RE];
  for (const base of patterns) {
    const re = new RegExp(base.source, 'gi');
    let match: RegExpExecArray|null;
    while ((match = re.exec(text)) !== null) {
      if (!displayTokenToPlain(match[0])) {
        continue;
      }
      const start = indexToPosition(text, match.index);
      const end = indexToPosition(text, match.index + match[0].length);
      ranges.push({
        startLineNumber: start.line,
        startColumn: start.column,
        endLineNumber: end.line,
        endColumn: end.column,
      });
    }
  }
  return ranges;
}

/** @deprecated Use findDisplayRuntimeTokenRanges */
export const findAngleRuntimeTokenRanges = findDisplayRuntimeTokenRanges;
