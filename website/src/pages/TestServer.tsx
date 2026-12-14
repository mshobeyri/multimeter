import FadeIn from '../components/FadeIn'
import PageHero from '../components/PageHero'
import { ExternalLink } from 'lucide-react'
import Seo from '../components/Seo'

const BASE_URL = 'https://test.mmt.dev'

interface Endpoint {
  method: string
  path: string
  description: string
  example?: string
}

const endpoints: Endpoint[] = [
  { method: 'GET', path: '/', description: 'Help page listing all endpoints' },
  { method: 'ANY', path: '/echo', description: 'Echo back request details as JSON (method, headers, body, query)' },
  { method: 'ANY', path: '/echo/xml', description: 'Echo back request details as XML (application/xml)' },
  { method: 'ANY', path: '/anything', description: 'Alias for /echo' },
  { method: 'GET', path: '/status/200', description: 'Respond with the given HTTP status code (100–599)', example: '/status/200' },
  { method: 'ANY', path: '/delay/1000', description: 'Delay response up to 10,000 ms', example: '/delay/1000' },
  { method: 'GET', path: '/headers', description: 'Return request headers as JSON' },
  { method: 'GET', path: '/ip', description: 'Return client IP address' },
  { method: 'ANY', path: '/method/GET', description: '200 if request method matches, 405 otherwise', example: '/method/GET' },
  { method: 'GET', path: '/redirect/3', description: 'Redirect n times (max 20), then 200', example: '/redirect/3' },
  { method: 'GET', path: '/json', description: 'Sample JSON response (pretty-printed)' },
  { method: 'GET', path: '/json-compact', description: 'Same sample JSON, compact body, Content-Type application/json' },
  { method: 'GET', path: '/xml', description: 'Sample XML response' },
  { method: 'GET', path: '/html', description: 'Sample HTML response' },
  { method: 'GET', path: '/bytes/1024', description: 'Random bytes (max 100 KB)', example: '/bytes/1024' },
  { method: 'GET', path: '/auth/basic', description: 'Basic auth check (user: user, pass: pass)' },
  { method: 'GET', path: '/auth/bearer', description: 'Bearer token check (token: testtoken)' },
  { method: 'GET', path: '/cookies', description: 'Return cookies sent with the request' },
  { method: 'GET', path: '/cookies/set?theme=dark', description: 'Set cookies via query params', example: '/cookies/set?theme=dark' },
  { method: 'GET', path: '/cache/3600', description: 'Set Cache-Control max-age (max 86,400)', example: '/cache/3600' },
  { method: 'WS', path: '/ws', description: 'WebSocket echo — reflects every message back' },
]

function methodColor(method: string): string {
  switch (method) {
    case 'GET':
      return 'text-primary'
    case 'POST':
      return 'text-blue-400'
    case 'PUT':
      return 'text-primary'
    case 'DELETE':
      return 'text-primary'
    case 'WS':
      return 'text-primary'
    default:
      return 'text-muted'
  }
}

export default function TestServer() {
  return (
    <div className="bg-surface pb-20">
      <Seo
        title="Test server — Multimeter"
        description="Public HTTP echo test server at test.mmt.dev for trying Multimeter or any HTTP client."
        path="/test-server"
      />
      <PageHero
        eyebrow="Public API"
        title="Test server"
        lead={
          <>
            HTTP echo at{' '}
            <a
              href={BASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              test.mmt.dev
            </a>
            — useful for trying Multimeter or any HTTP client. Full CORS on every endpoint.
          </>
        }
      >
        <div className="mt-6">
          <a
            href={BASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="taste-btn taste-btn-primary inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
          >
            Open test.mmt.dev
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </PageHero>

      <section className="taste-section border-t border-border !pt-10 !pb-0">
        <div className="taste-wrap max-w-4xl">
          <FadeIn>
            <div className="overflow-x-auto border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface">
                    <th className="w-16 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                      Method
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                      Endpoint
                    </th>
                    <th className="hidden px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted sm:table-cell">
                      Description
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {endpoints.map((ep, i) => {
                    const href = `${BASE_URL}${ep.example ?? ep.path}`
                    return (
                      <tr
                        key={i}
                        className="border-b border-border/50 transition-colors hover:bg-surface-light"
                      >
                        <td className="px-4 py-2.5">
                          <span
                            className={`font-mono text-xs font-medium ${methodColor(ep.method)}`}
                          >
                            {ep.method}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-mono text-xs text-ink transition-colors hover:text-primary"
                          >
                            {ep.path}
                            <ExternalLink size={11} className="opacity-40" aria-hidden="true" />
                          </a>
                        </td>
                        <td className="hidden px-4 py-2.5 text-xs text-muted sm:table-cell">
                          {ep.description}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </FadeIn>

          <FadeIn delay={40}>
            <p className="mt-8 text-center text-xs text-muted">
              Powered by Cloudflare Workers · source at{' '}
              <a
                href="https://github.com/mshobeyri/multimeter/blob/main/website/worker/testserver.ts"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-ink"
              >
                testserver.ts
              </a>
            </p>
          </FadeIn>
        </div>
      </section>
    </div>
  )
}
