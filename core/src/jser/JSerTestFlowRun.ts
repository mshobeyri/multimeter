import {indentLines} from './JSerHelper';
import {TestData, TestFlowStages} from '../data/TestData';
import {
  collectCallHttpIds,
  randomName,
} from './JSerTestFlowShared';
import {
  conditionalStatementToJSfunc,
} from './JSerTestFlowCompare';
import {
  flowStepsToJsfunc,
} from './JSerTestFlowSteps';


export const flowStagesToJsfunc = async (
    flow: TestFlowStages, root: boolean, useExternalReport: boolean = !root,
  importTitleMap?: Record<string, string>, emitSetenv: boolean = root,
  knownInputNames?: ReadonlySet<string>): Promise<string> => {
      if (!Array.isArray(flow) || flow.length === 0) {
        return '';
      };

      // Hoist call/http step ids to the test function scope so ${id.field}
      // works across stages and nested if/for/repeat. Stage bodies assign
      // into those lets inside each promise (no ids_ map). Parallel stages
      // are async IIFEs on one JS thread — writes do not tear. Cross-stage
      // *reads* still require `after`. Duplicate ids last-write-wins.
      const hoistedIds = new Set<string>();
      for (const stage of flow) {
        for (const id of collectCallHttpIds(stage.steps ?? [])) {
          hoistedIds.add(id);
        }
      }

      // Map stage name to its code and dependencies
      const stageMap = new Map < string, {
        code: string;
        dependsOn?: string[]
      }
      > ();

      for (const stage of flow) {
        const stageName = stage.id || randomName();
        const dependsOn = Array.isArray(stage.after) ? stage.after :
            stage.after                              ? [stage.after] :
                                                            [];
        // Build stage code with optional early-return condition
        let code = '';
        if (stage.condition && String(stage.condition).trim().length > 0) {
          const cond = conditionalStatementToJSfunc(
              String(stage.condition), knownInputNames);
          code += `if (!(${cond})) {\n  return;\n}\n`;
        }
        code += await flowStepsToJsfunc(
            stage.steps ?? [], root, useExternalReport, importTitleMap, emitSetenv,
            hoistedIds, knownInputNames);
        stageMap.set(stageName, {code, dependsOn});
      }

      // Validate that all `after` dependencies reference existing stage IDs
      const allStageIds = new Set(stageMap.keys());
      for (const [stageName, stage] of stageMap) {
        if (stage.dependsOn) {
          for (const dep of stage.dependsOn) {
            if (!allStageIds.has(dep)) {
              throw new Error(
                  `Stage "${stageName}": after references "${dep}" which is not a valid stage id`);
            }
          }
        }
      }

      // Helper to generate code for each stage with dependency handling
      const generated: string[] = [];

      // Hoist call step IDs to the outer scope so dependent stages can
      // access results from earlier stages (e.g. condition: ${doLogin.status_code} == 200).
      for (const id of hoistedIds) {
        generated.push(`let ${id};`);
      }

      const launched = new Set<string>();
      const processed = new Set<string>();

      function genStage(stageName: string) {
        if (processed.has(stageName)) {
          return;
        }
        const stage = stageMap.get(stageName);
        if (!stage) {
          return;
        }
        // Ensure dependencies are processed first
        if (stage.dependsOn && stage.dependsOn.length > 0) {
          for (const dep of stage.dependsOn) {
            genStage(dep);
          }
          // Wait for dependencies before launching this stage
          generated.push(`await Promise.all([${
              stage.dependsOn.map(dep => `${dep}Promise`).join(', ')}]);`);
        }
        // Launch this stage as a promise
        generated.push(`const ${stageName}Promise = (async () => {${
            indentLines(stage.code)}})();`);
        launched.add(stageName);
        processed.add(stageName);
      }

      // Launch all stages
      for (const stageName of stageMap.keys()) {
        genStage(stageName);
      }

      // Wait for all launched stages to finish
      generated.push(`await Promise.all([${
          Array.from(launched).map(name => `${name}Promise`).join(', ')}]);`);

      return generated.join('\n');
    };

export const flowToJsFunc = async (testData: TestData, root: boolean, useExternalReport: boolean = !root, importTitleMap?: Record<string, string>, emitSetenv: boolean = root, knownInputNames?: ReadonlySet<string>): Promise<string> => {
  let flow = '';
  if (Array.isArray(testData.stages) && testData.stages.length > 0) {
    flow += await flowStagesToJsfunc(
        testData.stages, root, useExternalReport, importTitleMap, emitSetenv,
        knownInputNames);
  } else if (Array.isArray(testData.steps) && testData.steps.length > 0) {
    // Same high-scope lets as stages: ids stay reachable from later steps,
    // js, and after leaving if/for/repeat blocks.
    const hoistedIds = new Set(collectCallHttpIds(testData.steps));
    for (const id of hoistedIds) {
      flow += `let ${id};\n`;
    }
    flow += await flowStepsToJsfunc(
        testData.steps, root, useExternalReport, importTitleMap, emitSetenv,
        hoistedIds, knownInputNames);
  }
  return flow;
};