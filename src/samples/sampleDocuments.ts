import * as vscode from 'vscode';

import {
  BUNDLED_SAMPLE_PREFIX,
  bundledSampleName,
  isBundledSamplePath,
  readBundledSample,
} from 'mmt-core/samples/bundledSamples';

export const SAMPLE_SCHEME = 'mmt-gallery';

export function sampleUri(samplePath: string): vscode.Uri|undefined {
  const name = bundledSampleName(samplePath);
  if (!name) {
    return undefined;
  }
  return vscode.Uri.from({scheme: SAMPLE_SCHEME, path: `/${name}`});
}

export function readSampleText(samplePath: string): string|undefined {
  return readBundledSample(samplePath);
}

export class SampleFileSystemProvider implements vscode.FileSystemProvider {
  private readonly emitter = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  readonly onDidChangeFile = this.emitter.event;

  watch(): vscode.Disposable {
    return new vscode.Disposable(() => {});
  }

  stat(uri: vscode.Uri): vscode.FileStat {
    const text = this.requireText(uri);
    return {
      type: vscode.FileType.File,
      ctime: 0,
      mtime: 0,
      size: Buffer.byteLength(text, 'utf8'),
    };
  }

  readDirectory(): [string, vscode.FileType][] {
    return [];
  }

  createDirectory(): void {
    throw vscode.FileSystemError.NoPermissions('Sample files are read-only');
  }

  readFile(uri: vscode.Uri): Uint8Array {
    return Buffer.from(this.requireText(uri), 'utf8');
  }

  writeFile(): void {
    throw vscode.FileSystemError.NoPermissions('Sample files are read-only');
  }

  delete(): void {
    throw vscode.FileSystemError.NoPermissions('Sample files are read-only');
  }

  rename(): void {
    throw vscode.FileSystemError.NoPermissions('Sample files are read-only');
  }

  private requireText(uri: vscode.Uri): string {
    const name = uri.path.replace(/^\//, '');
    const text = readBundledSample(`${BUNDLED_SAMPLE_PREFIX}${name}`);
    if (text === undefined || !isBundledSamplePath(`${BUNDLED_SAMPLE_PREFIX}${name}`)) {
      throw vscode.FileSystemError.FileNotFound(uri);
    }
    return text;
  }
}
