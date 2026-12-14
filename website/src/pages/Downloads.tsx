import { useState, useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Download, Check, Copy, ArrowRight } from 'lucide-react'
import FadeIn from '../components/FadeIn'
import FAQ from '../components/FAQ'
import PageHero from '../components/PageHero'
import Seo from '../components/Seo'

function useVscodeVersion() {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json;api-version=6.0-preview.1',
      },
      body: JSON.stringify({
        filters: [{ criteria: [{ filterType: 7, value: 'mshobeyri.multimeter' }] }],
        flags: 0x1,
      }),
    })
      .then(r => r.json())
      .then(data => {
        const ext = data?.results?.[0]?.extensions?.[0]
        if (ext?.versions?.[0]?.version) {
          setVersion(ext.versions[0].version)
        }
      })
      .catch(() => {})
  }, [])
  return version
}

function useNpmVersion() {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    fetch('https://registry.npmjs.org/mmt-testlight/latest')
      .then(r => r.json())
      .then(data => {
        if (data?.version) {
          setVersion(data.version)
        }
      })
      .catch(() => {})
  }, [])
  return version
}

function VSCodeLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg">
      <mask id="a" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
        <path fillRule="evenodd" clipRule="evenodd" d="M181.534 254.252a15.934 15.934 0 0 0 12.7-.488l52.706-25.361a16.002 16.002 0 0 0 9.06-14.42V42.018a16 16 0 0 0-9.06-14.42L194.233 2.236a15.939 15.939 0 0 0-18.185 3.3l-100.9 92.052L33.6 64.07a10.665 10.665 0 0 0-13.626.975L2.467 81.03a10.668 10.668 0 0 0-.005 15.931L41.243 128 2.462 159.039a10.668 10.668 0 0 0 .005 15.931l17.507 15.986a10.665 10.665 0 0 0 13.626.975l41.548-33.518 100.9 92.052a15.912 15.912 0 0 0 5.486 3.787ZM192.001 69.39 115.456 128l76.545 58.61V69.39Z" fill="#fff"/>
      </mask>
      <g mask="url(#a)">
        <path d="M246.94 27.638 194.193 2.241a15.947 15.947 0 0 0-18.194 3.3L2.453 159.039a10.667 10.667 0 0 0 .005 15.931l17.511 15.986a10.667 10.667 0 0 0 13.625.975L237.054 18.2a10.666 10.666 0 0 1 16.946 8.63v-1.205a16 16 0 0 0-7.06-7.988Z" fill="#0065A9"/>
        <path d="M246.94 228.362 194.193 253.76a15.946 15.946 0 0 1-18.194-3.3L2.453 96.961A10.667 10.667 0 0 1 2.458 81.03l17.511-15.986a10.666 10.666 0 0 1 13.625-.975l203.46 173.731a10.667 10.667 0 0 0 16.946-8.63v1.205a16.001 16.001 0 0 1-7.06 7.987Z" fill="#007ACC"/>
        <path d="M194.196 253.763A15.955 15.955 0 0 1 176 250.461c5.9 5.9 16 1.722 16-6.627V12.166c0-8.349-10.1-12.528-16-6.627a15.955 15.955 0 0 1 18.196-3.302l52.746 25.399A16 16 0 0 1 256 42.056v171.888a16 16 0 0 1-9.058 14.42l-52.746 25.399Z" fill="#1F9CF0"/>
        <path fillRule="evenodd" clipRule="evenodd" d="M181.378 254.252a15.936 15.936 0 0 0 12.699-.488l52.706-25.361a16 16 0 0 0 9.061-14.42V42.018a16.002 16.002 0 0 0-9.061-14.42L194.077 2.236a15.939 15.939 0 0 0-18.185 3.3l-100.9 92.052-41.548-33.518a10.667 10.667 0 0 0-13.626.975L2.311 81.03a10.668 10.668 0 0 0-.005 15.931L41.087 128 2.306 159.039a10.668 10.668 0 0 0 .005 15.931l17.507 15.986a10.665 10.665 0 0 0 13.626.975l41.548-33.518 100.9 92.052a15.906 15.906 0 0 0 5.486 3.787ZM191.845 69.39 115.3 128l76.545 58.61V69.39Z" fill="url(#b)" opacity=".25"/>
      </g>
      <defs>
        <linearGradient id="b" x1="127.844" y1="0.66" x2="127.844" y2="255.34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff"/>
          <stop offset="1" stopColor="#fff" stopOpacity="0"/>
        </linearGradient>
      </defs>
    </svg>
  )
}

function NpmLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid">
      <path d="M0 256V0h256v256z" fill="#C12127"/>
      <path d="M48 48h160v160h-32V80h-48v128H48z" fill="#fff"/>
    </svg>
  )
}

function AppleLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 315" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid">
      <path d="M213.803 167.03c.442 47.58 41.74 63.413 42.197 63.615-.35 1.116-6.599 22.563-21.757 44.716-13.104 19.153-26.705 38.235-48.13 38.63-21.05.388-27.82-12.483-51.888-12.483-24.061 0-31.582 12.088-51.51 12.871-20.68.783-36.428-20.71-49.64-39.793-27-39.033-47.633-110.3-19.928-158.406 13.763-23.89 38.36-39.017 65.056-39.405 20.307-.388 39.475 13.662 51.889 13.662 12.406 0 35.699-16.895 60.186-14.414 10.25.427 39.026 4.14 57.503 31.186-1.49.923-34.335 20.044-33.978 59.822M174.24 50.199c10.98-13.29 18.369-31.79 16.353-50.199-15.826.636-34.962 10.546-46.314 23.828-10.173 11.763-19.082 30.589-16.678 48.633 17.64 1.365 35.66-8.964 46.639-22.262" fill="#fff"/>
    </svg>
  )
}

function LinuxLogo({ size = 28 }: { size?: number }) {
  return <img src="/icons/linux.svg" width={size} height={size} alt="Linux" />
}

function WindowsLogo({ size = 28 }: { size?: number }) {
  return <img src="/icons/windows.svg" width={size} height={size} alt="Windows" />
}

function DockerLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 185" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid">
      <path d="M250.716 70.497c-5.222-3.56-17.247-4.865-26.468-3.076-1.218-8.893-6.223-16.616-15.228-23.576l-5.223-3.56-3.508 5.312c-4.438 6.786-6.656 16.226-5.916 25.275.435 3.342 1.74 9.285 5.265 14.466-3.726 2.08-11.048 4.86-20.703 4.684H.008l-.348 1.82c-1.566 9.112-1.566 37.546 21.355 59.424 17.377 16.573 43.41 24.968 77.475 24.968 73.836 0 128.476-34.202 154.073-96.332 10.07.218 31.685.088 42.82-21.22 .696-1.296 2.352-4.64 3.03-6.024l1.178-2.47-4.876-3.39ZM142.12 0H112.76v28.4h29.36V0Zm0 32.82H112.76v28.4h29.36V32.82Zm-33.78 0H78.98v28.4h29.36V32.82ZM74.56 65.64H45.2v28.4h29.36V65.64Zm33.78 0H78.98v28.4h29.36V65.64Zm33.78 0H112.76v28.4h29.36V65.64Zm33.78 0H146.54v28.4h29.36V65.64Zm33.78 0H180.32v28.4h29.36V65.64Zm-67.56-32.82H112.76v28.4h29.36V32.82Z" fill="#2496ED"/>
    </svg>
  )
}

function OpenVSXLogo({ size = 28 }: { size?: number }) {
  return <img src="/icons/openvsx.svg" width={size} height={size} alt="Open VSX" />
}

function VSCodiumLogo({ size = 20 }: { size?: number }) {
  return <img src="/icons/vscodium.svg" width={size} height={size} alt="" />
}

function GitpodLogo({ size = 20 }: { size?: number }) {
  return <img src="/icons/gitpod.svg" width={size} height={size} alt="" />
}

function TheiaLogo({ size = 20 }: { size?: number }) {
  return <img src="/icons/theia.svg" width={size} height={size} alt="" />
}

function EditorChip({
  label,
  children,
  light,
}: {
  label: string
  children: ReactNode
  light?: boolean
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" title={label}>
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-md ${
          light ? 'bg-white p-0.5' : 'bg-surface-lighter text-ink'
        }`}
      >
        {children}
      </span>
      {label}
    </span>
  )
}

function CursorLogo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23" />
    </svg>
  )
}

function CopilotLogo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z" />
    </svg>
  )
}

function ClaudeLogo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
    </svg>
  )
}

const VSCODE_MARKETPLACE =
  'https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter'

const OPEN_VSX_LISTING = 'https://open-vsx.org/extension/mshobeyri/multimeter'

const MCP_PROMPT = `Add the Multimeter MCP server so you can scaffold, validate, format, and run .mmt files.
Use npx -y mmt-mcp (name: multimeter). Do not invent .mmt syntax.
Docs: https://mmt.dev/for-agents.html`

const MCP_CURSOR_INSTALL =
  'https://cursor.com/en/install-mcp?name=multimeter&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIm1tdC1tY3AiXX0%3D'

const MCP_VSCODE_INSTALL =
  'vscode:mcp/install?%7B%22name%22%3A%22multimeter%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22mmt-mcp%22%5D%7D'

function CodeBlock({ children }: { children: string }) {
  return (
    <div className="select-all whitespace-pre-wrap rounded-lg border border-border bg-panel px-4 py-2.5 font-mono text-sm text-muted">
      {children}
    </div>
  )
}

function CopyBlock({
  label,
  value,
}: {
  label: string
  value: string
}) {
  const [copied, setCopied] = useState(false)

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore clipboard failures
    }
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">{label}</p>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-ink"
          aria-label={copied ? 'Copied' : 'Copy'}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="whitespace-pre-wrap rounded-lg border border-border bg-panel px-4 py-2.5 font-mono text-sm text-muted">
        {value}
      </div>
    </div>
  )
}

function SectionIntro({
  title,
  children,
}: {
  title: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mb-8 max-w-2xl">
      <h2 className="taste-heading font-display mb-2 text-[clamp(1.5rem,2.2vw,2.25rem)] tracking-tight text-ink">
        {title}
      </h2>
      <div className="text-base leading-relaxed text-muted">{children}</div>
    </div>
  )
}

export default function Downloads() {
  const vscodeVersion = useVscodeVersion()
  const npmVersion = useNpmVersion()

  return (
    <div className="bg-surface">
      <Seo
        title="Downloads — Multimeter"
        description="Install the Multimeter editor extension for VS Code and Cursor, mmt-mcp for agents, and the testlight CLI."
        path="/downloads"
      />

      <PageHero
        eyebrow="Install"
        title={
          <>
            Get <span className="gradient-text">Multimeter</span>
          </>
        }
        lead="Editor extension for VS Code and Cursor, MCP for agents, and the testlight CLI for CI."
      >
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={VSCODE_MARKETPLACE}
            target="_blank"
            rel="noopener noreferrer"
            className="taste-btn taste-btn-primary group inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
          >
            <Download size={16} aria-hidden="true" />
            Install Extension
            <ArrowRight
              size={15}
              className="m-arrow transition-transform group-hover:translate-x-[3px]"
              aria-hidden="true"
            />
          </a>
          <Link
            to="/docs/install"
            className="taste-btn taste-btn-secondary inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-medium"
          >
            Install docs
          </Link>
        </div>
      </PageHero>

      <section className="taste-section border-t border-border">
        <div className="taste-wrap max-w-5xl">
          <FadeIn>
            <SectionIntro
              title={
                <>
                  Extensions
                  {vscodeVersion ? (
                    <span className="ml-3 align-middle text-sm font-normal text-muted">
                      v{vscodeVersion}
                    </span>
                  ) : null}
                </>
              }
            >
              Custom editor, panels, mock server, environments, and history. Same package on both
              registries.{' '}
              <Link to="/docs/install" className="text-primary hover:underline">
                Install docs
              </Link>
            </SectionIntro>
          </FadeIn>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FadeIn delay={40}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-6 transition-transform hover:-translate-y-0.5">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-lighter">
                    <VSCodeLogo size={22} />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-medium tracking-tight text-ink">
                      VS Code
                    </h3>
                    <p className="text-xs text-muted">Microsoft Marketplace</p>
                  </div>
                </div>
                <p className="mb-6 flex-1 text-sm leading-relaxed text-muted">
                  Search <span className="text-ink">Multimeter</span> in Extensions, or install from
                  the Marketplace.
                </p>
                <a
                  href={VSCODE_MARKETPLACE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="taste-btn taste-btn-primary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  VS Code Marketplace
                </a>
              </div>
            </FadeIn>

            <FadeIn delay={80}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-6 transition-transform hover:-translate-y-0.5">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-lighter">
                    <OpenVSXLogo size={22} />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-medium tracking-tight text-ink">
                      Open VSX
                    </h3>
                    <p className="text-xs text-muted">Cursor and VS Code–compatible editors</p>
                  </div>
                </div>
                <p className="mb-4 text-sm leading-relaxed text-muted">
                  Same <code className="text-primary">mshobeyri.multimeter</code> package when the
                  Microsoft Marketplace is unavailable.
                </p>
                <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <EditorChip label="Cursor">
                    <CursorLogo size={14} />
                  </EditorChip>
                  <EditorChip label="VSCodium">
                    <VSCodiumLogo size={14} />
                  </EditorChip>
                  <EditorChip label="Gitpod">
                    <GitpodLogo size={14} />
                  </EditorChip>
                  <EditorChip label="Theia" light>
                    <TheiaLogo size={14} />
                  </EditorChip>
                </div>
                <a
                  href={OPEN_VSX_LISTING}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Open VSX
                </a>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      <section className="taste-section border-t border-border">
        <div className="taste-wrap max-w-5xl">
          <FadeIn>
            <SectionIntro
              title={
                <>
                  MCP — <code className="font-mono text-primary">mmt-mcp</code>
                  {npmVersion ? (
                    <span className="ml-3 align-middle text-sm font-normal text-muted">
                      v{npmVersion}
                    </span>
                  ) : null}
                </>
              }
            >
              One local server for Cursor, VS Code, and Copilot:{' '}
              <code className="text-primary">npx -y mmt-mcp</code>.{' '}
              <Link to="/docs/features/mcp" className="text-primary hover:underline">
                MCP docs
              </Link>
            </SectionIntro>
          </FadeIn>

          <FadeIn delay={40}>
            <div className="border border-border bg-surface-light/40 p-6 sm:p-8">
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <div className="flex items-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter text-ink">
                    <CursorLogo size={20} />
                  </div>
                  <div className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <CopilotLogo size={18} />
                  </div>
                  <div className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter text-[#D97757]">
                    <ClaudeLogo size={18} />
                  </div>
                </div>
                <div>
                  <h3 className="font-display text-lg font-medium tracking-tight text-ink">
                    Add Multimeter MCP
                  </h3>
                  <p className="text-xs text-muted">
                    Same server: <code className="text-primary">npx -y mmt-mcp</code>
                  </p>
                </div>
              </div>

              <p className="mb-6 text-sm leading-relaxed text-muted">
                Copilot: install the extension, then enable{' '}
                <span className="text-ink">Multimeter</span> in agent MCP tools — no extra{' '}
                <code className="text-primary">npx</code> install.
              </p>

              <div className="mb-6 flex flex-col gap-3 sm:flex-row">
                <a
                  href={MCP_CURSOR_INSTALL}
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <CursorLogo size={16} />
                  Add to Cursor
                </a>
                <a
                  href={MCP_VSCODE_INSTALL}
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <VSCodeLogo size={16} />
                  Add to VS Code
                </a>
                <a
                  href="https://www.npmjs.com/package/mmt-mcp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium text-muted"
                >
                  <ExternalLink size={14} />
                  View on npm
                </a>
              </div>

              <CopyBlock label="Copy and paste this to your AI" value={MCP_PROMPT} />
            </div>
          </FadeIn>
        </div>
      </section>

      <section className="taste-section border-t border-border">
        <div className="taste-wrap max-w-5xl">
          <FadeIn>
            <SectionIntro
              title={
                <>
                  CLI — <code className="font-mono text-primary">testlight</code>
                  {npmVersion ? (
                    <span className="ml-3 align-middle text-sm font-normal text-muted">
                      v{npmVersion}
                    </span>
                  ) : null}
                </>
              }
            >
              Run <code className="text-primary">.mmt</code> tests from the terminal or CI. Both{' '}
              <code className="text-primary">testlight</code> and{' '}
              <code className="text-primary">mmt</code> commands ship.{' '}
              <Link to="/docs/features/testlight" className="text-primary hover:underline">
                CLI docs
              </Link>
            </SectionIntro>
          </FadeIn>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FadeIn delay={40}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter">
                    <NpmLogo size={20} />
                  </div>
                  <div>
                    <h3 className="font-display font-medium tracking-tight text-ink">npm</h3>
                    <p className="text-xs text-muted">Any platform with Node.js</p>
                  </div>
                </div>
                <div className="mb-4 flex-1 space-y-2">
                  <CodeBlock>npm install -g mmt-testlight</CodeBlock>
                  <CodeBlock>npx mmt-testlight run test.mmt</CodeBlock>
                </div>
                <a
                  href="https://www.npmjs.com/package/mmt-testlight"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <ExternalLink size={14} />
                  View on npm
                </a>
              </div>
            </FadeIn>

            <FadeIn delay={60}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter">
                    <AppleLogo size={20} />
                  </div>
                  <div>
                    <h3 className="font-display font-medium tracking-tight text-ink">macOS</h3>
                    <p className="text-xs text-muted">Homebrew — no Node.js needed</p>
                  </div>
                </div>
                <div className="mb-3 flex-1 space-y-2">
                  <CodeBlock>brew tap mshobeyri/multimeter</CodeBlock>
                  <CodeBlock>brew install mmt-testlight</CodeBlock>
                </div>
                <p className="text-xs text-muted">Apple Silicon and Intel binaries.</p>
              </div>
            </FadeIn>

            <FadeIn delay={80}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter">
                    <LinuxLogo size={20} />
                  </div>
                  <div>
                    <h3 className="font-display font-medium tracking-tight text-ink">Linux</h3>
                    <p className="text-xs text-muted">x64 and arm64 binaries</p>
                  </div>
                </div>
                <div className="flex-1 space-y-2">
                  <a
                    href="https://github.com/mshobeyri/multimeter/releases/latest/download/testlight-linux-x64.tar.gz"
                    className="taste-btn taste-btn-secondary inline-flex h-10 w-full items-center justify-center gap-2 px-3 text-sm font-medium"
                  >
                    <Download size={14} />
                    linux-x64.tar.gz
                  </a>
                  <a
                    href="https://github.com/mshobeyri/multimeter/releases/latest/download/testlight-linux-arm64.tar.gz"
                    className="taste-btn taste-btn-secondary inline-flex h-10 w-full items-center justify-center gap-2 px-3 text-sm font-medium"
                  >
                    <Download size={14} />
                    linux-arm64.tar.gz
                  </a>
                  <CodeBlock>tar -xzf testlight-linux-*.tar.gz</CodeBlock>
                  <CodeBlock>sudo cp -a testlight mmt /usr/local/bin/</CodeBlock>
                </div>
              </div>
            </FadeIn>

            <FadeIn delay={100}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter">
                    <WindowsLogo size={20} />
                  </div>
                  <div>
                    <h3 className="font-display font-medium tracking-tight text-ink">Windows</h3>
                    <p className="text-xs text-muted">x64 standalone binary</p>
                  </div>
                </div>
                <div className="flex-1 space-y-3">
                  <a
                    href="https://github.com/mshobeyri/multimeter/releases/latest/download/testlight-win-x64.zip"
                    className="taste-btn taste-btn-secondary inline-flex h-10 w-full items-center justify-center gap-2 px-3 text-sm font-medium"
                  >
                    <Download size={14} />
                    win-x64.zip
                  </a>
                  <p className="text-xs text-muted">Extract and add to your PATH.</p>
                </div>
              </div>
            </FadeIn>

            <FadeIn delay={120}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter">
                    <DockerLogo size={20} />
                  </div>
                  <div>
                    <h3 className="font-display font-medium tracking-tight text-ink">Docker</h3>
                    <p className="text-xs text-muted">Containerized runner</p>
                  </div>
                </div>
                <div className="mb-4 flex-1">
                  <CodeBlock>
                    {`docker run --rm -v "$PWD:/w" -w /w mshobeyri/mmt-testlight run test.mmt`}
                  </CodeBlock>
                </div>
                <a
                  href="https://hub.docker.com/r/mshobeyri/mmt-testlight"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <ExternalLink size={14} />
                  Docker Hub
                </a>
              </div>
            </FadeIn>

            <FadeIn delay={140}>
              <div className="flex h-full flex-col border border-border bg-surface-light/40 p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-lighter text-ink">
                    <svg width={20} height={20} viewBox="0 0 98 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6C29.304 70.213 17.9 65.96 17.9 46.957c0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.57 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0Z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-display font-medium tracking-tight text-ink">All releases</h3>
                    <p className="text-xs text-muted">Binaries, checksums, changelogs</p>
                  </div>
                </div>
                <p className="mb-4 flex-1 text-sm leading-relaxed text-muted">
                  Pre-built binaries for every platform, SHA-256 checksums, and release notes.
                </p>
                <a
                  href="https://github.com/mshobeyri/multimeter/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="taste-btn taste-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-medium"
                >
                  <ExternalLink size={14} />
                  GitHub Releases
                </a>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      <section className="taste-section border-t border-border">
        <div className="taste-wrap max-w-3xl">
          <FadeIn>
            <h2 className="taste-heading font-display mb-8 text-center text-[clamp(1.5rem,2.2vw,2.25rem)] tracking-tight text-ink">
              System requirements
            </h2>
          </FadeIn>
          <FadeIn delay={40}>
            <div className="grid grid-cols-1 gap-0 border-t border-border sm:grid-cols-3">
              {[
                { label: 'VS Code', value: '≥ 1.95.0' },
                { label: 'Node.js (npm CLI)', value: '≥ 18.x' },
                { label: 'Standalone binaries', value: 'No runtime' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="border-b border-border px-4 py-5 text-center sm:border-b-0 sm:border-r sm:last:border-r-0"
                >
                  <p className="mb-1 text-sm text-muted">{item.label}</p>
                  <p className="font-display text-lg font-medium tracking-tight text-ink">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </FadeIn>
        </div>
      </section>

      <div className="border-t border-border">
        <FAQ />
      </div>
    </div>
  )
}
