/**
 * MCP mock server runner. Same behavior as the CLI runner, without stdout.
 */
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import * as mmtcore from 'mmt-core';
import {findProjectRootSync, resolveCertFilePath} from 'mmt-core/util/fileHelper';
import {readBundledSample} from 'mmt-core/samples/bundledSamples';
import {dispatchMockHttpRequest} from 'mmt-core/mock/mockDispatch';
import {buildMockHttpsOptions} from 'mmt-core/mock/mockTlsMaterial';
import {installGitCurrentSnapshotProvider} from './gitCommitShort';

const {mockParsePack, mockServer, variableReplacer} = mmtcore;

const activeServers = new Map<string, {server: http.Server | https.Server; port: number; dispose: () => void}>();

function resolveFilePath(relative: string, basePath: string): string {
  return resolveCertFilePath(relative, {baseFilePath: basePath});
}

function isSecureMockProtocol(protocol: string): boolean {
  return protocol === 'https';
}

function createHttpsMockServer(
    data: any,
    filePath: string,
    requestHandler: http.RequestListener): https.Server {
  const tlsOptions = buildMockHttpsOptions(
      data.connection,
      (abs) => fs.readFileSync(abs),
      (rel) => resolveFilePath(rel, filePath),
  );
  return https.createServer(tlsOptions, requestHandler);
}

export async function startMockServerFromPath(
    filePath: string,
    envVars: Record<string, any> = {},
): Promise<() => void> {
  if (activeServers.has(filePath)) {
    return () => {};
  }

  const rawContent = readBundledSample(filePath) ?? fs.readFileSync(filePath, 'utf-8');
  installGitCurrentSnapshotProvider(
      findProjectRootSync(filePath, fs.existsSync, path.dirname, path.join)
      || path.dirname(filePath));
  let processedContent = rawContent;
  try {
    const processor = (mmtcore as any).dataImportProcessor;
    processedContent = processor?.processDataImportsInYaml ?
      await processor.processDataImportsInYaml({
        rawText: rawContent,
        filePath,
        projectRoot: findProjectRootSync(filePath, fs.existsSync, path.dirname, path.join) ?? undefined,
        fileLoader: async (requested: string) => readBundledSample(requested) ?? fs.readFileSync(requested, 'utf-8'),
      }) :
      rawContent;
  } catch (err: any) {
    throw new Error(`Mock server: YAML parse error in ${path.basename(filePath)}: ${err.message}`);
  }

  const {data, errors} = mockParsePack.loadMockFromYaml(processedContent);
  if (errors.length > 0 || !data) {
    const msg = errors.map((error: any) => error.message).join('; ') || 'Invalid mock server file';
    throw new Error(`Mock server validation errors in ${path.basename(filePath)}: ${msg}`);
  }

  const listenPort = mockParsePack.resolveMockPort(data.port, envVars);
  const listenProtocol = mockParsePack.resolveMockProtocol(data.protocol, envVars);
  data.port = listenPort;
  data.protocol = listenProtocol;

  for (const [, handle] of activeServers) {
    if (handle.port === listenPort) {
      return () => {};
    }
  }

  const tokenResolver = (value: any): any => {
    variableReplacer.resetRandomTokenCache();
    variableReplacer.resetCurrentTokenCache();
    return variableReplacer.resolveEmbeddedTokens(value, envVars);
  };

  if (data.headers) {
    for (const [key, value] of Object.entries(data.headers)) {
      if (typeof value === 'string') {
        (data.headers as Record<string, string>)[key] = String(variableReplacer.resolveEmbeddedTokens(value, envVars));
      }
    }
  }

  const router = mockServer.createMockRouter(data, tokenResolver);

  const requestHandler = (req: http.IncomingMessage, res: http.ServerResponse) => {
    const method = (req.method || 'GET').toLowerCase();
    const urlStr = req.url || '/';

    if (data.cors) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      if (method === 'options') {
        res.statusCode = 204;
        res.end();
        return;
      }
    }

    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk;
    });
    req.on('end', async () => {
      let result: ReturnType<typeof dispatchMockHttpRequest>;
      try {
        result = dispatchMockHttpRequest(router, {
          method,
          url: urlStr,
          headers: (req.headers || {}) as Record<string, string>,
          rawBody: body,
          resolveHeaderToken: (value) => String(variableReplacer.resolveEmbeddedTokens(value, envVars)),
        });
      } catch (err: any) {
        res.statusCode = 500;
        res.end(JSON.stringify({error: 'Mock router error', message: err.message}));
        return;
      }

      if (result.delay > 0) {
        await new Promise<void>(resolve => setTimeout(resolve, result.delay));
      }

      res.statusCode = result.status;
      for (const [key, value] of Object.entries(result.headers)) {
        res.setHeader(key, value);
      }
      res.end(result.body);
    });
  };

  let server: http.Server | https.Server;
  const protocol = data.protocol || 'http';
  if (isSecureMockProtocol(protocol)) {
    server = createHttpsMockServer(data, filePath, requestHandler);
  } else {
    server = http.createServer(requestHandler);
  }

  return new Promise<() => void>((resolve, reject) => {
    server.on('listening', () => {
      const dispose = () => {
        try {
          server.close();
        } catch {
          // ignore
        }
        activeServers.delete(filePath);
      };

      activeServers.set(filePath, {server, port: listenPort, dispose});
      resolve(dispose);
    });

    server.on('error', (err: any) => {
      activeServers.delete(filePath);
      if (err.code === 'EADDRINUSE') {
        reject(new Error(`Mock server: port ${listenPort} is already in use.`));
      } else {
        reject(new Error(`Mock server error: ${err.message}`));
      }
    });

    server.listen(listenPort);
  });
}

export function stopAllServers(): void {
  for (const [, handle] of activeServers) {
    handle.dispose();
  }
  activeServers.clear();
}
