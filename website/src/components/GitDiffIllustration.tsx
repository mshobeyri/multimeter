import Codicon from './Codicon'
import VSCodeDemoFrame from './VSCodeDemoFrame'

type LineKind = 'yaml' | 'json' | 'empty' | 'hatch'

interface DiffLine {
  n?: number
  text?: string
  kind: LineKind
  added?: boolean
  hatchRows?: number
}

const LEFT: DiffLine[] = [
  { kind: 'yaml', n: 1, text: 'type: api' },
  { kind: 'yaml', n: 2, text: 'title: Post echo JSON body' },
  { kind: 'yaml', n: 3, text: 'description: Sends a raw JSON body and gets it echoed back' },
  { kind: 'hatch', hatchRows: 2 },
  { kind: 'yaml', n: 4, text: 'url: https://test.mmt.dev/echo' },
  { kind: 'yaml', n: 5, text: 'method: post' },
  { kind: 'yaml', n: 6, text: 'format: json' },
  { kind: 'yaml', n: 7, text: 'body: |-' },
  { kind: 'json', n: 8, text: '  {' },
  { kind: 'json', n: 9, text: '    "name": "Multimeter",' },
  { kind: 'json', n: 10, text: '    "message": "Hello from JSON!"' },
  { kind: 'json', n: 11, text: '  }' },
  { kind: 'empty' },
  { kind: 'empty' },
  { kind: 'empty' },
  { kind: 'empty' },
]

const RIGHT: DiffLine[] = [
  { kind: 'yaml', n: 1, text: 'type: api' },
  { kind: 'yaml', n: 2, text: 'title: Post echo JSON body' },
  { kind: 'yaml', n: 3, text: 'description: Sends a raw JSON body and gets it echoed back' },
  { kind: 'yaml', n: 4, text: 'outputs:', added: true },
  { kind: 'yaml', n: 5, text: '  message: body.body.message', added: true },
  { kind: 'yaml', n: 6, text: 'url: https://test.mmt.dev/echo' },
  { kind: 'yaml', n: 7, text: 'method: post' },
  { kind: 'yaml', n: 8, text: 'format: json' },
  { kind: 'yaml', n: 9, text: 'body: |-' },
  { kind: 'json', n: 10, text: '  {' },
  { kind: 'json', n: 11, text: '    "name": "Multimeter",' },
  { kind: 'json', n: 12, text: '    "message": "Hello from JSON!"' },
  { kind: 'json', n: 13, text: '  }' },
  { kind: 'empty' },
  { kind: 'empty' },
  { kind: 'empty' },
  { kind: 'empty' },
]

const ROW_H = 20
const CODE_BG = 'var(--color-panel)'
const CODE_SIZE = 11

function YamlTokens({ text }: { text: string }) {
  const indent = text.match(/^(\s*)/)?.[1] ?? ''
  const rest = text.slice(indent.length)
  const colon = rest.indexOf(':')
  if (colon === -1) {
    return (
      <span style={{ paddingLeft: `${indent.length * 7.2}px` }} className="text-ink">
        {rest}
      </span>
    )
  }
  const key = rest.slice(0, colon)
  const after = rest.slice(colon + 1)
  const value = after.startsWith(' ') ? after.slice(1) : after
  const isUrl = value.startsWith('http')
  return (
    <span style={{ paddingLeft: `${indent.length * 7.2}px` }}>
      <span className="text-primary-light">{key}</span>
      <span className="text-slate-500">:</span>
      {value ? (
        <>
          {' '}
          <span
            className={isUrl ? 'text-primary-light underline underline-offset-2' : 'text-accent'}
          >
            {value}
          </span>
        </>
      ) : null}
    </span>
  )
}

function JsonTokens({ text }: { text: string }) {
  const indent = text.match(/^(\s*)/)?.[1] ?? ''
  const rest = text.slice(indent.length)
  if (rest === '{' || rest === '}') {
    return (
      <span style={{ paddingLeft: `${indent.length * 7.2}px` }} className="text-slate-300">
        {rest}
      </span>
    )
  }
  const m = rest.match(/^("(?:\\.|[^"])*")\s*:\s*("(?:\\.|[^"])*")(,)?$/)
  if (!m) {
    return (
      <span style={{ paddingLeft: `${indent.length * 7.2}px` }} className="text-slate-300">
        {rest}
      </span>
    )
  }
  return (
    <span style={{ paddingLeft: `${indent.length * 7.2}px` }}>
      <span className="text-primary-light">{m[1]}</span>
      <span className="text-slate-500">: </span>
      <span className="text-accent">{m[2]}</span>
      {m[3] ? <span className="text-slate-500">{m[3]}</span> : null}
    </span>
  )
}

function DiffRow({
  line,
  showPlus,
}: {
  line: DiffLine
  showPlus?: boolean
}) {
  if (line.kind === 'hatch') {
    const rows = line.hatchRows ?? 2
    return (
      <div className="git-diff-hatch" style={{ height: rows * ROW_H }} aria-hidden />
    )
  }

  return (
    <div
      className="grid grid-cols-[2.85rem_minmax(0,1fr)]"
      style={{
        height: ROW_H,
        background: line.added ? 'rgba(46, 160, 67, 0.18)' : undefined,
      }}
    >
      <div
        className="flex select-none items-center justify-end gap-0.5 pr-1.5 font-mono tabular-nums text-muted"
        style={{
          fontSize: CODE_SIZE,
          background: line.added ? 'rgba(46, 160, 67, 0.28)' : undefined,
        }}
      >
        {showPlus && line.added ? (
          <span className="w-2 text-center text-[10px] text-[#3fb950]">+</span>
        ) : (
          <span className="w-2" />
        )}
        <span className="min-w-[1.35rem] text-right">
          {line.kind === 'empty' ? null : line.n}
        </span>
      </div>
      <div
        className="flex items-center overflow-hidden whitespace-nowrap font-mono leading-none"
        style={{ fontSize: CODE_SIZE }}
      >
        {line.kind === 'yaml' && line.text ? <YamlTokens text={line.text} /> : null}
        {line.kind === 'json' && line.text ? <JsonTokens text={line.text} /> : null}
      </div>
    </div>
  )
}

function Pane({
  lines,
  meta,
  showPlus,
}: {
  lines: DiffLine[]
  meta: string
  showPlus?: boolean
}) {
  return (
    <div className="min-w-0 flex-1" style={{ background: CODE_BG }}>
      <div className="truncate px-3 py-1.5 text-[11px] text-muted">{meta}</div>
      <div className="border-t border-border">
        {lines.map((line, i) => (
          <DiffRow
            key={`${line.kind}-${line.n ?? 'h'}-${i}`}
            line={line}
            showPlus={showPlus}
          />
        ))}
      </div>
    </div>
  )
}

/** Side-by-side Git working-tree diff inside the shared VS Code demo chrome. */
export default function GitDiffIllustration() {
  return (
    <div
      role="img"
      aria-label="Side-by-side Git diff of post_echo_json_body.mmt showing new outputs in the working tree"
    >
      <VSCodeDemoFrame minHeightClass="min-h-0">
        {/* Tab + toolbar */}
        <div className="flex h-9 shrink-0 items-stretch border-b border-border bg-surface-light/40">
          <div className="flex min-w-0 items-center gap-2 border-r border-border bg-surface px-3 text-[12px]">
            <Codicon name="file" className="text-sm text-primary-light" />
            <span className="truncate text-slate-200">
              post_echo_json_body.mmt{' '}
              <span className="text-muted">(Working Tree)</span>
            </span>
            <span className="font-semibold text-accent">M</span>
            <span className="ml-1 text-slate-600" aria-hidden>
              ×
            </span>
          </div>
          <div className="ml-auto flex items-center gap-0.5 px-2 text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded" title="Previous Change">
              <Codicon name="arrow-up" className="text-sm" />
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded" title="Next Change">
              <Codicon name="arrow-down" className="text-sm" />
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded" title="Stage Change">
              <Codicon name="diff-added" className="text-sm" />
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded" title="Open File">
              <Codicon name="go-to-file" className="text-sm" />
            </span>
            <span
              className="mx-0.5 flex h-7 w-7 items-center justify-center rounded bg-primary text-white"
              title="Find"
            >
              <Codicon name="search" className="text-sm" />
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded" title="More Actions">
              <Codicon name="ellipsis" className="text-sm" />
            </span>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="flex shrink-0 items-center gap-1.5 border-b border-border bg-surface px-3 py-1.5 text-[11px] text-muted">
          <span>examples</span>
          <span className="opacity-50">›</span>
          <span>basic</span>
          <span className="opacity-50">›</span>
          <span>01_simple_api</span>
          <span className="opacity-50">›</span>
          <Codicon name="file" className="text-xs text-primary-light" />
          <span className="text-slate-200">post_echo_json_body.mmt</span>
        </div>

        <div
          className="relative min-h-0 flex-1 overflow-hidden"
          style={{ background: CODE_BG }}
        >
          <div className="flex w-full">
            <Pane lines={LEFT} meta="You, last month · 1 author (You)" />
            <div className="w-px shrink-0 bg-border" aria-hidden />
            <Pane lines={RIGHT} meta="You, 3 minutes ago · 1 author (You)" showPlus />
          </div>
        </div>
      </VSCodeDemoFrame>
    </div>
  )
}
