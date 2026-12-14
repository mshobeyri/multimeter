import type { ReactNode } from 'react'
import FadeIn from '../components/FadeIn'
import { FileText, Server, Terminal, Workflow } from 'lucide-react'

type Cell = {
  id: string
  eyebrow: string
  eyebrowClass: string
  icon: ReactNode
  title: string
  description: ReactNode
  bullets: string[]
  bulletClass: string
}

const CELLS: Cell[] = [
  {
    id: 'mock-server',
    eyebrow: 'Mock Server',
    eyebrowClass: 'text-primary',
    icon: <Server size={16} />,
    title: 'Mock APIs in YAML',
    description: (
      <>
        HTTP and WebSocket mocks from{' '}
        <code className="text-accent bg-accent/10 px-1.5 py-0.5 rounded text-sm">.mmt</code>{' '}
        files — start in milliseconds, stay in Git.
      </>
    ),
    bullets: [
      'Routes, status codes, and dynamic responses in YAML',
      'Reflect mode and template variables — no extra tools',
      'Start from suites, tests, or the VS Code panel',
    ],
    bulletClass: 'bg-primary',
  },
  {
    id: 'documentation',
    eyebrow: 'API Documentation',
    eyebrowClass: 'text-primary',
    icon: <FileText size={16} />,
    title: 'Docs that never go stale.',
    description: (
      <>
        Generate polished API docs from the same{' '}
        <code className="text-accent bg-accent/10 px-1.5 py-0.5 rounded text-sm">.mmt</code>{' '}
        files you already maintain — no separate doc repo, no copy-paste drift.
      </>
    ),
    bullets: [
      'Generated from the same .mmt API files you already write',
      'Interactive examples with dark and light themes',
      'Export HTML or Markdown when you need to share',
    ],
    bulletClass: 'bg-primary',
  },
  {
    id: 'test-flows',
    eyebrow: 'Test Flows',
    eyebrowClass: 'text-primary',
    icon: <Workflow size={16} />,
    title: 'Declarative flows. Not scripts.',
    description: (
      <>
        Multi-step API scenarios as first-class{' '}
        <code className="text-primary bg-primary/10 px-1.5 py-0.5 rounded text-sm">.mmt</code>{' '}
        YAML — readable, concise, and easy for humans and AI tools to understand and modify.
      </>
    ),
    bullets: [
      'Call, assert, loop, and branch as declarative YAML steps',
      'Review paths in a flowchart — edit as code when you need to',
      'Same files in VS Code and CI with testlight',
    ],
    bulletClass: 'bg-primary',
  },
  {
    id: 'ci-cd',
    eyebrow: 'CI/CD Ready',
    eyebrowClass: 'text-primary',
    icon: <Terminal size={16} />,
    title: 'Same tests. Any pipeline.',
    description: (
      <>
        <code className="text-primary bg-primary/10 px-1.5 py-0.5 rounded text-sm">testlight</code>{' '}
        runs the same{' '}
        <code className="text-primary bg-primary/10 px-1.5 py-0.5 rounded text-sm">.mmt</code>{' '}
        files you edit in VS Code — no duplicate config.
      </>
    ),
    bullets: [
      'GitHub Actions, GitLab CI, Jenkins, and Azure DevOps',
      'JUnit XML and HTML reports for pipeline gates',
      'Env files and presets for dev, staging, and production',
    ],
    bulletClass: 'bg-primary',
  },
]

function FeatureCell({ cell }: { cell: Cell }) {
  return (
    <div id={cell.id} className="scroll-mt-24">
      <span
        className={`${cell.eyebrowClass} text-sm font-semibold uppercase tracking-wider flex items-center gap-2`}
      >
        {cell.icon}
        {cell.eyebrow}
      </span>
      <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-3 mb-3 tracking-tight">{cell.title}</h2>
      <p className="text-sm sm:text-base text-muted mb-4 leading-relaxed">{cell.description}</p>
      <ul className="space-y-2.5">
        {cell.bullets.map((item) => (
          <li key={item} className="flex items-start gap-3">
            <span className={`mt-1.5 w-1.5 h-1.5 rounded-full ${cell.bulletClass} shrink-0`} />
            <span className="text-muted text-sm">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function MockAndDocs() {
  return (
    <section className="taste-section scroll-mt-[calc(var(--nav)+12px)]">
      <div className="taste-wrap">
        <FadeIn>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-12 lg:gap-x-14 lg:gap-y-14">
            {CELLS.map((cell) => (
              <FeatureCell key={cell.id} cell={cell} />
            ))}
          </div>
        </FadeIn>
      </div>
    </section>
  )
}
