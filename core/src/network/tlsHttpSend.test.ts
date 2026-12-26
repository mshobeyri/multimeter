import * as https from 'https';
import * as zlib from 'zlib';

import {DEFAULT_NETWORK_CONFIG} from '../data/NetworkData';
import {getDefaultMockTlsMaterial} from '../mock/mockTlsMaterial';
import {sendHttpRequest} from './httpSend';
import {
  sendHttpsOverTls,
  setTlsHttpsTransportForTests,
} from './tlsHttpSend';

describe('tls HTTPS transport', () => {
  let server: https.Server;
  let port = 0;
  const tls = getDefaultMockTlsMaterial();

  beforeAll((done) => {
    server = https.createServer({cert: tls.cert, key: tls.key}, (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        if (req.url === '/echo') {
          res.writeHead(200, {'Content-Type': 'application/json'});
          res.end(JSON.stringify({ok: true, body}));
          return;
        }
        if (req.url === '/gzip') {
          const payload = zlib.gzipSync(Buffer.from('{"gzip":true}'));
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Content-Encoding': 'gzip',
          });
          res.end(payload);
          return;
        }
        if (req.url === '/br') {
          const payload = zlib.brotliCompressSync(Buffer.from('{"br":true}'));
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Content-Encoding': 'br',
          });
          res.end(payload);
          return;
        }
        if (req.url === '/chunked') {
          res.writeHead(200, {'Content-Type': 'text/plain'});
          res.write('hel');
          res.write('lo');
          res.end();
          return;
        }
        if (req.url === '/redirect') {
          res.writeHead(302, {Location: '/echo'});
          res.end();
          return;
        }
        if (req.url === '/slow') {
          setTimeout(() => {
            res.writeHead(200, {'Content-Type': 'text/plain'});
            res.end('late');
          }, 400);
          return;
        }
        res.writeHead(404, {'Content-Type': 'text/plain'});
        res.end('missing');
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      port = typeof address === 'object' && address ? address.port : 0;
      done();
    });
  });

  afterAll(async () => {
    setTlsHttpsTransportForTests(undefined);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterEach(() => {
    setTlsHttpsTransportForTests(undefined);
  });

  const insecureConfig = {
    ...DEFAULT_NETWORK_CONFIG,
    sslValidation: false,
    timeout: 2000,
  };

  it('posts JSON over TLS and returns the response body', async () => {
    const url = `https://127.0.0.1:${port}/echo`;
    const response = await sendHttpsOverTls(
        {
          url,
          method: 'post',
          body: '{"message":"hello"}',
          headers: {'Content-Type': 'application/json'},
        },
        insecureConfig,
        {
          'Content-Type': 'application/json',
          Accept: '*/*',
        },
        new URL(url),
        2000,
    );
    expect(response.status).toBe(200);
    expect(JSON.parse(String(response.body))).toEqual({
      ok: true,
      body: '{"message":"hello"}',
    });
  });

  it('decompresses gzip and brotli bodies', async () => {
    const gzipUrl = `https://127.0.0.1:${port}/gzip`;
    const gzip = await sendHttpsOverTls(
        {url: gzipUrl, method: 'get'},
        insecureConfig,
        {'Accept-Encoding': 'gzip, deflate, br'},
        new URL(gzipUrl),
        2000,
    );
    expect(gzip.status).toBe(200);
    expect(JSON.parse(String(gzip.body))).toEqual({gzip: true});

    const brUrl = `https://127.0.0.1:${port}/br`;
    const br = await sendHttpsOverTls(
        {url: brUrl, method: 'get'},
        insecureConfig,
        {'Accept-Encoding': 'gzip, deflate, br'},
        new URL(brUrl),
        2000,
    );
    expect(br.status).toBe(200);
    expect(JSON.parse(String(br.body))).toEqual({br: true});
  });

  it('reads chunked responses and follows redirects', async () => {
    const chunkedUrl = `https://127.0.0.1:${port}/chunked`;
    const chunked = await sendHttpsOverTls(
        {url: chunkedUrl, method: 'get'},
        insecureConfig,
        {},
        new URL(chunkedUrl),
        2000,
    );
    expect(chunked.status).toBe(200);
    expect(chunked.body).toBe('hello');

    const redirectUrl = `https://127.0.0.1:${port}/redirect`;
    const redirected = await sendHttpsOverTls(
        {url: redirectUrl, method: 'post', body: '{"message":"hello"}'},
        insecureConfig,
        {'Content-Type': 'application/json'},
        new URL(redirectUrl),
        2000,
    );
    expect(redirected.status).toBe(200);
    expect(JSON.parse(String(redirected.body)).ok).toBe(true);
  });

  it('times out a slow TLS response', async () => {
    const url = `https://127.0.0.1:${port}/slow`;
    await expect(sendHttpsOverTls(
                     {url, method: 'get'},
                     insecureConfig,
                     {},
                     new URL(url),
                     80,
                     ))
        .rejects.toMatchObject({code: 'TIMEOUT'});
  });

  it('uses the TLS transport from sendHttpRequest when enabled', async () => {
    setTlsHttpsTransportForTests(true);
    const response = await sendHttpRequest(
        {
          url: `https://127.0.0.1:${port}/echo`,
          method: 'post',
          body: '{"message":"hello"}',
        },
        insecureConfig,
    );
    expect(response.status).toBe(200);
    expect(JSON.parse(String(response.body)).ok).toBe(true);
  });
});
