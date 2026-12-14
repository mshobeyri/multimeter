import { ArrowRight, Download, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import HeroIllustration from '../components/HeroIllustration'
import MultimeterLogoMark from '../components/MultimeterLogoMark'

export default function Hero() {
  return (
    <section
      className="taste-section relative"
      style={{ ['--h' as string]: 1 }}
      data-enter
      aria-label="Multimeter"
    >
      <div className="absolute inset-0 -z-10 taste-hero-ground" aria-hidden="true" />

      <div className="taste-wrap flex min-h-[100svh] flex-col items-center pt-[calc(var(--nav)+env(safe-area-inset-top,0px)+var(--hgap))] pb-8 lg:pb-10">
        <div
          className="taste-hero-text mx-auto w-full max-w-[55rem] shrink-0 text-center"
          data-hero-enter
        >
          <p className="mb-2 inline-flex items-center justify-center gap-2 font-display text-[clamp(1.25rem,2.8vw,1.75rem)] font-semibold tracking-[-0.03em] text-ink sm:mb-3">
            <MultimeterLogoMark className="h-6 w-6 sm:h-7 sm:w-7" />
            Multimeter
          </p>
          <h1 className="taste-heading font-display mx-auto max-w-[18ch] text-[clamp(1.45rem,5.5vw,2.85rem)] font-medium leading-[1.05] tracking-[-0.035em] text-ink sm:max-w-[16ch]">
            Git-native API test flows in your editor
          </h1>
          <p className="taste-hero-lead mx-auto mt-1.5 hidden max-w-[40ch] text-[0.9rem] leading-relaxed text-muted sm:mt-2 sm:block sm:max-w-[52ch] sm:text-[clamp(0.9rem,1vw,1.05rem)]">
            Declarative YAML scenarios — not scripts. Same files for humans, agents, and CI.
            Apache 2.0. No account.
          </p>
          <div className="mt-3 flex w-full flex-col items-stretch gap-2 sm:mt-3.5 sm:w-auto sm:flex-row sm:items-center sm:justify-center sm:gap-2.5">
            <a
              href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter"
              target="_blank"
              rel="noopener noreferrer"
              className="taste-btn taste-btn-primary group inline-flex h-10 items-center justify-center gap-2 px-4 text-[14px] font-medium sm:h-11 sm:px-5 sm:text-[15px]"
            >
              <Download size={16} aria-hidden="true" />
              Install Extension
              <ArrowRight size={15} className="m-arrow transition-transform group-hover:translate-x-[3px]" aria-hidden="true" />
            </a>
            <Link
              to="/demos"
              className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-[14px] font-medium sm:h-11 sm:px-5 sm:text-[15px]"
            >
              <Play size={15} aria-hidden="true" />
              Watch demo
            </Link>
          </div>
        </div>

        <div className="taste-hero-frame relative mt-3 w-full max-w-[80rem] sm:mt-5 lg:mt-5">
          <div className="taste-hero-window mx-auto w-full max-w-[72rem] px-0 sm:px-2">
            <HeroIllustration />
          </div>
        </div>
      </div>
    </section>
  )
}
