import { Link } from 'react-router-dom'
import FadeIn from '../components/FadeIn'
import { ArrowRight, Zap } from 'lucide-react'

const LOGO_GRADIENT = 'linear-gradient(115deg,#818cf8 0%,#06b6d4 100%)'

const logoGradientText = {
  backgroundImage: LOGO_GRADIENT,
  WebkitBackgroundClip: 'text' as const,
  backgroundClip: 'text' as const,
  color: 'transparent',
}

export default function FasterThanPostman() {
  return (
    <section id="speed" className="taste-section scroll-mt-[calc(var(--nav)+12px)]">
      <div className="taste-wrap">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-10 lg:gap-16 items-center">
          <FadeIn direction="left">
            <div>
              <span className="text-sm font-semibold uppercase tracking-[0.18em] flex items-center gap-2 text-primary">
                <Zap size={16} className="shrink-0" />
                Time is money
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-3 mb-4 leading-snug tracking-tight">
                About 5× faster than Postman on a simple test — and the gap grows.
              </h2>
              <p className="text-base sm:text-lg text-muted mb-8 leading-relaxed">
                Parallel stages and cached setup make Multimeter ~5× faster than Newman on a small
                Open-Meteo sample — a real project with live HTTP calls, not a synthetic micro-bench —
                and the gap grows as your suite gets bigger.
              </p>
              <Link
                to="/compare/postman"
                className="group inline-flex items-center gap-2 font-semibold text-primary hover:text-primary-dark transition-colors"
              >
                See the Postman comparison
                <ArrowRight
                  size={18}
                  className="group-hover:translate-x-1 transition-transform shrink-0"
                />
              </Link>
            </div>
          </FadeIn>

          <FadeIn direction="right" delay={120}>
            <div className="flex flex-col items-center select-none" aria-hidden="true">
              <p className="flex items-center justify-center font-display font-extrabold tracking-tight leading-none">
                <span
                  className="text-[9.8rem] sm:text-[12.6rem] lg:text-[15.4rem]"
                  style={logoGradientText}
                >
                  5
                </span>
                <span
                  className="text-[6.86rem] sm:text-[8.82rem] lg:text-[10.78rem] -translate-y-[0.08em]"
                  style={logoGradientText}
                >
                  ×
                </span>
              </p>
              <p
                className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-display font-extrabold uppercase tracking-[0.35em]"
                style={logoGradientText}
              >
                Faster
              </p>
            </div>
          </FadeIn>
        </div>
      </div>
    </section>
  )
}
