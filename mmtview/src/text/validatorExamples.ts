import {isValidExampleId} from 'mmt-core/data/APIData';
import {API_EXAMPLE_KEY_ORDER} from './validatorOrdering';
import {
  DEFAULT_OUTPUT_KEYS,
  offsetToColumn,
  offsetToLineNumber,
} from './validatorShared';
import type {
  ExampleKeySiteInfo,
  OutputValueSiteInfo,
  ProblemEntry,
} from './validatorTypes';

// This function is no longer needed in validator.ts, as its logic is now part of useDocFileValidation
// export function extractDocFileLineInfo(doc: any, content: string): DocFileLineInfo | null {
//   const items: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
//   const logoPair = items.find((entry) => entry?.key?.value === "logo");
//   if (!logoPair || !logoPair.value) {
//     return null;
//   }
//   const path = typeof logoPair.value.value === "string" ? logoPair.value.value : undefined;
//   if (!path) {
//     return null;
//   }
//   const offset =
//     Array.isArray(logoPair.value?.range) && typeof logoPair.value.range[0] === "number"
//       ? logoPair.value.range[0]
//       : undefined;
//   const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
//   return { path, line };
// }


/**
 * Walk the `examples` array in an API YAML doc and collect every key under
 * each example's `inputs` / `outputs` mapping together with its byte offset.
 */
export function extractApiExampleKeySites(doc: any, content: string): ExampleKeySiteInfo[] {
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const examplesPair = rootItems.find((item: any) => item?.key?.value === "examples");
  if (!examplesPair?.value?.items) {
    return [];
  }

  const results: ExampleKeySiteInfo[] = [];
  const examplesSeq: any[] = Array.isArray(examplesPair.value.items) ? examplesPair.value.items : [];

  for (let idx = 0; idx < examplesSeq.length; idx++) {
    const exampleNode = examplesSeq[idx];
    const examplePairs: any[] = Array.isArray(exampleNode?.items) ? exampleNode.items : [];

    for (const section of ["inputs", "outputs"] as const) {
      const sectionPair = examplePairs.find((pair: any) => pair?.key?.value === section);
      if (!sectionPair?.value?.items) {
        continue;
      }
      const mapItems: any[] = Array.isArray(sectionPair.value.items) ? sectionPair.value.items : [];
      for (const pair of mapItems) {
        const key = pair?.key?.value;
        if (typeof key !== "string" || !key.trim()) {
          continue;
        }
        const offset =
          Array.isArray(pair?.key?.range) && typeof pair.key.range[0] === "number"
            ? pair.key.range[0]
            : Array.isArray(pair?.range)
              ? pair.range[0]
              : undefined;
        const line = typeof offset === "number" ? offsetToLineNumber(content, offset) : 1;
        results.push({ key, section, exampleIndex: idx, offset: typeof offset === "number" ? offset : -1, line });
      }
    }
  }

  return results;
}

/**
 * Extract the set of key names declared under the root-level `inputs` or
 * `outputs` mapping in an API YAML document.
 */
export function extractApiLevelKeys(doc: any, field: "inputs" | "outputs"): Set<string> {
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const pair = rootItems.find((item: any) => item?.key?.value === field);
  if (!pair?.value?.items) {
    return new Set();
  }
  const mapItems: any[] = Array.isArray(pair.value.items) ? pair.value.items : [];
  const keys = new Set<string>();
  for (const item of mapItems) {
    const k = item?.key?.value;
    if (typeof k === "string" && k.trim()) {
      keys.add(k);
    }
  }
  return keys;
}

/**
 * Produce Monaco inline decorations (yellow wavy underline) for every key
 * inside an example's `inputs` / `outputs` that does not exist in the
 * corresponding API-level `inputs` / `outputs` declaration.
 */
export function getUndefinedExampleKeyDecorations(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  inlineClassName: string
): any[] {
  if (!model || !yamlDoc || docType !== "api") {
    return [];
  }

  const apiInputs = extractApiLevelKeys(yamlDoc, "inputs");
  const apiOutputs = extractApiLevelKeys(yamlDoc, "outputs");

  // If neither inputs nor outputs are declared, nothing to warn about
  if (apiInputs.size === 0 && apiOutputs.size === 0) {
    return [];
  }

  const sites = extractApiExampleKeySites(yamlDoc, content);
  const decorations: any[] = [];

  for (const site of sites) {
    const allowed = site.section === "inputs" ? apiInputs : apiOutputs;
    // Skip if the API doesn't declare this section at all
    if (allowed.size === 0) {
      continue;
    }
    if (allowed.has(site.key)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }

    const sectionLabel = site.section === "inputs" ? "inputs" : "outputs";
    const hoverMessage = { value: `"${site.key}" is not defined in API ${sectionLabel}` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.key.length);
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
 * Produce ProblemEntry items for example keys that don't match API-level
 * inputs/outputs (for the problems panel), plus duplicate example ids.
 */
export function findExampleKeyProblems(
  content: string,
  yamlDoc: any,
  docType: string | null
): ProblemEntry[] {
  if (docType !== "api" || !yamlDoc) {
    return [];
  }

  const problems: ProblemEntry[] = [];

  // Unknown example keys + duplicate example id / legacy name
  try {
    const rootItems: any[] = Array.isArray(yamlDoc?.contents?.items) ? yamlDoc.contents.items : [];
    const examplesPair = rootItems.find((item: any) => item?.key?.value === "examples");
    const seqItems: any[] =
        Array.isArray(examplesPair?.value?.items) ? examplesPair.value.items : [];
    const allowedExampleKeys = new Set(API_EXAMPLE_KEY_ORDER);
    const seen = new Map<string, { line: number }>();
    seqItems.forEach((exampleNode: any) => {
      if (!exampleNode || !Array.isArray(exampleNode.items)) {
        return;
      }
      for (const keyPair of exampleNode.items) {
        const key = keyPair?.key?.value;
        if (typeof key !== "string" || allowedExampleKeys.has(key)) {
          continue;
        }
        const range = Array.isArray(keyPair?.key?.range) ? keyPair.key.range : null;
        const offset = range && typeof range[0] === "number" ? range[0] : 0;
        problems.push({
          message: `Unknown example field "${key}"`,
          severity: "error",
          line: offsetToLineNumber(content, offset),
          column: 1,
        });
      }
      const idPair = exampleNode.items.find((pair: any) => pair?.key?.value === "id");
      const namePair = exampleNode.items.find((pair: any) => pair?.key?.value === "name");
      if (idPair?.value && typeof idPair.value.value === "string" && idPair.value.value.trim()) {
        const rawId = idPair.value.value.trim();
        if (!isValidExampleId(rawId)) {
          const valueRange = Array.isArray(idPair.value.range) ? idPair.value.range : null;
          const keyRange = Array.isArray(idPair.key?.range) ? idPair.key.range : null;
          const offset =
              valueRange && typeof valueRange[0] === "number" ?
                  valueRange[0] :
                  (keyRange && typeof keyRange[0] === "number" ? keyRange[0] : 0);
          const line = offsetToLineNumber(content, offset);
          const column = offsetToColumn(content, offset);
          const endOffset =
              valueRange && typeof valueRange[1] === "number" ? valueRange[1] : offset + rawId.length;
          problems.push({
            message:
                `Example id "${rawId}" should use only ASCII letters, digits, underscores, and hyphens (no spaces or other characters)`,
            severity: "warning",
            line,
            column,
            endColumn: column + Math.max(1, endOffset - offset),
          });
        }
      }
      const pair = idPair || namePair;
      const value = pair?.value?.value;
      if (typeof value !== "string" || !value.trim()) {
        return;
      }
      const id = value.trim();
      const range = Array.isArray(pair?.key?.range) ? pair.key.range : null;
      const offset = range && typeof range[0] === "number" ? range[0] : 0;
      const line = offsetToLineNumber(content, offset);
      const prev = seen.get(id);
      if (prev) {
        problems.push({
          message: `Duplicate example id "${id}"`,
          severity: "error",
          line,
          column: 1,
        });
      } else {
        seen.set(id, { line });
      }
    });
  } catch {
    // ignore AST issues
  }

  const apiInputs = extractApiLevelKeys(yamlDoc, "inputs");
  const apiOutputs = extractApiLevelKeys(yamlDoc, "outputs");

  if (apiInputs.size === 0 && apiOutputs.size === 0) {
    return problems;
  }

  const sites = extractApiExampleKeySites(yamlDoc, content);
  for (const site of sites) {
    const allowed = site.section === "inputs" ? apiInputs : apiOutputs;
    if (allowed.size > 0 && !allowed.has(site.key)) {
      const sectionLabel = site.section === "inputs" ? "inputs" : "outputs";
      problems.push({
        message: `"${site.key}" is not defined in API ${sectionLabel}`,
        severity: "warning",
        line: site.line,
        column: 1,
      });
    }
  }
  return problems;
}

export function computeMissingDocFileMarkers(
  monaco: any,
  model: any,
  missingDocFiles: { path: string, line: number, column: number, message: string }[]
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !missingDocFiles.length) {
    return { markers: [], problems: [] };
  }

  const markers = missingDocFiles.map((missingFile) => {
    const lineNumber = Math.min(Math.max(missingFile.line ?? 1, 1), model.getLineCount());
    const column = missingFile.column ?? 1;
    return {
      startLineNumber: lineNumber,
      startColumn: column,
      endLineNumber: lineNumber,
      endColumn: model.getLineMaxColumn(lineNumber),
      message: missingFile.message,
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

// --- Output value keyword validation for API files ---

/** Valid base keywords for the right-hand side of output mapping expressions. */
const VALID_OUTPUT_KEYWORDS = new Set([
  ...DEFAULT_OUTPUT_KEYS,
  "header", "details",
]);


/**
 * Extract sites for the values (right-hand side) of the root-level `outputs`
 * mapping in an API YAML document.
 */
function extractApiOutputValueSites(doc: any, content: string): OutputValueSiteInfo[] {
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const outputsPair = rootItems.find((item: any) => item?.key?.value === "outputs");
  if (!outputsPair?.value?.items) {
    return [];
  }

  const mapItems: any[] = Array.isArray(outputsPair.value.items) ? outputsPair.value.items : [];
  const results: OutputValueSiteInfo[] = [];

  for (const item of mapItems) {
    const key = item?.key?.value;
    const val = item?.value?.value;
    if (typeof key !== "string" || typeof val !== "string" || !val.trim()) {
      continue;
    }
    const offset =
      Array.isArray(item?.value?.range) && typeof item.value.range[0] === "number"
        ? item.value.range[0]
        : -1;
    const line = offset >= 0 ? offsetToLineNumber(content, offset) : 1;
    results.push({ key, value: val, offset, line });
  }

  return results;
}

/**
 * Check whether an output extraction expression starts with a valid keyword.
 * Valid patterns:
 * - Plain keyword: body, header, headers, status, details, duration, cookies
 * - Keyword with path: body[...], body.field, header[...], header.field
 * - JSONPath: $...
 * - Regex: regex ..., or section[/pattern/], or section./pattern/
 */
function isValidOutputExpression(expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed) {
    return false;
  }

  // JSONPath expressions
  if (trimmed.startsWith("$")) {
    return true;
  }

  // Legacy regex prefix
  if (trimmed.startsWith("regex ")) {
    return true;
  }

  // Regex capture group: expression contains (...)
  if (/\(.*\)/.test(trimmed)) {
    return true;
  }

  // Extract the base keyword (before any [ or . or whitespace)
  const baseMatch = trimmed.match(/^([a-zA-Z_]+)/);
  if (!baseMatch) {
    return false;
  }

  const base = baseMatch[1].toLowerCase();
  return VALID_OUTPUT_KEYWORDS.has(base);
}

/**
 * Produce Monaco inline decorations (yellow wavy underline) for every output
 * value in an API file whose extraction expression does not start with a valid keyword.
 */
export function getUndefinedOutputValueDecorations(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  inlineClassName: string
): any[] {
  if (!model || !yamlDoc || docType !== "api") {
    return [];
  }

  const sites = extractApiOutputValueSites(yamlDoc, content);
  const decorations: any[] = [];

  for (const site of sites) {
    if (isValidOutputExpression(site.value)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }

    const hoverMessage = { value: `"${site.value}" does not start with a valid keyword (body, header, status, details, duration). If this is a regex extract, wrap the entire regex in parentheses \`()\`` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.value.length);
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

