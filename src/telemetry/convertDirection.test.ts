import {convertDirectionFromKind} from './convertDirection';

describe('convertDirectionFromKind', () => {
  it('maps known import sources to convert event directions', () => {
    expect(convertDirectionFromKind('postman')).toBe('from_postman');
    expect(convertDirectionFromKind('openapi')).toBe('from_openapi');
    expect(convertDirectionFromKind('wsdl')).toBe('from_wsdl');
    expect(convertDirectionFromKind('http')).toBe('from_http');
    expect(convertDirectionFromKind('bruno')).toBe('from_bruno');
  });

  it('ignores unknown or missing sources', () => {
    expect(convertDirectionFromKind(undefined)).toBeUndefined();
    expect(convertDirectionFromKind('curl')).toBeUndefined();
  });
});
