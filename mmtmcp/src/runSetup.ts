/**
 * Build the same run inputs the CLI uses: nearest env file, presets, suite
 * environment, project-root imports, and certificate / HTTP settings.
 */
import {
  mergeEnv,
  normalizePresetNames,
  resolveDefaultEnvVariables,
  resolveDocumentEnvVars,
  resolvePresetsEnv,
} from 'mmt-core/runner/runConfig';
import {processDataImportsInYaml} from 'mmt-core/convert/dataImportProcessor';
import parseYaml from 'mmt-core/parse/markupConvertor';
import {
  findProjectRootSync,
  isProjectRootImport,
  resolveCertFilePath,
  resolveProjectRootImport,
} from 'mmt-core/util/fileHelper';
import {isBundledSamplePath, readBundledSample} from 'mmt-core/samples/bundledSamples';
import {
  DEFAULT_NETWORK_CONFIG,
  resolvePassphrase,
} from 'mmt-core/data/NetworkData';
import type {EnvCertificateSettings, EnvSetting, NetworkConfig} from 'mmt-core/data/NetworkData';
import type {BinaryFileLoader, FileLoader} from 'mmt-core/runner/runConfig';
import fs from 'fs';
import path from 'path';

const VALID_HTTP_VERSIONS = new Set(['auto', '1', '1.1', '2']);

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

interface EnvDocResult {
  variables?: Record<string, any>;
  presets?: Record<string, any>;
  certificates?: EnvCertificateSettings;
  setting?: EnvSetting;
}

function parseEnvSetting(raw: any): EnvSetting | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const http: NonNullable<EnvSetting['http']> = {};
  const httpRaw = raw.http;
  if (httpRaw && typeof httpRaw === 'object' && !Array.isArray(httpRaw)) {
    if (typeof httpRaw.version === 'string' && VALID_HTTP_VERSIONS.has(httpRaw.version.trim())) {
      http.version = httpRaw.version.trim();
    }
    if (typeof httpRaw.timeout === 'number' &&
        Number.isFinite(httpRaw.timeout) &&
        httpRaw.timeout >= 0) {
      http.timeout = httpRaw.timeout;
    }
  }
  return Object.keys(http).length > 0 ? {http} : undefined;
}

async function readText(filePath: string): Promise<string> {
  const sample = readBundledSample(filePath);
  if (sample !== undefined) {
    return sample;
  }
  return fs.readFileSync(filePath, 'utf8');
}

async function loadEnvDoc(
    envPath: string, projectRoot?: string, required = false): Promise<EnvDocResult> {
  try {
    const txt = await readText(envPath);
    const processed = await processDataImportsInYaml({
      rawText: txt,
      filePath: envPath,
      projectRoot,
      fileLoader: async (requested: string) => readText(requested),
    });
    const data = parseYaml(processed) as any;
    if (!data || typeof data !== 'object') {
      if (required) {
        throw new Error(`Env file is not a valid env document: ${envPath}`);
      }
      return {};
    }
    if (data.type && String(data.type) !== 'env') {
      if (required) {
        throw new Error(`Env file is not type env: ${envPath}`);
      }
      return {};
    }
    return {
      variables: data.variables || {},
      presets: data.presets || {},
      certificates: data.certificates || undefined,
      setting: parseEnvSetting(data.setting),
    };
  } catch (error) {
    if (required) {
      if (error instanceof Error && /Env file/.test(error.message)) {
        throw error;
      }
      throw new Error(`Env file not found: ${envPath}`);
    }
    return {};
  }
}

function findProjectRoot(startPath: string): string | undefined {
  return findProjectRootSync(startPath, fs.existsSync, path.dirname, path.join) ?? undefined;
}

/** Nearest multimeter.mmt, else env.mmt, walking up from the file's directory. */
export function findNearestEnvFile(startPath: string): string | undefined {
  let currentDir = fs.statSync(startPath).isDirectory() ? startPath : path.dirname(startPath);
  const visited = new Set<string>();
  while (currentDir && !visited.has(currentDir)) {
    visited.add(currentDir);
    for (const fileName of ['multimeter.mmt', 'env.mmt']) {
      const candidate = path.join(currentDir, fileName);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      break;
    }
    currentDir = parentDir;
  }
  return undefined;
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

function getCaPath(certSettings: EnvCertificateSettings | undefined): string {
  const serverCa = certSettings?.server_ca;
  if (typeof serverCa === 'string') {
    return serverCa;
  }
  if (serverCa?.path) {
    return serverCa.path;
  }
  return serverCa?.paths?.find(pathValue => !!pathValue) || '';
}

function buildNetworkConfigFromEnv(
    certSettings: EnvCertificateSettings | undefined,
    envFileDir: string,
    envVars: Record<string, any> | undefined,
    setting: EnvSetting | undefined,
    logger: (level: string, message: string) => void): NetworkConfig {
  const timeout = typeof setting?.http?.timeout === 'number' &&
      Number.isFinite(setting.http.timeout) &&
      setting.http.timeout >= 0 ?
    setting.http.timeout :
    DEFAULT_NETWORK_CONFIG.timeout;
  const httpVersion = typeof setting?.http?.version === 'string' &&
      VALID_HTTP_VERSIONS.has(setting.http.version.trim()) ?
    setting.http.version.trim() :
    DEFAULT_NETWORK_CONFIG.httpVersion;
  if (!certSettings) {
    return {...DEFAULT_NETWORK_CONFIG, httpVersion, timeout};
  }

  let caCertData: Buffer | undefined = undefined;
  const caPath = getCaPath(certSettings);
  const caEnabled = !!caPath;
  if (caPath) {
    try {
      caCertData = fs.readFileSync(resolveCertFilePath(caPath, {baseDir: envFileDir}));
    } catch (error) {
      logger('warn', `Failed to load CA certificate from ${caPath}: ${error}`);
    }
  }

  const clients = (certSettings.clients || []).map((client, idx) => {
    let certData: Buffer | undefined = undefined;
    let keyData: Buffer | undefined = undefined;
    let pfxData: Buffer | undefined = undefined;
    const crtSrc = client.cert || '';
    const keySrc = client.key || '';
    const pfxSrc = client.pfx || '';
    if (pfxSrc) {
      try {
        pfxData = fs.readFileSync(resolveCertFilePath(pfxSrc, {baseDir: envFileDir}));
      } catch (error) {
        logger('warn', `Failed to load PFX for ${client.host || 'unknown'}: ${error}`);
      }
    } else if (crtSrc && keySrc) {
      try {
        certData = fs.readFileSync(resolveCertFilePath(crtSrc, {baseDir: envFileDir}));
        keyData = fs.readFileSync(resolveCertFilePath(keySrc, {baseDir: envFileDir}));
      } catch (error) {
        logger('warn', `Failed to load client certificate for ${client.host || 'unknown'}: ${error}`);
      }
    }
    const passphrase = resolvePassphrase(
        client.passphrase_plain, client.passphrase_env, envVars, process.env);
    return {
      id: `client-${idx}`,
      name: client.name || '',
      host: client.host || '*',
      passphrase_plain: passphrase,
      certData,
      keyData,
      pfxData,
      enabled: true,
    };
  });

  return {
    ca: {enabled: caEnabled, certPath: caPath, certPaths: caPath ? [caPath] : undefined, certData: caCertData},
    clients,
    sslValidation: true,
    allowSelfSigned: false,
    httpVersion,
    timeout,
    autoFormat: false,
  };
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
  const presetNames = normalizePresetNames(params.preset);
  const projectRoot = findProjectRoot(
      sampleText !== undefined ? path.join(dir, 'run.mmt') : filePath);
  const workspaceRoot = params.workspaceRoot ?
      path.resolve(params.workspaceRoot) :
      undefined;

  let suiteEnvConfig: {preset?: string; file?: string; variables?: Record<string, unknown>} | undefined;
  try {
    const parsed = parseYaml(rawText) as any;
    if (parsed && parsed.type === 'suite' && parsed.environment) {
      suiteEnvConfig = parsed.environment;
    }
  } catch {
    // Not a suite, or YAML the runner will reject on its own.
  }

  let envvar: Record<string, any> = mergeEnv({manualEnvvars});
  let envvarFilePath: string | undefined;
  let networkConfig: NetworkConfig | undefined;
  let envFileDir = dir;

  const autoEnvFile = params.envFile ? undefined : findNearestEnvFile(dir);
  if (params.envFile || autoEnvFile) {
    const requested = params.envFile ? String(params.envFile) : String(autoEnvFile);
    const resolved = resolveExistingPath(requested, [
      process.cwd(),
      dir,
      ...(workspaceRoot ? [workspaceRoot] : []),
    ]);
    envFileDir = path.dirname(resolved);
    envvarFilePath = resolved;
    const doc = await loadEnvDoc(
        resolved, findProjectRoot(resolved), Boolean(params.envFile));
    const defaultEnv = resolveDefaultEnvVariables(doc.variables);
    const presetEnv = resolvePresetsEnv(doc, presetNames);
    envvar = mergeEnv({baseEnv: defaultEnv, envvar: presetEnv, manualEnvvars});
    if (doc.certificates || doc.setting) {
      networkConfig = buildNetworkConfigFromEnv(
          doc.certificates, envFileDir, envvar, doc.setting, params.logger);
    }
  }

  if (suiteEnvConfig) {
    envvar = await resolveDocumentEnvVars({
      documentEnv: suiteEnvConfig,
      filePath,
      projectRoot,
      baseEnvVars: envvar,
      manualEnvvars,
      fileLoader: createRunFileLoader(dir, projectRoot),
      logger: params.logger,
      cliOverridesSuiteEnv: true,
    });
  }

  const fileLoader = createRunFileLoader(dir, projectRoot);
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
