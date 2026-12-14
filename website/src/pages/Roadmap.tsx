import FadeIn from '../components/FadeIn'
import PageHero from '../components/PageHero'
import { Check, Clock, Circle } from 'lucide-react'
import Seo from '../components/Seo'

type ItemStatus = 'done' | 'in-progress' | 'planned'

interface RoadmapItem {
  title: string
  status: ItemStatus
}

interface RoadmapMonth {
  month: string
  year: number
  items: RoadmapItem[]
}

const roadmap: RoadmapMonth[] = [
  {
    month: 'November',
    year: 2025,
    items: [
      { title: 'HTTP / REST API testing', status: 'done' },
      { title: 'WebSocket support', status: 'done' },
      { title: 'YAML visual editor for .mmt files', status: 'done' },
      { title: 'Test flows with call, assert, check, delay', status: 'done' },
      { title: 'Input / output extraction (JSONPath, XPath, Regex)', status: 'done' },
      { title: 'Environment variables & presets', status: 'done' },
      { title: 'Import Postman collections, OpenAPI specs, WSDL, Bruno, and .http files', status: 'done' },
      { title: 'Auto-generated API documentation (HTML & Markdown)', status: 'done' },
    ],
  },
  {
    month: 'December',
    year: 2025,
    items: [
      { title: 'Version 1.0 release', status: 'done' },
      { title: 'AI assistant (@Multimeter chat participant)', status: 'done' },
      { title: 'Curl command import & execution', status: 'done' },
      { title: 'Test suite (type: suite)', status: 'done' },
      { title: 'Drag & drop test flow builder', status: 'done' },
      { title: 'Certificate management panel', status: 'done' },
      { title: 'Run button glyphs in YAML', status: 'done' },
      { title: 'History panel', status: 'done' },
      { title: 'File picker for imports & suite items', status: 'done' },
    ],
  },
  {
    month: 'January',
    year: 2026,
    items: [
      { title: 'Suite bundle runner with parallel groups', status: 'done' },
      { title: 'Suite hierarchy UI with tree view', status: 'done' },
      { title: 'Test autocomplete (call, check, assert)', status: 'done' },
      { title: 'Input auto complete', status: 'done' },
      { title: 'Major UI overhaul (API, test, suite panels)', status: 'done' },
      { title: 'Environment presets table & config file', status: 'done' },
      { title: 'Import files from workspace root (+/)', status: 'done' },
      { title: 'Report success field for assertions', status: 'done' },
    ],
  },
  {
    month: 'February',
    year: 2026,
    items: [
      { title: 'Mock server with history', status: 'done' },
      { title: 'HTTPS & self-signed certificate handling', status: 'done' },
      { title: 'Connection tracker panel', status: 'done' },
      { title: 'Set environment variable step (setenv)', status: 'done' },
      { title: 'External code execution in tests', status: 'done' },
      { title: 'Interactive API docs with try-it & CORS', status: 'done' },
      { title: 'Test input / output definitions', status: 'done' },
      { title: 'CLI testlight improvements', status: 'done' },
      { title: 'Official website launch', status: 'done' },
    ],
  },
  {
    month: 'March',
    year: 2026,
    items: [
      { title: 'Suite environment & export fields', status: 'done' },
      { title: 'Auto-generate reports from suites (JUnit, HTML, Markdown, MMT)', status: 'done' },
      { title: 'Suite overview section (pass/fail/skip counts)', status: 'done' },
      { title: 'Mock server in tests (run step)', status: 'done' },
      { title: '4-tab suite edit panel (Tests, Servers, Environment, Exports)', status: 'done' },
      { title: 'Report format toggle & duration tracking', status: 'done' },
      { title: 'Website: mock server & reports sections, Robot Framework comparison', status: 'done' },
    ],
  },
  {
    month: 'April',
    year: 2026,
    items: [
      { title: 'gRPC protocol support', status: 'done' },
      { title: 'Proto file import & service discovery', status: 'done' },
      { title: 'gRPC streaming (unary, server, client, bidi)', status: 'done' },
      { title: 'GraphQL protocol support', status: 'done' },
      { title: 'GraphQL operations, variables & response extraction', status: 'done' },
    ],
  },
  {
    month: 'May',
    year: 2026,
    items: [
      { title: 'Load testing beta (type: loadtest)', status: 'done' },
      { title: 'Load reports in MMT, HTML, Markdown, and JUnit XML', status: 'done' },
      { title: 'Load report viewer with metrics and charts', status: 'done' },
      { title: 'Test flow as flowchart view', status: 'done' },
      { title: 'Bruno & .http file import', status: 'done' },
      { title: 'Fuzzy string comparison operators', status: 'done' },
    ],
  },
  {
    month: 'June',
    year: 2026,
    items: [
      { title: 'Data imports from JSON, YAML, and CSV', status: 'done' },
      { title: 'Default API outputs (body, headers, cookies, status, duration)', status: 'done' },
      { title: 'HTTP version, timeout, and curl handling improvements', status: 'done' },
      { title: 'mTLS & certificate refinements with examples', status: 'done' },
      { title: 'Workspace environment file (multimeter.mmt)', status: 'done' },
      { title: 'Mock server status bar & UI polish', status: 'done' },
      { title: 'Marketplace readme via EXTENSION.md', status: 'done' },
    ],
  },
  {
    month: 'July',
    year: 2026,
    items: [
      { title: 'Bundled MCP server for Copilot & AI agents', status: 'done' },
      { title: 'urlencoded & binary request body formats', status: 'done' },
      { title: 'omit keyword for request fields and missing outputs', status: 'done' },
      { title: 'Suite items field, else branches, and richer if / compare ops', status: 'done' },
      { title: 'Detailed Markdown report export (md-detailed)', status: 'done' },
      { title: 'Theme-aligned UI chrome (tabs, buttons, accents, checkboxes)', status: 'done' },
      { title: 'Env tokens in mock servers; Monaco & history theme sync', status: 'done' }
    ],
  },
  {
    month: 'August',
    year: 2026,
    items: [
      { title: 'Test call caching (cache on imported tests within a run)', status: 'done' },
      { title: 'Get Started first-run onboarding', status: 'done' },
      { title: 'Temp Files panel for unsaved .mmt drafts', status: 'done' },
      { title: 'Open-source launch (Apache 2.0)', status: 'done' },
      { title: 'Remote / Docker workspace .mmt editor', status: 'done' },
      { title: 'Cross-platform curl (Bash, PowerShell, CMD)', status: 'done' },
      { title: 'Tester UI as a working copy, with YAML ERROR in the header', status: 'done' },
      { title: 'PKCS#12 / PFX client certificates', status: 'done' },
      { title: 'Open OpenAPI, Bruno, and .http files as MMT (spec editor picker)', status: 'done' },
      { title: 'Test and suite report filters (All / Passed / Failed)', status: 'done' },
    ],
  },
  {
    month: 'September',
    year: 2026,
    items: [
      { title: 'AI Judge for non-deterministic replies (Ollama and cloud)', status: 'done' },
      { title: 'Built-in judge checks (relevance, faithfulness, factuality, and more)', status: 'done' },
      { title: 'Scaffold-first MCP authoring (scaffold_test, suggest_assertions)', status: 'done' },
      { title: 'OpenAPI $ref resolution and server variables mapped to env', status: 'done' },
      { title: 'Optional HTTP method, o: output tokens, and YAML-typed expects', status: 'done' },
      { title: 'Mock match filters with check / expect operators', status: 'done' },
      { title: 'Testlight GitHub Action and mmt-mcp on npm', status: 'done' },
      { title: 'Website docs gallery, GEO/SEO, and AI-native positioning', status: 'done' },
      { title: 'Multipart form-data & file upload bodies', status: 'done' },
      { title: 'Suite tag filter (filter.only / filter.skip; CLI --tag / --skip-tag)', status: 'done' },
      { title: 'Expanded r: / c: dynamic values (UTC, offsets, temporal ranges)', status: 'done' },
      { title: 'Time comparison operators (=5s~ / !Ns~)', status: 'done' },
      { title: 'Azure Pipelines Testlight@1 task', status: 'done' },
      { title: 'API tester auto body format, pretty/raw/preview, image preview', status: 'done' },
    ],
  },
  {
    month: 'October',
    year: 2026,
    items: [
      { title: 'Token form consistency (bare whole-value, << >>, and {{ }} aliases)', status: 'done' },
      { title: 'API tester request/response split, Auth tab, Examples, and More menu', status: 'done' },
      { title: 'Cmd/Ctrl+Enter Send / Run; token mirror and header/cookie extract', status: 'done' },
      { title: 'Typed env values in JSON requests and the Environment panel', status: 'done' },
      { title: 'setenv chaining across API, test, and suite runs', status: 'done' },
      { title: 'File-backed env values (./….mmt live variables)', status: 'done' },
      { title: 'Views dock for relocating Multimeter panels', status: 'done' },
      { title: 'Stable 1.44.5 release (extension, Testlight CLI, MCP)', status: 'done' },
    ],
  },
  {
    month: 'November',
    year: 2026,
    items: [
      { title: 'Anonymous usage telemetry (feature flags only; no API payloads)', status: 'done' },
      { title: 'Telemetry opt-out (VS Code + multimeter.telemetry.enabled)', status: 'done' },
      { title: 'Docs and privacy wording for usage telemetry', status: 'done' },
      { title: 'Convert .mmt APIs/tests/suites/env to Postman (Collection v2.1)', status: 'done' },
      { title: 'API tester Sandbox mode (Edit / Telescope / Sandbox)', status: 'done' },
      { title: 'YAML context menu: copy request YAML and curl', status: 'done' },
      { title: 'Soft Expect under Outputs; map toggle for imported snapshots', status: 'done' },
      { title: 'Large-suite performance (skip, hierarchy pool, report spill)', status: 'done' },
      { title: 'Suite partial-run status rollup and invalid classification', status: 'done' },
      { title: 'Click suite fail icon to open the first failed case', status: 'done' },
      { title: 'Open Food Facts, Shields.io, and PokéAPI example suites', status: 'done' },
      { title: 'Stable 1.50.2 release (extension, Testlight CLI, MCP)', status: 'done' },
    ],
  },
  {
    month: 'December',
    year: 2026,
    items: [
      { title: 'Stable 1.51.2 release (extension, Testlight CLI, MCP)', status: 'done' },
      { title: 'Suite params for report overview extras', status: 'done' },
      { title: 'Report every call/http step even without expect', status: 'done' },
      { title: 'Curl and Postman export for XML and non-JSON bodies', status: 'done' },
      { title: 'Suite FileStore warm on open for faster Start', status: 'done' },
      { title: 'Suite autocomplete for environment and export', status: 'done' },
      { title: 'Hide omit leaves in Telescope JSON/XML', status: 'done' },
      { title: 'Website redesign (brand-matched mmt.dev)', status: 'in-progress' },
      { title: 'Response schema / contract validation (JSON Schema)', status: 'planned' },
      { title: 'Outbound HTTP(S) proxy support', status: 'planned' },
      { title: 'Cookie jar / session persistence across requests', status: 'planned' },
      { title: 'OpenAPI export from .mmt API files', status: 'planned' },
      { title: 'Advanced load thresholds and distributed execution', status: 'planned' },
    ],
  },
]

const statusConfig: Record<ItemStatus, { icon: typeof Check; color: string; bg: string; label: string }> = {
  done: { icon: Check, color: 'text-primary', bg: 'bg-primary/10', label: 'Shipped' },
  'in-progress': { icon: Clock, color: 'text-yellow-400', bg: 'bg-yellow-400/10', label: 'In Progress' },
  planned: { icon: Circle, color: 'text-muted', bg: 'bg-slate-500/10', label: 'Planned' },
}

export default function Roadmap() {
  return (
    <div className="bg-surface pb-24">
      <Seo
        title="Roadmap — Multimeter"
        description="What Multimeter has shipped and what is coming next for the AI-powered REST Client in VS Code."
        path="/roadmap"
      />
      <PageHero
        eyebrow="Public build"
        title="Roadmap"
        lead="What we've shipped and what's coming next. Built in public, driven by the community."
      >
        <div className="mt-6 flex flex-wrap items-center gap-5">
          {Object.entries(statusConfig).map(([key, cfg]) => (
            <div key={key} className="flex items-center gap-2 text-sm">
              <cfg.icon size={14} className={cfg.color} />
              <span className="text-muted">{cfg.label}</span>
            </div>
          ))}
        </div>
      </PageHero>

      <section className="taste-section border-t border-border !pt-12 !pb-0">
        <div className="taste-wrap max-w-4xl">
          <div className="space-y-0">
            {[...roadmap].reverse().map((month, mi, months) => {
              const allDone = month.items.every((i) => i.status === 'done')
              const hasInProgress = month.items.some((i) => i.status === 'in-progress')
              const isLast = mi === months.length - 1

              return (
                <FadeIn key={`${month.month}-${month.year}`} delay={mi * 40}>
                  <div className="flex gap-6">
                    <div className="hidden w-10 shrink-0 sm:flex sm:flex-col sm:items-center">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 bg-surface ${
                          allDone
                            ? 'border-green-400'
                            : hasInProgress
                              ? 'border-yellow-400'
                              : 'border-slate-600'
                        }`}
                      >
                        {allDone ? (
                          <Check size={18} className="text-primary" />
                        ) : hasInProgress ? (
                          <Clock size={18} className="text-yellow-400" />
                        ) : (
                          <Circle size={18} className="text-muted" />
                        )}
                      </div>
                      {!isLast ? (
                        <div className="min-h-12 w-px flex-1 bg-border" aria-hidden />
                      ) : null}
                    </div>

                    <div className={`min-w-0 flex-1 ${isLast ? '' : 'pb-12'}`}>
                      <h3 className="font-display mb-1 text-xl font-medium tracking-tight text-ink">
                        {month.month} {month.year}
                      </h3>
                      <div className="mt-3 border border-border bg-surface-light/40 p-5">
                        <ul className="space-y-3">
                          {month.items.map((item) => {
                            const cfg = statusConfig[item.status]
                            return (
                              <li key={item.title} className="flex items-start gap-3">
                                <div
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${cfg.bg}`}
                                >
                                  <cfg.icon size={14} className={cfg.color} />
                                </div>
                                <span
                                  className={
                                    item.status === 'in-progress'
                                      ? 'font-medium text-ink'
                                      : 'text-muted'
                                  }
                                >
                                  {item.title}
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                </FadeIn>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
