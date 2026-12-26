import parseYaml, {packYaml} from './markupConvertor';
import {ValidationError} from './validationError';
import {SuiteData, SuiteEnvironment, SuiteMode} from '../data/SuiteData';
import {parseExportParams} from '../report/reportExportParams';
import {parseSuiteYamlFilter} from '../suite/suiteTagFilter';

function readSuiteItems(doc: any): string[] {
  const items = intoStringArray(doc?.items);
  if (items.length > 0) {
    return items;
  }
  return intoStringArray(doc?.tests);
}

function intoStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
      .map(v => (typeof v === 'string' ? v.trim() : String(v)))
      .filter(v => v.length > 0);
}

export function parseSuiteMode(value: unknown): SuiteMode | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (value === 'parallel' || value === 'sequential') {
    return value;
  }
  throw new ValidationError('Suite.mode must be parallel or sequential');
}

function parseEnvironment(doc: any): SuiteEnvironment | undefined {
  const env = doc?.environment;
  if (!env || typeof env !== 'object') {
    return undefined;
  }
  const result: SuiteEnvironment = {};
  if (typeof env.preset === 'string' && env.preset.trim()) {
    result.preset = env.preset.trim();
  }
  if (typeof env.file === 'string' && env.file.trim()) {
    result.file = env.file.trim();
  }
  if (env.variables && typeof env.variables === 'object' && !Array.isArray(env.variables)) {
    result.variables = {...env.variables};
  }
  // Return undefined if no fields are set
  if (!result.preset && !result.file && !result.variables) {
    return undefined;
  }
  return result;
}

export function yamlToSuite(rawYaml: string): SuiteData {
  const doc = parseYaml(rawYaml || '') || {};
  const type = typeof doc?.type === 'string' ? doc.type : '';
  if (type !== 'suite') {
    throw new ValidationError('Not a suite document');
  }

  const items = readSuiteItems(doc);
  if (items.length === 0) {
    throw new ValidationError('Suite.items must be a non-empty array');
  }

  const tags = Array.isArray(doc.tags) ? doc.tags.filter((t: any) => typeof t === 'string').map((t: string) => t.trim()).filter(Boolean) : undefined;
  const mode = parseSuiteMode(doc.mode);
  const filter = parseSuiteYamlFilter(doc.filter);
  if (mode === 'sequential' && items.some((item) => item === 'then')) {
    throw new ValidationError('Suite.items cannot contain "then" when mode is sequential');
  }

  const environment = parseEnvironment(doc);
  const exportPaths = intoStringArray(doc.export);
  const params = parseExportParams(doc.params);

  const suite: SuiteData = {
    type: 'suite',
    title: typeof doc.title === 'string' ? doc.title : undefined,
    description: typeof doc.description === 'string' ? doc.description : undefined,
    tags,
    mode,
    filter,
    import: doc.import && typeof doc.import === 'object' && !Array.isArray(doc.import) ? {...doc.import} : undefined,
    servers: intoStringArray(doc.servers).length > 0 ? intoStringArray(doc.servers) : undefined,
    items,
    environment,
    export: exportPaths.length > 0 ? exportPaths : undefined,
    params,
  };

  return suite;
}

export function suiteToYaml(suite: SuiteData, originalYaml?: string): string {
  const yamlObj: Record<string, any> = {
    type: suite.type,
  };
  if (suite.title) {
    yamlObj.title = suite.title;
  }
  if (suite.description) {
    yamlObj.description = suite.description;
  }
  if (suite.tags && suite.tags.length > 0) {
    yamlObj.tags = suite.tags;
  }
  if (suite.mode) {
    yamlObj.mode = suite.mode;
  }
  if (suite.filter && ((suite.filter.only && suite.filter.only.length) || (suite.filter.skip && suite.filter.skip.length))) {
    const filter: Record<string, string[]> = {};
    if (suite.filter.only && suite.filter.only.length) {
      filter.only = suite.filter.only;
    }
    if (suite.filter.skip && suite.filter.skip.length) {
      filter.skip = suite.filter.skip;
    }
    yamlObj.filter = filter;
  }
  if (suite.import && Object.keys(suite.import).length > 0) {
    yamlObj.import = suite.import;
  }
  // Canonical order: environment, servers, export, params, items
  if (suite.environment) {
    const env: Record<string, any> = {};
    if (suite.environment.preset) {
      env.preset = suite.environment.preset;
    }
    if (suite.environment.file) {
      env.file = suite.environment.file;
    }
    if (suite.environment.variables && Object.keys(suite.environment.variables).length > 0) {
      env.variables = suite.environment.variables;
    }
    if (Object.keys(env).length > 0) {
      yamlObj.environment = env;
    }
  }
  if (suite.servers && suite.servers.length > 0) {
    yamlObj.servers = suite.servers;
  }
  if (suite.export && suite.export.length > 0) {
    yamlObj.export = suite.export;
  }
  if (suite.params && Object.keys(suite.params).length > 0) {
    yamlObj.params = suite.params;
  }
  yamlObj.items = suite.items;
  return packYaml(yamlObj, originalYaml);
}

export function splitSuiteGroups(items: string[], mode?: SuiteMode): string[][] {
  if (mode === 'sequential') {
    const groups: string[][] = [];
    for (const raw of items || []) {
      const item = (raw || '').trim();
      if (!item) {
        continue;
      }
      if (item === 'then') {
        throw new ValidationError('Suite.items cannot contain "then" when mode is sequential');
      }
      groups.push([item]);
    }
    return groups;
  }

  const groups: string[][] = [];
  let current: string[] = [];

  const flush = () => {
    if (current.length === 0) {
      throw new ValidationError('Suite.items contains an empty group (misplaced "then")');
    }
    groups.push(current);
    current = [];
  };

  for (const raw of items || []) {
    const item = (raw || '').trim();
    if (!item) {
      continue;
    }
    if (item === 'then') {
      flush();
      continue;
    }
    current.push(item);
  }

  if (current.length === 0) {
    if (groups.length === 0) {
      return [];
    }
    throw new ValidationError('Suite.items cannot end with "then"');
  }
  groups.push(current);
  return groups;
}
