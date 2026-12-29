import {buildMcpTelemetryEnvelope, mcpTelemetryIdentity} from './telemetry';

describe('MCP telemetry identity', () => {
  const original = {
    machine: process.env.MMT_TELEMETRY_MACHINE_ID,
    session: process.env.MMT_TELEMETRY_SESSION_ID,
    version: process.env.MMT_TELEMETRY_VERSION,
  };

  afterEach(() => {
    restoreEnv('MMT_TELEMETRY_MACHINE_ID', original.machine);
    restoreEnv('MMT_TELEMETRY_SESSION_ID', original.session);
    restoreEnv('MMT_TELEMETRY_VERSION', original.version);
  });

  it('uses VS Code machine and session ids when the extension provides them', () => {
    process.env.MMT_TELEMETRY_MACHINE_ID = 'machine-1';
    process.env.MMT_TELEMETRY_SESSION_ID = 'session-1';
    process.env.MMT_TELEMETRY_VERSION = '1.54.0';

    expect(mcpTelemetryIdentity()).toEqual({
      machineId: 'machine-1',
      sessionId: 'session-1',
      version: '1.54.0',
    });

    const envelope = buildMcpTelemetryEnvelope('ikey', 'mcp.tool', {
      toolName: 'validate',
      success: 'true',
    });
    expect(envelope.tags).toEqual({
      'ai.cloud.role': 'mmt-mcp',
      'ai.session.id': 'session-1',
      'ai.user.id': 'machine-1',
    });
    expect((envelope.data as any).baseData.properties).toMatchObject({
      toolName: 'validate',
      success: 'true',
      'common.product': 'mcp',
      'common.extversion': '1.54.0',
    });
  });

  it('falls back to a process session id and omits user id when no machine id is set', () => {
    delete process.env.MMT_TELEMETRY_MACHINE_ID;
    delete process.env.MMT_TELEMETRY_SESSION_ID;
    delete process.env.MMT_TELEMETRY_VERSION;

    const identity = mcpTelemetryIdentity();
    expect(identity.machineId).toBe('');
    expect(identity.sessionId).toBeTruthy();
    expect(identity.version).toBe('');

    const envelope = buildMcpTelemetryEnvelope('ikey', 'mcp.tool', {
      toolName: 'format',
      success: 'true',
    });
    expect((envelope.tags as Record<string, string>)['ai.user.id']).toBeUndefined();
    expect((envelope.tags as Record<string, string>)['ai.session.id']).toBe(identity.sessionId);
  });
});

function restoreEnv(name: string, value: string|undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
