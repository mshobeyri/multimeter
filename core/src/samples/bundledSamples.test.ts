import {
  bundledSampleName,
  bundledSamplePath,
  isBundledSamplePath,
  readBundledSample,
} from './bundledSamples';
import {resolveRelativeTo} from '../runner/runCommon';
import {resolveRequestedAgainst} from '../util/fileHelper';

describe('bundled samples', () => {
  it('reads a shipped sample by its stable path', () => {
    expect(isBundledSamplePath('mmt-gallery:simple_get_api.mmt')).toBe(true);
    expect(bundledSampleName('mmt-gallery:/simple_get_api.mmt')).toBe('simple_get_api.mmt');
    expect(readBundledSample('mmt-gallery:simple_get_api.mmt')).toContain('type: api');
    expect(bundledSamplePath('simple_post_test.mmt')).toBe('mmt-gallery:simple_post_test.mmt');
  });

  it('rejects unknown or nested sample paths', () => {
    expect(isBundledSamplePath('mmt-gallery:missing.mmt')).toBe(false);
    expect(isBundledSamplePath('mmt-gallery:../simple_get_api.mmt')).toBe(false);
    expect(readBundledSample('./simple_get_api.mmt')).toBeUndefined();
    expect(isBundledSamplePath('mmt-sample:simple_get_api.mmt')).toBe(false);
  });

  it('keeps sample paths unchanged when resolving against a file', () => {
    expect(resolveRelativeTo(
        'mmt-gallery:simple_get_test.mmt',
        '/tmp/untitled.mmt')).toBe('mmt-gallery:simple_get_test.mmt');
    expect(resolveRequestedAgainst(
        '/tmp/untitled.mmt',
        'mmt-gallery:simple_post_api.mmt')).toBe('mmt-gallery:simple_post_api.mmt');
  });
});
