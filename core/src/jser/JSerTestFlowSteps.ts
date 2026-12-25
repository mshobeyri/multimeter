import {APIData} from '../data/APIData';
import {resolveApiHttpMethod} from '../network/apiMethod';
import {apiToJSfunc} from './JSerAPI';
import {
  durationToJsMsExpr,
  indentLines,
  PARSE_DURATION_JS_FN,
  parseDurationString,
  toInputsParams,
} from './JSerHelper';
import {Comparison, ComparisonObject, ExpectMap, ExpectValue, normalizeReportConfig, ReportConfig, ReportLevel, TestFlowAssert, TestFlowCall, TestFlowCheck, TestFlowCondition, TestFlowHttp, TestFlowJudge, TestFlowLoop, TestFlowRepeat, TestFlowRun, TestFlowSteps} from '../data/TestData';
import {getTestFlowStepType} from '../parse/testParsePack';
import {isOmitSentinel} from '../tokens/omitKeyword';
import {rewriteOutputSetKey, toTemplateValueJs, unwrapWholeValueDollarRef} from '../tokens/variableReplacer';
import {
  DEFAULT_OUTPUT_KEY_SET,
  assignResultVar,
  exposeDefaultStepOutputs,
  jsTokenOptions,
  normalizeRuntimeActualExpression,
  outputAccessExpression,
  toTemplateWithVars,
} from './JSerTestFlowShared';
import {
  CheckStepFields,
  comparisonFromPartsToJSfunc,
  comparisonToJSfunc,
  conditionalStatementToJSfunc,
  expectValueToDisplay,
  expectValueToJs,
  isExplicitMultiCheckArray,
  parseExpectValue,
} from './JSerTestFlowCompare';

export const ifToJSfunc = async (
    condition: TestFlowCondition, useExternalReport: boolean,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  const cond = typeof condition.if === 'string' ? condition.if : '';
  const conditionStatement = conditionalStatementToJSfunc(cond, knownInputNames);
  const thenBlock = await flowStepsToJsfunc(
      condition.steps, true, useExternalReport, importTitleMap, true, hoistedIds,
      knownInputNames);
  const elseBlock =
      condition.else ? await flowStepsToJsfunc(
          condition.else, true, useExternalReport, importTitleMap, true, hoistedIds,
          knownInputNames) :
                       undefined;

  if (!elseBlock) {
    return `if (${conditionStatement}) {
  ${indentLines(thenBlock)}
}`;
  } else {
    return `if (${conditionStatement}) {
  ${indentLines(thenBlock)}
} else {
  ${indentLines(elseBlock)}
}`;
  }
};

export const repeatToJSfunc = async (
    loop: TestFlowRepeat, useExternalReport: boolean,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  const loopCondition = typeof loop.repeat === 'string' ? loop.repeat.trim() :
                                                          String(loop.repeat);
  const loopBody = await flowStepsToJsfunc(
      loop.steps, true, useExternalReport, importTitleMap, true, hoistedIds,
      knownInputNames);

  const durationMs = parseDurationString(loopCondition);
  if (durationMs !== undefined) {
    return `for (const start = Date.now(); Date.now() < start + ${durationMs}; ) {
  ${indentLines(loopBody)}
}`;
  }

  if (loopCondition.toLowerCase() === 'inf') {
    return `for (;;) {
  ${indentLines(loopBody)}
}`;
  }

  // Static count (number or bare digits).
  if (typeof loop.repeat === 'number' || /^\d+$/.test(loopCondition)) {
    return `for (let i = 0; i < ${loopCondition}; i++) {
  ${indentLines(loopBody)}
}`;
  }

  // Dynamic e:/i:/… — decide count vs duration vs inf at runtime.
  const rawExpr = toTemplateValueJs(
      loopCondition, jsTokenOptions(knownInputNames));
  const indentedBody = indentLines(loopBody);
  return `{
  const __repeatRaw = ${rawExpr};
  const __repeatStr = String(__repeatRaw ?? '').trim();
  const __repeatLower = __repeatStr.toLowerCase();
  if (__repeatLower === 'inf') {
    for (;;) {
      ${indentedBody}
    }
  } else if (/^((?:\\d+(?:\\.\\d+)?)(?:ns|ms|s|m|h))+$/i.test(__repeatLower)) {
    const __repeatMs = ${PARSE_DURATION_JS_FN}(__repeatStr);
    for (const __repeatStart = Date.now(); Date.now() < __repeatStart + __repeatMs; ) {
      ${indentedBody}
    }
  } else {
    const __repeatN = Number(__repeatRaw);
    for (let i = 0; i < __repeatN; i++) {
      ${indentedBody}
    }
  }
}`;
};

/** Max uninterrupted delay wait so Stop can be observed during long delays. */
export const DELAY_ABORT_CHECK_MS = 2000;

/**
 * Generate an awaitable delay that cooperatively checks abort about every 2s.
 * Short delays still wait once; longer ones are split into ≤2s chunks.
 * Resolves `e:` / `i:` (and other) tokens before parsing the duration.
 */
export function delayToJSfunc(
    d: string|number, knownInputNames?: ReadonlySet<string>): string {
  // Use a block so locals don't leak; checkAbort_ is the run-scoped helper
  // injected by jsRunner (correct under parallel suite execution).
  return `{
  let __delayLeft = ${durationToJsMsExpr(d, jsTokenOptions(knownInputNames))};
  while (__delayLeft > 0) {
    await checkAbort_();
    const __wait = Math.min(__delayLeft, ${DELAY_ABORT_CHECK_MS});
    await new Promise(r => setTimeout(r, __wait));
    __delayLeft -= __wait;
  }
}`;
}

export const forToJSfunc = async (
    loop: TestFlowLoop, useExternalReport: boolean,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  const loopBody = await flowStepsToJsfunc(
      loop.steps, true, useExternalReport, importTitleMap, true, hoistedIds,
      knownInputNames);
  // Ensure the loop variable is declared with `const` so it is block-scoped.
  // Without a declaration keyword, `for (x of y)` creates an implicit global,
  // which causes race conditions when tests run in parallel (suite without `then`).
  const loopExpr = /^\s*(const|let|var)\s/.test(loop.for) ? loop.for : `const ${loop.for}`;
  return `
for (${loopExpr}) {
  ${indentLines(loopBody)}
}`;
};

export const setToJSfunc = (set: Record<string, any>): string => {
  return `${set} = ${set.value};`;
};



export const checkToJSfunc = (
    check: Comparison, useExternalReport: boolean,
    knownInputNames?: ReadonlySet<string>,
    stepFields?: CheckStepFields): string =>
  comparisonToJSfunc('check', check, useExternalReport, knownInputNames, stepFields);

export const assertToJSfunc = (
    assert: Comparison, useExternalReport: boolean,
    knownInputNames?: ReadonlySet<string>,
    stepFields?: CheckStepFields): string =>
  comparisonToJSfunc('assert', assert, useExternalReport, knownInputNames, stepFields);

/** Serialize a YAML value for judge step fields (context / expect / require), preserving ${} refs. */
export const judgeValueToJs = (
    value: unknown, knownInputNames?: ReadonlySet<string>): string => {
  if (typeof value === 'string') {
    const wholeRef = unwrapWholeValueDollarRef(value);
    if (wholeRef !== undefined) {
      return normalizeRuntimeActualExpression(wholeRef) || 'undefined';
    }
    return toTemplateValueJs(value, jsTokenOptions(knownInputNames));
  }
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => judgeValueToJs(item, knownInputNames)).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
        .map(([k, v]) => `${JSON.stringify(k)}: ${judgeValueToJs(v, knownInputNames)}`);
    return `{${entries.join(', ')}}`;
  }
  return JSON.stringify(value);
};

export const judgeStepToJSfunc = (
    step: TestFlowJudge,
    useExternalReport: boolean,
    stepIdx: number,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>,
    ): string => {
  const alias = step.judge;
  if (typeof alias !== 'string' || !alias.trim()) {
    return '';
  }

  const reportCfg = normalizeReportConfig(step.report);
  const reportLevel = useExternalReport ? reportCfg.external : reportCfg.internal;
  const title = step.title ?
      toTemplateValueJs(step.title, jsTokenOptions(knownInputNames)) :
      'undefined';

  const contextJs = judgeValueToJs(step.context ?? {}, knownInputNames);
  const expectJs = step.expect ? judgeValueToJs(step.expect, knownInputNames) : 'undefined';
  const requireJs = step.require ? judgeValueToJs(step.require, knownInputNames) : 'undefined';

  const safeName = alias.replace(/[^a-zA-Z0-9_]/g, '_') || 'judge';
  const resultVar = step.id || `_${safeName}_${stepIdx}`;
  const awaitExpr =
      `await judge_(${alias}, { context: ${contextJs}, expect: ${expectJs}, require: ${requireJs} }, '${reportLevel}', ${title})`;
  const hoisted = !!(step.id && hoistedIds?.has(step.id));
  return assignResultVar(resultVar, awaitExpr, hoisted) + ';';
};

/**
 * Transform a single expect map entry into a ComparisonObject.
 * The field key becomes the actual expression (prefixed with resultVar),
 * and the value is parsed for operator + expected.
 */
export const transformExpectEntry = (
    field: string, value: ExpectValue, resultVar: string,
    defaultTitle: string, defaultDetails: string,
    report?: ReportLevel | ReportConfig): ComparisonObject => {
  const { operator, expected } = parseExpectValue(value);
  return {
    actual: `\${${resultVar}.${field}}`,
    expected,
    operator,
    title: defaultTitle,
    details: defaultDetails,
    report,
  };
};

export const collectHttpOutputPaths = (step: TestFlowHttp): Record<string, string> => {
  const outputs: Record<string, string> = {};
  const addMapKeys = (map: ExpectMap | true | undefined) => {
    if (!map || map === true) {
      return;
    }
    for (const key of Object.keys(map)) {
      const root = key.split('.', 1)[0];
      if (DEFAULT_OUTPUT_KEY_SET.has(root) || root === '_') {
        continue;
      }
      outputs[key] = key;
    }
  };
  for (const [key, value] of Object.entries(step.outputs || {})) {
    outputs[key] = value;
  }
  addMapKeys(step.expect);
  addMapKeys(step.require);
  addMapKeys(step.debug);
  return outputs;
};

export const httpStepToApiData = (step: TestFlowHttp): APIData => ({
  type: 'api',
  title: step.title,
  outputs: collectHttpOutputPaths(step),
  url: step.http || '',
  query: step.query,
  protocol: 'http',
  format: step.format,
  method: resolveApiHttpMethod(step.method, step.body),
  timeout: step.timeout,
  headers: step.headers,
  body: step.body,
});

export const buildExpectMapItems = (
    map: ExpectMap | undefined,
    level: 'expect' | 'require',
    resultVar: string,
    actualForField: (resultVar: string, field: string) => string,
    knownInputNames?: ReadonlySet<string>,
    ): string[] => {
  if (!map) {
    return [];
  }
  const items: string[] = [];
  for (const [field, val] of Object.entries(map)) {
    const values = isExplicitMultiCheckArray(val) ? val : [val];
    for (const v of values) {
      const {operator, expected} = parseExpectValue(v);
      const actualExpr = actualForField(resultVar, field);
      const displayExpected = isOmitSentinel(v) ? 'omit' : expectValueToDisplay(expected);
      const displayComparison = `${field} ${operator} ${displayExpected}`;
      const conditionStatement = comparisonFromPartsToJSfunc(
          actualExpr, operator, expected, knownInputNames);
      const expectedExpr = expectValueToJs(expected, knownInputNames);
      items.push(
          `  { passed: ${conditionStatement}, comparison: ${JSON.stringify(displayComparison)}, actual: ${actualExpr}, expected: ${expectedExpr}, level: ${JSON.stringify(level)} }`);
    }
  }
  return items;
};

export const appendExpectAndDebugChecks = (
    result: string,
    step: {
      expect?: ExpectMap;
      require?: ExpectMap;
      debug?: ExpectMap|true;
      report?: ReportLevel|ReportConfig;
      title?: string;
      id?: string;
    },
    resultVar: string|undefined, title: string, useExternalReport: boolean,
    actualForField: (resultVar: string, field: string) => string = outputAccessExpression,
    knownInputNames?: ReadonlySet<string>):
    string => {
  if (!resultVar) {
    return result;
  }
  // Always emit a call/http report row (even with no expect/require). Presence
  // of expects must not gate whether the step appears in the Report list —
  // `report:` still controls all / fails / none for that row.
  const softItems = buildExpectMapItems(
      step.expect, 'expect', resultVar, actualForField, knownInputNames);
  const hardItems = buildExpectMapItems(
      step.require, 'require', resultVar, actualForField, knownInputNames);
  const details = `\${JSON.stringify(${resultVar})}`;
  const reportCfg = normalizeReportConfig(step.report);
  const reportLevel = useExternalReport ? reportCfg.external : reportCfg.internal;
  const finalTitle = toTemplateWithVars(title);
  const finalDetails = toTemplateWithVars(details);
  const allItems = [...softItems, ...hardItems];
  result += '\nawait checkAbort_();\n';
  result += `{\n`;
  result += `  const __mmtExpectItems = [\n${allItems.join(',\n')}\n  ];\n`;
  result += `  const __mmtHardFailed = __mmtExpectItems.some(i => i.level === 'require' && !i.passed);\n`;
  result += `  checkExpects_(__mmtExpectItems, __mmtHardFailed ? 'assert' : 'check', '${reportLevel}', ${finalTitle}, ${finalDetails});\n`;
  result += `}\n`;

  if (step.debug) {
    const details = `\${JSON.stringify(${resultVar})}`;
    const finalTitle = toTemplateWithVars(title);
    const finalDetails = toTemplateWithVars(details);

    if (step.debug === true) {
      result += '\nawait checkAbort_();\n';
      result += `checkExpects_(Object.keys(${resultVar}).filter(k => k !== '_').map(k => ({ passed: true, comparison: k + ' = ' + JSON.stringify(${resultVar}[k]), actual: ${resultVar}[k], expected: undefined })), 'debug', 'all', ${finalTitle}, ${finalDetails});\n`;
    } else {
      const debugItems: string[] = [];
      for (const [field, val] of Object.entries(step.debug as Record<string, any>)) {
        const values = isExplicitMultiCheckArray(val) ? val : [val];
        for (const v of values) {
          const {operator, expected} = parseExpectValue(v);
          const actualExpr = actualForField(resultVar, field);
          const displayExpected = isOmitSentinel(v) ? 'omit' : expectValueToDisplay(expected);
          const displayComparison = `${field} ${operator} ${displayExpected}`;
          const conditionStatement = comparisonFromPartsToJSfunc(
              actualExpr, operator, expected, knownInputNames);
          const expectedExpr = expectValueToJs(expected, knownInputNames);
          debugItems.push(
              `  { passed: ${conditionStatement}, comparison: ${JSON.stringify(displayComparison)}, actual: ${actualExpr}, expected: ${expectedExpr} }`);
        }
      }

      result += '\nawait checkAbort_();\n';
      result += `checkExpects_([\n${debugItems.join(',\n')}\n], 'debug', 'all', ${finalTitle}, ${finalDetails});\n`;
    }
  }

  return result;
};


export const callToJSfunc = async (
    step: TestFlowCall, useExternalReport: boolean, stepIdx: number,
    importTitleMap?: Record<string, string>,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  // Guard against incomplete/partial YAML (e.g. `- call:` while the user is typing)
  // where `step.call` is null/undefined. Emit nothing so code generation doesn't crash.
  if (typeof step.call !== 'string' || !step.call.trim()) {
    return '';
  }
  let inputParams = toInputsParams(step.inputs || {}, ': ', knownInputNames);
  if (inputParams.length > 0) {
    inputParams = ' ' + inputParams + ' ';
  }

  const callName = step.call || step.title || step.id || 'call';
  const safeName = callName.replace(/[^a-zA-Z0-9_]/g, '_') || 'call';
  // Always bind a result var so every call can emit a report row (with or without expect).
  const resultVar = step.id || `_${safeName}_${stepIdx}`;
  const hoisted = !!(step.id && hoistedIds?.has(step.id));
  const callExpr = assignResultVar(resultVar, `await ${step.call}({${inputParams}});`, hoisted);

  let result = callExpr + exposeDefaultStepOutputs(resultVar);
  const title = step.title || importTitleMap?.[step.call] || step.call || step.id || 'call';
  result = appendExpectAndDebugChecks(
      result, step, resultVar, title, useExternalReport, undefined, knownInputNames);

  return result;
};

export const httpToJSfunc = async (
    step: TestFlowHttp, useExternalReport: boolean, stepIdx: number,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
  if (typeof step.http !== 'string' || !step.http.trim()) {
    return '';
  }
  // Always bind a result var so every http step can emit a report row (with or without expect).
  const resultVar = step.id || `_http_${stepIdx}`;
  const httpFunctionName = `__http_${stepIdx}`;
  const httpFunction = await apiToJSfunc({
    api: httpStepToApiData(step),
    name: httpFunctionName,
    inputs: {},
    envVars: {},
    reportOutputKeys: Object.keys(step.outputs || {}),
  }) + '\n';
  const hoisted = !!(step.id && hoistedIds?.has(step.id));
  const callExpr = assignResultVar(resultVar, `await ${httpFunctionName}({});`, hoisted);
  let result = httpFunction + callExpr;
  result += `
if (!${resultVar}._ || typeof ${resultVar}._ !== 'object') {
  ${resultVar}._ = {};
}
${resultVar}._.stepKind = 'http';${exposeDefaultStepOutputs(resultVar)}
try {
  if (typeof ${resultVar}.body === 'string') {
    ${resultVar}.body = JSON.parse(${resultVar}.body);
  }
  if (${resultVar}._ && typeof ${resultVar}._.body === 'string') {
    ${resultVar}._.body = JSON.parse(${resultVar}._.body);
  }
} catch {}`;
  const title = step.title || step.id ||
      `${resolveApiHttpMethod(step.method, step.body)} ${step.http}`;
  result = appendExpectAndDebugChecks(
      result, step, resultVar, title, useExternalReport, undefined, knownInputNames);
  return result;
};

export const varToJSfunc = (
    decl: string, step: any, rewriteOutputKeys = false,
    knownInputNames?: ReadonlySet<string>): string => {
  return Object.entries(step)
      .map(([varName, value]) => {
        const lhs = rewriteOutputKeys ? (rewriteOutputSetKey(varName) ?? varName) : varName;
        if (typeof value === 'string') {
          return `${decl}${lhs} = ${
            toTemplateValueJs(value, jsTokenOptions(knownInputNames))};`;
        } else {
          return `${decl}${lhs} = ${value};`;
        }
      })
      .join('\n');
};

export const setenvToJSfunc = (
    setenv: Record<string, any>, enabled: boolean,
    knownInputNames?: ReadonlySet<string>): string => {
  if (!enabled) {
    return '';
  }
  const entries = Object.entries(setenv || {});
  if (entries.length === 0) {
    return '';
  }
  const objEntries = entries.map(([envKey, outputKeyOrValue]) => {
    const valueExpr = typeof outputKeyOrValue === 'string' ?
        toTemplateValueJs(
            outputKeyOrValue, jsTokenOptions(knownInputNames)) :
        JSON.stringify(outputKeyOrValue);
    return `${JSON.stringify(envKey)}: ${valueExpr}`;
  });
  return `setenv_({ ${objEntries.join(', ')} });`;
};

export const runToJSfunc = (step: TestFlowRun): string => {
  const alias = step.run;
  if (!alias) {
    return '';
  }
  // startServer_ is a runtime helper that starts the imported server.
  // The alias is a variable that was assigned by the import system:
  // const mock = mock_server_;  // where mock_server_ = "/path/to/server.mmt"
  // So we emit the alias as a variable reference, not a string literal.
  return `await startServer_(${alias});`;
};

export const flowStepsToJsfunc = async (
    flow: TestFlowSteps, root: boolean, useExternalReport: boolean = !root,
    importTitleMap?: Record<string, string>, emitSetenv: boolean = root,
    hoistedIds?: Set<string>,
    knownInputNames?: ReadonlySet<string>): Promise<string> => {
      const generated: string[] = [];
      for (let idx = 0; idx < (flow ?? []).length; idx++) {
            const step = (flow ?? [])[idx];
            let stepJs: string;
            switch (getTestFlowStepType(step)) {
              case 'call':
                stepJs = await callToJSfunc(
                    step as TestFlowCall, useExternalReport, idx, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'http':
                stepJs = await httpToJSfunc(
                    step as TestFlowHttp, useExternalReport, idx, hoistedIds,
                    knownInputNames);
                break;
              case 'run':
                stepJs = runToJSfunc(step as TestFlowRun);
                break;
              case 'check':
                stepJs = checkToJSfunc(
                    (step as TestFlowCheck).check, useExternalReport, knownInputNames,
                    step as TestFlowCheck);
                break;
              case 'assert':
                stepJs = assertToJSfunc(
                    (step as TestFlowAssert).assert, useExternalReport, knownInputNames,
                    step as TestFlowAssert);
                break;
              case 'judge':
                stepJs = judgeStepToJSfunc(
                    step as TestFlowJudge, useExternalReport, idx, hoistedIds,
                    knownInputNames);
                break;
              case 'if':
                stepJs = await ifToJSfunc(
                    step as TestFlowCondition, useExternalReport, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'repeat':
                stepJs = await repeatToJSfunc(
                    step as TestFlowRepeat, useExternalReport, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'delay':
                stepJs = delayToJSfunc((step as any).delay, knownInputNames);
                break;
              case 'for':
                stepJs = await forToJSfunc(
                    step as TestFlowLoop, useExternalReport, importTitleMap,
                    hoistedIds, knownInputNames);
                break;
              case 'js':
                stepJs = (step as any).js;
                break;
              case 'print':
                {
                  const printExpr = toTemplateValueJs(
                      String((step as any).print ?? ''), jsTokenOptions(knownInputNames));
                  stepJs = root ? `console.log(${printExpr});` : `console.debug(${printExpr});`;
                }
                break;
              case 'set':
                stepJs = varToJSfunc(
                    '', (step as any).set, true, knownInputNames);
                break;
              case 'var':
                stepJs = varToJSfunc(
                    'var ', (step as any).var, false, knownInputNames);
                break;
              case 'const':
                stepJs = varToJSfunc(
                    'const ', (step as any).const, false, knownInputNames);
                break;
              case 'let':
                stepJs = varToJSfunc(
                    'let ', (step as any).let, false, knownInputNames);
                break;
              case 'setenv':
                stepJs = setenvToJSfunc(
                    (step as any).setenv, emitSetenv, knownInputNames);
                break;
              default:
                stepJs = '';
                break;
            }
            // Inject cooperative abort/pause check before each step so Stop
            // and Pause can take effect between steps.
            generated.push(stepJs ? `await checkAbort_();\n${stepJs}` : stepJs);
          }
      return generated.join('\n');
    };
