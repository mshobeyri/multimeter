import { Link } from 'react-router-dom'
import { ArrowRight, Check, Layers, FileCode2, GitBranch, Zap, Braces, Shrink, ShieldCheck, Puzzle } from 'lucide-react'
import Seo from '../components/Seo'
import FadeIn from '../components/FadeIn'
import PageHero from '../components/PageHero'

const marketplace =
  'https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter'

const openMeteoSample =
  'https://github.com/mshobeyri/multimeter/tree/dev/examples/real-projects/open-meteo-mmt'

const reasons = [
  {
    icon: Layers,
    title: 'Separated files — the AI chooses what to read',
    vs: 'Postman',
    body:
      'Collections push agents toward one big JSON blob. Multimeter splits work into api/, test/<area>/, suite.mmt, and env. An agent can open one area folder instead of the whole project.',
    proof:
      'Open-Meteo sample: ~42 KB across ~98 small files vs ~91 KB in one Postman collection — change locality is one or two files.',
  },
  {
    icon: Puzzle,
    title: 'API files as a proxy — one context for many tests',
    vs: 'Bruno & Postman',
    body:
      'Similar cases often repeat method, URL, headers, and bodies. In Multimeter the API file owns the request. Tests only pass inputs and check outputs — ten scenarios share one contract.',
    proof:
      'Agents reason about a small inputs/outputs card, not duplicated payloads in every file.',
  },
  {
    icon: GitBranch,
    title: 'Suites instead of collections — order is editable data',
    vs: 'Collections',
    body:
      'Run order in collections is often implicit or UI-driven. A Multimeter suite is an explicit YAML list. Parallel by default; then separates sequential stages. Reordering is a list edit an agent can patch safely.',
    proof: 'Orchestration stays declarative — same format as the tests themselves.',
  },
  {
    icon: Zap,
    title: 'Parallel runs without a JS harness',
    vs: 'Pure JS, Postman, Bruno',
    body:
      'Getting parallelism from a coding framework means maintaining a codebase. Newman and Bruno runners stay largely sequential. Multimeter parallelizes suite groups and test stages in YAML, with same-run call cache for login and setup.',
    proof:
      'Open-Meteo sample: ~0.8–1.0 s (testlight) vs ~4.3–5.7 s (Newman) for the same live calls.',
  },
  {
    icon: FileCode2,
    title: 'Declarative flows — less code in the context window',
    vs: 'pm.test & scripts',
    body:
      'Postman’s power path is scripts. Bruno leans on JS for anything non-trivial. That code is verbose and easy to hallucinate. Multimeter flows are steps: call, expect, assert, check — compact operators, not mini-programs.',
    proof: 'Less invented API surface; validate treats YAML as structured data.',
  },
  {
    icon: Braces,
    title: 'JSON and XML as YAML — denser context',
    vs: 'Escaped blobs',
    body:
      'Bodies and expects live as YAML structure instead of escaped JSON inside JSON or XML inside scripts. Nesting stays readable; diffs stay line-oriented; tokens (e:, i:, r:, c:) stay short.',
    proof: 'Fewer characters for the same tree — a format models already handle well.',
  },
]

const extras = [
  {
    icon: Shrink,
    title: 'Machine context beats dumping the file',
    body:
      'MCP and testlight expose API cards and scaffold_test so agents start from a compact contract, not a full OpenAPI dump or blank-page YAML.',
  },
  {
    icon: ShieldCheck,
    title: 'Validate is the integrity check',
    body:
      'After every generate or modify: validate → format. Wrong YAML gets compiler-like errors. The agent stops when valid — not when the prose looks right.',
  },
  {
    icon: Layers,
    title: 'Same files for human, AI, and CI',
    body:
      'What VS Code edits is what MCP scaffolds and what testlight runs. No cloud collection vs local export vs AI-generated script — one Git-native truth.',
  },
]

export default function WhyAi() {
  return (
    <>
      <Seo
        title="Why Multimeter is better with AI — low-context API testing"
        description="How Multimeter keeps AI agents accurate: separated files, API proxies, declarative suites, parallel runs, and validate loops — vs Postman and Bruno."
        path="/why-ai"
      />
      <div className="bg-surface pb-24">
        <PageHero
          eyebrow="AI integrity"
          title={
            <>
              Why Multimeter is better with <span className="gradient-text">AI</span>
            </>
          }
          lead="Practical integrity: agents create, change, and run API tests without drowning in context or inventing scripts. Small surfaces, clear contracts, validate loop."
        />

        <section className="taste-section border-t border-border !pt-12 !pb-0">
          <div className="taste-wrap max-w-3xl">
            <FadeIn>
              <div className="mb-14 border border-primary/25 bg-primary/5 px-6 py-5">
                <p className="mb-2 font-display font-medium tracking-tight text-ink">
                  One-line thesis
                </p>
                <p className="leading-relaxed text-muted">
                  Postman and Bruno optimize for interactive request collections. Multimeter
                  optimizes for composable, Git-native contracts — so AI loads less, reuses more,
                  edits surgically, runs in parallel, and proves correctness with validate.
                </p>
              </div>
            </FadeIn>

            <div className="mb-16 space-y-12">
              {reasons.map((reason, index) => {
                const Icon = reason.icon
                return (
                  <FadeIn key={reason.title} delay={40 + index * 20}>
                    <article>
                      <div className="mb-3 flex items-start gap-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <Icon size={20} />
                        </div>
                        <div>
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">
                            {index + 1}. vs {reason.vs}
                          </p>
                          <h2 className="font-display text-xl font-medium leading-snug tracking-tight text-ink sm:text-2xl">
                            {reason.title}
                          </h2>
                        </div>
                      </div>
                      <p className="mb-3 pl-14 leading-relaxed text-muted">{reason.body}</p>
                      <p className="flex items-start gap-2 pl-14 text-sm text-muted">
                        <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                        <span>{reason.proof}</span>
                      </p>
                    </article>
                  </FadeIn>
                )
              })}
            </div>

            <FadeIn>
              <h2 className="font-display mb-6 text-2xl font-medium tracking-tight text-ink">
                What else keeps agents honest
              </h2>
              <ul className="mb-14 space-y-4">
                {extras.map((item) => {
                  const Icon = item.icon
                  return (
                    <li
                      key={item.title}
                      className="flex items-start gap-4 border border-border bg-surface-light/30 px-5 py-4"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon size={18} />
                      </div>
                      <div>
                        <h3 className="mb-1 font-display font-medium tracking-tight text-ink">
                          {item.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-muted">{item.body}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </FadeIn>

            <FadeIn>
              <h2 className="font-display mb-4 text-2xl font-medium tracking-tight text-ink">
                Measured on a real sample
              </h2>
              <p className="mb-6 leading-relaxed text-muted">
                Same live Open-Meteo HTTP coverage (~61 calls). Multimeter runs in parallel with
                field expects; the Postman mirror is sequential status-200 checks.
              </p>
              <div className="mb-4 overflow-x-auto border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface">
                      <th className="px-4 py-3 text-left font-medium text-muted">Metric</th>
                      <th className="px-4 py-3 text-left font-medium text-muted">
                        Postman (Newman)
                      </th>
                      <th className="px-4 py-3 text-left font-medium text-primary">Multimeter</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-surface-light/30">
                      <td className="px-4 py-3 text-muted">Wall clock</td>
                      <td className="px-4 py-3 text-muted">~4.3–5.7 s</td>
                      <td className="px-4 py-3 text-ink">~0.8–1.0 s</td>
                    </tr>
                    <tr className="bg-surface/50">
                      <td className="px-4 py-3 text-muted">On disk / AI context</td>
                      <td className="px-4 py-3 text-muted">~91 KB (1 JSON)</td>
                      <td className="px-4 py-3 text-ink">~42 KB (~98 files)</td>
                    </tr>
                    <tr className="bg-surface-light/30">
                      <td className="px-4 py-3 text-muted">Assertions</td>
                      <td className="px-4 py-3 text-muted">61 status-200</td>
                      <td className="px-4 py-3 text-ink">~340 field expects</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mb-14">
                <a
                  href={openMeteoSample}
                  className="text-primary hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Browse the Open-Meteo sample project
                </a>
                {' · '}
                <Link to="/compare/postman" className="text-primary hover:underline">
                  Full Postman comparison
                </Link>
              </p>
            </FadeIn>

            <FadeIn>
              <div className="mb-10 flex flex-col gap-3 sm:flex-row">
                <a
                  href={marketplace}
                  className="taste-btn taste-btn-primary group inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Install in VS Code
                  <ArrowRight
                    size={15}
                    className="m-arrow transition-transform group-hover:translate-x-[3px]"
                  />
                </a>
                <Link
                  to="/docs/features/mcp"
                  className="taste-btn taste-btn-secondary inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
                >
                  MCP docs
                </Link>
              </div>
              <p className="text-sm text-muted">
                Also see{' '}
                <Link to="/compare/bruno" className="text-primary hover:underline">
                  vs Bruno
                </Link>
                {' · '}
                <Link to="/compare/promptfoo" className="text-primary hover:underline">
                  vs Promptfoo
                </Link>
                {' · '}
                <a href="/for-agents.html" className="text-primary hover:underline">
                  For AI agents
                </a>
              </p>
            </FadeIn>
          </div>
        </section>
      </div>
    </>
  )
}
