import fs from 'fs';
import path from 'path';

import * as validateMmt from 'mmt-core/util/validateMmt';
import {readBundledSample} from 'mmt-core/samples/bundledSamples';

export function validateMmtFile(filePath: string, expectedType?: string) {
  const sample = readBundledSample(filePath);
  const content = sample ?? fs.readFileSync(filePath, 'utf8');
  return validateMmt.validateMmtContent(content, filePath, expectedType);
}

export function resolveValidatePath(file: string, cwd = process.cwd()): string {
  return path.isAbsolute(file) ? file : path.resolve(cwd, file);
}
