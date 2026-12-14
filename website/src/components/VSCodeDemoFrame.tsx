import { useId, type ReactNode } from 'react'
import Codicon from './Codicon'

type ActivityItem =
  | { kind: 'codicon'; name: string; title: string; active?: boolean }
  | { kind: 'image'; src: string; title: string; active?: boolean }

/** Explorer / Search / Git + Multimeter (matches installed extension activity bar). */
const ACTIVITY_ITEMS: ActivityItem[] = [
  { kind: 'codicon', name: 'files', title: 'Explorer', active: true },
  { kind: 'codicon', name: 'search', title: 'Search' },
  { kind: 'codicon', name: 'source-control', title: 'Source Control' },
  { kind: 'image', src: '/activity.png', title: 'Multimeter' },
  { kind: 'codicon', name: 'debug-alt', title: 'Run and Debug' },
  { kind: 'codicon', name: 'extensions', title: 'Extensions' },
]

/** Official VS Code mark (same geometry as Downloads). Unique mask id per instance. */
export function VSCodeLogo({ size = 18 }: { size?: number }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="hero-vscode-logo shrink-0"
    >
      <mask id={`${uid}-m`} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M181.534 254.252a15.934 15.934 0 0 0 12.7-.488l52.706-25.361a16.002 16.002 0 0 0 9.06-14.42V42.018a16 16 0 0 0-9.06-14.42L194.233 2.236a15.939 15.939 0 0 0-18.185 3.3l-100.9 92.052L33.6 64.07a10.665 10.665 0 0 0-13.626.975L2.467 81.03a10.668 10.668 0 0 0-.005 15.931L41.243 128 2.462 159.039a10.668 10.668 0 0 0 .005 15.931l17.507 15.986a10.665 10.665 0 0 0 13.626.975l41.548-33.518 100.9 92.052a15.912 15.912 0 0 0 5.486 3.787ZM192.001 69.39 115.456 128l76.545 58.61V69.39Z"
          fill="#fff"
        />
      </mask>
      <g mask={`url(#${uid}-m)`}>
        <path
          d="M246.94 27.638 194.193 2.241a15.947 15.947 0 0 0-18.194 3.3L2.453 159.039a10.667 10.667 0 0 0 .005 15.931l17.511 15.986a10.667 10.667 0 0 0 13.625.975L237.054 18.2a10.666 10.666 0 0 1 16.946 8.63v-1.205a16 16 0 0 0-7.06-7.988Z"
          fill="#0065A9"
        />
        <path
          d="M246.94 228.362 194.193 253.76a15.946 15.946 0 0 1-18.194-3.3L2.453 96.961A10.667 10.667 0 0 1 2.458 81.03l17.511-15.986a10.666 10.666 0 0 1 13.625-.975l203.46 173.731a10.667 10.667 0 0 0 16.946-8.63v1.205a16.001 16.001 0 0 1-7.06 7.987Z"
          fill="#007ACC"
        />
        <path
          d="M194.196 253.763A15.955 15.955 0 0 1 176 250.461c5.9 5.9 16 1.722 16-6.627V12.166c0-8.349-10.1-12.528-16-6.627a15.955 15.955 0 0 1 18.196-3.302l52.746 25.399A16 16 0 0 1 256 42.056v171.888a16 16 0 0 1-9.058 14.42l-52.746 25.399Z"
          fill="#1F9CF0"
        />
      </g>
    </svg>
  )
}

export function VSCodeActivityBar() {
  return (
    <div className="hero-activity-bar border-r border-border bg-surface-light/70">
      <div className="hero-activity-bar-logo" title="VS Code">
        <VSCodeLogo size={18} />
      </div>
      {ACTIVITY_ITEMS.map((item) => {
        const active = Boolean(item.active)
        return (
          <span
            key={item.title}
            className={`flex h-8 w-8 items-center justify-center ${
              active
                ? 'text-slate-200 border-l-2 border-primary-light bg-white/5'
                : 'text-slate-500'
            }`}
            title={item.title}
            aria-hidden="true"
          >
            {item.kind === 'codicon' ? (
              <Codicon name={item.name} className="text-base" />
            ) : (
              <span
                className="block h-4 w-4 bg-current"
                style={{
                  maskImage: `url(${item.src})`,
                  WebkitMaskImage: `url(${item.src})`,
                  maskSize: 'contain',
                  WebkitMaskSize: 'contain',
                  maskRepeat: 'no-repeat',
                  WebkitMaskRepeat: 'no-repeat',
                  maskPosition: 'center',
                  WebkitMaskPosition: 'center',
                }}
              />
            )}
          </span>
        )
      })}
    </div>
  )
}

export type VSCodeEditorTab = {
  id: string
  label: string
  icon: string
  active?: boolean
  /** Soft label pulse to invite a click (e.g. inactive hero demo tabs). */
  attention?: boolean
}

export function VSCodeEditorTabs({
  tabs,
  onTabClick,
}: {
  tabs: VSCodeEditorTab[]
  onTabClick?: (id: string) => void
}) {
  return (
    <div className="flex items-stretch border-b border-border bg-surface-light/40 min-h-9 overflow-y-hidden">
      <div className="flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
        {tabs.map((tab) => {
          const active = Boolean(tab.active)
          const Tag = onTabClick ? 'button' : 'div'
          const nudge = Boolean(tab.attention) && !active
          return (
            <Tag
              key={tab.id}
              {...(onTabClick
                ? { type: 'button' as const, onClick: () => onTabClick(tab.id) }
                : {})}
              className={`group flex items-center gap-1.5 px-3 h-9 text-[11px] sm:text-xs shrink-0 border-r border-border ${
                active
                  ? 'bg-surface text-slate-200 border-t-2 border-t-primary-light'
                  : 'text-slate-500 hover:text-slate-300 hover:bg-surface/60 border-t-2 border-t-transparent'
              }${nudge ? ' hero-tab-nudge' : ''}`}
            >
              <Codicon name={tab.icon} className="text-sm opacity-80" />
              <span>{tab.label}</span>
              <span
                className={`ml-1 text-[10px] leading-none ${
                  active ? 'text-slate-500' : 'text-slate-600 group-hover:text-slate-400'
                }`}
                aria-hidden="true"
              >
                ×
              </span>
            </Tag>
          )
        })}
      </div>
    </div>
  )
}

export function YamlLine({ line, colonIdx }: { line: string; colonIdx: number }) {
  const indent = line.match(/^(\s*)/)?.[1] || ''
  const keyword = line.slice(indent.length, colonIdx)
  const rest = line.slice(colonIdx)
  const valueStart = rest.indexOf(' ')
  const colon = valueStart === -1 ? rest : rest.slice(0, 2)
  const value = valueStart === -1 ? '' : rest.slice(2)
  return (
    <span style={{ paddingLeft: `${(indent.length / 2) * 12}px` }}>
      <span className="text-primary-light">{keyword}</span>
      <span className="text-slate-500">{colon}</span>
      {value ? <span className="text-accent">{value}</span> : null}
    </span>
  )
}

export function YamlEditorPane({ lines }: { lines: string[] }) {
  return (
    <div className="flex min-h-[240px] min-w-0 flex-1 flex-col bg-panel sm:min-h-0">
      <div className="flex-1 overflow-auto p-3 sm:p-4 font-mono text-[11px] sm:text-xs leading-6 text-left">
        {lines.map((line, i) => {
          const colonIdx = line.indexOf(':')
          return (
            <div key={i} className="grid grid-cols-[2.25rem_minmax(0,1fr)] whitespace-pre">
              <span className="select-none text-right pr-3 text-slate-600">{i + 1}</span>
              {colonIdx === -1 ? (
                <span className="text-slate-300">{line}</span>
              ) : (
                <YamlLine line={line} colonIdx={colonIdx} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function VSCodeSidePanel({
  title,
  icon,
  action,
  children,
  fullWidth = false,
}: {
  title: string
  icon: string
  action?: ReactNode
  children: ReactNode
  /** When true, panel fills the editor area (no split-pane left border). */
  fullWidth?: boolean
}) {
  return (
    <div
      className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden text-left bg-surface ${
        fullWidth ? 'border-t border-border sm:border-t-0' : 'border-t sm:border-t-0 sm:border-l border-border'
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-3 py-2 border-b border-border">
        <div className="flex items-center gap-2 min-w-0">
          <Codicon name={icon} className="text-slate-300" />
          <span className="text-xs sm:text-sm text-slate-200 truncate">{title}</span>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

export default function VSCodeDemoFrame({
  children,
  minHeightClass = 'min-h-[520px] sm:min-h-[620px]',
}: {
  children: ReactNode
  minHeightClass?: string
}) {
  return (
    <div className="glow overflow-hidden rounded-2xl border border-border bg-surface">
      <div className={`flex min-h-0 overflow-hidden ${minHeightClass}`}>
        <VSCodeActivityBar />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
      </div>
    </div>
  )
}
