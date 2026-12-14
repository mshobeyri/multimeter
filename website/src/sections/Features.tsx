import {
  Bot,
  DollarSign,
  Gauge,
  GitBranch,
  MousePointer2,
  Repeat,
  Scale,
  Server,
  Terminal,
  Workflow,
} from 'lucide-react'

const features = [
  {
    icon: DollarSign,
    title: 'Free & Open Source',
    description:
      'Apache License 2.0. No subscriptions, no feature gates, no cloud lock-in.',
  },
  {
    icon: GitBranch,
    title: 'Git-Native & Local',
    description:
      'Plain YAML .mmt files in your repo. Diffs, PRs, and reviews stay local — no cloud sync of secrets.',
  },
  {
    icon: Scale,
    title: 'AI Response Checks',
    description:
      'Score non-deterministic replies in the same test flow — relevance, similarity, faithfulness, and factuality with your own model.',
  },
  {
    icon: Bot,
    title: 'AI Test Generation',
    description:
      'Generate and refine .mmt tests from a description or an OpenAPI spec with Cursor, Copilot, or Claude via MCP.',
  },
  {
    icon: MousePointer2,
    title: 'Flows as Files',
    description:
      'Multi-step test flows are first-class YAML files — concise, reviewable, and easy to change.',
  },
  {
    icon: Workflow,
    title: 'Flowchart View',
    description:
      'See branches, loops, calls, and asserts as a flowchart for faster review.',
  },
  {
    icon: Server,
    title: 'Built-in Mock Server',
    description:
      'HTTP and WebSocket mocks from .mmt files — for local development and integration tests.',
  },
  {
    icon: Terminal,
    title: 'CI/CD Ready',
    description:
      'Run the same flows with testlight in pipelines — parallel stages, reused setup, and HTML, Markdown, or JUnit reports.',
  },
  {
    icon: Gauge,
    title: 'Load Testing (Beta)',
    description:
      'Reuse a .mmt scenario with threads, ramp-up, and load-oriented reports.',
  },
  {
    icon: Repeat,
    title: 'Import Other Tools',
    description:
      'Bring in Postman, OpenAPI, WSDL, Bruno, .http, and curl — keep shipping as .mmt.',
  },
]

export default function Features() {
  return (
    <section
      id="features"
      className="taste-section border-t border-border"
    >
      <div className="taste-wrap">
        <h2 className="taste-heading font-display mb-3 text-[clamp(1.75rem,2.4vw,3rem)] tracking-tight text-ink">
          What ships in the box
        </h2>
        <p className="mb-8 max-w-2xl text-base leading-relaxed text-muted sm:mb-10">
          Multi-step YAML flows first. Mocks, suites, and CI reuse the same files.
        </p>
        <div className="grid grid-cols-1 gap-x-12 border-t border-border sm:grid-cols-2">
          {features.map((feature) => (
            <div key={feature.title} className="flex gap-3 border-b border-border py-4 sm:gap-4 sm:py-6">
              <feature.icon
                size={20}
                className="mt-0.5 shrink-0 text-primary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h3 className="font-display mb-1 text-base font-medium tracking-tight text-ink">
                  {feature.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted">{feature.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
