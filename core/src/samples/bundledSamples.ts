import {BUNDLED_SAMPLE_FILES} from './sampleCatalog';

export const BUNDLED_SAMPLE_PREFIX = 'mmt-gallery:';

const SAMPLE_NAME = /^[A-Za-z0-9._-]+$/;

/** True when `value` names a file shipped with Multimeter. */
export function isBundledSamplePath(value: unknown): boolean {
  return bundledSampleName(value) !== undefined;
}

/** File name inside the sample catalog, or undefined when the path is not a sample. */
export function bundledSampleName(value: unknown): string|undefined {
  const raw = String(value ?? '').trim().replace(/\\/g, '/');
  if (!raw.toLowerCase().startsWith(BUNDLED_SAMPLE_PREFIX)) {
    return undefined;
  }
  let name = raw.slice(BUNDLED_SAMPLE_PREFIX.length);
  if (name.startsWith('//')) {
    name = name.slice(2);
  } else if (name.startsWith('/')) {
    name = name.slice(1);
  }
  if (!SAMPLE_NAME.test(name) || !(name in BUNDLED_SAMPLE_FILES)) {
    return undefined;
  }
  return name;
}

/** Canonical sample path used in YAML, such as `mmt-gallery:simple_get_api.mmt`. */
export function bundledSamplePath(name: string): string {
  return `${BUNDLED_SAMPLE_PREFIX}${name}`;
}

/** Sample text, or undefined when the path is not a known sample. */
export function readBundledSample(value: unknown): string|undefined {
  const name = bundledSampleName(value);
  if (!name) {
    return undefined;
  }
  return BUNDLED_SAMPLE_FILES[name];
}

export function listBundledSampleNames(): string[] {
  return Object.keys(BUNDLED_SAMPLE_FILES).sort();
}
