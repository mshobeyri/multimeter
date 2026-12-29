import {PreparedRun} from './runCommon';
import {yamlToSuite} from '../parse/suiteParsePack';

export function prepareSuiteRun(
    rawText: string, manualInputs: Record<string, any>): Partial<PreparedRun> {
  const suite = yamlToSuite(rawText);
  return {
    title: suite.title,
    inputsUsed: manualInputs,
  };
}
