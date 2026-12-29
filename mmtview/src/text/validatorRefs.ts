import {isKnownRuntimeTokenName} from 'mmt-core/tokens/runtimeTokenUi';
import {isInsideYamlBlockScalar} from './tokenHighlightPatterns';
import {extractApiLevelKeys} from './validatorExamples';
import {offsetToLineNumber} from './validatorShared';
import type {
  EnvRefSiteInfo,
  InputRefSiteInfo,
  ProblemEntry,
  RuntimeRefSiteInfo,
} from './validatorTypes';

// Keep these viewer-side patterns in sync with `core/src/tokens/variableReplacer.ts`.
const TOKEN_NAME_RE = '[A-Za-z_][A-Za-z0-9_\\-]*';
const ACCESSOR_SEGMENT_RE =
  '(?:\\.[A-Za-z_][A-Za-z0-9_]*|\\[(?:-?\\d+(?::-?\\d*)?|[A-Za-z_][A-Za-z0-9_]*)\\])';
const ACCESSOR_PATH_RE = `${ACCESSOR_SEGMENT_RE}*`;

const INPUT_REF_BRACE_RE = new RegExp(`<<\\s*i:(${TOKEN_NAME_RE})(${ACCESSOR_PATH_RE})\\s*>>`, 'g');
const INPUT_REF_PLAIN_RE = new RegExp(`(?<![A-Za-z0-9])i:(${TOKEN_NAME_RE})(${ACCESSOR_PATH_RE})(?![A-Za-z0-9_])`, 'g');
const ENV_REF_BRACE_RE = new RegExp(`<<\\s*e:(${TOKEN_NAME_RE})(${ACCESSOR_PATH_RE})\\s*>>`, 'g');
const ENV_REF_PLAIN_RE = new RegExp(`(?<![A-Za-z0-9])e:(${TOKEN_NAME_RE})(${ACCESSOR_PATH_RE})(?![A-Za-z0-9_])`, 'g');

/**
 * True when `offset` sits inside a single- or double-quoted span on its line.
 * Used so quoted `"i:name"` literals are not treated as input refs (same idea
 * as quoted token scalars staying literal text). `<<i:name>>` is checked
 * separately and always counts.
 */
function isOffsetInsideQuotedYamlScalar(content: string, offset: number): boolean {
  if (offset < 0 || offset >= content.length) {
    return false;
  }
  const lineStart = content.lastIndexOf('\n', offset - 1) + 1;
  let lineEnd = content.indexOf('\n', offset);
  if (lineEnd < 0) {
    lineEnd = content.length;
  }
  const line = content.slice(lineStart, lineEnd);
  const local = offset - lineStart;

  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < local; i++) {
    const ch = line[i];
    if (inDouble) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      // YAML single-quoted escape is doubled ''
      if (ch === "'" && line[i + 1] === "'") {
        i += 1;
        continue;
      }
      if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    }
  }
  return inDouble || inSingle;
}

/**
 * Bare `i:` / `e:` count only when they are the entire YAML value
 * (`key: i:name` or `- e:HOST`). Mixed text and block-scalar lines do not.
 */
function isBareTokenWholeYamlValue(content: string, offset: number, length: number): boolean {
  if (offset < 0 || isInsideYamlBlockScalar(content, offset)) {
    return false;
  }
  const lineStart = content.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
  let lineEnd = content.indexOf('\n', offset);
  if (lineEnd < 0) {
    lineEnd = content.length;
  }
  const before = content.slice(lineStart, offset);
  const after = content.slice(offset + length, lineEnd);
  if (!/^[ \t]*(?:-[ \t]+|[A-Za-z_][\w.-]*[ \t]*:[ \t]+)$/.test(before)) {
    return false;
  }
  return /^[ \t]*(?:#.*)?$/.test(after);
}

/**
 * Scan the raw YAML content for `i:xxx` and `<<i:xxx>>` references and
 * return their positions. Accessor forms like `<<i:name[0]>>` and
 * `i:user.name` are also recognised.
 *
 * Comment lines (starting with `#`) are skipped.
 * Plain `i:xxx` inside YAML quotes (`"i:xxx"`) is skipped — those are
 * literal text. Angle-wrapped `<<i:xxx>>` is always included.
 */
export function extractInputRefSites(content: string): InputRefSiteInfo[] {
  const results: InputRefSiteInfo[] = [];

  let m: RegExpExecArray | null;
  while ((m = INPUT_REF_BRACE_RE.exec(content)) !== null) {
    const name = m[1];
    const accessor = m[2] || '';
    const fullMatchOffset = m.index;
    const line = offsetToLineNumber(content, fullMatchOffset);
    const lineStart = content.lastIndexOf('\n', fullMatchOffset) + 1;
    const linePrefix = content.slice(lineStart, fullMatchOffset).trimStart();
    if (linePrefix.startsWith('#')) {
      continue;
    }
    const tokenText = 'i:' + name + accessor;
    const innerOffset = content.indexOf(tokenText, fullMatchOffset);
    const underlineOffset = innerOffset >= 0 ? innerOffset : fullMatchOffset;
    const underlineLength = innerOffset >= 0 ? tokenText.length : m[0].length;
    results.push({ name, offset: underlineOffset, length: underlineLength, line });
  }

  while ((m = INPUT_REF_PLAIN_RE.exec(content)) !== null) {
    const name = m[1];
    const fullMatchOffset = m.index;
    const before = content.slice(Math.max(0, fullMatchOffset - 10), fullMatchOffset);
    if (/<<\s*$/.test(before)) {
      continue;
    }
    if (isOffsetInsideQuotedYamlScalar(content, fullMatchOffset)) {
      continue;
    }
    if (!isBareTokenWholeYamlValue(content, fullMatchOffset, m[0].length)) {
      continue;
    }
    const line = offsetToLineNumber(content, fullMatchOffset);
    const lineStart = content.lastIndexOf('\n', fullMatchOffset) + 1;
    const linePrefix = content.slice(lineStart, fullMatchOffset).trimStart();
    if (linePrefix.startsWith('#')) {
      continue;
    }
    results.push({ name, offset: fullMatchOffset, length: m[0].length, line });
  }

  return results;
}

/**
 * Produce Monaco inline decorations (yellow wavy underline) for `i:xxx`
 * and `<<i:xxx>>` references whose name is not declared in the file-level
 * `inputs` (works for both API and test files).
 */
export function getUndefinedInputRefDecorations(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  inlineClassName: string
): any[] {
  if (!model || !yamlDoc || (docType !== "api" && docType !== "test")) {
    return [];
  }

  const declaredInputs = extractApiLevelKeys(yamlDoc, "inputs");
  if (declaredInputs.size === 0) {
    return [];
  }

  const sites = extractInputRefSites(content);
  const decorations: any[] = [];

  for (const site of sites) {
    if (declaredInputs.has(site.name)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }

    const label = docType === "test" ? "test" : "API";
    const hoverMessage = { value: `Input "${site.name}" is not defined in ${label} inputs` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.length);
    decorations.push({
      range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
      options: {
        inlineClassName,
        hoverMessage,
      },
    });
  }

  return decorations;
}

/**
 * Produce ProblemEntry items for `i:xxx` / `<<i:xxx>>` references that don't
 * match any declared file-level input (works for both API and test files).
 */
export function findInputRefProblems(
  content: string,
  yamlDoc: any,
  docType: string | null
): ProblemEntry[] {
  if ((docType !== "api" && docType !== "test") || !yamlDoc) {
    return [];
  }

  const declaredInputs = extractApiLevelKeys(yamlDoc, "inputs");
  if (declaredInputs.size === 0) {
    return [];
  }

  const label = docType === "test" ? "test" : "API";
  const sites = extractInputRefSites(content);
  return sites
    .filter((site) => !declaredInputs.has(site.name))
    .map((site) => ({
      message: `Input "${site.name}" is not defined in ${label} inputs`,
      severity: "warning" as const,
      line: site.line,
      column: 1,
    }));
}


/**
 * Scan the raw YAML content for `e:xxx` and `<<e:xxx>>` references and
 * return their positions. Accessor forms like `[0]`, `[0:3]`, and `.field`
 * are also recognised.
 * Comment lines (starting with `#`) are skipped.
 * Plain `e:xxx` inside YAML quotes (`"e:xxx"`) is skipped — those are
 * literal text (same as plain `i:`). `<<e:…>>` is always included.
 * `<e:name>` and `e:{name}` are ordinary text.
 */
export function extractEnvRefSites(content: string): EnvRefSiteInfo[] {
  const results: EnvRefSiteInfo[] = [];
  const seen = new Set<number>();

  function isCommentLine(offset: number): boolean {
    const lineStart = content.lastIndexOf('\n', offset) + 1;
    return content.slice(lineStart, offset).trimStart().startsWith('#');
  }

  let m: RegExpExecArray | null;
  while ((m = ENV_REF_BRACE_RE.exec(content)) !== null) {
    if (isCommentLine(m.index)) {
      continue;
    }
    const name = m[1];
    const accessor = m[2] || '';
    const tokenText = 'e:' + name + accessor;
    const innerOffset = content.indexOf(tokenText, m.index);
    const underlineOffset = innerOffset >= 0 ? innerOffset : m.index;
    const underlineLength = innerOffset >= 0 ? tokenText.length : m[0].length;
    seen.add(underlineOffset);
    results.push({ name, offset: underlineOffset, length: underlineLength, line: offsetToLineNumber(content, m.index) });
  }

  while ((m = ENV_REF_PLAIN_RE.exec(content)) !== null) {
    if (isCommentLine(m.index) || seen.has(m.index)) {
      continue;
    }
    const before = content.slice(Math.max(0, m.index - 10), m.index);
    if (/<<\s*$/.test(before) || /<\s*$/.test(before)) {
      continue;
    }
    if (isOffsetInsideQuotedYamlScalar(content, m.index)) {
      continue;
    }
    if (!isBareTokenWholeYamlValue(content, m.index, m[0].length)) {
      continue;
    }
    seen.add(m.index);
    results.push({ name: m[1], offset: m.index, length: m[0].length, line: offsetToLineNumber(content, m.index) });
  }

  return results;
}

/**
 * Produce Monaco inline decorations (yellow wavy underline) for `e:xxx`
 * references whose name is not in the known environment variable set.
 */
export function getUndefinedEnvRefDecorations(
  monaco: any,
  model: any,
  content: string,
  knownEnvNames: Set<string>,
  inlineClassName: string
): any[] {
  if (!model || knownEnvNames.size === 0) {
    return [];
  }

  const sites = extractEnvRefSites(content);
  const decorations: any[] = [];

  for (const site of sites) {
    if (knownEnvNames.has(site.name)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }

    const hoverMessage = { value: `Environment variable "${site.name}" is not defined` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.length);
    decorations.push({
      range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
      options: {
        inlineClassName,
        hoverMessage,
      },
    });
  }

  return decorations;
}

/**
 * Produce ProblemEntry items for `e:xxx` references that don't match any
 * known environment variable.
 */
export function findEnvRefProblems(
  content: string,
  knownEnvNames: Set<string>
): ProblemEntry[] {
  if (knownEnvNames.size === 0) {
    return [];
  }

  const sites = extractEnvRefSites(content);
  return sites
    .filter((site) => !knownEnvNames.has(site.name))
    .map((site) => ({
      message: `Environment variable "${site.name}" is not defined`,
      severity: "warning" as const,
      line: site.line,
      column: 1,
    }));
}


const RUNTIME_REF_BRACE_RE = new RegExp(
  `<<\\s*(r|c):(${TOKEN_NAME_RE})(?:\\([^)]*\\))?(${ACCESSOR_PATH_RE})\\s*>>`,
  'g',
);
const RUNTIME_REF_PLAIN_RE = new RegExp(
  `(?<![A-Za-z0-9_])(r|c):(${TOKEN_NAME_RE})(?:\\([^)]*\\))?(${ACCESSOR_PATH_RE})(?![A-Za-z0-9_])`,
  'g',
);

function unknownRuntimeTokenMessage(prefix: 'r' | 'c', name: string): string {
  if (prefix === 'r') {
    return `Unknown random token "${name}"`;
  }
  return `Unknown current token "${name}"`;
}

/**
 * Scan YAML for `r:xxx` / `c:xxx` and `<<r:/c:…>>` sites (same bare/angle
 * rules as i:/e:). Used to warn on names that are not built-in generators.
 */
export function extractRuntimeRefSites(content: string): RuntimeRefSiteInfo[] {
  const results: RuntimeRefSiteInfo[] = [];
  const seen = new Set<number>();

  function isCommentLine(offset: number): boolean {
    const lineStart = content.lastIndexOf('\n', offset) + 1;
    return content.slice(lineStart, offset).trimStart().startsWith('#');
  }

  let m: RegExpExecArray | null;
  RUNTIME_REF_BRACE_RE.lastIndex = 0;
  while ((m = RUNTIME_REF_BRACE_RE.exec(content)) !== null) {
    if (isCommentLine(m.index)) {
      continue;
    }
    const prefix = m[1].toLowerCase() as 'r' | 'c';
    const name = m[2];
    const accessor = m[3] || '';
    // Underline keyword (+ accessor); args may sit between name and accessor.
    const innerOffset = content.indexOf(`${prefix}:${name}`, m.index);
    const underlineOffset = innerOffset >= 0 ? innerOffset : m.index;
    const underlineLength = innerOffset >= 0
      ? `${prefix}:${name}${accessor}`.length
      : m[0].length;
    seen.add(underlineOffset);
    results.push({
      prefix,
      name,
      offset: underlineOffset,
      length: underlineLength,
      line: offsetToLineNumber(content, m.index),
    });
  }

  RUNTIME_REF_PLAIN_RE.lastIndex = 0;
  while ((m = RUNTIME_REF_PLAIN_RE.exec(content)) !== null) {
    if (isCommentLine(m.index) || seen.has(m.index)) {
      continue;
    }
    const before = content.slice(Math.max(0, m.index - 10), m.index);
    if (/<<\s*$/.test(before)) {
      continue;
    }
    if (isOffsetInsideQuotedYamlScalar(content, m.index)) {
      continue;
    }
    if (!isBareTokenWholeYamlValue(content, m.index, m[0].length)) {
      continue;
    }
    seen.add(m.index);
    results.push({
      prefix: m[1].toLowerCase() as 'r' | 'c',
      name: m[2],
      offset: m.index,
      length: m[0].length,
      line: offsetToLineNumber(content, m.index),
    });
  }

  return results;
}

/**
 * Yellow wavy underline for `r:` / `c:` tokens whose name is not a built-in
 * generator (same presentation as undefined i:/e: refs).
 */
export function getUnknownRuntimeRefDecorations(
  monaco: any,
  model: any,
  content: string,
  inlineClassName: string,
): any[] {
  if (!model) {
    return [];
  }

  const decorations: any[] = [];
  for (const site of extractRuntimeRefSites(content)) {
    if (isKnownRuntimeTokenName(site.prefix, site.name)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }
    const hoverMessage = {value: unknownRuntimeTokenMessage(site.prefix, site.name)};
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.length);
    decorations.push({
      range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
      options: {
        inlineClassName,
        hoverMessage,
      },
    });
  }
  return decorations;
}

/** Problem panel entries for unknown `r:` / `c:` generator names. */
export function findUnknownRuntimeRefProblems(content: string): ProblemEntry[] {
  return extractRuntimeRefSites(content)
    .filter((site) => !isKnownRuntimeTokenName(site.prefix, site.name))
    .map((site) => ({
      message: unknownRuntimeTokenMessage(site.prefix, site.name),
      severity: 'warning' as const,
      line: site.line,
      column: 1,
    }));
}


/**
 * Warn when a bare `e:`/`i:`/`r:`/`c:` token appears *inside* other text on a
 * simple `key: value` line. Whole-value bare tokens are fine; mixed text should
 * use `<<prefix:name>>` (SDD token-form-consistency L2 / Phase 3).
 * Quoted scalars and tokens already inside `<<…>>` / `{{…}}` are skipped.
 */
export function findDiscouragedBareEmbeddedTokenProblems(
    content: string,
): ProblemEntry[] {
  const lines = String(content ?? '').split(/\r?\n/);
  const results: ProblemEntry[] = [];
  const bareRe =
      /(?<![{<A-Za-z0-9_])([eirc]):([A-Za-z_][A-Za-z0-9_-]*)(?![A-Za-z0-9_])/g;
  const wholeBareRe =
      /^(?:[eirc]):[A-Za-z_][A-Za-z0-9_-]*(?:\([^)]*\))?(?:\.[A-Za-z_][A-Za-z0-9_]*|\[-?\d*(?::-?\d*)?\])*$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmedStart = line.trimStart();
    if (!trimmedStart || trimmedStart.startsWith('#')) {
      continue;
    }
    const colonMatch = /:\s+/.exec(line);
    if (!colonMatch || colonMatch.index == null) {
      continue;
    }
    const valueStart = colonMatch.index + colonMatch[0].length;
    let value = line.slice(valueStart);
    const valueTrim = value.trim();
    if (!valueTrim) {
      continue;
    }
    if ((valueTrim.startsWith('"') && valueTrim.endsWith('"')) ||
        (valueTrim.startsWith('\'') && valueTrim.endsWith('\''))) {
      continue;
    }
    if (wholeBareRe.test(valueTrim)) {
      continue;
    }
    const masked = valueTrim
        .replace(/<<[\s\S]*?>>/g, (m) => ' '.repeat(m.length))
        .replace(/\{\{[\s\S]*?\}\}/g, (m) => ' '.repeat(m.length));
    bareRe.lastIndex = 0;
    let match: RegExpExecArray|null;
    while ((match = bareRe.exec(masked)) !== null) {
      const prefix = match[1];
      const name = match[2];
      results.push({
        message:
            `Bare ${prefix}:${name} inside other text is discouraged; ` +
            `use <<${prefix}:${name}>> (canonical YAML). ` +
            `UI form {{${prefix}:${name}}} is also accepted and normalized on save.`,
        severity: 'warning',
        line: i + 1,
        column: valueStart + match.index + 1,
      });
    }
  }
  return results;
}

/**
 * Detect root-level `description:` keys whose value spans multiple lines
 * without a YAML block-scalar indicator (`|` or `>`).  Returns a warning
 * for each occurrence so the user can add the indicator.
 */
export function findMultilineDescriptionProblems(content: string): ProblemEntry[] {
  const lines = content.split('\n');
  const results: ProblemEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trimStart();
    if (!/^description:(\s|$)/.test(trimmed)) {
      continue;
    }

    const descIndent = lines[i].search(/\S/);
    const afterColon = trimmed.slice('description:'.length).trim();

    // Already using a block-scalar indicator — nothing to warn about
    if (/^[|>]/.test(afterColon)) {
      continue;
    }

    // Count continuation lines indented deeper than the key
    let continuationCount = 0;
    for (let j = i + 1; j < lines.length; j++) {
      const nextLine = lines[j];
      if (nextLine.trim() === '') {
        let hasMore = false;
        for (let k = j + 1; k < lines.length; k++) {
          if (lines[k].trim() === '') {
            continue;
          }
          hasMore = lines[k].search(/\S/) > descIndent;
          break;
        }
        if (hasMore) {
          continuationCount++;
          continue;
        }
        break;
      }
      if (nextLine.search(/\S/) > descIndent) {
        continuationCount++;
      } else {
        break;
      }
    }

    if (continuationCount >= 1) {
      results.push({
        message: 'Multiline description should use "|" block scalar indicator',
        severity: 'warning' as const,
        line: i + 1, // 1-based
        column: 1,
      });
    }
  }

  return results;
}
