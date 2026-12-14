import { ChevronDown } from 'lucide-react'
import FadeIn from './FadeIn'
import { faqItems } from '../data/faq'

export default function FAQ() {
  return (
    <section id="faq" className="taste-section scroll-mt-[calc(var(--nav)+12px)]">
      <div className="taste-wrap max-w-3xl">
        <FadeIn>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-center text-ink mb-4 tracking-tight">
            Frequently Asked Questions
          </h2>
          <p className="text-center text-muted mb-10">
            Practical answers for installing, migrating, CI, AI agents, and day-to-day use.
          </p>
        </FadeIn>

        <div className="space-y-0 border-t border-border">
          {faqItems.map((item) => (
            <FadeIn key={item.question}>
              <details className="border-b border-border group">
                <summary className="cursor-pointer list-none py-4 text-left hover:bg-surface-lighter/60 transition-colors flex items-center justify-between gap-4 px-1 sm:py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  <span className="min-w-0 text-ink font-medium text-pretty">{item.question}</span>
                  <ChevronDown
                    size={20}
                    className="text-muted shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="px-1 pb-5 text-muted leading-relaxed">{item.answer}</p>
              </details>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  )
}
