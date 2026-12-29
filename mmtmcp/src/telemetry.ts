/**
 * Lightweight App Insights event sender for the MCP process (no vscode module).
 * Enabled only when MMT_TELEMETRY_ENABLED=1 and a connection string is set.
 */

import {randomUUID} from 'crypto';

const ALLOWED_TOOLS = new Set([
  'read_documentation',
  'list_examples',
  'discover_api',
  'api_card',
  'scaffold_test',
  'suggest_assertions',
  'validate',
  'format',
  'run',
]);

const PROCESS_SESSION_ID = randomUUID();

function parseConnectionString(connectionString: string):
    {instrumentationKey: string; ingestionEndpoint: string}|undefined {
  const parts = connectionString.split(';').map(p => p.trim()).filter(Boolean);
  const map = new Map<string, string>();
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) {
      continue;
    }
    map.set(part.slice(0, idx), part.slice(idx + 1));
  }
  const instrumentationKey = map.get('InstrumentationKey') || '';
  let ingestionEndpoint = map.get('IngestionEndpoint') || '';
  if (!instrumentationKey) {
    return undefined;
  }
  if (!ingestionEndpoint) {
    ingestionEndpoint = 'https://dc.services.visualstudio.com/';
  }
  if (!ingestionEndpoint.endsWith('/')) {
    ingestionEndpoint += '/';
  }
  return {instrumentationKey, ingestionEndpoint};
}

function enabled():
    {instrumentationKey: string; ingestionEndpoint: string}|undefined {
  if (process.env.MMT_TELEMETRY_ENABLED !== '1') {
    return undefined;
  }
  const connectionString = (process.env.MMT_TELEMETRY_CONNECTION_STRING || '').trim();
  if (!connectionString) {
    return undefined;
  }
  return parseConnectionString(connectionString);
}

function allowedToolName(toolName: string): string {
  return ALLOWED_TOOLS.has(toolName) ? toolName : 'other';
}

export function mcpTelemetryIdentity(): {
  machineId: string;
  sessionId: string;
  version: string;
} {
  const machineId = String(process.env.MMT_TELEMETRY_MACHINE_ID || '').trim();
  const sessionId =
      String(process.env.MMT_TELEMETRY_SESSION_ID || '').trim() || PROCESS_SESSION_ID;
  const version = String(process.env.MMT_TELEMETRY_VERSION || '').trim();
  return {machineId, sessionId, version};
}

export function buildMcpTelemetryEnvelope(
    instrumentationKey: string,
    eventName: string,
    properties: Record<string, string>,
): Record<string, unknown> {
  const identity = mcpTelemetryIdentity();
  const tags: Record<string, string> = {
    'ai.cloud.role': 'mmt-mcp',
    'ai.session.id': identity.sessionId,
  };
  if (identity.machineId) {
    tags['ai.user.id'] = identity.machineId;
  }
  const eventProperties: Record<string, string> = {
    ...properties,
    'common.product': 'mcp',
  };
  if (identity.version) {
    eventProperties['common.extversion'] = identity.version;
  }
  return {
    name: `Microsoft.ApplicationInsights.${instrumentationKey}.Event`,
    time: new Date().toISOString(),
    iKey: instrumentationKey,
    tags,
    data: {
      baseType: 'EventData',
      baseData: {
        ver: 2,
        name: eventName,
        properties: eventProperties,
      },
    },
  };
}

function sendMcpEvent(eventName: string, properties: Record<string, string>): void {
  const cfg = enabled();
  if (!cfg) {
    return;
  }
  const payload = [buildMcpTelemetryEnvelope(cfg.instrumentationKey, eventName, properties)];
  const url = `${cfg.ingestionEndpoint}v2/track`;
  try {
    // Fire-and-forget; never block MCP tool latency on telemetry.
    void fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    }).catch(() => undefined);
  } catch {
    // ignore
  }
}

export function trackMcpTool(toolName: string, success: boolean): void {
  const name = allowedToolName(toolName);
  sendMcpEvent('mcp.tool', {
    toolName: name,
    success: success ? 'true' : 'false',
  });
  if (!success) {
    sendMcpEvent('error', {
      area: 'mcp',
      code: name,
    });
  }
}

export async function withMcpTelemetry<T>(
    toolName: string, fn: () => Promise<T>): Promise<T> {
  try {
    const result = await fn();
    trackMcpTool(toolName, true);
    return result;
  } catch (error) {
    trackMcpTool(toolName, false);
    throw error;
  }
}
