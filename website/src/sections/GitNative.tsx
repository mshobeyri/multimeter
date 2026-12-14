import { useEffect, useRef, useState } from 'react'
import FadeIn from '../components/FadeIn'
import GitDiffIllustration from '../components/GitDiffIllustration'

const COMMIT_TEXT = 'git commit -m "Add reflected message as output"'
const CHAR_SPEED = 45

function TypingBox() {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  const [count, setCount] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) {
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.unobserve(el)
        }
      },
      { threshold: 0.3 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!inView) {
      return
    }
    const timeout = setTimeout(() => {
      const id = setInterval(() => {
        setCount((c) => {
          if (c >= COMMIT_TEXT.length) {
            clearInterval(id)
            return c
          }
          return c + 1
        })
      }, CHAR_SPEED)
      return () => {
        clearInterval(id)
      }
    }, 800)
    return () => {
      clearTimeout(timeout)
    }
  }, [inView])

  const visible = COMMIT_TEXT.slice(0, count)
  const showCursor = count < COMMIT_TEXT.length

  const mIdx = visible.indexOf('-m ')
  let before = visible
  let flag = ''
  let quoted = ''
  if (mIdx !== -1) {
    before = visible.slice(0, mIdx)
    const afterM = visible.slice(mIdx)
    const qIdx = afterM.indexOf('"')
    if (qIdx !== -1) {
      flag = afterM.slice(0, qIdx)
      quoted = afterM.slice(qIdx)
    } else {
      flag = afterM
    }
  }

  return (
    <div
      ref={ref}
      className="overflow-x-auto whitespace-nowrap rounded-lg border border-border bg-panel p-4 font-mono text-sm text-ink shadow-lg"
    >
      <span className="text-muted">$ </span>
      <span>{before}</span>
      {flag ? <span>{flag}</span> : null}
      {quoted ? <span className="text-primary">{quoted}</span> : null}
      {showCursor ? (
        <span className="ml-[1px] inline-block h-[1.1em] w-[2px] animate-pulse align-middle bg-primary" />
      ) : null}
    </div>
  )
}

const BULLETS = [
  'Review tests in the same pull request',
  'Checkout a branch — tests match that version',
  'Share a committed .mmt file anyone can run',
]

export default function GitNative() {
  return (
    <section
      id="git-native"
      className="taste-section scroll-mt-[calc(var(--nav)+12px)]"
    >
      <div className="taste-wrap">
        <FadeIn direction="up">
          <div className="mb-10 max-w-2xl">
            <h2 className="taste-heading font-display mb-3 text-[clamp(1.75rem,2.4vw,3rem)] tracking-tight text-ink">
              Tests live in Git
            </h2>
            <p className="text-base leading-relaxed text-muted">
              Same <code className="rounded bg-primary/10 px-1.5 py-0.5 text-sm text-primary">.mmt</code>{' '}
              files in the PR — no cloud collections.
            </p>
          </div>
        </FadeIn>

        <FadeIn direction="up" delay={100}>
          <div className="relative mx-auto mb-10 w-full max-w-4xl">
            <GitDiffIllustration />
            <div className="relative -mt-5 mx-4 sm:mx-8 lg:mx-12">
              <TypingBox />
            </div>
          </div>
        </FadeIn>

        <FadeIn direction="up" delay={180}>
          <div className="mx-auto grid max-w-4xl grid-cols-1 gap-x-8 gap-y-4 border-t border-border sm:grid-cols-3">
            {BULLETS.map((item) => (
              <div key={item} className="flex items-start gap-3 pt-5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                <span className="text-sm text-muted sm:text-base">{item}</span>
              </div>
            ))}
          </div>
        </FadeIn>
      </div>
    </section>
  )
}
