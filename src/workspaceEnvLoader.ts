import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as YAML from 'yaml';
import {CertificateSettings, DEFAULT_CERT_SETTINGS} from 'mmt-core/data/NetworkData';
import {applyEnvVarLastUpdates, asEnvVarList} from 'mmt-core/env/envVarLastUpdate';
import type {EnvCertificates, EnvOption, EnvVariable} from 'mmt-core/data/EnvData';
import * as mmtcore from 'mmt-core';

/**
 * Load the workspace environment file (multimeter.mmt by default)
 * and apply its variables, presets, and certificates to workspace state.
 * Only sets values that don't already exist in workspace state (preserves user modifications).
 * @param context VS Code extension context
 * @param force If true, overwrites existing values (used for manual reload)
 */
export async function loadWorkspaceEnvFile(
    context: vscode.ExtensionContext,
    force: boolean = false
): Promise<void> {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    return;
  }

  const config = vscode.workspace.getConfiguration('multimeter');
  const envFilePath = config.get<string>('workspaceEnvFile', 'multimeter.mmt');

  // Try each workspace folder
  for (const folder of workspaceFolders) {
    const configuredPath = path.join(folder.uri.fsPath, envFilePath);
    const fallbackPath = path.join(folder.uri.fsPath, 'env.mmt');
    const fullPath = fs.existsSync(configuredPath) ? configuredPath :
        (envFilePath !== 'env.mmt' && fs.existsSync(fallbackPath) ? fallbackPath : configuredPath);
    const fileUri = vscode.Uri.file(fullPath);

    try {
      const fileContent = await vscode.workspace.fs.readFile(fileUri);
      const content = Buffer.from(fileContent).toString('utf8');

      // Verify it's an env file
      if (!content.includes('type: env')) {
        continue;
      }

      const processed = await mmtcore.dataImportProcessor.processDataImportsInYaml({
        rawText: content,
        filePath: fullPath,
        projectRoot: folder.uri.fsPath,
        fileLoader: async (p: string) => {
          const bytes = await vscode.workspace.fs.readFile(vscode.Uri.file(p));
          return Buffer.from(bytes).toString('utf8');
        },
      });
      const yaml = parseYaml(processed);
      if (!yaml) {
        continue;
      }

      // Check if environment storage already has values
      const existingEnvStorage = context.workspaceState.get<EnvVariable[]>('multimeter.environment.storage');
      const hasExistingEnv = Array.isArray(existingEnvStorage) && existingEnvStorage.length > 0;

      // Only set variables if no existing values (or force is true)
      if (force || !hasExistingEnv) {
        const envVariables = parseEnvVariables(yaml.variables);
        if (envVariables.length > 0) {
          const stamped = applyEnvVarLastUpdates(
              envVariables, asEnvVarList(existingEnvStorage));
          await context.workspaceState.update('multimeter.environment.storage', stamped);
        }
      }

      // Check if presets already exist
      const existingPresets = context.workspaceState.get<Record<string, any>>('multimeter.environment.presets');
      const hasExistingPresets = existingPresets && typeof existingPresets === 'object' && Object.keys(existingPresets).length > 0;

      // Only set presets if no existing values (or force is true)
      if ((force || !hasExistingPresets) && yaml.presets && typeof yaml.presets === 'object') {
        await context.workspaceState.update('multimeter.environment.presets', yaml.presets);
      }

      // Check if certificates already exist
      const existingCerts = context.workspaceState.get<EnvCertificates>('multimeter.certificates.storage');
      const hasExistingCerts = existingCerts && typeof existingCerts === 'object' && 
        (existingCerts.server_ca || (existingCerts.clients && existingCerts.clients.length > 0));

      // Only set certificates if no existing values (or force is true)
      if ((force || !hasExistingCerts) && yaml.certificates && typeof yaml.certificates === 'object') {
        const certs = parseCertificates(yaml.certificates);
        await context.workspaceState.update('multimeter.certificates.storage', certs);

        // Check if certificate settings already exist
        const existingCertSettings = context.workspaceState.get<CertificateSettings>('multimeter.certificates.settings');
        const hasExistingCertSettings = existingCertSettings && typeof existingCertSettings === 'object';

        // Only initialize certificate settings if no existing values (or force is true)
        if (force || !hasExistingCertSettings) {
          const certSettings = initCertificateSettings(certs);
          await context.workspaceState.update('multimeter.certificates.settings', certSettings);
        }
      }

      // Show message only when force reload is used
      if (force) {
        vscode.window.showInformationMessage(
          `Reloaded workspace environment from ${envFilePath}`
        );
      }

      // Successfully processed from this folder
      return;
    } catch (error) {
      // File doesn't exist or can't be read - continue to next folder
      continue;
    }
  }
}

/**
 * Refresh certificate *paths* from the workspace env file.
 *
 * This updates only `multimeter.certificates.storage` (CA+client entries) so that
 * editing `multimeter.mmt` immediately affects future runs.
 *
 * It intentionally does NOT modify `multimeter.certificates.settings` because
 * those are user toggles (CA enabled and per-client enabled).
 */
export async function refreshWorkspaceCertificatesFromEnvFile(
    context: vscode.ExtensionContext,
): Promise<void> {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    return;
  }

  const config = vscode.workspace.getConfiguration('multimeter');
  const envFilePath = config.get<string>('workspaceEnvFile', 'multimeter.mmt');

  for (const folder of workspaceFolders) {
    const configuredPath = path.join(folder.uri.fsPath, envFilePath);
    const fallbackPath = path.join(folder.uri.fsPath, 'env.mmt');
    const fullPath = fs.existsSync(configuredPath) ? configuredPath :
        (envFilePath !== 'env.mmt' && fs.existsSync(fallbackPath) ? fallbackPath : configuredPath);
    const fileUri = vscode.Uri.file(fullPath);

    try {
      const fileContent = await vscode.workspace.fs.readFile(fileUri);
      const content = Buffer.from(fileContent).toString('utf8');
      if (!content.includes('type: env')) {
        continue;
      }

      const processed = await mmtcore.dataImportProcessor.processDataImportsInYaml({
        rawText: content,
        filePath: fullPath,
        projectRoot: folder.uri.fsPath,
        fileLoader: async (p: string) => {
          const bytes = await vscode.workspace.fs.readFile(vscode.Uri.file(p));
          return Buffer.from(bytes).toString('utf8');
        },
      });
      const yaml = parseYaml(processed);
      if (!yaml || !yaml.certificates || typeof yaml.certificates !== 'object') {
        return;
      }

      const certs = parseCertificates(yaml.certificates);
      await context.workspaceState.update('multimeter.certificates.storage', certs);
      return;
    } catch {
      continue;
    }
  }
}

function parseYaml(yamlString: string): any {
  try {
    return YAML.parse(yamlString);
  } catch (e) {
    return null;
  }
}

function parseEnvVariables(variablesObj: Record<string, any> | undefined): EnvVariable[] {
  if (!variablesObj || typeof variablesObj !== 'object') {
    return [];
  }

  const envVariables: EnvVariable[] = [];

  for (const [name, value] of Object.entries(variablesObj)) {
    if (Array.isArray(value)) {
      // List of allowed values
      const options: EnvOption[] = value.map((v) => ({
        label: String(v),
        value: v
      }));
      const firstOption = options[0];
      envVariables.push({
        name,
        label: firstOption?.label ?? name,
        value: firstOption?.value ?? '',
        options,
        source: 'file'
      });
    } else if (typeof value === 'object' && value !== null) {
      // Object map (named choices)
      const options: EnvOption[] = Object.entries(value).map(([label, val]) => ({
        label,
        value: val as EnvOption['value']
      }));
      const firstOption = options[0];
      envVariables.push({
        name,
        label: firstOption?.label ?? name,
        value: firstOption?.value ?? '',
        options,
        source: 'file'
      });
    } else {
      // Scalar value
      envVariables.push({
        name,
        label: name,
        value,
        options: [{label: String(value), value}],
        source: 'file'
      });
    }
  }

  return envVariables;
}

function parseCertificates(certsObj: any): EnvCertificates {
  const result: EnvCertificates = {};

  if (certsObj.server_ca) {
    if (Array.isArray(certsObj.server_ca)) {
      result.server_ca = {paths: certsObj.server_ca};
    } else if (typeof certsObj.server_ca === 'string') {
      result.server_ca = {path: certsObj.server_ca};
    } else if (typeof certsObj.server_ca.path === 'string') {
      result.server_ca = {path: certsObj.server_ca.path};
    } else if (certsObj.server_ca.paths && Array.isArray(certsObj.server_ca.paths)) {
      result.server_ca = {paths: certsObj.server_ca.paths};
    }
  }

  if (certsObj.clients && Array.isArray(certsObj.clients)) {
    result.clients = certsObj.clients.map((client: any) => ({
      name: client.name || '',
      host: client.host || '',
      cert: client.cert || undefined,
      key: client.key || undefined,
      pfx: client.pfx || undefined,
      passphrase_plain: client.passphrase_plain,
      passphrase_env: client.passphrase_env
    }));
  }

  return result;
}

function initCertificateSettings(certs: EnvCertificates): CertificateSettings {
  const settings: CertificateSettings = {...DEFAULT_CERT_SETTINGS};

  // Enable CA if paths are defined
  if (caHasPath(certs.server_ca)) {
    settings.caEnabled = true;
  }

  // Enable each client certificate by default
  if (certs.clients && Array.isArray(certs.clients)) {
    for (const client of certs.clients) {
      const key = `${client.name}:${client.host}`;
      settings.clientsEnabled[key] = true;
    }
  }

  return settings;
}

function caHasPath(ca: EnvCertificates['server_ca']): boolean {
  if (!ca) {
    return false;
  }
  if (typeof ca === 'string') {
    return ca.length > 0;
  }
  return !!(ca.path || (ca.paths && ca.paths.length > 0));
}
