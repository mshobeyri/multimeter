import { Link, useLocation } from 'react-router-dom'
import PageHero from '../components/PageHero'
import Seo from '../components/Seo'

export default function NotFound() {
  const location = useLocation()
  return (
    <div className="bg-surface pb-24">
      <Seo
        title="Page not found — Multimeter"
        description="This page does not exist on mmt.dev."
        path={location.pathname}
        noIndex
      />
      <PageHero
        eyebrow="404"
        title="Page not found"
        lead="That URL is not a Multimeter page."
      >
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/"
            className="taste-btn taste-btn-primary inline-flex h-11 items-center justify-center px-5 text-[15px] font-medium"
          >
            Home
          </Link>
          <Link
            to="/docs/quick-start"
            className="taste-btn taste-btn-secondary inline-flex h-11 items-center justify-center px-5 text-[15px] font-medium"
          >
            Docs
          </Link>
        </div>
      </PageHero>
    </div>
  )
}
