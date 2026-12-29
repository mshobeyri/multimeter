import fs from 'fs';
import path from 'path';

import {generateJunitXml} from 'mmt-core/report/junitXml';
import {generateMmtReport} from 'mmt-core/report/mmtReport';
import {resolveExportParams} from 'mmt-core/report/reportExportParams';
import {generateReportHtml} from 'mmt-core/report/reportHtml';
import {generateReportMarkdown} from 'mmt-core/report/reportMarkdown';
import {expandCurrentTokensInPath} from 'mmt-core/tokens/Current';
import {readBundledSample} from 'mmt-core/samples/bundledSamples';
import type {SuiteExportSpec} from 'mmt-core/runner/runCommon';

import {installGitCurrentSnapshotProvider, resolveGitCurrentSnapshot} from './gitCommitShort';

const FORMAT_FOR_EXT: Record<string, string> = {
  '.xml': 'junit',
  '.html': 'html',
  '.md': 'md',
  '.mmt': 'mmt',
};

const SERIALIZERS: Record<string, ((results: any, options?: any) => string) | undefined> = {
  junit: generateJunitXml,
  mmt: generateMmtReport,
  html: generateReportHtml,
  md: generateReportMarkdown,
};

function suiteDirectory(filePath: string, workspaceRoot?: string): string {
  if (readBundledSample(filePath) !== undefined) {
    return path.resolve(workspaceRoot || process.cwd());
  }
  return path.dirname(filePath);
}

/** Write suite and load-test `export:` files next to the run, the same way the CLI does. */
export function writeSuiteExports(params: {
  suiteExports: SuiteExportSpec | undefined;
  filePath: string;
  workspaceRoot?: string;
  projectRoot?: string;
  envVars?: Record<string, any>;
  logger: (level: string, message: string) => void;
}): string[] {
  const {suiteExports, filePath, workspaceRoot, projectRoot, envVars, logger} = params;
  if (!suiteExports || !Array.isArray(suiteExports.paths) || !suiteExports.collectedResults) {
    return [];
  }

  const suiteDir = suiteDirectory(filePath, workspaceRoot);
  const gitCwd = projectRoot || suiteDir;
  installGitCurrentSnapshotProvider(gitCwd);
  const exportParams = resolveExportParams(suiteExports.exportParams, envVars || {});
  const written: string[] = [];

  for (const exportPath of suiteExports.paths) {
    try {
      const expandedPath = expandCurrentTokensInPath(String(exportPath ?? ''));
      let resolvedPath: string;
      if (expandedPath.startsWith('+/')) {
        if (!projectRoot) {
          logger('warn', `Cannot resolve +/ path without project root: ${expandedPath}`);
          continue;
        }
        resolvedPath = path.resolve(projectRoot, expandedPath.slice(2));
      } else {
        resolvedPath = path.resolve(suiteDir, expandedPath);
      }

      const format = FORMAT_FOR_EXT[path.extname(resolvedPath).toLowerCase()];
      if (!format) {
        logger('warn', `Unknown export format for extension ${path.extname(resolvedPath)}: ${expandedPath}`);
        continue;
      }
      const serializer = SERIALIZERS[format];
      if (typeof serializer !== 'function') {
        logger('warn', `Export serializer not available for format: ${format}`);
        continue;
      }

      const git = resolveGitCurrentSnapshot(gitCwd);
      const content = serializer(suiteExports.collectedResults, {
        projectRoot,
        gitCommit: git.commit,
        gitBranch: git.branch,
        gitTag: git.tag,
        exportParams,
      });
      const parentDir = path.dirname(resolvedPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, {recursive: true});
      }
      fs.writeFileSync(resolvedPath, content, 'utf8');
      written.push(resolvedPath);
      logger('info', `Suite export written: ${resolvedPath}`);
    } catch (error: any) {
      logger('error', `Failed to write export ${exportPath}: ${error?.message || String(error)}`);
    }
  }

  return written;
}
