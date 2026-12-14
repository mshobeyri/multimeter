import FadeIn from '../components/FadeIn'
import PageHero from '../components/PageHero'
import Seo from '../components/Seo'

export default function Privacy() {
  return (
    <div className="bg-surface pb-24">
      <Seo
        title="Privacy — Multimeter"
        description="How Multimeter handles your data: local runs, optional anonymous usage telemetry, and what we never collect."
        path="/privacy"
      />
      <PageHero
        eyebrow="Trust"
        title="Privacy"
        lead="Multimeter is Git-native and local-first. Your collections are not uploaded to a Multimeter cloud workspace."
      />

      <section className="taste-section border-t border-border !pt-12 !pb-0">
        <div className="taste-wrap max-w-3xl space-y-10">
          <FadeIn>
            <section className="space-y-4 leading-relaxed text-muted">
              <h2 className="font-display text-xl font-medium tracking-tight text-ink">
                API data and runs
              </h2>
              <p>
                Requests, responses, environment values, and <code className="text-ink">.mmt</code>{' '}
                file contents stay on your machine or in your own CI. We do not host your APIs or
                sync collections to mmt.dev.
              </p>
            </section>
          </FadeIn>

          <FadeIn>
            <section className="space-y-4 leading-relaxed text-muted">
              <h2 className="font-display text-xl font-medium tracking-tight text-ink">
                Anonymous usage telemetry
              </h2>
              <p>
                The VS Code extension may send anonymous usage counts (for example that you opened a
                test file or ran an API, and whether inputs/outputs were used). It never sends URLs,
                headers, bodies, env values, or file contents.
              </p>
              <p>
                Telemetry respects VS Code&apos;s{' '}
                <code className="text-ink">telemetry.telemetryLevel</code> and Multimeter&apos;s{' '}
                <code className="text-ink">multimeter.telemetry.enabled</code> setting. Turn either
                off to stop usage events.
              </p>
              <p>
                Details:{' '}
                <a
                  className="text-primary hover:underline"
                  href="/docs/features/telemetry"
                >
                  Telemetry docs
                </a>
                .
              </p>
            </section>
          </FadeIn>

          <FadeIn>
            <section className="space-y-4 leading-relaxed text-muted">
              <h2 className="font-display text-xl font-medium tracking-tight text-ink">
                Optional AI features
              </h2>
              <p>
                If you use Multimeter MCP with an AI client, or a{' '}
                <code className="text-ink">type: judge</code> step, data goes only to the tools and
                model providers you configure — not to a Multimeter collection cloud.
              </p>
            </section>
          </FadeIn>

          <FadeIn>
            <section className="space-y-4 leading-relaxed text-muted">
              <h2 className="font-display text-xl font-medium tracking-tight text-ink">Website</h2>
              <p>
                mmt.dev is a static marketing and docs site. Hosting may collect standard web logs
                (for example IP and user agent) according to the host&apos;s policies.
              </p>
            </section>
          </FadeIn>
        </div>
      </section>
    </div>
  )
}
