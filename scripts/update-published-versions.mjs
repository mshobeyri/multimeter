#!/usr/bin/env node
// Refresh the published-versions table in AGENTS.md from live registries.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const agentsPath = path.join(root, 'AGENTS.md');
const BEGIN = '<!-- published-versions:begin -->';
const END = '<!-- published-versions:end -->';

async function getJson(url, init) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'multimeter-published-versions',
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
    headers: {'User-Agent': 'multimeter-published-versions'},
  });
  if (!res.ok) {
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  return res.text();
}

function cell(value) {
  if (value === undefined || value === null || value === '') {
    return '—';
  }
  return String(value);
}

async function npmTags(name) {
  const data = await getJson(`https://registry.npmjs.org/${name}`);
  const tags = data['dist-tags'] || {};
  return {latest: tags.latest, pre: tags.pre};
}

async function dockerTags() {
  const data = await getJson(
      'https://hub.docker.com/v2/repositories/mshobeyri/mmt-testlight/tags?page_size=100');
  const names = (data.results || []).map((row) => row.name);
  const byVersion = (a, b) => {
    const pa = a.split(/[.-]/).map((part) => Number(part) || 0);
    const pb = b.split(/[.-]/).map((part) => Number(part) || 0);
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) {
        return pb[i] - pa[i];
      }
    }
    return 0;
  };
  const stable = names.filter((name) => /^\d+\.\d+\.\d+$/.test(name)).sort(byVersion);
  const pre = names.filter((name) => /^\d+\.\d+\.\d+-pre$/.test(name)).sort(byVersion);
  return {
    taggedLatest: stable[0],
    pre: names.includes('pre') ? (pre[0] || 'pre') : '—',
  };
}

async function githubReleases() {
  const data = await getJson(
      'https://api.github.com/repos/mshobeyri/multimeter/releases?per_page=20');
  const stable = data.find((row) => !row.prerelease && !row.draft);
  const pre = data.find((row) => row.prerelease && !row.draft);
  return {
    stable: stable ? String(stable.tag_name || '').replace(/^v/, '') : undefined,
    pre: pre ? String(pre.tag_name || '').replace(/^v/, '') : undefined,
  };
}

async function homebrew() {
  const text = await getText(
      'https://raw.githubusercontent.com/mshobeyri/homebrew-multimeter/main/Formula/mmt-testlight.rb');
  const match = text.match(/version\s+"([^"]+)"/);
  return match ? match[1] : undefined;
}

async function githubAction() {
  const tags = await getJson(
      'https://api.github.com/repos/mshobeyri/testlight-action/tags?per_page=30');
  const names = tags.map((row) => row.name);
  const versioned = names.filter((name) => /^v\d+\.\d+\.\d+$/.test(name));
  return {
    latest: versioned[0] ? versioned[0].replace(/^v/, '') : undefined,
    float: names.includes('v1') ? 'v1' : undefined,
  };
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

async function openVsx() {
  const data = await getJson('https://open-vsx.org/api/mshobeyri/multimeter');
  return data.version;
}

async function cursorPlugin() {
  const data = await getJson(
      'https://raw.githubusercontent.com/mshobeyri/multimeter-plugin/main/.cursor-plugin/plugin.json');
  let mcp;
  try {
    const mcpJson = await getJson(
        'https://raw.githubusercontent.com/mshobeyri/multimeter-plugin/main/mcp.json');
    const args = mcpJson.mcpServers && mcpJson.mcpServers.multimeter &&
        mcpJson.mcpServers.multimeter.args;
    const pin = Array.isArray(args) ?
        args.find((item) => String(item).startsWith('mmt-mcp@')) :
        undefined;
    mcp = pin ? String(pin).replace(/^mmt-mcp@/, '') : undefined;
  } catch {
    mcp = undefined;
  }
  return {version: data.version, mcp};
}

async function mcpRegistry() {
  const data = await getJson(
      'https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.mshobeyri/multimeter');
  const latest = (data.servers || []).find((row) =>
    row && row._meta && row._meta['io.modelcontextprotocol.registry/official'] &&
    row._meta['io.modelcontextprotocol.registry/official'].isLatest);
  return latest && latest.server ? latest.server.version : undefined;
}

async function githubMcpGallery() {
  const data = await getJson(
      'https://api.mcp.github.com/v0.1/servers?search=io.github.mshobeyri/multimeter');
  const first = (data.servers || [])[0];
  if (!first || !first.server) {
    return 'not listed';
  }
  return first.server.version;
}

function azureTask() {
  const ext = JSON.parse(
      fs.readFileSync(path.join(root, 'mmtazure/vss-extension.json'), 'utf8'));
  const task = JSON.parse(
      fs.readFileSync(path.join(root, 'mmtazure/testlight/task.json'), 'utf8'));
  const version = task.version || {};
  return `${ext.version} (task ${version.Major}.${version.Minor}.${version.Patch}; not published from CI)`;
}

function renderTable(rows, checked) {
  const lines = [
    BEGIN,
    '',
    `Live published versions. Refresh with \`node scripts/update-published-versions.mjs\` after every release or pre-release, once CI and the manual stores have finished. Last checked **${checked}**.`,
    '',
    '| Artifact | Stable / latest | Pre |',
    '|---|---|---|',
  ];
  for (const row of rows) {
    lines.push(`| ${row.name} | ${cell(row.stable)} | ${cell(row.pre)} |`);
  }
  lines.push('', END);
  return lines.join('\n');
}

async function collect() {
  const [
    releases,
    cliNpm,
    mcpNpm,
    docker,
    brew,
    action,
    market,
    ovsx,
    plugin,
    registry,
    gallery,
  ] = await Promise.all([
    githubReleases().catch((err) => ({error: err.message})),
    npmTags('mmt-testlight').catch((err) => ({error: err.message})),
    npmTags('mmt-mcp').catch((err) => ({error: err.message})),
    dockerTags().catch((err) => ({error: err.message})),
    homebrew().catch((err) => ({error: err.message})),
    githubAction().catch((err) => ({error: err.message})),
    marketplace().catch((err) => ({error: err.message})),
    openVsx().catch((err) => ({error: err.message})),
    cursorPlugin().catch((err) => ({error: err.message})),
    mcpRegistry().catch((err) => ({error: err.message})),
    githubMcpGallery().catch((err) => ({error: err.message})),
  ]);

  const fail = (row) => row && row.error ? `error: ${row.error}` : undefined;

  return [
    {
      name: 'GitHub Release (`mshobeyri/multimeter`)',
      stable: fail(releases) || releases.stable,
      pre: fail(releases) || releases.pre,
    },
    {
      name: 'npm `mmt-testlight`',
      stable: fail(cliNpm) || cliNpm.latest,
      pre: fail(cliNpm) || cliNpm.pre,
    },
    {
      name: 'npm `mmt-mcp`',
      stable: fail(mcpNpm) || mcpNpm.latest,
      pre: fail(mcpNpm) || mcpNpm.pre,
    },
    {
      name: 'Docker `mshobeyri/mmt-testlight`',
      stable: fail(docker) || docker.taggedLatest,
      pre: fail(docker) || docker.pre,
    },
    {
      name: 'Homebrew tap `mshobeyri/homebrew-multimeter`',
      stable: fail(brew) || brew,
      pre: 'skipped',
    },
    {
      name: 'GitHub Action `mshobeyri/testlight-action`',
      stable: fail(action) ||
          `${action.latest}${action.float ? ` (\`${action.float}\`)` : ''}`,
      pre: 'skipped',
    },
    {
      name: 'VS Code Marketplace `mshobeyri.multimeter`',
      stable: fail(market) || market.stable,
      pre: fail(market) || market.pre,
    },
    {
      name: 'Open VSX `mshobeyri/multimeter`',
      stable: fail(ovsx) || ovsx,
      pre: 'skipped',
    },
    {
      name: 'Cursor plugin `mshobeyri/multimeter-plugin`',
      stable: fail(plugin) || plugin.version,
      pre: fail(plugin) || plugin.version,
    },
    {
      name: 'Cursor plugin MCP pin `mmt-mcp`',
      stable: fail(plugin) || plugin.mcp,
      pre: fail(plugin) || plugin.mcp,
    },
    {
      name: 'Official MCP Registry `io.github.mshobeyri/multimeter`',
      stable: fail(registry) || registry,
      pre: 'skipped',
    },
    {
      name: 'GitHub MCP gallery (`github.com/mcp`, VS Code `@mcp`)',
      stable: fail(gallery) || gallery,
      pre: '—',
    },
    {
      name: 'Azure Pipelines task `Testlight@1`',
      stable: azureTask(),
      pre: '—',
    },
  ];
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function main() {
  const rows = await collect();
  const table = renderTable(rows, today());
  const agents = fs.readFileSync(agentsPath, 'utf8');
  if (!agents.includes(BEGIN) || !agents.includes(END)) {
    throw new Error(`AGENTS.md is missing ${BEGIN} / ${END}`);
  }
  const next = agents.replace(
      new RegExp(`${BEGIN}[\\s\\S]*?${END}`),
      table);
  fs.writeFileSync(agentsPath, next);
  console.log(table);
}

await main();
