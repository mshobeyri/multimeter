/** Check, assert, and test-failure lines belong in `failures`. Setup and runtime errors stay in `errors`. */
export function isRunFailure(entry: string): boolean {
  const text = String(entry || '').trim();
  if (!text) {
    return false;
  }
  if (text.includes('\u00D7')) {
    return true;
  }
  return / failed$/i.test(text) || /^(check|assert|assertion) failed$/i.test(text);
}
