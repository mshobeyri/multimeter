import {
  buildCurlCommand,
  buildCurlCommandSet,
  formatCurlCommandSet,
  prepareCurlRequestInput,
  quoteCurlArgument,
  quoteCurlArgumentCmd,
  quoteWin32Argv,
  stringifyCurlBody,
} from './curlGenerator';
import {formatBody} from '../parse/markupConvertor';

describe('curlGenerator', () => {
  const sample = {
    method: 'post',
    url: 'https://example.com/users',
    query: {active: 'true'},
    headers: {'Content-Type': 'application/json', 'X-Trace': 'abc'},
    cookies: {sid: '123'},
    body: {name: 'Jane', note: "it's fine"},
    format: 'json' as const,
  };

  it('quotes arguments per shell', () => {
    expect(quoteCurlArgument('posix', `a'b`)).toBe(`'a'\\''b'`);
    expect(quoteCurlArgument('powershell', `a'b`)).toBe(`'a''b'`);
    expect(quoteCurlArgumentCmd(`a"b`)).toBe(`^"a^"^"b^"`);
    expect(quoteCurlArgument('cmd', `a"b`)).toBe(`^"a^"^"b^"`);
  });

  it('quotes Win32 argv without doubling ordinary backslashes', () => {
    expect(quoteWin32Argv('C:\\certs\\ca.pem')).toBe('"C:\\certs\\ca.pem"');
    expect(quoteWin32Argv('C:\\dir\\')).toBe('"C:\\dir\\\\"');
    expect(quoteWin32Argv('{"name":"Jane"}')).toBe('"{\\"name\\":\\"Jane\\"}"');
    expect(quoteWin32Argv('{"path":"C:\\\\temp"}')).toBe('"{\\"path\\":\\"C:\\\\temp\\"}"');
  });

  it('builds posix curl with single quotes and data-raw', () => {
    const cmd = buildCurlCommand(sample, 'posix');
    expect(cmd).toContain(`curl -X POST`);
    expect(cmd).toContain(`-H 'Content-Type: application/json'`);
    expect(cmd).toContain(`-H 'Cookie: sid=123'`);
    expect(cmd).toContain(`--data-raw '{"name":"Jane","note":"it'\\''s fine"}'`);
    expect(cmd).toContain(`'https://example.com/users?active=true'`);
  });

  it('builds powershell curl.exe with stop-parsing', () => {
    const cmd = buildCurlCommand(sample, 'powershell');
    expect(cmd.startsWith('curl.exe --% ')).toBe(true);
    expect(cmd).toContain('-X POST');
    expect(cmd).toContain('-H "Content-Type: application/json"');
    expect(cmd).toContain('-H "Cookie: sid=123"');
    expect(cmd).toContain('--data-raw "{\\"name\\":\\"Jane\\",\\"note\\":\\"it\'s fine\\"}"');
    expect(cmd).toContain('"https://example.com/users?active=true"');
  });

  it('builds cmd curl with caret-escaped quotes', () => {
    const cmd = buildCurlCommand(sample, 'cmd');
    expect(cmd.startsWith('curl ')).toBe(true);
    expect(cmd).toContain('-H ^"Content-Type: application/json^"');
    // Chrome-style: "" for quotes, then ^ on unsafe chars → ^"^" around JSON keys/values.
    expect(cmd).toContain(
        '--data-raw ^"^{^"^"name^"^":^"^"Jane^"^",^"^"note^"^":^"^"it\'s fine^"^"^}^"');
  });

  it('includes certificate flags in all shells', () => {
    const certs = {
      insecure: true,
      caPath: 'C:\\certs\\ca.pem',
      cert: 'C:\\certs\\client.p12',
      certType: 'P12' as const,
    };
    const set = buildCurlCommandSet({method: 'get', url: 'https://secure.example'}, certs);
    expect(set.posix).toContain(`--cacert 'C:\\certs\\ca.pem'`);
    expect(set.posix).toContain('--cert-type P12');
    expect(set.posix).toContain(`--cert 'C:\\certs\\client.p12'`);
    expect(set.powershell).toContain('--cacert "C:\\certs\\ca.pem"');
    expect(set.powershell).toContain('--cert-type P12');
    expect(set.powershell).toContain('--cert "C:\\certs\\client.p12"');
    // CMD doubles backslashes then caret-escapes each `\`.
    expect(set.cmd).toContain('--cacert ^"C:^\\^\\certs^\\^\\ca.pem^"');
    expect(set.cmd).toContain('--cert-type P12');
    expect(set.cmd).toContain('--cert ^"C:^\\^\\certs^\\^\\client.p12^"');
  });

  it('formats a multi-shell reference block', () => {
    const set = buildCurlCommandSet({method: 'get', url: 'https://example.com'});
    const text = formatCurlCommandSet(set);
    expect(text).toContain('# Bash / macOS / Linux / Git Bash / WSL');
    expect(text).toContain('# PowerShell (Windows)');
    expect(text).toContain('# CMD (Windows)');
    expect(text).toContain(`curl 'https://example.com'`);
    expect(text).toContain('curl.exe --%');
  });

  describe('body formats', () => {
    const xmlBody = {
      envelop: {
        header: {application: 'multimeter'},
        body: {username: 'mehrdad', password: '123456'},
      },
    };

    it('encodes structured xml/xmle bodies as XML, not JSON', () => {
      expect(stringifyCurlBody(xmlBody, 'xml')).toBe(formatBody('xml', xmlBody, false));
      expect(stringifyCurlBody(xmlBody, 'xml')).toContain('<envelop>');
      expect(stringifyCurlBody(xmlBody, 'xml')).not.toContain('"envelop"');

      const xmleBody = {root: {name: {_text: 'Alice'}, empty: {}}};
      const xmle = stringifyCurlBody(xmleBody, 'xmle');
      expect(xmle).toContain('<empty></empty>');
      expect(xmle).not.toContain('<empty/>');
    });

    it('encodes structured urlencoded bodies as form data', () => {
      const body = {username: 'demo', role: 'admin'};
      expect(stringifyCurlBody(body, 'urlencoded')).toBe('username=demo&role=admin');
    });

    it('keeps already-wire string bodies as-is', () => {
      expect(stringifyCurlBody('<root/>', 'xml')).toBe('<root/>');
      expect(stringifyCurlBody('a=1&b=2', 'urlencoded')).toBe('a=1&b=2');
      expect(stringifyCurlBody('{"a":1}', 'json')).toBe('{"a":1}');
      expect(stringifyCurlBody('plain', 'text')).toBe('plain');
    });

    it('builds curl for xml with Content-Type and XML --data-raw', () => {
      const cmd = buildCurlCommand({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'xml',
        body: xmlBody,
      }, 'posix');
      expect(cmd).toContain(`-H 'Content-Type: application/xml'`);
      expect(cmd).toContain('<envelop>');
      expect(cmd).toContain('<username>mehrdad</username>');
      expect(cmd).not.toContain('"envelop"');
    });

    it('builds curl for urlencoded structured body', () => {
      const cmd = buildCurlCommand({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'urlencoded',
        body: {username: 'demo', role: 'admin'},
      }, 'posix');
      expect(cmd).toContain(`-H 'Content-Type: application/x-www-form-urlencoded'`);
      expect(cmd).toContain(`--data-raw 'username=demo&role=admin'`);
    });

    it('builds curl for text and html formats', () => {
      const textCmd = buildCurlCommand({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'text',
        body: 'hello world',
      }, 'posix');
      expect(textCmd).toContain(`-H 'Content-Type: text/plain'`);
      expect(textCmd).toContain(`--data-raw 'hello world'`);

      const htmlCmd = buildCurlCommand({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'html',
        body: '<p>hi</p>',
      }, 'posix');
      expect(htmlCmd).toContain(`-H 'Content-Type: text/html'`);
      expect(htmlCmd).toContain(`--data-raw '<p>hi</p>'`);
    });

    it('builds curl multipart with -F parts and omits bare multipart Content-Type', () => {
      const cmd = buildCurlCommand({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'multipart',
        body: [
          {name: 'description', value: 'hello'},
          {name: 'file', file: './assets/sample.txt'},
        ],
      }, 'posix');
      expect(cmd).toContain(`-F 'description=hello'`);
      expect(cmd).toContain(`-F 'file=@./assets/sample.txt'`);
      expect(cmd).not.toContain('Content-Type: multipart/form-data');
      expect(cmd).not.toContain('--data-raw');
    });

    it('builds curl binary with --data-binary @path', () => {
      const cmd = buildCurlCommand({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'binary',
        body: './assets/payload.bin',
      }, 'posix');
      expect(cmd).toContain(`-H 'Content-Type: application/octet-stream'`);
      expect(cmd).toContain(`--data-binary '@./assets/payload.bin'`);
    });

    it('prepareCurlRequestInput formats structured live-request bodies', () => {
      const prepared = prepareCurlRequestInput({
        method: 'post',
        url: 'https://test.mmt.dev/echo',
        format: 'xml',
        body: xmlBody,
      });
      expect(typeof prepared.body).toBe('string');
      expect(String(prepared.body)).toContain('<envelop>');
      expect(prepared.headers?.['Content-Type']).toBe('application/xml');
    });
  });
});
