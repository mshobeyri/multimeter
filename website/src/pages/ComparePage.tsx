import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import PageHero from '../components/PageHero'
import Seo from '../components/Seo'
import { comparePageBySlug, comparePages } from '../data/comparePages'

const marketplace =
  'https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter'

export function CompareIndexPage() {
  return (
    <div className="bg-surface pb-24">
      <Seo
        title="Multimeter vs Postman, Bruno, Thunder Client, REST Client, Promptfoo"
        description="Compare Multimeter with Postman, Bruno, Thunder Client, REST Client, and Promptfoo. REST Client and API testing in VS Code. Same files in CI."
        path="/compare"
      />
      <PageHero
        eyebrow="Compare"
        title="Compare Multimeter"
        lead="Git-native API testing in VS Code. Same files in CI. No cloud account."
      />
      <section className="taste-section border-t border-border !pt-10 !pb-0">
        <div className="taste-wrap max-w-3xl">
          <ul className="divide-y divide-border border-t border-border">
            {comparePages.map((page) => (
              <li key={page.slug}>
                <Link
                  to={`/compare/${page.slug}`}
                  className="taste-card-link block px-1 py-5 transition-transform hover:bg-surface-light/40"
                >
                  <span className="font-display font-medium tracking-tight text-ink">
                    Multimeter vs {page.name}
                  </span>
                  <p className="mt-1 text-sm text-muted">{page.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}

export default function ComparePage() {
  const { slug } = useParams()
  const page = comparePageBySlug(slug)

  if (!page) {
    return (
      <div className="bg-surface pb-24">
        <Seo
          title="Page not found — Compare Multimeter"
          description="This comparison page does not exist."
          path={`/compare/${slug ?? ''}`}
          noIndex
        />
        <PageHero eyebrow="404" title="Page not found" lead="This comparison does not exist.">
          <div className="mt-6">
            <Link
              to="/compare"
              className="taste-btn taste-btn-primary inline-flex h-11 items-center justify-center px-5 text-[15px] font-medium"
            >
              All comparisons
            </Link>
          </div>
        </PageHero>
      </div>
    )
  }

  return (
    <div className="bg-surface pb-24">
      <Seo title={page.title} description={page.description} path={`/compare/${page.slug}`} />
      <PageHero
        eyebrow="Comparison"
        title={
          <>
            Multimeter vs {page.name}
          </>
        }
        lead={page.intro}
      />

      <section className="taste-section border-t border-border !pt-12 !pb-0">
        <div className="taste-wrap max-w-3xl">
          <h2 className="font-display mb-4 text-2xl font-medium tracking-tight text-ink">
            Why teams switch
          </h2>
          <ul className="mb-12 space-y-3">
            {page.switchReasons.map((reason) => (
              <li key={reason} className="flex items-start gap-3 text-muted">
                <Check size={18} className="mt-0.5 shrink-0 text-primary" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>

          <h2 className="font-display mb-4 text-2xl font-medium tracking-tight text-ink">
            Side by side
          </h2>
          <div className="mb-12 overflow-x-auto border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface">
                  <th className="px-4 py-3 text-left font-medium text-muted">Feature</th>
                  <th className="px-4 py-3 text-left font-medium text-muted">{page.name}</th>
                  <th className="px-4 py-3 text-left font-medium text-primary">Multimeter</th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((row, index) => (
                  <tr
                    key={row.feature}
                    className={index % 2 === 0 ? 'bg-surface-light/30' : 'bg-surface/50'}
                  >
                    <td className="px-4 py-3 text-muted">{row.feature}</td>
                    <td className="px-4 py-3 text-muted">{row.other}</td>
                    <td className="px-4 py-3 text-ink">{row.multimeter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {page.speed ? (
            <>
              <h2 className="font-display mb-4 text-2xl font-medium tracking-tight text-ink">
                How runs stay fast
              </h2>
              <p className="mb-12 text-lg leading-relaxed text-muted">{page.speed}</p>
            </>
          ) : null}

          {page.sample ? (
            <>
              <h2 className="font-display mb-4 text-2xl font-medium tracking-tight text-ink">
                {page.sample.title}
              </h2>
              <p className="mb-6 text-lg leading-relaxed text-muted">{page.sample.summary}</p>
              <div className="mb-6 overflow-x-auto border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface">
                      <th className="px-4 py-3 text-left font-medium text-muted">Metric</th>
                      <th className="px-4 py-3 text-left font-medium text-muted">{page.name}</th>
                      <th className="px-4 py-3 text-left font-medium text-primary">Multimeter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.sample.rows.map((row, index) => (
                      <tr
                        key={row.feature}
                        className={index % 2 === 0 ? 'bg-surface-light/30' : 'bg-surface/50'}
                      >
                        <td className="px-4 py-3 text-muted">{row.feature}</td>
                        <td className="px-4 py-3 text-muted">{row.other}</td>
                        <td className="px-4 py-3 text-ink">{row.multimeter}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mb-12">
                <a
                  href={page.sample.href}
                  className="text-primary hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {page.sample.linkLabel}
                </a>
              </p>
            </>
          ) : null}

          <div className="mb-12 flex flex-col gap-3 sm:flex-row">
            <a
              href={marketplace}
              className="taste-btn taste-btn-primary group inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
            >
              Install in VS Code
              <ArrowRight
                size={15}
                className="m-arrow transition-transform group-hover:translate-x-[3px]"
              />
            </a>
            <Link
              to="/docs/quick-start"
              className="taste-btn taste-btn-secondary inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
            >
              Get started
            </Link>
          </div>

          <p className="text-sm text-muted">
            Also compare:{' '}
            {comparePages
              .filter((item) => item.slug !== page.slug)
              .map((item, index, list) => (
                <span key={item.slug}>
                  <Link to={`/compare/${item.slug}`} className="text-primary hover:underline">
                    {item.name}
                  </Link>
                  {index < list.length - 1 ? ' · ' : ''}
                </span>
              ))}
          </p>
        </div>
      </section>
    </div>
  )
}
