/**
 * Build the same run inputs the CLI uses: nearest env file, presets, suite
 * environment, project-root imports, and certificate / HTTP settings.
 */
import {resolveHostRunEnv} from 'mmt-core/runner/hostRunSetup';
import {
  findNearestEnvFileSync,
  findProjectRootSync,
  isProjectRootImport,
  resolveProjectRootImport,
} from 'mmt-core/util/fileHelper';
import {isBundledSamplePath, readBundledSample} from 'mmt-core/samples/bundledSamples';
import type {NetworkConfig} from 'mmt-core/data/NetworkData';
import type {BinaryFileLoader, FileLoader} from 'mmt-core/runner/runConfig';
import fs from 'fs';
import path from 'path';

export interface McpRunSetup {
  envvar: Record<string, any>;
  manualEnvvars: Record<string, any>;
  envvarFilePath?: string;
  projectRoot?: string;
  networkConfig?: NetworkConfig;
  fileLoader: FileLoader;
  binaryFileLoader: BinaryFileLoader;
  fileStamp: (requestedPath: string) => Promise<string>;
}

async function readText(filePath: string): Promise<string> {
  const sample = readBundledSample(filePath);
  if (sample !== undefined) {
    return sample;
  }
  return fs.readFileSync(filePath, 'utf8');
}

function findProjectRoot(startPath: string): string | undefined {
  return findProjectRootSync(startPath, fs.existsSync, path.dirname, path.join) ?? undefined;
}

/** Nearest multimeter.mmt, else env.mmt, walking up from the file's directory. */
export function findNearestEnvFile(startPath: string): string | undefined {
  return findNearestEnvFileSync(
      startPath, fs.existsSync, path.dirname, path.join,
      (candidate) => fs.statSync(candidate).isDirectory());
}

function resolveExistingPath(requested: string, bases: string[]): string {
  if (path.isAbsolute(requested)) {
    return path.normalize(requested);
  }
  for (const base of bases) {
    const candidate = path.resolve(base, requested);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.resolve(bases[0] || process.cwd(), requested);
}

function createRunFileLoader(baseDir: string, projectRoot: string | undefined): FileLoader {
  return async (requestedPath: string): Promise<string> => {
    const sample = readBundledSample(requestedPath);
    if (sample !== undefined) {
      return sample;
    }
    const resolved = resolveRunPath(requestedPath, baseDir, projectRoot);
    const resolvedSample = readBundledSample(resolved);
    if (resolvedSample !== undefined) {
      return resolvedSample;
    }
    if (!fs.existsSync(resolved)) {
      return '';
    }
    return fs.readFileSync(resolved, 'utf8');
  };
}

function resolveRunPath(requestedPath: string, baseDir: string, projectRoot: string | undefined): string {
  if (isBundledSamplePath(requestedPath)) {
    return requestedPath.trim();
  }
  if (isProjectRootImport(requestedPath) && projectRoot) {
    return resolveProjectRootImport(requestedPath, projectRoot);
  }
  if (path.isAbsolute(requestedPath)) {
    return path.normalize(requestedPath);
  }
  return path.resolve(baseDir, requestedPath);
}

export async function buildMcpRunSetup(params: {
  filePath: string;
  workspaceRoot?: string;
  envFile?: string;
  preset?: string | string[];
  env?: Record<string, string | number | boolean>;
  logger: (level: string, message: string) => void;
}): Promise<McpRunSetup> {
  const sampleText = readBundledSample(params.filePath);
  const filePath = sampleText !== undefined ? String(params.filePath).trim() : params.filePath;
  const dir = sampleText !== undefined ?
      path.resolve(params.workspaceRoot || process.cwd()) :
      path.dirname(filePath);
  const rawText = sampleText ?? fs.readFileSync(filePath, 'utf8');
  const manualEnvvars = {...(params.env || {})};
  const projectRoot = findProjectRoot(
      sampleText !== undefined ? path.join(dir, 'run.mmt') : filePath);
  const workspaceRoot = params.workspaceRoot ?
      path.resolve(params.workspaceRoot) :
      undefined;

  const autoEnvFile = params.envFile ? undefined : findNearestEnvFile(dir);
  let resolvedEnvFile: string | undefined;
  if (params.envFile || autoEnvFile) {
    const requested = params.envFile ? String(params.envFile) : String(autoEnvFile);
    resolvedEnvFile = resolveExistingPath(requested, [
      process.cwd(),
      dir,
      ...(workspaceRoot ? [workspaceRoot] : []),
    ]);
  }

  const fileLoader = createRunFileLoader(dir, projectRoot);
  const hostEnv = await resolveHostRunEnv({
    rawText,
    filePath,
    projectRoot,
    envFilePath: resolvedEnvFile,
    envFileRequired: Boolean(params.envFile),
    preset: params.preset,
    manualEnvvars,
    fileLoader: async (requestedPath: string) => {
      const sample = readBundledSample(requestedPath);
      if (sample !== undefined) {
        return sample;
      }
      try {
        return await readText(requestedPath);
      } catch {
        return fileLoader(requestedPath);
      }
    },
    readBinary: async (resolvedPath: string) => fs.promises.readFile(resolvedPath),
    processEnv: process.env,
    logger: params.logger,
    cliOverridesSuiteEnv: true,
  });
  const envvar = hostEnv.envvar;
  const envvarFilePath = hostEnv.envvarFilePath;
  const networkConfig = hostEnv.networkConfig;
  const binaryFileLoader: BinaryFileLoader = async (requestedPath: string) => {
    const sample = readBundledSample(requestedPath) ??
        readBundledSample(resolveRunPath(requestedPath, dir, projectRoot));
    if (sample !== undefined) {
      return Buffer.from(sample, 'utf8');
    }
    return fs.promises.readFile(resolveRunPath(requestedPath, dir, projectRoot));
  };
  const fileStamp = async (requestedPath: string): Promise<string> => {
    const resolved = resolveRunPath(requestedPath, dir, projectRoot);
    const sample = readBundledSample(requestedPath) ?? readBundledSample(resolved);
    if (sample !== undefined) {
      return `sample:${sample.length}`;
    }
    try {
      const stat = fs.statSync(resolved);
      return `${stat.size}:${stat.mtimeMs}`;
    } catch {
      return 'missing';
    }
  };

  return {
    envvar,
    manualEnvvars,
    envvarFilePath,
    projectRoot,
    networkConfig,
    fileLoader,
    binaryFileLoader,
    fileStamp,
  };
}
