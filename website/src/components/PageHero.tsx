import type { ReactNode } from 'react'

interface PageHeroProps {
  eyebrow?: string
  title: ReactNode
  lead?: ReactNode
  align?: 'left' | 'center'
  children?: ReactNode
}

/** Shared secondary-page hero: night ground, display type, taste gutters. */
export default function PageHero({
  eyebrow,
  title,
  lead,
  align = 'left',
  children,
}: PageHeroProps) {
  const centered = align === 'center'

  return (
    <header className="relative overflow-hidden border-b border-border">
      <div className="absolute inset-0 -z-10 taste-hero-ground" aria-hidden="true" />
      <div
        className={`taste-wrap pt-[calc(var(--nav)+env(safe-area-inset-top,0px)+2.75rem)] pb-12 sm:pb-14 ${
          centered ? 'text-center' : ''
        }`}
        data-hero-enter
      >
        {eyebrow ? (
          <p className="mb-3 text-[13px] font-medium uppercase tracking-[0.14em] text-primary">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="taste-heading font-display text-[clamp(1.75rem,4vw,3rem)] font-medium leading-[1.1] tracking-[-0.03em] text-ink">
          {title}
        </h1>
        {lead ? (
          <p
            className={`mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg ${
              centered ? 'mx-auto' : ''
            }`}
          >
            {lead}
          </p>
        ) : null}
        {children}
      </div>
    </header>
  )
}
