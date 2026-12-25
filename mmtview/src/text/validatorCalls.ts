import {offsetToLineNumber, isAllowedOutputKeyReference} from './validatorShared';
import type {
  CallExpectKeyInfo,
  CallInputKeyInfo,
  CallSiteInfo,
  ProblemEntry,
} from './validatorTypes';

function collectAliasSitesFromSteps(
  seqItems: any[],
  content: string,
  results: CallSiteInfo[],
  aliasKey: "call" | "judge",
): void {
  for (const stepNode of seqItems) {
    const stepPairs: any[] = Array.isArray(stepNode?.items) ? stepNode.items : [];
    const aliasPair = stepPairs.find((pair) => pair?.key?.value === aliasKey);
    const alias = aliasPair?.value?.value;
    if (typeof alias === "string" && alias.trim()) {
      const offset =
        Array.isArray(aliasPair?.value?.range) && typeof aliasPair.value.range[0] === "number"
          ? aliasPair.value.range[0]
          : Array.isArray(aliasPair?.range)
            ? aliasPair.range[0]
            : undefined;
      const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
      results.push({ alias, line });
    }
    // Recurse into nested steps (repeat, for, if, etc.)
    const nestedStepsPair = stepPairs.find((pair) => pair?.key?.value === "steps");
    const nestedSeq: any[] = Array.isArray(nestedStepsPair?.value?.items) ? nestedStepsPair.value.items : [];
    if (nestedSeq.length) {
      collectAliasSitesFromSteps(nestedSeq, content, results, aliasKey);
    }
  }
}

function extractTestCallSites(doc: any, content: string): CallSiteInfo[] {
  return extractTestAliasSites(doc, content, "call");
}

function extractTestJudgeSites(doc: any, content: string): CallSiteInfo[] {
  return extractTestAliasSites(doc, content, "judge");
}

function extractTestAliasSites(
  doc: any,
  content: string,
  aliasKey: "call" | "judge",
): CallSiteInfo[] {
  if (!doc?.contents?.items) {
    return [];
  }

  const rootItems: any[] = Array.isArray(doc.contents.items) ? doc.contents.items : [];
  const stepsPair = rootItems.find((item) => item?.key?.value === "steps");
  if (!stepsPair?.value?.items) {
    return [];
  }

  const sites: CallSiteInfo[] = [];
  collectAliasSitesFromSteps(stepsPair.value.items, content, sites, aliasKey);
  return sites;
}

function collectCallInputKeySitesFromSteps(seqItems: any[], content: string, results: CallInputKeyInfo[]): void {
  for (const stepNode of seqItems) {
    const stepPairs: any[] = Array.isArray(stepNode?.items) ? stepNode.items : [];
    const callPair = stepPairs.find((pair) => pair?.key?.value === "call");
    const alias = callPair?.value?.value;
    if (typeof alias === "string" && alias.trim()) {
      const inputsPair = stepPairs.find((pair) => pair?.key?.value === "inputs");
      const inputPairs: any[] = Array.isArray(inputsPair?.value?.items) ? inputsPair.value.items : [];

      for (const pair of inputPairs) {
        const inputKey = pair?.key?.value;
        if (typeof inputKey !== "string" || !inputKey.trim()) {
          continue;
        }
        const offset =
          Array.isArray(pair?.key?.range) && typeof pair.key.range[0] === "number"
            ? pair.key.range[0]
            : Array.isArray(pair?.range)
              ? pair.range[0]
              : undefined;
        const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
        results.push({ alias, inputKey, line, offset: typeof offset === "number" ? offset : -1 });
      }
    }
    // Recurse into nested steps (repeat, for, if, etc.)
    const nestedStepsPair = stepPairs.find((pair) => pair?.key?.value === "steps");
    const nestedSeq: any[] = Array.isArray(nestedStepsPair?.value?.items) ? nestedStepsPair.value.items : [];
    if (nestedSeq.length) {
      collectCallInputKeySitesFromSteps(nestedSeq, content, results);
    }
  }
}

export function extractTestCallInputKeySites(doc: any, content: string): CallInputKeyInfo[] {
  if (!doc?.contents?.items) {
    return [];
  }

  const rootItems: any[] = Array.isArray(doc.contents.items) ? doc.contents.items : [];
  const stepsPair = rootItems.find((item) => item?.key?.value === "steps");
  if (!stepsPair?.value?.items) {
    return [];
  }

  const infos: CallInputKeyInfo[] = [];
  collectCallInputKeySitesFromSteps(stepsPair.value.items, content, infos);
  return infos;
}


function collectCallExpectKeySitesFromSteps(seqItems: any[], content: string, results: CallExpectKeyInfo[]): void {
  for (const stepNode of seqItems) {
    const stepPairs: any[] = Array.isArray(stepNode?.items) ? stepNode.items : [];
    const callPair = stepPairs.find((pair) => pair?.key?.value === "call");
    const alias = callPair?.value?.value;
    if (typeof alias === "string" && alias.trim()) {
      // Collect keys from expect, require, and debug blocks
      for (const blockKey of ["expect", "require", "debug"]) {
        const blockPair = stepPairs.find((pair) => pair?.key?.value === blockKey);
        const blockPairs: any[] = Array.isArray(blockPair?.value?.items) ? blockPair.value.items : [];

        for (const pair of blockPairs) {
          const expectKey = pair?.key?.value;
          if (typeof expectKey !== "string" || !expectKey.trim()) {
            continue;
          }
          const offset =
            Array.isArray(pair?.key?.range) && typeof pair.key.range[0] === "number"
              ? pair.key.range[0]
              : Array.isArray(pair?.range)
                ? pair.range[0]
                : undefined;
          const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
          results.push({ alias, expectKey, line, offset: typeof offset === "number" ? offset : -1 });
        }
      }
    }
    // Recurse into nested steps (repeat, for, if, etc.)
    const nestedStepsPair = stepPairs.find((pair) => pair?.key?.value === "steps");
    const nestedSeq: any[] = Array.isArray(nestedStepsPair?.value?.items) ? nestedStepsPair.value.items : [];
    if (nestedSeq.length) {
      collectCallExpectKeySitesFromSteps(nestedSeq, content, results);
    }
  }
}

export function extractTestCallExpectKeySites(doc: any, content: string): CallExpectKeyInfo[] {
  if (!doc?.contents?.items) {
    return [];
  }

  const rootItems: any[] = Array.isArray(doc.contents.items) ? doc.contents.items : [];
  const stepsPair = rootItems.find((item) => item?.key?.value === "steps");
  if (!stepsPair?.value?.items) {
    return [];
  }

  const infos: CallExpectKeyInfo[] = [];
  collectCallExpectKeySitesFromSteps(stepsPair.value.items, content, infos);
  return infos;
}

export function getUndefinedExpectKeyDecorations(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  importedOutputsByAlias: Record<string, string[]> | null,
  inlineClassName: string
): any[] {
  if (!model || !yamlDoc || docType !== "test" || !importedOutputsByAlias) {
    return [];
  }

  const allowedByAlias = new Map<string, Set<string>>();
  for (const [alias, keys] of Object.entries(importedOutputsByAlias)) {
    const keySet = new Set((Array.isArray(keys) ? keys : []).filter((k) => typeof k === "string"));
    allowedByAlias.set(alias, keySet);
  }

  const keySites = extractTestCallExpectKeySites(yamlDoc, content);
  const decorations: any[] = [];

  for (const site of keySites) {
    const allowedKeys = allowedByAlias.get(site.alias);
    if (!allowedKeys || isAllowedOutputKeyReference(site.expectKey, allowedKeys)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }
    const hoverMessage = { value: `Output "${site.expectKey}" is not defined in imported "${site.alias}"` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.expectKey.length);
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

export function findTestCallAliasProblems(
  content: string,
  yamlDoc: any,
  docType: string | null,
  importsMap: Record<string, string>
): ProblemEntry[] {
  return findTestImportAliasProblems(content, yamlDoc, docType, importsMap, extractTestCallSites);
}

export function findTestJudgeAliasProblems(
  content: string,
  yamlDoc: any,
  docType: string | null,
  importsMap: Record<string, string>
): ProblemEntry[] {
  return findTestImportAliasProblems(content, yamlDoc, docType, importsMap, extractTestJudgeSites);
}

function findTestImportAliasProblems(
  content: string,
  yamlDoc: any,
  docType: string | null,
  importsMap: Record<string, string>,
  extractSites: (doc: any, text: string) => CallSiteInfo[],
): ProblemEntry[] {
  if (docType !== "test" || !yamlDoc) {
    return [];
  }

  const importKeys = new Set(Object.keys(importsMap || {}));
  return extractSites(yamlDoc, content)
    .filter((site) => !importKeys.has(site.alias))
    .map((site) => ({
      message: `${site.alias} is not imported`,
      severity: "warning" as const,
      line: site.line,
      column: 1,
      alias: site.alias,
    }));
}

export function findTestCallInputsProblems(
  content: string,
  yamlDoc: any,
  docType: string | null,
  importedInputsByAlias: Record<string, string[]> | null
): ProblemEntry[] {
  if (docType !== "test" || !yamlDoc || !importedInputsByAlias) {
    return [];
  }

  const allowedByAlias = new Map<string, Set<string>>();
  for (const [alias, keys] of Object.entries(importedInputsByAlias)) {
    allowedByAlias.set(alias, new Set((Array.isArray(keys) ? keys : []).filter((k) => typeof k === "string")));
  }

  const keySites = extractTestCallInputKeySites(yamlDoc, content);
  return keySites
    .filter((site) => allowedByAlias.has(site.alias) && !allowedByAlias.get(site.alias)!.has(site.inputKey))
    .map((site) => ({
      message: `Input "${site.inputKey}" is not defined in imported "${site.alias}"`,
      severity: "warning" as const,
      line: site.line,
      column: 1,
      inputKey: site.inputKey,
      alias: site.alias,
    }));
}

export function computeTestCallAliasMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  importsMap: Record<string, string>,
  docType: string | null
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !yamlDoc) {
    return { markers: [], problems: [] };
  }

  const problems = [
    ...findTestCallAliasProblems(content, yamlDoc, docType, importsMap),
    ...findTestJudgeAliasProblems(content, yamlDoc, docType, importsMap),
  ];
  const markers = problems.map((problem) => {
    const lineNumber = Math.min(Math.max(problem.line ?? 1, 1), model.getLineCount());
    return {
      startLineNumber: lineNumber,
      startColumn: problem.column ?? 1,
      endLineNumber: lineNumber,
      endColumn: model.getLineMaxColumn(lineNumber),
      message: problem.message,
      severity: monaco.MarkerSeverity.Warning,
    };
  });

  return { markers, problems };
}

export function getUndefinedInputDecorations(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  importedInputsByAlias: Record<string, string[]> | null,
  inlineClassName: string
): any[] {
  if (!model || !yamlDoc || docType !== "test" || !importedInputsByAlias) {
    return [];
  }

  const allowedByAlias = new Map<string, Set<string>>();
  for (const [alias, keys] of Object.entries(importedInputsByAlias)) {
    allowedByAlias.set(alias, new Set((Array.isArray(keys) ? keys : []).filter((k) => typeof k === "string")));
  }

  const keySites = extractTestCallInputKeySites(yamlDoc, content);
  const decorations: any[] = [];

  for (const site of keySites) {
    if (!allowedByAlias.has(site.alias) || allowedByAlias.get(site.alias)!.has(site.inputKey)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }
    const hoverMessage = { value: `Input "${site.inputKey}" is not defined in imported "${site.alias}"` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.inputKey.length);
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

export function computeTestCallInputsMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  importedInputsByAlias: Record<string, string[]> | null
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !yamlDoc) {
    return { markers: [], problems: [] };
  }

  const problems = findTestCallInputsProblems(content, yamlDoc, docType, importedInputsByAlias);
  const markers = problems.map((problem) => {
    const lineNumber = Math.min(Math.max(problem.line ?? 1, 1), model.getLineCount());
    return {
      startLineNumber: lineNumber,
      startColumn: problem.column ?? 1,
      endLineNumber: lineNumber,
      endColumn: model.getLineMaxColumn(lineNumber),
      message: problem.message,
      severity: monaco.MarkerSeverity.Warning,
    };
  });

  return { markers, problems };
}
