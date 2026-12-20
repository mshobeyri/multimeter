import { listBundledSampleNames, readBundledSample } from "mmt-core/samples/bundledSamples";
import { notypeSamples, notypeStarterByType, notypeStarterContent } from "./notypeSamples";

describe("notypeStarterContent", () => {
  it("returns dedicated icon starters for each creatable type", () => {
    for (const type of Object.keys(notypeStarterByType) as Array<keyof typeof notypeStarterByType>) {
      expect(notypeStarterContent(type)).toBe(notypeStarterByType[type]);
      expect(notypeStarterContent(type)).toContain(`type: ${type}`);
    }
  });

  it("keeps icon starters simpler than gallery samples for api and test", () => {
    const apiGallery = notypeSamples.filter(sample => sample.type === "api").map(sample => sample.content);
    const testGallery = notypeSamples.filter(sample => sample.type === "test").map(sample => sample.content);

    expect(apiGallery).not.toContain(notypeStarterByType.api);
    expect(testGallery).not.toContain(notypeStarterByType.test);
    expect(notypeStarterByType.api).not.toContain("inputs:");
    expect(notypeStarterByType.test).not.toContain("tags:");
  });
});

describe("notypeSamples", () => {
  it("only references bundled samples that ship with Multimeter", () => {
    const known = new Set(listBundledSampleNames());
    for (const sample of notypeSamples) {
      expect(sample.content).not.toMatch(/path\/to\/|my_test\.mmt/);
      const refs = sample.content.match(/mmt-gallery:[A-Za-z0-9._-]+/g) ?? [];
      for (const ref of refs) {
        const name = ref.slice("mmt-gallery:".length);
        expect(known.has(name)).toBe(true);
        expect(readBundledSample(ref)).toBeTruthy();
      }
    }
  });

  it("includes suite, doc, and load test cards that point at samples", () => {
    const suite = notypeSamples.find(sample => sample.title === "Simple suite");
    const doc = notypeSamples.find(sample => sample.title === "API documentation");
    const load = notypeSamples.find(sample => sample.title === "Load test");
    expect(suite?.content).toContain("mmt-gallery:simple_get_test.mmt");
    expect(doc?.content).toContain("mmt-gallery:simple_get_api.mmt");
    expect(load?.content).toContain("test: mmt-gallery:simple_post_test.mmt");
  });
});
