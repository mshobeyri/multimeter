import {yamlToAPIStrict} from '../parse/apiParsePack';
import {fileType} from '../jser/JSerHelper';
import {yamlToTestStrict} from '../parse/testParsePack';
import {yamlToSuite} from '../parse/suiteParsePack';
import {yamlToEnv} from '../parse/envParsePack';
import {yamlToLoadTest} from '../parse/loadtestParsePack';
import {yamlToDoc} from '../parse/docParsePack';
import {loadMockFromYaml} from '../parse/mockParsePack';
import {yamlToJudgeStrict} from '../parse/judgeParsePack';
import parseYaml from '../parse/markupConvertor';

export interface ValidateMmtResult {
  valid: boolean;
  detectedType: string|null;
  errors: string[];
}

function validateDoc(content: string): void {
  const doc = parseYaml(content) as any;
  if (!doc || typeof doc !== 'object' || doc.type !== 'doc') {
    throw new Error('Not a doc document');
  }
  const sources = Array.isArray(doc.sources) ? doc.sources.filter((item: unknown) => String(item || '').trim()) : [];
  const services = Array.isArray(doc.services) ? doc.services : [];
  if (sources.length === 0 && services.length === 0) {
    throw new Error('Doc.sources or Doc.services must list at least one API');
  }
  yamlToDoc(content);
}

function validateServer(content: string): void {
  const loaded = loadMockFromYaml(content);
  const errors = (loaded.errors || [])
      .filter(error => !error.severity || error.severity === 'error')
      .map(error => error.message)
      .filter(Boolean);
  if (!loaded.data) {
    throw new Error(errors[0] || 'Not a server document');
  }
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
}

function validateReport(content: string): void {
  const doc = parseYaml(content) as any;
  if (!doc || typeof doc !== 'object' || doc.type !== 'report') {
    throw new Error('Not a report document');
  }
}

export function validateMmtContent(
    content: string, filePath?: string,
    expectedType?: string): ValidateMmtResult {
  const detectedType = fileType(filePath || '', content);
  if (expectedType && detectedType && detectedType !== expectedType) {
    return {
      valid: false,
      detectedType,
      errors: [`Expected type "${expectedType}" but detected "${detectedType}"`],
    };
  }
  const type = expectedType || detectedType;
  try {
    if (type === 'api') {
      yamlToAPIStrict(content);
    } else if (type === 'test' || !type) {
      yamlToTestStrict(content);
    } else if (type === 'suite') {
      yamlToSuite(content);
    } else if (type === 'env') {
      yamlToEnv(content);
    } else if (type === 'loadtest') {
      yamlToLoadTest(content);
    } else if (type === 'doc') {
      validateDoc(content);
    } else if (type === 'server') {
      validateServer(content);
    } else if (type === 'judge') {
      yamlToJudgeStrict(content);
    } else if (type === 'report') {
      validateReport(content);
    } else {
      return {
        valid: false,
        detectedType,
        errors: [`Validation for type "${type}" is not implemented yet`],
      };
    }
    return {valid: true, detectedType: type || detectedType, errors: []};
  } catch (error: any) {
    const message = error?.message || String(error);
    return {
      valid: false,
      detectedType,
      errors: message.split('\n').filter(Boolean),
    };
  }
}
