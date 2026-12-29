import {validateMmtContent} from './validateMmt';

describe('validateMmtContent', () => {
  it('accepts a minimal API file', () => {
    const result = validateMmtContent(
        [
          'type: api',
          'title: Echo',
          'url: https://example.com',
          'method: get',
          '',
        ].join('\n'),
        'echo.mmt');
    expect(result).toEqual({valid: true, detectedType: 'api', errors: []});
  });

  it('rejects type mismatches', () => {
    const result = validateMmtContent('type: api\nurl: https://example.com\n', 'a.mmt', 'test');
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toMatch(/Expected type "test"/);
  });

  it('accepts a minimal test file', () => {
    const result = validateMmtContent(
        ['type: test', 'steps:', '  - check: 1 == 1', ''].join('\n'),
        'ok.mmt');
    expect(result).toEqual({valid: true, detectedType: 'test', errors: []});
  });

  it('accepts suite, env, doc, server, and loadtest files', () => {
    expect(validateMmtContent('type: suite\nitems:\n  - a.mmt\n', 's.mmt').valid).toBe(true);
    expect(validateMmtContent('type: env\nvariables:\n  base_url: https://example.com\n', 'e.mmt').valid).toBe(true);
    expect(validateMmtContent('type: doc\nsources:\n  - api.mmt\n', 'd.mmt').valid).toBe(true);
    expect(validateMmtContent('type: server\nport: 9099\nendpoints: []\n', 'm.mmt').valid).toBe(true);
    expect(validateMmtContent('type: loadtest\ntest: a.mmt\nrepeat: 1\n', 'l.mmt').valid).toBe(true);
    expect(validateMmtContent('type: judge\nengine: ollama\nmodel: llama3\nurl: http://localhost:11434\n', 'j.mmt').valid).toBe(true);
    expect(validateMmtContent('type: report\n', 'r.mmt').valid).toBe(true);
  });

  it('returns the parser error for a broken suite', () => {
    const result = validateMmtContent('type: suite\nitems: []\n', 's.mmt');
    expect(result.valid).toBe(false);
    expect(result.detectedType).toBe('suite');
    expect(result.errors.join('\n')).toMatch(/non-empty array/);
  });

  it('returns parser errors for invalid YAML', () => {
    const result = validateMmtContent('type: api\nurl: [\n', 'bad.mmt');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
