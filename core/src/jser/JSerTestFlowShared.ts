import {TestFlowSteps} from '../data/TestData';
import {DEFAULT_OUTPUT_KEYS} from '../extract/outputExtractor';
import {toTemplateWithEnvVars} from '../tokens/variableReplacer';

export function randomName(): string {
  // Generate a random stage name like "stage_xxxxx"
  return 'stage_' + Math.random().toString(36).substr(2, 8);
}

export const toTemplateWithVars = toTemplateWithEnvVars;

export function jsTokenOptions(knownInputNames?: ReadonlySet<string>) {
  return knownInputNames ? {knownInputNames} : undefined;
}
export const DEFAULT_OUTPUT_KEY_SET = new Set(DEFAULT_OUTPUT_KEYS);


export function normalizeRuntimeActualExpression(expression: string): string {
  const trimmed = String(expression || '').trim();
  if (!trimmed) {
    return trimmed;
  }
  const dotAccessMatch = trimmed.match(/^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)(.*)$/);
  if (!dotAccessMatch) {
    return trimmed;
  }
  const [, resultVar, root, rest] = dotAccessMatch;
  if (!DEFAULT_OUTPUT_KEY_SET.has(root)) {
    return trimmed;
  }
  return outputAccessExpression(resultVar, `${root}${rest}`);
}

export function outputAccessExpression(resultVar: string, field: string): string {
  const normalized = String(field || '');
  if (!normalized) {
    return resultVar;
  }
  const dotIndex = normalized.indexOf('.');
  const root = dotIndex >= 0 ? normalized.slice(0, dotIndex) : normalized;
  const accessor = dotIndex >= 0 ? normalized.slice(dotIndex) : '';
  if (DEFAULT_OUTPUT_KEY_SET.has(root)) {
    const rootLiteral = JSON.stringify(root);
    const base = `(Object.prototype.hasOwnProperty.call(${resultVar}, ${rootLiteral}) ? ${resultVar}[${rootLiteral}] : (${resultVar}._ ? ${resultVar}._[${rootLiteral}] : undefined))`;
    return accessor ? `mmtAccess_(${base}, ${JSON.stringify(accessor)})` : base;
  }
  return `${resultVar}.${normalized}`;
}

/** Collect call/http step ids recursively (if/else/repeat/for nested steps). */
export function collectCallHttpIds(steps: TestFlowSteps | undefined): string[] {
  const ids: string[] = [];
  for (const step of (steps ?? [])) {
    const s = step as any;
    if ((s.call || s.http) && typeof s.id === 'string' && s.id) {
      ids.push(s.id);
    }
    if (Array.isArray(s.steps)) {
      ids.push(...collectCallHttpIds(s.steps));
    }
    if (Array.isArray(s.else)) {
      ids.push(...collectCallHttpIds(s.else));
    }
  }
  return ids;
}

export function assignResultVar(resultVar: string, awaitExpr: string, hoisted: boolean): string {
  return hoisted ? `${resultVar} = ${awaitExpr}` : `const ${resultVar} = ${awaitExpr}`;
}

/** Copy default response fields onto the step result so `${id.body.name}` works. */
export function exposeDefaultStepOutputs(resultVar: string): string {
  return `
for (const __mmtOutKey of ['body', 'headers', 'cookies', 'status', 'duration']) {
  if (${resultVar}[__mmtOutKey] === undefined && ${resultVar}._ && ${resultVar}._[__mmtOutKey] !== undefined) {
    ${resultVar}[__mmtOutKey] = ${resultVar}._[__mmtOutKey];
  }
}`;
}
