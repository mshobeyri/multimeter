import {resolveEnvTokenValues} from '../tokens/variableReplacer';

/** Scalar values allowed in suite `params` and report overview extras. */
export type ReportParamValue = string | number | boolean;

export type ReportExportParams = Record<string, ReportParamValue>;

export interface ReportOverviewRow {
  key: string;
  label: string;
  value: ReportParamValue;
}

const KNOWN_LABELS: Record<string, string> = {
  started_at: 'Started at',
  finished_at: 'Ended at',
  ended_at: 'Ended at',
  duration: 'Duration',
  branch: 'Branch',
  commit: 'Commit',
  tag: 'Tag',
  passed: 'Passed',
  failed: 'Failed',
  skipped: 'Skipped',
  checks: 'Total checks',
  total_checks: 'Total checks',
  tests: 'Tests',
  errors: 'Errors',
  cancelled: 'Cancelled',
};

/** Display label for an overview / property key. */
export function reportParamLabel(key: string): string {
  const known = KNOWN_LABELS[key];
  if (known) {
    return known;
  }
  const spaced = key.replace(/[_-]+/g, ' ').trim();
  if (!spaced) {
    return key;
  }
  return spaced.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function isBasicParamValue(value: unknown): value is ReportParamValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/**
 * Keep only basic scalars from suite `params`, resolving `e:` tokens in strings.
 */
export function resolveExportParams(
    raw: Record<string, unknown> | undefined | null,
    env: Record<string, unknown> = {},
): ReportExportParams | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const out: ReportExportParams = {};
  for (const [key, value] of Object.entries(raw)) {
    const name = String(key || '').trim();
    if (!name || !isBasicParamValue(value)) {
      continue;
    }
    if (typeof value === 'string') {
      out[name] = resolveEnvTokenValues(value, env);
    } else {
      out[name] = value;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Merge default overview rows with suite `params`.
 * Matching keys (case-sensitive) override defaults; unknown keys append after.
 */
export function mergeReportOverviewParams(
    defaults: Array<{key: string; value: ReportParamValue | null | undefined}>,
    exportParams?: ReportExportParams | null,
): ReportOverviewRow[] {
  const rows: ReportOverviewRow[] = [];
  const seen = new Set<string>();
  const overrides = exportParams || {};

  for (const entry of defaults) {
    const key = entry.key;
    seen.add(key);
    const raw = Object.prototype.hasOwnProperty.call(overrides, key) ?
        overrides[key] :
        entry.value;
    if (raw === null || raw === undefined || raw === '') {
      continue;
    }
    rows.push({key, label: reportParamLabel(key), value: raw});
  }

  for (const [key, value] of Object.entries(overrides)) {
    if (seen.has(key)) {
      continue;
    }
    if (value === null || value === undefined || value === '') {
      continue;
    }
    rows.push({key, label: reportParamLabel(key), value});
  }

  return rows;
}

/** Parse suite YAML `params` into a basic scalar map (unresolved tokens kept). */
export function parseExportParams(raw: unknown): ReportExportParams | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const out: ReportExportParams = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const name = String(key || '').trim();
    if (!name || !isBasicParamValue(value)) {
      continue;
    }
    out[name] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
