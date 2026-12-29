import {columnFromOffset, offsetToLineNumber} from './validatorShared';
import {extractImportLineInfo} from './validatorLines';
import type {
  MissingImportEntry,
  ProblemEntry,
  SuiteTestLineInfo,
  SuiteThenLineInfo,
} from './validatorTypes';

export function computeMissingImportMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  missingImports: MissingImportEntry[]
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !yamlDoc || !missingImports.length) {
    return { markers: [], problems: [] };
  }

  const lineInfo = extractImportLineInfo(yamlDoc, content);
  const markers = missingImports.map(({ alias, path }) => {
    const info = lineInfo.find((entry) => entry.alias === alias) || lineInfo.find((entry) => entry.path === path);
    const scanned = (!info || info.line <= 1) && path ? findLineContainingSuiteRef(content, path) : undefined;
    const targetLine = (info && info.line > 1 ? info.line : scanned?.line) ?? 1;
    const lineNumber = Math.min(Math.max(targetLine, 1), model.getLineCount());
    return {
      startLineNumber: lineNumber,
      startColumn: 1,
      endLineNumber: lineNumber,
      endColumn: model.getLineMaxColumn(lineNumber),
      message: `Imported file "${path}" was not found.`,
      severity: monaco.MarkerSeverity.Warning,
    };
  });

  return {
    markers,
    problems: markers.map((marker) => ({
      message: marker.message,
      severity: "warning" as const,
      line: marker.startLineNumber,
      column: marker.startColumn,
    })),
  };
}

function scalarStringValue(node: any): string | undefined {
  if (typeof node === "string") {
    const trimmed = node.trim();
    return trimmed || undefined;
  }
  if (typeof node?.value === "string") {
    const trimmed = node.value.trim();
    return trimmed || undefined;
  }
  return undefined;
}

function nodeStartOffset(node: any): number | undefined {
  if (Array.isArray(node?.range) && typeof node.range[0] === "number") {
    return node.range[0];
  }
  if (Array.isArray(node?.value?.range) && typeof node.value.range[0] === "number") {
    return node.value.range[0];
  }
  return undefined;
}

function extractStringSequenceLineInfo(
  doc: any,
  content: string,
  key: string,
  options?: {skipThen?: boolean}
): SuiteTestLineInfo[] {
  const items: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const pair = items.find((entry) => entry?.key?.value === key);
  if (!pair || !pair.value) {
    return [];
  }
  const seqItems: any[] = Array.isArray(pair.value.items) ? pair.value.items : [];
  return seqItems
    .map((item) => {
      const path = scalarStringValue(item) ?? scalarStringValue(item?.value);
      if (!path || (options?.skipThen && path === 'then')) {
        return null;
      }
      const offset = nodeStartOffset(item);
      const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
      const column = typeof offset === "number" ? columnFromOffset(content, offset) : 1;
      return { path, line, column } as SuiteTestLineInfo;
    })
    .filter(Boolean) as SuiteTestLineInfo[];
}

export function extractSuiteTestLineInfo(doc: any, content: string): SuiteTestLineInfo[] {
  const items: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const testPair = items.find((entry) => entry?.key?.value === "test");
  if (testPair && testPair.value) {
    const path = typeof testPair.value?.value === 'string' ? testPair.value.value : undefined;
    if (!path) {
      return [];
    }
    const offset =
      Array.isArray(testPair?.value?.range) && typeof testPair.value.range[0] === 'number'
        ? testPair.value.range[0]
        : undefined;
    const line = typeof offset === 'number' ? offsetToLineNumber(content, offset) : 1;
    const column = typeof offset === 'number' ? columnFromOffset(content, offset) : 1;
    return [{ path, line, column }];
  }
  return [
    ...extractStringSequenceLineInfo(doc, content, "servers"),
    ...extractStringSequenceLineInfo(doc, content, "items", {skipThen: true}),
    ...extractStringSequenceLineInfo(doc, content, "tests", {skipThen: true}),
  ];
}


export function computeMissingSuiteFileMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  missingSuiteFiles: { path: string; line?: number; column?: number }[]
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !yamlDoc || !missingSuiteFiles.length) {
    return { markers: [], problems: [] };
  }

  const lineInfo = extractSuiteTestLineInfo(yamlDoc, content);
  const markers = missingSuiteFiles.map((missing) => {
    const { path } = missing;
    const position = resolveSuiteRefPosition(content, path, lineInfo, missing);
    const lineNumber = Math.min(Math.max(position.line, 1), model.getLineCount());
    const startColumn = Math.max(position.column, 1);
    return {
      startLineNumber: lineNumber,
      startColumn,
      endLineNumber: lineNumber,
      endColumn: model.getLineMaxColumn(lineNumber),
      message: `Referenced file "${path}" was not found.`,
      severity: monaco.MarkerSeverity.Warning,
    };
  });

  return {
    markers,
    problems: markers.map((marker) => ({
      message: marker.message,
      severity: "warning" as const,
      line: marker.startLineNumber,
      column: marker.startColumn,
    })),
  };
}

/** `./mock.mmt` and `mock.mmt` point at the same file. */
export function normalizeSuiteRefPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\.\//, "");
}

function suiteRefMatchKeys(path: string): string[] {
  const normalized = normalizeSuiteRefPath(path);
  if (!normalized) {
    return [];
  }
  const keys = [normalized];
  if (normalized.startsWith("+/")) {
    keys.push(normalized.slice(2));
  } else {
    keys.push(`+/${normalized}`);
  }
  return keys.filter(Boolean);
}

function sameSuiteRefPath(a: string, b: string): boolean {
  const left = new Set(suiteRefMatchKeys(a));
  return suiteRefMatchKeys(b).some((key) => left.has(key));
}

function findLineContainingSuiteRef(content: string, path: string): {line: number; column: number} | undefined {
  const candidates = suiteRefMatchKeys(path).sort((a, b) => b.length - a.length);
  if (!candidates.length) {
    return undefined;
  }
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    for (const candidate of candidates) {
      const index = raw.indexOf(candidate);
      if (index < 0) {
        continue;
      }
      return {line: i + 1, column: index + 1};
    }
  }
  return undefined;
}

function resolveSuiteRefPosition(
  content: string,
  path: string,
  lineInfo: SuiteTestLineInfo[],
  provided?: {line?: number; column?: number},
): {line: number; column: number} {
  if (typeof provided?.line === "number" && provided.line > 1) {
    return {line: provided.line, column: provided.column && provided.column > 0 ? provided.column : 1};
  }
  const info = lineInfo.find((entry) => entry.path === path)
    || lineInfo.find((entry) => sameSuiteRefPath(entry.path, path));
  if (info && info.line > 1) {
    return {line: info.line, column: info.column > 0 ? info.column : 1};
  }
  const scanned = findLineContainingSuiteRef(content, path);
  if (scanned) {
    return scanned;
  }
  if (typeof provided?.line === "number" && provided.line > 0) {
    return {line: provided.line, column: provided.column && provided.column > 0 ? provided.column : 1};
  }
  return {line: info?.line && info.line > 0 ? info.line : 1, column: 1};
}

/**
 * Paths that list the same mock server more than once in one suite file
 * (`servers:` and/or `items:`). Nested suites are not included.
 */
export function duplicateSuiteServerPaths(
  servers: readonly string[],
  items: readonly string[],
  extraServerPaths: readonly string[] = [],
): Set<string> {
  const known = new Set<string>([
    ...servers.map((path) => normalizeSuiteRefPath(path)),
    ...extraServerPaths.map((path) => normalizeSuiteRefPath(path)),
  ]);
  if (known.size === 0) {
    return new Set();
  }
  const counts = new Map<string, number>();
  for (const path of [...servers, ...items]) {
    const key = normalizeSuiteRefPath(path);
    if (!known.has(key)) {
      continue;
    }
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const duplicated = new Set<string>();
  counts.forEach((count, key) => {
    if (count >= 2) {
      duplicated.add(key);
    }
  });
  return duplicated;
}

export function isDuplicateSuiteServerPath(path: string, duplicatedKeys: Set<string>): boolean {
  return duplicatedKeys.has(normalizeSuiteRefPath(path));
}

/**
 * A mock server starts once per suite file, so listing the same server twice
 * (in `servers:` and `items:`, or twice in one of them) is an authoring error.
 * Nested suites starting the same server are fine and not checked here.
 */
export function computeDuplicateServerMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  serverFiles: readonly string[] = []
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !yamlDoc || docType !== "suite") {
    return { markers: [], problems: [] };
  }

  const declaredServers = extractStringSequenceLineInfo(yamlDoc, content, "servers");
  const itemRefs = [
    ...extractStringSequenceLineInfo(yamlDoc, content, "items", {skipThen: true}),
    ...extractStringSequenceLineInfo(yamlDoc, content, "tests", {skipThen: true}),
  ];
  const duplicatedKeys = duplicateSuiteServerPaths(
    declaredServers.map((entry) => entry.path),
    itemRefs.map((entry) => entry.path),
    serverFiles,
  );
  if (duplicatedKeys.size === 0) {
    return { markers: [], problems: [] };
  }

  const messageFor = (path: string) =>
    `Mock server "${path}" is listed more than once in this suite. Keep it in servers: or in items:, not both.`;

  const markers: any[] = [];
  for (const reference of [...declaredServers, ...itemRefs]) {
    if (!duplicatedKeys.has(normalizeSuiteRefPath(reference.path))) {
      continue;
    }
    const lineNumber = Math.min(Math.max(reference.line, 1), model.getLineCount());
    const startColumn = Math.max(1, reference.column || 1);
    const endColumn = Math.min(
      model.getLineMaxColumn(lineNumber),
      startColumn + Math.max(1, reference.path.length),
    );
    markers.push({
      startLineNumber: lineNumber,
      startColumn,
      endLineNumber: lineNumber,
      endColumn,
      message: messageFor(reference.path),
      severity: monaco.MarkerSeverity.Error,
    });
  }

  return {
    markers,
    problems: markers.map((marker) => ({
      message: marker.message,
      severity: "error" as const,
      line: marker.startLineNumber,
      column: marker.startColumn,
    })),
  };
}


function extractSuiteThenLineInfo(doc: any, content: string): SuiteThenLineInfo[] {
  const entries = [
    ...extractStringSequenceLineInfo(doc, content, 'items'),
    ...extractStringSequenceLineInfo(doc, content, 'tests'),
  ];
  return entries
    .filter((entry) => entry.path === 'then')
    .map((entry) => ({line: entry.line, column: entry.column}));
}

function extractSuiteItemSequence(doc: any, content: string): SuiteTestLineInfo[] {
  return [
    ...extractStringSequenceLineInfo(doc, content, 'items'),
    ...extractStringSequenceLineInfo(doc, content, 'tests'),
  ];
}

export function findSuiteThenSeparatorProblems(
  yamlDoc: any,
  content: string,
  docType: string | null,
): ProblemEntry[] {
  if (docType !== 'suite' || !yamlDoc) {
    return [];
  }

  const entries = extractSuiteItemSequence(yamlDoc, content);
  if (entries.length === 0) {
    return [];
  }

  const problems: ProblemEntry[] = [];
  const seen = new Set<string>();
  const push = (entry: SuiteTestLineInfo, message: string) => {
    const key = `${entry.line}:${message}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    problems.push({
      message,
      severity: 'error',
      line: entry.line,
      column: entry.column,
    });
  };

  const suiteDoc = typeof yamlDoc?.toJS === 'function' ? yamlDoc.toJS() : yamlDoc;
  if (suiteDoc?.mode === 'sequential') {
    for (const entry of entries) {
      if (entry.path === 'then') {
        push(entry, '"then" is not allowed when mode is sequential.');
      }
    }
    return problems;
  }

  if (entries.length === 1 && entries[0].path === 'then') {
    push(entries[0], '"then" must sit between groups of items.');
    return problems;
  }

  if (entries[0].path === 'then') {
    push(entries[0], 'Suite items cannot start with "then".');
  }

  const last = entries[entries.length - 1];
  if (last.path === 'then') {
    push(last, 'Suite items cannot end with "then".');
  }

  for (let i = 1; i < entries.length; i++) {
    if (entries[i].path === 'then' && entries[i - 1].path === 'then') {
      push(entries[i], 'Suite items cannot contain consecutive "then" separators.');
    }
  }

  return problems;
}

export function computeSuiteThenSeparatorMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
): {markers: any[]; problems: ProblemEntry[]} {
  if (!model || !yamlDoc || docType !== 'suite') {
    return {markers: [], problems: []};
  }

  const problems = findSuiteThenSeparatorProblems(yamlDoc, content, docType);
  if (problems.length === 0) {
    return {markers: [], problems: []};
  }

  const thenLines = new Set(extractSuiteThenLineInfo(yamlDoc, content).map((entry) => entry.line));
  const markers = problems
    .filter((problem) => typeof problem.line === 'number' && thenLines.has(problem.line))
    .map((problem) => {
      const lineNumber = Math.min(Math.max(problem.line ?? 1, 1), model.getLineCount());
      const startColumn = Math.max(1, problem.column ?? 1);
      const endColumn = Math.min(model.getLineMaxColumn(lineNumber), startColumn + 4);
      return {
        startLineNumber: lineNumber,
        startColumn,
        endLineNumber: lineNumber,
        endColumn,
        message: problem.message,
        severity: monaco.MarkerSeverity.Error,
      };
    });

  return {markers, problems};
}
