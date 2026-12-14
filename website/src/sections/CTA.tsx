import { ArrowRight, Download } from 'lucide-react'

export default function CTA() {
  return (
    <section className="taste-section border-t border-border">
      <div className="taste-wrap flex h-full flex-col justify-center py-2">
        <p className="mb-4 text-[13px] font-medium uppercase tracking-[0.14em] text-primary">
          Multimeter
        </p>
        <h2 className="taste-heading font-display mb-4 max-w-[18ch] text-[clamp(1.75rem,2.6vw,3rem)] leading-[1.1] tracking-tight text-ink">
          Install once. Test from the editor and CI.
        </h2>
        <p className="mb-8 max-w-lg leading-relaxed text-muted">
          No account. Same `.mmt` files in VS Code, Cursor, and testlight pipelines.
        </p>
        <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-start">
          <a
            href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter"
            target="_blank"
            rel="noopener noreferrer"
            className="taste-btn taste-btn-primary group inline-flex h-12 items-center justify-center gap-2 px-5 text-[15px] font-medium sm:h-11"
          >
            <Download size={16} aria-hidden="true" />
            Install Extension
            <ArrowRight size={15} className="m-arrow transition-transform group-hover:translate-x-[3px]" aria-hidden="true" />
          </a>
          <a
            href="https://github.com/mshobeyri/multimeter"
            target="_blank"
            rel="noopener noreferrer"
            className="taste-btn taste-btn-secondary inline-flex h-12 items-center justify-center gap-2 px-5 text-[15px] font-medium sm:h-11"
          >
            View on GitHub
          </a>
        </div>
      </div>
    </section>
  )
}
