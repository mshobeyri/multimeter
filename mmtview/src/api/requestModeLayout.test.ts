import { shouldUseCompactRequestModes } from "./requestModeLayout";

describe("shouldUseCompactRequestModes", () => {
  it("keeps all modes inline in a typical split-pane width", () => {
    expect(shouldUseCompactRequestModes(480, 220)).toBe(false);
    expect(shouldUseCompactRequestModes(900, 220)).toBe(false);
  });

  it("compacts only when the row is very tight", () => {
    expect(shouldUseCompactRequestModes(300, 200)).toBe(true);
    expect(shouldUseCompactRequestModes(360, 280)).toBe(true);
  });
});
