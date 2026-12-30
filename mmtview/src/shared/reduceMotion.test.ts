import { reduceMotionFromSignals } from "./reduceMotion";

describe("reduceMotionFromSignals", () => {
  it("is true when VS Code asks to reduce motion", () => {
    expect(reduceMotionFromSignals(true, false)).toBe(true);
  });

  it("is true when the OS prefers reduced motion", () => {
    expect(reduceMotionFromSignals(false, true)).toBe(true);
  });

  it("is false when neither signal is set", () => {
    expect(reduceMotionFromSignals(false, false)).toBe(false);
  });
});
