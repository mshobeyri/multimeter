/**
 * Shared host run setup: env document loading, preset merge, suite
 * environment, and certificate network config. Hosts inject file access
 * and path resolution.
 */
import {LogLevel} from '../data/CommonData';
import type {SuiteEnvironment} from '../data/SuiteData';
import {
  DEFAULT_NETWORK_CONFIG,
  resolvePassphrase,
} from '../data/NetworkData';
import type {
  EnvCertificateSettings,
  EnvSetting,
  NetworkConfig,
} from '../data/NetworkData';
import {processDataImportsInYaml} from '../convert/dataImportProcessor';
import parseYaml from '../parse/markupConvertor';
import {dirnamePath, resolveCertFilePath} from '../util/fileHelper';
import type {FileLoader} from '../jser/JSerFileLoader';
import {
  mergeEnv,
  normalizePresetNames,
  resolveDefaultEnvVariables,
  resolveDocumentEnvVars,
  resolvePresetsEnv,
} from './runConfig';

const VALID_HTTP_VERSIONS = new Set(['auto', '1', '1.1', '2']);

export interface EnvDocResult {
  variables?: Record<string, any>;
  presets?: Record<string, any>;
  certificates?: EnvCertificateSettings;
  setting?: EnvSetting;
}

export function parseEnvSetting(raw: any): EnvSetting|undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const http: NonNullable<EnvSetting['http']> = {};
  const httpRaw = raw.http;
  if (httpRaw && typeof httpRaw === 'object' && !Array.isArray(httpRaw)) {
    if (typeof httpRaw.version === 'string' &&
        VALID_HTTP_VERSIONS.has(httpRaw.version.trim())) {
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

export async function loadEnvDocument(params: {
  envPath: string;
  projectRoot?: string;
  required?: boolean;
  fileLoader: FileLoader;
}): Promise<EnvDocResult> {
  const {envPath, projectRoot, required = false, fileLoader} = params;
  try {
    const txt = await fileLoader(envPath);
    if (!txt) {
      throw new Error(`Env file not found: ${envPath}`);
    }
    const processed = await processDataImportsInYaml({
      rawText: txt,
      filePath: envPath,
      projectRoot,
      fileLoader,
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
      if (isMissingEnvFileError(error, envPath)) {
        throw new Error(`Env file not found: ${envPath}`);
      }
      throw error instanceof Error ? error : new Error(`Env file not found: ${envPath}`);
    }
    return {};
  }
}

function isMissingEnvFileError(error: unknown, envPath: string): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as NodeJS.ErrnoException;
  const message = err instanceof Error ? err.message : String(error);
  if (err.code === 'ENOENT') {
    if (typeof err.path === 'string' && err.path) {
      return err.path === envPath || envPath.endsWith(err.path) || err.path.endsWith(envPath);
    }
    return message.includes(envPath);
  }
  return /ENOENT|no such file or directory/i.test(message) && message.includes(envPath);
}

function getCaPath(certSettings: EnvCertificateSettings|undefined): string {
  const serverCa = certSettings?.server_ca;
  if (typeof serverCa === 'string') {
    return serverCa;
  }
  if (serverCa?.path) {
    return serverCa.path;
  }
  return serverCa?.paths?.find(pathValue => !!pathValue) || '';
}

export async function buildNetworkConfigFromEnv(params: {
  certSettings?: EnvCertificateSettings;
  envFileDir: string;
  envVars?: Record<string, any>;
  setting?: EnvSetting;
  readBinary: (resolvedPath: string) => Promise<Buffer>;
  processEnv?: Record<string, string|undefined>;
  logger?: (level: string, message: string) => void;
}): Promise<NetworkConfig> {
  const {
    certSettings,
    envFileDir,
    envVars,
    setting,
    readBinary,
    processEnv,
    logger,
  } = params;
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

  const warn = (message: string) => {
    if (logger) {
      logger('warn', message);
    }
  };
  const resolveCert = (certPath: string) =>
      resolveCertFilePath(certPath, {baseDir: envFileDir});

  let caCertData: Buffer|undefined;
  const caPath = getCaPath(certSettings);
  const caEnabled = !!caPath;
  if (caPath) {
    try {
      caCertData = await readBinary(resolveCert(caPath));
    } catch (error) {
      warn(`Failed to load CA certificate from ${caPath}: ${error}`);
    }
  }

  const clients = (certSettings.clients || []).map((client, idx) => {
    return {client, idx};
  });
  const loadedClients = [];
  for (const {client, idx} of clients) {
    let certData: Buffer|undefined;
    let keyData: Buffer|undefined;
    let pfxData: Buffer|undefined;
    const crtSrc = client.cert || '';
    const keySrc = client.key || '';
    const pfxSrc = client.pfx || '';
    if (pfxSrc) {
      try {
        pfxData = await readBinary(resolveCert(pfxSrc));
      } catch (error) {
        warn(`Failed to load PFX for ${client.host || 'unknown'}: ${error}`);
      }
    } else if (crtSrc && keySrc) {
      try {
        certData = await readBinary(resolveCert(crtSrc));
        keyData = await readBinary(resolveCert(keySrc));
      } catch (error) {
        warn(`Failed to load client certificate for ${client.host || 'unknown'}: ${error}`);
      }
    }
    const passphrase = resolvePassphrase(
        client.passphrase_plain, client.passphrase_env, envVars, processEnv);
    loadedClients.push({
      id: `client-${idx}`,
      name: client.name || '',
      host: client.host || '*',
      passphrase_plain: passphrase,
      certData,
      keyData,
      pfxData,
      enabled: true,
    });
  }

  return {
    ca: {
      enabled: caEnabled,
      certPath: caPath,
      certPaths: caPath ? [caPath] : undefined,
      certData: caCertData,
    },
    clients: loadedClients,
    sslValidation: true,
    allowSelfSigned: false,
    httpVersion,
    timeout,
    autoFormat: false,
  };
}

function suiteEnvironmentFromText(rawText: string): SuiteEnvironment|undefined {
  try {
    const parsed = parseYaml(rawText) as any;
    if (parsed && parsed.type === 'suite' && parsed.environment) {
      return parsed.environment;
    }
  } catch {
    // The runner reports invalid suite YAML.
  }
  return undefined;
}

export async function resolveHostRunEnv(params: {
  rawText: string;
  filePath: string;
  projectRoot?: string;
  envFilePath?: string;
  envFileRequired?: boolean;
  preset?: string|string[];
  manualEnvvars?: Record<string, any>;
  baseEnvVars?: Record<string, any>;
  fileLoader: FileLoader;
  readBinary?: (resolvedPath: string) => Promise<Buffer>;
  processEnv?: Record<string, string|undefined>;
  logger?: (level: LogLevel|string, message: string) => void;
  cliOverridesSuiteEnv?: boolean;
  documentEnv?: SuiteEnvironment;
}): Promise<{
  envvar: Record<string, any>;
  envvarFilePath?: string;
  networkConfig?: NetworkConfig;
}> {
  const manualEnvvars = {...(params.manualEnvvars || {})};
  const presetNames = normalizePresetNames(params.preset);
  let envvar: Record<string, any> = mergeEnv({
    envvar: params.baseEnvVars,
    manualEnvvars,
  });
  let networkConfig: NetworkConfig|undefined;
  const envvarFilePath = params.envFilePath;

  if (envvarFilePath) {
    const doc = await loadEnvDocument({
      envPath: envvarFilePath,
      projectRoot: params.projectRoot,
      required: params.envFileRequired === true,
      fileLoader: params.fileLoader,
    });
    const defaultEnv = resolveDefaultEnvVariables(doc.variables);
    const presetEnv = resolvePresetsEnv(doc, presetNames);
    envvar = mergeEnv({
      baseEnv: defaultEnv,
      envvar: presetEnv,
      manualEnvvars,
    });
    if ((doc.certificates || doc.setting) && params.readBinary) {
      networkConfig = await buildNetworkConfigFromEnv({
        certSettings: doc.certificates,
        envFileDir: dirnamePath(envvarFilePath),
        envVars: envvar,
        setting: doc.setting,
        readBinary: params.readBinary,
        processEnv: params.processEnv,
        logger: params.logger,
      });
    }
  }

  const documentEnv = params.documentEnv ?? suiteEnvironmentFromText(params.rawText);
  if (documentEnv) {
    envvar = await resolveDocumentEnvVars({
      documentEnv,
      filePath: params.filePath,
      projectRoot: params.projectRoot,
      baseEnvVars: envvar,
      manualEnvvars,
      fileLoader: params.fileLoader,
      logger: params.logger as ((level: LogLevel, message: string) => void)|undefined,
      cliOverridesSuiteEnv: params.cliOverridesSuiteEnv !== false,
    });
  }

  return {envvar, envvarFilePath, networkConfig};
}
