export class TestAbortError extends Error {
  readonly kind = 'test-abort' as const;
  constructor() {
    super('Test run was stopped');
    this.name = 'TestAbortError';
  }
}

export class AssertionFailedError extends Error {
  readonly kind = 'assertion-failed' as const;
  constructor() {
    super('Assertion failed');
    this.name = 'AssertionFailedError';
  }
}

export function isTestAbortError(e: unknown): e is TestAbortError {
  return e instanceof TestAbortError ||
      (!!e && typeof e === 'object' && (e as any).kind === 'test-abort');
}

export function isAssertionFailedError(e: unknown): e is AssertionFailedError {
  return e instanceof AssertionFailedError ||
      (!!e && typeof e === 'object' && (e as any).kind === 'assertion-failed');
}
