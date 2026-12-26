import {isRunFailure} from './runFailure';

describe('isRunFailure', () => {
  it('treats check and assert lines as failures', () => {
    expect(isRunFailure('\u00D7 Check "result.status_code == 999"')).toBe(true);
    expect(isRunFailure('\u00D7 Assert "ok" failed')).toBe(true);
    expect(isRunFailure('assertion failed')).toBe(true);
  });

  it('keeps setup and runtime errors out of failures', () => {
    expect(isRunFailure('Error running test: pm is not defined')).toBe(false);
    expect(isRunFailure('File not found: missing.mmt')).toBe(false);
    expect(isRunFailure('')).toBe(false);
  });
});
