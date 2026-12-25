import {validateMmtFile} from './validateMmt';

describe('validateMmtFile', () => {
  it('validates a built-in gallery sample', () => {
    const result = validateMmtFile('mmt-gallery:simple_get_test.mmt', 'test');
    expect(result.valid).toBe(true);
    expect(result.detectedType).toBe('test');
  });
});
