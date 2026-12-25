import {isBundledSamplePath} from '../samples/bundledSamples';

const ensureTrailingSep = (p?: string) => {
  if (!p) {
    return '';
  }
  return p.endsWith('/') || p.endsWith('\\') ? p : p + '/';
};

const stripFileUri = (p: string) => {
  if (!p) {
    return p;
  }
  // If starts with file:// or file:/// remove the scheme and keep leading slash
  if (/^file:\/\//i.test(p)) {
    return p.replace(/^file:\/\/+/, '/');
  }
  return p;
};

const normalizeWindowsDriveSlashes = (p: string): string => {
  const s = String(p ?? '').replace(/\\/g, '/');
  // vscode / file URIs can yield "/C:/..."; normalize to "C:/..." so helpers
  // treat it as a real drive path.
  if (/^\/[A-Za-z]:\//.test(s)) {
    return s.slice(1);
  }
  return s;
};

export const fileUriToPath = (p: string): string => {
  const s = String(p ?? '');
  if (!s) {
    return '';
  }
  if (/^file:\/\//i.test(s)) {
    try {
      return normalizeWindowsDriveSlashes(
          decodeURIComponent(s.replace(/^file:\/\/+/, '/')));
    } catch {
      return normalizeWindowsDriveSlashes(
          s.replace(/^file:\/\/+/, '/'));
    }
  }
  return s;
};

export const isAbsPath = (p: string): boolean => {
  const s = String(p ?? '').replace(/\\/g, '/');
  return s.startsWith('/') || /^[A-Za-z]:\//.test(s);
};

export const dirnamePath = (p: string): string => {
  const s = String(p ?? '').replace(/\\/g, '/');
  const idx = s.lastIndexOf('/');
  return idx <= 0 ? (s.startsWith('/') ? '/' : '.') : s.slice(0, idx);
};

export const joinPath = (a: string, b: string): string => {
  const left = String(a ?? '').replace(/\\/g, '/');
  const right = String(b ?? '').replace(/\\/g, '/');
  if (!left || left === '.') {
    return right;
  }
  if (!right) {
    return left;
  }
  if (left.endsWith('/')) {
    return left + right;
  }
  return left + '/' + right;
};

export const resolveDotSegments = (p: string): string => {
  const s = String(p ?? '').replace(/\\/g, '/');
  const abs = s.startsWith('/') || /^[A-Za-z]:\//.test(s);
  const parts = s.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      if (out.length > 0 && out[out.length - 1] !== '..') {
        out.pop();
      } else if (!abs) {
        out.push('..');
      }
      continue;
    }
    out.push(part);
  }
  const prefix = abs && s.startsWith('/') ? '/' : '';
  return prefix + out.join('/');
};

export const resolveRequestedAgainst = (
    baseFilePath: string|undefined,
    requested: string,
    projectRoot?: string
): string => {
  const reqRaw = String(requested ?? '').trim();
  if (!reqRaw) {
    return '';
  }
  if (isBundledSamplePath(reqRaw)) {
    return reqRaw;
  }

  // Handle +/ project root imports
  if (isProjectRootImport(reqRaw)) {
    if (!projectRoot) {
      throw new Error('multimeter.mmt not found');
    }
    return resolveProjectRootImport(reqRaw, projectRoot);
  }

  const requestedPath = fileUriToPath(reqRaw);
  if (!requestedPath) {
    return '';
  }
  if (isAbsPath(requestedPath)) {
    return resolveDotSegments(requestedPath);
  }
  const baseDir = baseFilePath ? dirnamePath(fileUriToPath(baseFilePath)) : '.';
  return resolveDotSegments(joinPath(baseDir, requestedPath));
};

/**
 * Compute a concise path for display relative to `base` when possible.
 * - Accepts `base` in the form of a filesystem path or a `file://` URI.
 * - If `base` points to a file, its directory is used as the base.
 * - If `full` is under the base directory, return the remainder.
 * - Otherwise, return the remainder after the longest common path prefix
 *   (so sibling folders under a shared workspace root yield a shorter path).
 * - Falls back to returning the original `full` when no common prefix exists.
 */
export const computeRelative = (base?: string, full?: string): string => {
  if (!full) {
    return '';
  }

  const fullStr = normalizeWindowsDriveSlashes(stripFileUri(full));

  if (!base) {
    return fullStr;
  }

  let baseStr = normalizeWindowsDriveSlashes(stripFileUri(base));

  // If base is a file (heuristic: has a dot after the last slash), use its
  // directory
  if (!baseStr.endsWith('/')) {
    const lastSlash = baseStr.lastIndexOf('/');
    const lastDot = baseStr.lastIndexOf('.');
    if (lastDot > lastSlash) {
      baseStr = baseStr.slice(0, lastSlash + 1);
    } else {
      baseStr = ensureTrailingSep(baseStr);
    }
  }

  const baseNorm = ensureTrailingSep(baseStr);

  if (fullStr.startsWith(baseNorm)) {
    const rel = fullStr.slice(baseNorm.length);
    return rel || '.';
  }

  const a = baseNorm.split('/').filter(Boolean);
  const b = fullStr.split('/').filter(Boolean);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) {
    i++;
  }

  // Windows: if paths are on different drives, there is no meaningful
  // relative-with-.. representation. Return the normalized absolute `full`.
  const baseDrive = /^[A-Za-z]:$/.test(a[0] || '') ? (a[0] as string) : '';
  const fullDrive = /^[A-Za-z]:$/.test(b[0] || '') ? (b[0] as string) : '';
  if (baseDrive && fullDrive && baseDrive.toLowerCase() !== fullDrive.toLowerCase()) {
    return fullStr;
  }

  // If the full path is directly under the base (already handled above), or
  // they are identical prefixes, handle those cases
  if (i === a.length && i === b.length) {
    return '.';
  }

  // If no common prefix, walk up from base to root then append full
  if (i === 0) {
    const up = a.map(() => '..').join('/');
    return (up ? up + '/' : '') + b.join('/');
  }

  const upCount = a.length - i;
  const up = Array(upCount).fill('..').join('/');
  const remainder = b.slice(i).join('/');
  return (up ? up + '/' : '') + (remainder || '.');
};

/**
 * Check if an import path uses the +/ project root prefix.
 */
export const isProjectRootImport = (path: string): boolean => {
  const s = String(path ?? '').trim();
  return s.startsWith('+/');
};

/**
 * Resolve a +/ import path against the project root.
 * Strips the +/ prefix and joins with project root.
 */
export const resolveProjectRootImport = (importPath: string, projectRoot: string): string => {
  const s = String(importPath ?? '').trim();
  if (!s.startsWith('+/')) {
    return s;
  }
  const relativePart = s.slice(2); // Remove '+/'
  return resolveDotSegments(joinPath(projectRoot, relativePart));
};

/**
 * Find the project root by walking up from startPath looking for multimeter.mmt.
 * Returns the directory containing multimeter.mmt, or null if not found.
 */
export const findProjectRoot = async (
  startPath: string,
  fileExists: (path: string) => Promise<boolean>
): Promise<string | null> => {
  let currentDir = dirnamePath(fileUriToPath(startPath));
  const visited = new Set<string>();

  while (currentDir && !visited.has(currentDir)) {
    visited.add(currentDir);
    const markerPath = joinPath(currentDir, 'multimeter.mmt');
    
    try {
      if (await fileExists(markerPath)) {
        return currentDir;
      }
    } catch {
      // File doesn't exist or can't be read, continue
    }

    const parentDir = dirnamePath(currentDir);
    // Stop if we've reached the root (parent is same as current or empty)
    if (parentDir === currentDir || !parentDir || parentDir === '.') {
      break;
    }
    currentDir = parentDir;
  }

  return null;
};

/**
 * Synchronous variant of findProjectRoot for environments with sync file access.
 * Returns the directory containing multimeter.mmt, or null if not found.
 */
export interface ResolveCertFilePathOptions {
  /** File used to determine fallback directory (e.g. env file or running document). */
  baseFilePath?: string;
  /** Explicit directory for relative paths (e.g. env file directory). */
  baseDir?: string;
  /** When set, relative paths resolve against this directory (e.g. multimeter.mmt folder). */
  projectRoot?: string;
}

/**
 * Resolve a certificate (or other PEM/PFX) file path for reading from disk.
 * Handles Windows drive paths (`C:\...`, `C:/...`), file URIs, and paths that
 * are relative to a base directory or project root.
 */
export const resolveCertFilePath = (
    certPath: string,
    opts?: ResolveCertFilePathOptions): string => {
  const raw = String(certPath ?? '').trim();
  if (!raw) {
    return '';
  }

  const requested = fileUriToPath(raw);
  if (isAbsPath(requested)) {
    return resolveDotSegments(requested);
  }

  const projectRoot = opts?.projectRoot;
  if (projectRoot) {
    return resolveDotSegments(joinPath(projectRoot, requested));
  }

  const baseDir = opts?.baseDir ??
      (opts?.baseFilePath ? dirnamePath(fileUriToPath(opts.baseFilePath)) : '.');
  return resolveDotSegments(joinPath(baseDir, requested));
};

export const findProjectRootSync = (
  startPath: string,
  fileExistsSync: (filePath: string) => boolean,
  dirnameFunc: (p: string) => string,
  joinFunc: (...parts: string[]) => string,
): string | null => {
  let currentDir = dirnameFunc(startPath);
  const visited = new Set<string>();

  while (currentDir && !visited.has(currentDir)) {
    visited.add(currentDir);
    for (const marker of ['multimeter.mmt', 'env.mmt']) {
      const markerPath = joinFunc(currentDir, marker);
      try {
        if (fileExistsSync(markerPath)) {
          return currentDir;
        }
      } catch {
        // File doesn't exist or can't be read, continue
      }
    }

    const parentDir = dirnameFunc(currentDir);
    if (parentDir === currentDir || !parentDir || parentDir === '.') {
      break;
    }
    currentDir = parentDir;
  }

  return null;
};

/** Nearest `multimeter.mmt`, else `env.mmt`, walking up from a file or directory. */
export const findNearestEnvFileSync = (
  startPath: string,
  fileExistsSync: (filePath: string) => boolean,
  dirnameFunc: (p: string) => string,
  joinFunc: (...parts: string[]) => string,
  isDirectorySync?: (filePath: string) => boolean,
): string | undefined => {
  let currentDir = startPath;
  try {
    if (!isDirectorySync || !isDirectorySync(startPath)) {
      currentDir = dirnameFunc(startPath);
    }
  } catch {
    currentDir = dirnameFunc(startPath);
  }
  const visited = new Set<string>();
  while (currentDir && !visited.has(currentDir)) {
    visited.add(currentDir);
    for (const fileName of ['multimeter.mmt', 'env.mmt']) {
      const candidate = joinFunc(currentDir, fileName);
      try {
        if (fileExistsSync(candidate)) {
          return candidate;
        }
      } catch {
        // Keep walking when the candidate cannot be checked.
      }
    }
    const parentDir = dirnameFunc(currentDir);
    if (parentDir === currentDir || !parentDir || parentDir === '.') {
      break;
    }
    currentDir = parentDir;
  }
  return undefined;
};

export default {
  computeRelative,
  resolveRequestedAgainst,
  resolveCertFilePath,
  isProjectRootImport,
  resolveProjectRootImport,
  findProjectRoot,
  findProjectRootSync,
  findNearestEnvFileSync,
};
