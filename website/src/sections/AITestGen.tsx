import FadeIn from '../components/FadeIn'
import AIIllustration from '../components/AIIllustration'
import { PlugZap, Scale, Wand2 } from 'lucide-react'

const capabilities = [
  {
    icon: PlugZap,
    title: 'MCP server',
    description:
      'The Multimeter MCP server lets Cursor, Copilot, and Claude scaffold, validate, format, and run .mmt files — with project context, not guessed YAML.',
  },
  {
    icon: Wand2,
    title: 'AI writes tests for you',
    description:
      'Describe an endpoint or point at OpenAPI — AI drafts complete .mmt test flows in seconds. Review, run, and commit the same files you would write by hand.',
  },
  {
    icon: Scale,
    title: 'AI judges fuzzy replies',
    description:
      'Add a judge step when a response is non-deterministic. It runs alongside classic status, JSON, and assert checks — not instead of them.',
  },
]

export default function AITestGen() {
  return (
    <section
      id="ai-test-generation"
      className="taste-section scroll-mt-[calc(var(--nav)+12px)]"
    >
      <div className="taste-wrap">
        <FadeIn direction="up">
          <div className="mb-10 max-w-2xl sm:mb-12">
            <h2 className="taste-heading font-display mb-3 text-[clamp(1.75rem,2.4vw,3rem)] tracking-tight text-ink">
              Let AI write and <span className="gradient-text">judge</span> your tests
            </h2>
            <p className="text-base leading-relaxed text-muted">
              Agents connect through MCP, generate{' '}
              <code className="rounded bg-primary/10 px-1.5 py-0.5 text-sm text-primary">.mmt</code>{' '}
              tests with little effort, and add AI judging where deterministic asserts are not enough.
            </p>
          </div>
        </FadeIn>

        <FadeIn direction="up" delay={80}>
          <div className="mb-10 grid max-w-6xl grid-cols-1 gap-x-10 gap-y-8 border-t border-border md:grid-cols-3 sm:mb-12">
            {capabilities.map((item) => (
              <div key={item.title} className="pt-7">
                <div className="mb-3 flex items-center gap-3">
                  <item.icon size={20} className="shrink-0 text-primary" strokeWidth={1.75} />
                  <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
                    {item.title}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-muted">{item.description}</p>
              </div>
            ))}
          </div>
        </FadeIn>

        <FadeIn direction="up" delay={150}>
          <div className="mx-auto w-full max-w-5xl">
            <AIIllustration />
          </div>
        </FadeIn>
      </div>
    </section>
  )
}
