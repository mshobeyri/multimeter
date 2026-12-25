import {offsetToLineNumber} from './validatorShared';
import type {ProblemEntry, StageAfterSiteInfo} from './validatorTypes';



/**
 * Extract all stage IDs and `after` value sites from a test document's stages.
 */
function extractStageAfterInfo(doc: any, content: string): {
  stageIds: Set<string>;
  afterSites: StageAfterSiteInfo[];
} {
  const stageIds = new Set<string>();
  const afterSites: StageAfterSiteInfo[] = [];

  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const stagesPair = rootItems.find((item: any) => item?.key?.value === "stages");
  if (!stagesPair?.value?.items) {
    return { stageIds, afterSites };
  }

  const stagesSeq: any[] = Array.isArray(stagesPair.value.items) ? stagesPair.value.items : [];

  for (const stageNode of stagesSeq) {
    const pairs: any[] = Array.isArray(stageNode?.items) ? stageNode.items : [];
    const idPair = pairs.find((p: any) => p?.key?.value === "id");
    const id = idPair?.value?.value;
    if (typeof id === "string" && id.trim()) {
      stageIds.add(id);
    }

    const afterPair = pairs.find((p: any) => p?.key?.value === "after");
    if (!afterPair) {
      continue;
    }

    const afterValue = afterPair?.value;
    if (!afterValue) {
      continue;
    }

    // after can be a single string or an array of strings
    if (typeof afterValue.value === "string" && afterValue.value.trim()) {
      const offset = Array.isArray(afterValue.range) ? afterValue.range[0] : -1;
      const line = typeof offset === "number" && offset >= 0 ? offsetToLineNumber(content, offset) : 1;
      afterSites.push({ afterValue: afterValue.value, line, offset });
    } else if (Array.isArray(afterValue.items)) {
      for (const item of afterValue.items) {
        const val = item?.value;
        if (typeof val === "string" && val.trim()) {
          const offset = Array.isArray(item.range) ? item.range[0] : -1;
          const line = typeof offset === "number" && offset >= 0 ? offsetToLineNumber(content, offset) : 1;
          afterSites.push({ afterValue: val, line, offset });
        }
      }
    }
  }

  return { stageIds, afterSites };
}

/**
 * Find problems where `after` references a stage ID that does not exist.
 */
export function findStageAfterProblems(
  content: string,
  yamlDoc: any,
  docType: string | null
): ProblemEntry[] {
  if (docType !== "test" || !yamlDoc) {
    return [];
  }

  const { stageIds, afterSites } = extractStageAfterInfo(yamlDoc, content);
  return afterSites
    .filter((site) => !stageIds.has(site.afterValue))
    .map((site) => ({
      message: `"${site.afterValue}" is not a valid stage id`,
      severity: "error" as const,
      line: site.line,
      column: 1,
    }));
}

/**
 * Compute Monaco markers for invalid `after` references.
 */
export function computeStageAfterMarkers(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null
): { markers: any[]; problems: ProblemEntry[] } {
  if (!model || !yamlDoc) {
    return { markers: [], problems: [] };
  }

  const problems = findStageAfterProblems(content, yamlDoc, docType);
  const markers = problems.map((problem) => {
    const lineNumber = Math.min(Math.max(problem.line ?? 1, 1), model.getLineCount());
    return {
      startLineNumber: lineNumber,
      startColumn: problem.column ?? 1,
      endLineNumber: lineNumber,
      endColumn: model.getLineMaxColumn(lineNumber),
      message: problem.message,
      severity: monaco.MarkerSeverity.Error,
    };
  });

  return { markers, problems };
}

/**
 * Validate the `auth` field in an API document.
 * Returns problems for missing required fields or invalid combinations.
 */
export function findAuthProblems(content: string, doc: any, docType: string | null): ProblemEntry[] {
  if (docType !== 'api' || !doc) {
    return [];
  }
  const rootItems: any[] = Array.isArray(doc?.contents?.items) ? doc.contents.items : [];
  const authPair = rootItems.find((item: any) => item?.key?.value === 'auth');
  if (!authPair || !authPair.value) {
    return [];
  }
  const authOffset = Array.isArray(authPair?.key?.range) ? authPair.key.range[0] : undefined;
  const authLine = typeof authOffset === 'number' ? offsetToLineNumber(content, authOffset) : 1;

  // String value: only 'none' is valid
  if (typeof authPair.value?.value === 'string') {
    if (authPair.value.value !== 'none') {
      return [{ message: `Invalid auth value "${authPair.value.value}". Expected "none" or an object with a type field.`, severity: 'error', line: authLine }];
    }
    return [];
  }

  // Object value
  const items: any[] = Array.isArray(authPair.value?.items) ? authPair.value.items : [];
  if (items.length === 0) {
    return [{ message: 'Auth must be "none" or an object with a type field.', severity: 'error', line: authLine }];
  }

  const fields: Record<string, { value: string; line: number }> = {};
  for (const pair of items) {
    const k = pair?.key?.value;
    const v = pair?.value?.value;
    if (typeof k === 'string') {
      const pairOffset = Array.isArray(pair?.key?.range) ? pair.key.range[0] : undefined;
      fields[k] = { value: typeof v === 'string' ? v : String(v ?? ''), line: typeof pairOffset === 'number' ? offsetToLineNumber(content, pairOffset) : authLine };
    }
  }

  if (!fields.type) {
    return [{ message: 'Auth requires a "type" field (bearer, basic, api-key, oauth2).', severity: 'error', line: authLine }];
  }

  const validTypes = ['bearer', 'basic', 'api-key', 'oauth2'];
  const authType = fields.type.value;
  if (!validTypes.includes(authType)) {
    return [{ message: `Invalid auth type "${authType}". Must be one of: ${validTypes.join(', ')}.`, severity: 'error', line: fields.type.line }];
  }

  const problems: ProblemEntry[] = [];
  switch (authType) {
    case 'bearer':
      if (!fields.token) {
        problems.push({ message: 'Bearer auth requires a "token" field.', severity: 'error', line: fields.type.line });
      }
      break;
    case 'basic':
      if (!fields.username) {
        problems.push({ message: 'Basic auth requires a "username" field.', severity: 'error', line: fields.type.line });
      }
      if (!fields.password) {
        problems.push({ message: 'Basic auth requires a "password" field.', severity: 'error', line: fields.type.line });
      }
      break;
    case 'api-key':
      if (!fields.value) {
        problems.push({ message: 'API key auth requires a "value" field.', severity: 'error', line: fields.type.line });
      }
      if (!fields.header && !fields.query) {
        problems.push({ message: 'API key auth requires either a "header" or "query" field.', severity: 'error', line: fields.type.line });
      }
      if (fields.header && fields.query) {
        problems.push({ message: 'API key auth must have exactly one of "header" or "query", not both.', severity: 'error', line: fields.header.line });
      }
      break;
    case 'oauth2':
      if (!fields.grant || fields.grant.value !== 'client_credentials') {
        problems.push({ message: 'OAuth2 auth requires grant: "client_credentials".', severity: 'error', line: fields.type.line });
      }
      if (!fields.token_url) {
        problems.push({ message: 'OAuth2 auth requires a "token_url" field.', severity: 'error', line: fields.type.line });
      }
      if (!fields.client_id) {
        problems.push({ message: 'OAuth2 auth requires a "client_id" field.', severity: 'error', line: fields.type.line });
      }
      if (!fields.client_secret) {
        problems.push({ message: 'OAuth2 auth requires a "client_secret" field.', severity: 'error', line: fields.type.line });
      }
      break;
  }
  return problems;
}

/**
 * Create editor decorations (underline) for invalid `after` references.
 */
export function getInvalidStageAfterDecorations(
  monaco: any,
  model: any,
  content: string,
  yamlDoc: any,
  docType: string | null,
  inlineClassName: string
): any[] {
  if (!model || !yamlDoc || docType !== "test") {
    return [];
  }

  const { stageIds, afterSites } = extractStageAfterInfo(yamlDoc, content);
  const decorations: any[] = [];

  for (const site of afterSites) {
    if (stageIds.has(site.afterValue)) {
      continue;
    }
    if (site.offset < 0) {
      continue;
    }
    const hoverMessage = { value: `"${site.afterValue}" is not a valid stage id` };
    const start = model.getPositionAt(site.offset);
    const end = model.getPositionAt(site.offset + site.afterValue.length);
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