import { useEffect } from 'react'
import Seo from '../components/Seo'
import Hero from '../sections/Hero'
import Features from '../sections/Features'
import GitNative from '../sections/GitNative'
import AITestGen from '../sections/AITestGen'
import WhyAiIntegrity from '../sections/WhyAiIntegrity'
import MockAndDocs from '../sections/MockAndDocs'
import FasterThanPostman from '../sections/FasterThanPostman'
import Comparison from '../sections/Comparison'
import FAQ from '../components/FAQ'
import CTA from '../sections/CTA'

export default function Home() {
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual'
    }
  }, [])

  return (
    <>
      <Seo
        title="Multimeter — Git-native REST client and API test flows in VS Code"
        description="Define multi-step API test flows declaratively in concise YAML — not scripts. Same files in VS Code and CI. Apache 2.0. No account."
        path="/"
      />
      <div className="bg-surface">
        <Hero />
        <Features />
        <div className="[&>section]:border-t [&>section]:border-border">
          <AITestGen />
          <WhyAiIntegrity />
          <GitNative />
          <MockAndDocs />
          <FasterThanPostman />
          <Comparison />
          <FAQ />
        </div>
        <CTA />
      </div>
    </>
  )
}
