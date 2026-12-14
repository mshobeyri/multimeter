import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Github, Menu, X } from 'lucide-react'
import MultimeterLogoMark from './MultimeterLogoMark'

const navLinks = [
  { name: 'Features', href: '/#features' },
  { name: 'Demos', href: '/demos' },
  { name: 'Tutorials', href: '/tutorials' },
  { name: 'Roadmap', href: '/roadmap' },
  { name: 'Downloads', href: '/downloads' },
  { name: 'Docs', href: '/docs' },
  { name: 'Compare', href: '/compare' },
]

const DESKTOP_MQ = '(min-width: 1024px)'

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined') {
      return true
    }
    return window.matchMedia(DESKTOP_MQ).matches
  })
  const location = useLocation()

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_MQ)
    const onChange = () => {
      setIsDesktop(media.matches)
      if (media.matches) {
        setIsOpen(false)
      }
    }
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    setIsOpen(false)
  }, [location])

  useEffect(() => {
    if (!isOpen) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen])

  const closeMenu = () => setIsOpen(false)

  const nav = (
    <nav
      aria-label="Site"
      style={{ zIndex: 9999, height: 'var(--nav)' }}
      className="site-nav fixed top-0 left-0 right-0 bg-surface/90 backdrop-blur-xl border-b border-border"
      data-mode={isDesktop ? 'desktop' : 'mobile'}
    >
      <div className="site-nav-bar h-[var(--nav)] max-w-[80rem] mx-auto px-[var(--gut)]">
        <Link to="/" className="site-nav-brand flex items-center gap-2.5 shrink-0" onClick={closeMenu}>
          <MultimeterLogoMark className="w-7 h-7" />
          <span className="font-display text-lg text-ink tracking-tight">Multimeter</span>
        </Link>

        {isDesktop ? (
          <>
            <div className="site-nav-links flex items-center justify-center gap-6">
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  to={link.href}
                  className="text-sm text-muted hover:text-ink whitespace-nowrap transition-colors"
                >
                  {link.name}
                </Link>
              ))}
            </div>

            <div className="site-nav-actions flex items-center justify-end gap-4">
              <a
                href="https://github.com/mshobeyri/multimeter"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-muted hover:text-ink transition-colors"
              >
                <Github size={18} />
                GitHub
              </a>
              <a
                href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter"
                target="_blank"
                rel="noopener noreferrer"
                className="taste-btn taste-btn-primary inline-flex h-9 items-center px-4 text-sm font-medium"
              >
                Install Extension
              </a>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="site-nav-toggle text-muted hover:text-ink"
            aria-label={isOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isOpen}
            aria-controls="site-nav-mobile-panel"
            onClick={() => setIsOpen((open) => !open)}
          >
            {isOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        )}
      </div>

      {!isDesktop && isOpen ? (
        <div
          id="site-nav-mobile-panel"
          className="site-nav-mobile bg-surface-light border-b border-border"
        >
          <div className="px-[var(--gut)] py-4 space-y-3 max-w-[80rem] mx-auto">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                to={link.href}
                className="block text-muted hover:text-ink"
                onClick={closeMenu}
              >
                {link.name}
              </Link>
            ))}
            <hr className="border-border" />
            <a
              href="https://github.com/mshobeyri/multimeter"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-muted hover:text-ink"
            >
              <Github size={18} />
              GitHub
            </a>
            <a
              href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter"
              target="_blank"
              rel="noopener noreferrer"
              className="taste-btn taste-btn-primary block text-center py-2.5 font-medium"
            >
              Install Extension
            </a>
          </div>
        </div>
      ) : null}
    </nav>
  )

  if (typeof document === 'undefined') {
    return nav
  }
  return createPortal(nav, document.body)
}
