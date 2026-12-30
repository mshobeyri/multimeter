#!/usr/bin/env node
// Check live published versions and release pipelines.
// Exit 0 only when every required check is OK.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rows = [];
let cachedGithubToken;

function add(level, name, detail) {
  rows.push({level, name, detail});
}

function amsterdam(iso) {
  if (!iso) {
    return '';
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso)) + ' Europe/Amsterdam';
}

function githubToken() {
  if (cachedGithubToken !== undefined) {
    return cachedGithubToken;
  }
  const fromEnv = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (fromEnv) {
    cachedGithubToken = fromEnv;
    return cachedGithubToken;
  }
  try {
    const out = execFileSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const match = out.match(/^password=(.*)$/m);
    cachedGithubToken = match ? match[1] : '';
  } catch {
    cachedGithubToken = '';
  }
  return cachedGithubToken;
}

function githubHeaders(url) {
  const token = githubToken();
  if (!token || !String(url).startsWith('https://api.github.com/')) {
    return {};
  }
  return {Authorization: `Bearer ${token}`};
}

async function getJson(url, init) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'multimeter-check-published',
      ...githubHeaders(url),
      ...(init && init.headers ? init.headers : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  return res.json();
}

async function getText(url) {
  const res = await fetch(url, {
    headers: {'User-Agent': 'multimeter-check-published'},
  });
  if (!res.ok) {
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  return res.text();
}

function expectEqual(name, actual, want) {
  if (actual === want) {
    add('OK', name, actual);
    return;
  }
  add('FAIL', name, `${actual || 'missing'} (want ${want})`);
}

function newerVersion(left, right) {
  if (!left) {
    return right;
  }
  if (!right) {
    return left;
  }
  const leftParts = left.split('.').map((part) => Number(part));
  const rightParts = right.split('.').map((part) => Number(part));
  for (let i = 0; i < 3; i++) {
    const leftPart = leftParts[i] || 0;
    const rightPart = rightParts[i] || 0;
    if (leftPart !== rightPart) {
      return leftPart > rightPart ? left : right;
    }
  }
  return left;
}

async function npmTags(pkg) {
  const data = await getJson(`https://registry.npmjs.org/${pkg}`);
  const tags = data['dist-tags'] || {};
  return {latest: tags.latest, pre: tags.pre};
}

async function dockerTag(name) {
  const res = await fetch(
      `https://hub.docker.com/v2/repositories/mshobeyri/mmt-testlight/tags/${encodeURIComponent(name)}`,
      {headers: {'User-Agent': 'multimeter-check-published'}});
  if (res.status === 404) {
    return undefined;
  }
  if (!res.ok) {
    throw new Error(`docker tag ${name} -> HTTP ${res.status}`);
  }
  return res.json();
}

async function marketplace() {
  const data = await getJson(
      'https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json;api-version=3.0-preview.1',
        },
        body: JSON.stringify({
          filters: [{
            criteria: [{filterType: 7, value: 'mshobeyri.multimeter'}],
            pageSize: 50,
          }],
          flags: 1 | 16 | 256,
        }),
      });
  const versions = data.results[0].extensions[0].versions || [];
  let stable;
  let pre;
  for (const row of versions) {
    const props = Object.fromEntries(
        (row.properties || []).map((item) => [item.key, item.value]));
    const isPre = props['Microsoft.VisualStudio.Code.PreRelease'] === 'true';
    if (isPre && !pre) {
      pre = row.version;
    }
    if (!isPre && !stable) {
      stable = row.version;
    }
    if (stable && pre) {
      break;
    }
  }
  return {stable, pre};
}

async function githubRuns(workflow, query = '') {
  const data = await getJson(
      `https://api.github.com/repos/mshobeyri/multimeter/actions/workflows/${workflow}/runs?per_page=20${query}`);
  return data.workflow_runs || [];
}

async function githubJobs(runId) {
  const data = await getJson(
      `https://api.github.com/repos/mshobeyri/multimeter/actions/runs/${runId}/jobs?per_page=50`);
  return data.jobs || [];
}

function checkRun(name, run) {
  if (!run) {
    add('FAIL', name, 'no run found');
    return;
  }
  const when = amsterdam(run.updated_at || run.created_at);
  const link = run.html_url;
  if (run.status !== 'completed') {
    add('FAIL', name, `${run.status} ${when} ${link}`);
    return;
  }
  if (run.conclusion === 'success') {
    add('OK', name, `${run.conclusion} ${when} ${link}`);
    return;
  }
  add('FAIL', name, `${run.conclusion || run.status} ${when} ${link}`);
}

function rowOk(name) {
  return rows.some((row) => row.name === name && row.level === 'OK');
}

// Publish credentials the release path still stores or references.
// status is current, deprecating, or deprecated.
const publishKeyNotices = {
  NPM_TOKEN: {
    status: 'deprecating',
    detail: 'being deprecated; npm publish uses GitHub trusted publishing. Delete this secret after a successful OIDC publish. npm removes direct publish with a granular access token in January 2027',
  },
  VSCE_PAT: {
    status: 'deprecating',
    detail: 'being deprecated; Azure DevOps global personal access tokens retire on 27 Jan 2027',
  },
  OVSX_PAT: {
    status: 'current',
    detail: 'Open VSX access token',
  },
  TESTLIGHT_ACTION_TOKEN: {
    status: 'current',
    detail: 'GitHub token for the Action and Cursor plugin repos',
  },
  HOMEBREW_TAP_TOKEN: {
    status: 'current',
    detail: 'GitHub token for the Homebrew tap',
  },
  EXAMPLES_REPO_TOKEN: {
    status: 'current',
    detail: 'GitHub token for the examples repo',
  },
  DOCKERHUB_TOKEN: {
    status: 'current',
    detail: 'Docker Hub access token',
  },
};

function workflowSecretNames() {
  const dir = path.join(root, '.github/workflows');
  const names = new Set();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.yml') && !file.endsWith('.yaml')) {
      continue;
    }
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const match of text.matchAll(/secrets\.([A-Z0-9_]+)/g)) {
      names.add(match[1]);
    }
  }
  return names;
}

function documentedManualKeys() {
  const names = new Set();
  const files = [
    'AGENTS.md',
    'AI/skills/skills-release-deploy.md',
  ];
  for (const file of files) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) {
      continue;
    }
    const text = fs.readFileSync(full, 'utf8');
    if (text.includes('OVSX_PAT')) {
      names.add('OVSX_PAT');
    }
    if (text.includes('VSCE_PAT')) {
      names.add('VSCE_PAT');
    }
  }
  return names;
}

async function storedSecretNames() {
  try {
    const data = await getJson(
        'https://api.github.com/repos/mshobeyri/multimeter/actions/secrets?per_page=100');
    return new Set((data.secrets || []).map((row) => row.name));
  } catch {
    return null;
  }
}

async function checkPublishKeys() {
  const referenced = workflowSecretNames();
  const documented = documentedManualKeys();
  const stored = await storedSecretNames();
  const present = new Set([...referenced, ...documented]);
  if (stored) {
    for (const name of stored) {
      present.add(name);
    }
  }
  for (const name of Object.keys(publishKeyNotices)) {
    if (process.env[name]) {
      present.add(name);
    }
  }

  let warned = 0;
  for (const name of [...present].sort()) {
    const notice = publishKeyNotices[name];
    if (!notice || notice.status === 'current') {
      continue;
    }
    const where = [];
    if (referenced.has(name)) {
      where.push('used by a workflow');
    }
    if (stored && stored.has(name)) {
      where.push('stored as an Actions secret');
    }
    if (documented.has(name)) {
      where.push('still named in release docs');
    }
    if (process.env[name]) {
      where.push('set in the environment');
    }
    add('WARN', `Publish key ${name}`,
        `${notice.detail} (${where.join('; ') || 'still present'})`);
    warned++;
  }
  if (warned === 0) {
    add('OK', 'Publish keys', 'no deprecated keys in use');
  }
}

function releaseLiveOk(tag, stable, pre) {
  if (tag === `v${stable}`) {
    return rowOk('GitHub stable release') &&
        rowOk('npm mmt-testlight latest') &&
        rowOk('npm mmt-mcp latest') &&
        rowOk('Docker stable tag') &&
        rowOk('Docker latest') &&
        rowOk('Homebrew tap') &&
        rowOk('GitHub Action tag') &&
        rowOk('GitHub Action float tag') &&
        rowOk('Official MCP Registry');
  }
  if (tag === `v${pre}`) {
    return rowOk('GitHub pre-release') &&
        rowOk('npm mmt-testlight pre') &&
        rowOk('npm mmt-mcp pre') &&
        rowOk('Docker pre tag') &&
        rowOk('Docker pre alias');
  }
  return false;
}

function publishJobName(name) {
  return name === 'npm' || name === 'docker' || name === 'homebrew' ||
      name === 'github-action' || name === 'mcp-registry' ||
      name === 'check-published';
}

async function checkReleaseRun(tag, liveOk) {
  const runs = await githubRuns('release-testlight.yml');
  const run = runs.find((row) => row.head_branch === tag);
  const name = `Release testlight ${tag}`;
  if (!run) {
    add('FAIL', name, 'no run found');
    return;
  }
  const when = amsterdam(run.updated_at || run.created_at);
  const link = run.html_url;
  if (run.status !== 'completed') {
    add('FAIL', name, `${run.status} ${when} ${link}`);
    return;
  }
  if (run.conclusion === 'success') {
    add('OK', name, `${run.conclusion} ${when} ${link}`);
    return;
  }
  const jobs = await githubJobs(run.id);
  const failed = jobs.filter((job) =>
    job.conclusion && job.conclusion !== 'success' && job.conclusion !== 'skipped')
      .map((job) => job.name);
  const publishOnly = failed.length > 0 && failed.every(publishJobName);
  if (liveOk && publishOnly) {
    add('OK', name,
        `live versions match after ${run.conclusion} ${when}; failed jobs: ${failed.join(', ')} ${link}`);
    return;
  }
  add('FAIL', name, `${run.conclusion || run.status} ${when} ${link}`);
  if (failed.length > 0) {
    add('FAIL', `${name} failed jobs`, failed.join(', '));
  }
}

async function checkMarketplaceRun(tag, liveOk) {
  let runs = [];
  try {
    runs = await githubRuns('publish-marketplace.yml');
  } catch (err) {
    if (!String(err.message).includes('HTTP 404')) {
      throw err;
    }
  }
  const version = tag.replace(/^v/, '');
  const run = runs.find((row) => row.head_branch === tag) ||
      runs.find((row) => row.display_title === `Publish Marketplace ${tag}`) ||
      runs.find((row) => row.display_title === `Publish Marketplace ${version}`);
  const name = `Publish Marketplace ${tag}`;
  if (!run) {
    if (liveOk) {
      add('OK', name, 'live Marketplace version matches; no workflow run yet');
      return;
    }
    add('FAIL', name, 'no run found');
    return;
  }
  const when = amsterdam(run.updated_at || run.created_at);
  const link = run.html_url;
  if (run.status !== 'completed') {
    add('FAIL', name, `${run.status} ${when} ${link}`);
    return;
  }
  if (run.conclusion === 'success') {
    add('OK', name, `${run.conclusion} ${when} ${link}`);
    return;
  }
  if (liveOk) {
    add('OK', name, `live Marketplace version matches after ${run.conclusion} ${when} ${link}`);
    return;
  }
  add('FAIL', name, `${run.conclusion || run.status} ${when} ${link}`);
}

function printReport(stable, pre) {
  const fails = rows.filter((row) => row.level === 'FAIL').length;
  const warns = rows.filter((row) => row.level === 'WARN').length;
  console.log(`Stable target: ${stable || 'missing'}`);
  console.log(`Pre target: ${pre || 'missing'}`);
  console.log('');
  for (const row of rows) {
    console.log(`${row.level.padEnd(4)}  ${row.name}: ${row.detail}`);
  }
  console.log('');
  if (fails === 0 && warns === 0) {
    console.log('Everything is fine.');
  } else {
    console.log(`Not fine: ${fails} failed, ${warns} warning.`);
  }
  return fails === 0 && warns === 0;
}

async function main() {
  const ci = process.argv.includes('--ci');
  const releases = await getJson(
      'https://api.github.com/repos/mshobeyri/multimeter/releases?per_page=20');
  const stableRelease = releases.find((row) => !row.prerelease && !row.draft);
  const preRelease = releases.find((row) => row.prerelease && !row.draft);
  const stable = stableRelease ?
      String(stableRelease.tag_name || '').replace(/^v/, '') :
      '';
  const pre = preRelease ? String(preRelease.tag_name || '').replace(/^v/, '') : '';
  const preBase = pre.replace(/-pre$/, '');

  if (!stable) {
    add('FAIL', 'GitHub stable release', 'missing');
  } else {
    add('OK', 'GitHub stable release', stable);
  }
  if (!pre) {
    add('FAIL', 'GitHub pre-release', 'missing');
  } else {
    add('OK', 'GitHub pre-release', pre);
  }

  const [cli, mcp, market, ovsx, pluginJson, mcpJson, registry, gallery, brewText,
    actionTags] = await Promise.all([
    npmTags('mmt-testlight'),
    npmTags('mmt-mcp'),
    ci ? Promise.resolve(null) : marketplace(),
    ci ? Promise.resolve(null) : getJson('https://open-vsx.org/api/mshobeyri/multimeter'),
    ci ? Promise.resolve(null) : getJson('https://raw.githubusercontent.com/mshobeyri/multimeter-plugin/main/.cursor-plugin/plugin.json'),
    ci ? Promise.resolve(null) : getJson('https://raw.githubusercontent.com/mshobeyri/multimeter-plugin/main/mcp.json'),
    getJson('https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.mshobeyri/multimeter'),
    ci ? Promise.resolve(null) : getJson('https://api.mcp.github.com/v0.1/servers?search=io.github.mshobeyri/multimeter'),
    getText('https://raw.githubusercontent.com/mshobeyri/homebrew-multimeter/main/Formula/mmt-testlight.rb'),
    getJson('https://api.github.com/repos/mshobeyri/testlight-action/tags?per_page=30'),
  ]);

  expectEqual('npm mmt-testlight latest', cli.latest, stable);
  expectEqual('npm mmt-testlight pre', cli.pre, pre);
  expectEqual('npm mmt-mcp latest', mcp.latest, stable);
  expectEqual('npm mmt-mcp pre', mcp.pre, pre);
  if (!ci) {
    expectEqual('VS Code Marketplace stable', market.stable, stable);
    expectEqual('VS Code Marketplace pre', market.pre, preBase);
    expectEqual('Open VSX', ovsx.version, stable);
  }

  const brew = (brewText.match(/version\s+"([^"]+)"/) || [])[1];
  expectEqual('Homebrew tap', brew, stable);

  const actionNames = actionTags.map((row) => row.name);
  expectEqual(
      'GitHub Action tag',
      actionNames.find((name) => name === `v${stable}`) ? stable : actionNames[0],
      stable);
  if (actionNames.includes('v1')) {
    add('OK', 'GitHub Action float tag', 'v1');
  } else {
    add('FAIL', 'GitHub Action float tag', 'v1 missing');
  }

  const stableImage = await dockerTag(stable);
  const latestImage = await dockerTag('latest');
  const preImage = await dockerTag(pre);
  const preAlias = await dockerTag('pre');
  if (!stableImage) {
    add('FAIL', 'Docker stable tag', `${stable} missing`);
  } else {
    add('OK', 'Docker stable tag', stable);
  }
  if (!latestImage || !stableImage || latestImage.digest !== stableImage.digest) {
    add('FAIL', 'Docker latest',
        `digest ${latestImage ? latestImage.digest : 'missing'} (want ${stable})`);
  } else {
    add('OK', 'Docker latest', stable);
  }
  if (!preImage) {
    add('FAIL', 'Docker pre tag', `${pre} missing`);
  } else {
    add('OK', 'Docker pre tag', pre);
  }
  if (!preAlias || !preImage || preAlias.digest !== preImage.digest) {
    add('FAIL', 'Docker pre alias',
        `digest ${preAlias ? preAlias.digest : 'missing'} (want ${pre})`);
  } else {
    add('OK', 'Docker pre alias', pre);
  }

  const registryLatest = (registry.servers || []).find((row) =>
    row && row._meta && row._meta['io.modelcontextprotocol.registry/official'] &&
    row._meta['io.modelcontextprotocol.registry/official'].isLatest);
  const registryVersion = registryLatest && registryLatest.server ?
      registryLatest.server.version :
      undefined;
  const registryStatus = registryLatest && registryLatest._meta ?
      registryLatest._meta['io.modelcontextprotocol.registry/official'].status :
      undefined;
  if (registryVersion === stable && registryStatus === 'active') {
    add('OK', 'Official MCP Registry', `${registryVersion} active`);
  } else {
    add('FAIL', 'Official MCP Registry',
        `${registryVersion || 'missing'} ${registryStatus || ''} (want ${stable} active)`);
  }

  if (!ci) {
    const galleryServer = (gallery.servers || [])[0];
    if (!galleryServer || !galleryServer.server) {
      add('WARN', 'GitHub MCP gallery / VS Code @mcp', 'not listed');
    } else if (galleryServer.server.version === stable) {
      add('OK', 'GitHub MCP gallery / VS Code @mcp', galleryServer.server.version);
    } else {
      add('FAIL', 'GitHub MCP gallery / VS Code @mcp',
          `${galleryServer.server.version} (want ${stable})`);
    }

    const pluginVersion = pluginJson.version;
    const pluginWant = newerVersion(stable, preBase);
    expectEqual('Cursor plugin', pluginVersion, pluginWant);
    const args = mcpJson.mcpServers && mcpJson.mcpServers.multimeter &&
        mcpJson.mcpServers.multimeter.args;
    const pin = Array.isArray(args) ?
        String(args.find((item) => String(item).startsWith('mmt-mcp@')) || '')
            .replace(/^mmt-mcp@/, '') :
        '';
    expectEqual('Cursor plugin MCP pin', pin, stable);

    const azureExt = JSON.parse(
        fs.readFileSync(path.join(root, 'mmtazure/vss-extension.json'), 'utf8'));
    if (azureExt.version === stable) {
      add('OK', 'Azure Pipelines task Testlight@1', azureExt.version);
    } else {
      add('WARN', 'Azure Pipelines task Testlight@1',
          `${azureExt.version} (want ${stable}; not published from CI)`);
    }

    await checkReleaseRun(`v${stable}`, releaseLiveOk(`v${stable}`, stable, pre));
    await checkReleaseRun(`v${pre}`, releaseLiveOk(`v${pre}`, stable, pre));

    const testRuns = await githubRuns('test.yml');
    checkRun('Test dev', testRuns.find((row) => row.head_branch === 'dev'));
    checkRun('Test main', testRuns.find((row) => row.head_branch === 'main'));

    const mcpRuns = await githubRuns('publish-mcp-registry.yml');
    checkRun('Publish MCP Registry', mcpRuns[0]);

    const pluginRuns = await githubRuns('publish-cursor-plugin.yml');
    if (pluginRuns.length === 0) {
      add('WARN', 'Publish Cursor plugin',
          'no workflow run; live plugin version is checked above');
    } else {
      checkRun('Publish Cursor plugin', pluginRuns[0]);
    }

    await checkMarketplaceRun(`v${stable}`, rowOk('VS Code Marketplace stable'));
    await checkMarketplaceRun(`v${pre}`, rowOk('VS Code Marketplace pre'));
    await checkPublishKeys();
  }

  return printReport(stable, pre);
}

async function run() {
  const ci = process.argv.includes('--ci');
  const attempts = ci ? 8 : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    rows.length = 0;
    if (ci && attempt > 1) {
      console.log(`Published stores are not current yet; retry ${attempt}/${attempts}`);
      await new Promise((resolve) => setTimeout(resolve, 15000));
    }
    try {
      const fine = await main();
      if (fine || attempt === attempts) {
        process.exit(fine ? 0 : 1);
      }
    } catch (err) {
      if (attempt === attempts) {
        console.error(err && err.message ? err.message : err);
        process.exit(1);
      }
      console.log(`Check failed (${err && err.message ? err.message : err}); retry ${attempt}/${attempts}`);
    }
  }
}

await run();
