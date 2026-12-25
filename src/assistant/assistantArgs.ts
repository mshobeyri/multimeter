import {RunJSCodeContext} from 'mmt-core/runner/jsRunner';
import * as runConfig from 'mmt-core/runner/runConfig';
const {normalizePresetNames, resolveEnvFromDoc, mergeEnv} = runConfig;
import {findProjectRootSync, isProjectRootImport, resolveProjectRootImport} from 'mmt-core/util/fileHelper';
import {resolveHostSuiteParallel} from 'mmt-core/suite/suiteParallel';

import type {FileLoader, RunFileOptions} from 'mmt-core/runner/runConfig';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import * as vscode from 'vscode';
import YAML from 'yaml';
import {logToOutput} from '../mmtAPI/run';
import {stampFile} from '../mmtAPI/suiteHierarchyCache';
import {resolveWorkspaceEnvMap} from 'mmt-core/env/workspaceEnvVars';
import {readBundledSample} from 'mmt-core/samples/bundledSamples';

type AnyOpts = Record<string, any>;

export interface ParsedAssistantRun {
  runFileOptions: RunFileOptions&{
    fileLoader: FileLoader;
    jsRunner: (context: RunJSCodeContext) => Promise<void>;
  };
  outFile?: string;
  printJs: boolean;
}

function coerceValue(v: string): any {
  const t = (v ?? '').trim();
  if (/^(true|false)$/i.test(t)) {
    return /^true$/i.test(t);
  }
  if (/^[-+]?\d+$/.test(t)) {
    return Number(t);
  }
  if (/^[-+]?\d*\.\d+$/.test(t)) {
    return Number(t);
  }
  if ((t.startsWith('"') && t.endsWith('"')) ||
      (t.startsWith('\'') && t.endsWith('\''))) {
    return t.slice(1, -1);
  }
  return t;
}

function parsePairs(list: string[]|undefined): Record<string, any> {
  const out: Record<string, any> = {};
  const arr = Array.isArray(list) ? list : [];
  for (let i = 0; i < arr.length; i++) {
    const token = arr[i] ?? '';
    const eq = token.indexOf('=');
    if (eq > 0) {
      const k = token.slice(0, eq).trim();
      const v = token.slice(eq + 1);
      if (k) {
        out[k] = coerceValue(v);
      }
    } else if (i + 1 < arr.length) {
      const k = token.trim();
      const v = arr[++i];
      if (k) {
        out[k] = coerceValue(v);
      }
    }
  }
  return out;
}

export async function parseAssistantRunArgs(
    projectRoot: string, rawPrompt: string,
    context: vscode.ExtensionContext): Promise<ParsedAssistantRun> {
  const tokens =
      (rawPrompt || '').match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const unquote = (s: string) => s.replace(/^["']|["']$/g, '');

  const takeFlag = (name: string, short?: string) => tokens.some(
      (t: string) => t === `--${name}` || (short && t === `-${short}`));
  const findOpt = (name: string, short?: string) => {
    const pref = `--${name}`;
    const shortPref = short ? `-${short}` : undefined;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.startsWith(pref + '=')) {
        return unquote(t.slice(pref.length + 1));
      }
      if (t === pref && i + 1 < tokens.length) {
        return unquote(tokens[i + 1]);
      }
      if (shortPref) {
        if (t.startsWith(shortPref + '=')) {
          return unquote(t.slice(shortPref.length + 1));
        }
        if (t === shortPref && i + 1 < tokens.length) {
          return unquote(tokens[i + 1]);
        }
      }
    }
    return undefined;
  };
  const collectList = (name: string, short?: string): string[] => {
    const out: string[] = [];
    const pref = `--${name}`;
    const shortPref = short ? `-${short}` : undefined;

    const consumeValueTokens = (startIdx: number): number => {
      if (startIdx >= tokens.length) {
        return startIdx;
      }
      const first = unquote(tokens[startIdx]);
      out.push(first);
      if (first.includes('=')) {
        return startIdx;
      }
      const nextIdx = startIdx + 1;
      if (nextIdx < tokens.length) {
        const candidate = tokens[nextIdx];
        if (!candidate.startsWith('-')) {
          out.push(unquote(candidate));
          return nextIdx;
        }
      }
      return startIdx;
    };

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === pref) {
        i = consumeValueTokens(i + 1);
      } else if (t.startsWith(pref + '=')) {
        out.push(unquote(t.slice(pref.length + 1)));
      } else if (shortPref && t === shortPref) {
        i = consumeValueTokens(i + 1);
      } else if (shortPref && t.startsWith(shortPref + '=')) {
        out.push(unquote(t.slice(shortPref.length + 1)));
      }
    }
    return out;
  };
  const collectSingleValueList = (name: string, short?: string): string[] => {
    const out: string[] = [];
    const pref = `--${name}`;
    const shortPref = short ? `-${short}` : undefined;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === pref || (shortPref && t === shortPref)) {
        if (i + 1 < tokens.length) {
          out.push(unquote(tokens[i + 1]));
        }
      } else if (t.startsWith(pref + '=')) {
        out.push(unquote(t.slice(pref.length + 1)));
      } else if (shortPref && t.startsWith(shortPref + '=')) {
        out.push(unquote(t.slice(shortPref.length + 1)));
      }
    }
    return out;
  };

  const argFile = tokens.find((t: string) => !t.startsWith('-')) || '';
  const relPath = unquote(argFile);
  if (!relPath) {
    throw new Error(
        'Usage: /run <file> [-i key=val ...] [-e key=val ...] [-F env-file] [-P preset ...] [-x name|#index] [--print-js]');
  }
  const fileUri = vscode.Uri.file(
      path.isAbsolute(relPath) ? relPath : path.join(projectRoot, relPath));
  const dir = path.dirname(fileUri.fsPath);
  const detectedProjectRoot = findProjectRootSync(fileUri.fsPath, fs.existsSync, path.dirname, path.join) ?? undefined;
  const data = await vscode.workspace.fs.readFile(fileUri);
  const rawText = Buffer.from(data).toString('utf8');

  const manualInputs = parsePairs(collectList('input', 'i'));
  const manualEnvvars = parsePairs(collectList('env', 'e'));
  const exampleOptRaw = findOpt('example', 'x');
  let exampleIndexOpt: number|undefined = undefined;
  let exampleNameOpt: string|undefined = undefined;
  if (typeof exampleOptRaw === 'string' && exampleOptRaw.trim()) {
    const trimmed = exampleOptRaw.trim();
    const numeric = trimmed.match(/^#?(\d+)$/);
    if (numeric) {
      const parsed = Number(numeric[1]);
      exampleIndexOpt = parsed > 0 ? parsed - 1 : 0;
    } else {
      exampleNameOpt = trimmed;
    }
  }

  const envFile = findOpt('environment-file', 'F') || findOpt('env-file');
  const presetNames = normalizePresetNames(collectSingleValueList('preset', 'P'));
  let envvar: Record<string, any>|undefined = undefined;
  let envFilePath: string|undefined;
  if (envFile) {
    let p =
        path.isAbsolute(envFile) ? envFile : path.join(projectRoot, envFile);
    if (!fs.existsSync(p)) {
      const alt = path.isAbsolute(envFile) ? envFile : path.join(dir, envFile);
      if (fs.existsSync(alt)) {
        p = alt;
      }
    }
    if (!fs.existsSync(p)) {
      throw new Error(`Env file not found: ${p}`);
    }
    const envData = await vscode.workspace.fs.readFile(vscode.Uri.file(p));
    const doc = YAML.parse(Buffer.from(envData).toString('utf8')) as any;
    if (!doc || typeof doc !== 'object' || (doc.type && String(doc.type) !== 'env')) {
      throw new Error(`Env file is not type env: ${p}`);
    }
    const variables = doc?.variables || {};
    const presets = doc?.presets || {};
    envvar = resolveEnvFromDoc({
      doc: {variables, presets},
      presetName: presetNames.length ? presetNames : undefined,
      manualEnvvars,
    });
    envFilePath = p;
  } else {
    envvar = mergeEnv({envvar: undefined, manualEnvvars});
  }

  const vscodeEnvState =
      context.workspaceState.get<any>('multimeter.environment.storage', []);
  const vscodeEnv = resolveWorkspaceEnvMap(
      Array.isArray(vscodeEnvState) ? vscodeEnvState : []);

  let mergedBaseEnv = mergeEnv({baseEnv: vscodeEnv, envvar});
  let suiteEnv: any;
  try {
    const parsed = YAML.parse(rawText) as any;
    if (parsed && parsed.type === 'suite' && parsed.environment) {
      suiteEnv = parsed.environment;
    }
  } catch {
    // The runner reports invalid suite YAML.
  }
  if (suiteEnv) {
    mergedBaseEnv = await runConfig.resolveDocumentEnvVars({
      documentEnv: suiteEnv,
      filePath: fileUri.fsPath,
      projectRoot: detectedProjectRoot,
      baseEnvVars: mergedBaseEnv,
      manualEnvvars,
      fileLoader: async (requested: string) => {
        const sample = readBundledSample(requested);
        if (sample !== undefined) {
          return sample;
        }
        const abs = path.isAbsolute(requested) ?
            requested :
            path.join(path.dirname(fileUri.fsPath), requested);
        return fs.readFileSync(abs, 'utf8');
      },
      logger: () => {},
      cliOverridesSuiteEnv: false,
    });
  }

  const runFileOptions: ParsedAssistantRun['runFileOptions'] = {
    file: rawText,
    fileType: 'raw',
    filePath: fileUri.fsPath,
    exampleIndex: exampleIndexOpt,
    exampleName: exampleNameOpt,
    manualInputs,
    envvar: mergedBaseEnv,
    envvarFilePath: envFilePath,
    processEnv: process.env,
    manualEnvvars,
    fileLoader: async (p: string) => {
      const sample = readBundledSample(p);
      if (sample !== undefined) {
        return sample;
      }
      let abs: string;
      if (isProjectRootImport(p) && detectedProjectRoot) {
        abs = resolveProjectRootImport(p, detectedProjectRoot);
      } else {
        abs = path.isAbsolute(p) ? p : path.join(dir, p);
      }
      const resolvedSample = readBundledSample(abs);
      if (resolvedSample !== undefined) {
        return resolvedSample;
      }
      try {
        const buf = await vscode.workspace.fs.readFile(vscode.Uri.file(abs));
        return Buffer.from(buf).toString('utf8');
      } catch {
        return '';
      }
    },
    fileStamp: async (p: string) => {
      const sample = readBundledSample(p);
      if (sample !== undefined) {
        return `${p}:sample:${sample.length}`;
      }
      let abs: string;
      if (isProjectRootImport(p) && detectedProjectRoot) {
        abs = resolveProjectRootImport(p, detectedProjectRoot);
      } else {
        abs = path.isAbsolute(p) ? p : path.join(dir, p);
      }
      return stampFile(abs);
    },
    binaryFileLoader: async (p: string) => {
      const sample = readBundledSample(p);
      if (sample !== undefined) {
        return Buffer.from(sample, 'utf8');
      }
      let abs: string;
      if (isProjectRootImport(p) && detectedProjectRoot) {
        abs = resolveProjectRootImport(p, detectedProjectRoot);
      } else {
        abs = path.isAbsolute(p) ? p : path.join(dir, p);
      }
      const resolvedSample = readBundledSample(abs);
      if (resolvedSample !== undefined) {
        return Buffer.from(resolvedSample, 'utf8');
      }
      const buf = await vscode.workspace.fs.readFile(vscode.Uri.file(abs));
      return Buffer.from(buf);
    },
    projectRoot: detectedProjectRoot,
    jsRunner: async () => {},
    logger: logToOutput,
    reporter: (...args: any[]) => {},
    suiteParallel: resolveHostSuiteParallel(() => os.cpus().length),
  };

  return {
    runFileOptions,
    outFile: findOpt('out', 'o'),
    printJs: takeFlag('print-js', 'p'),
  };
}
