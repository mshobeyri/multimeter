import Codicon from './Codicon'
import VSCodeDemoFrame, {
  VSCodeEditorTabs,
  YamlEditorPane,
} from './VSCodeDemoFrame'

const GENERATED_TEST = [
  'type: test',
  'title: Service API',
  'steps:',
  '  - http: http://localhost:8000/health',
  '    title: Health check',
  '    expect:',
  '      status: 200',
  '      body.status: ok',
  '  - http: http://localhost:8000/users',
  '    title: Create user',
  '    method: post',
  '    body:',
  '      name: Ada',
  '    expect:',
  '      status: 201',
  '      body.name: Ada',
]

const COPILOT_PROMPT = 'Write a test for this code'

/** Copilot Chat — same surface/panel/border family as hero and git demos. */
function CopilotChatPanel() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-t border-border bg-panel text-left sm:border-t-0 sm:border-l">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface-light px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Codicon name="copilot" className="text-base text-ink" title="GitHub Copilot" />
          <span className="text-xs font-medium text-ink sm:text-sm">Chat</span>
        </div>
        <div className="flex items-center gap-0.5 text-muted">
          <span className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/5">
            <Codicon name="add" className="text-sm" />
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/5">
            <Codicon name="history" className="text-sm" />
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/5">
            <Codicon name="ellipsis" className="text-sm" />
          </span>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-auto bg-panel px-3 py-4 sm:px-4">
        <div className="flex justify-end">
          <div className="max-w-[88%] rounded-lg border border-border bg-surface-lighter px-3 py-2.5">
            <p className="text-left text-xs leading-relaxed text-ink sm:text-sm">
              {COPILOT_PROMPT}
            </p>
            <div className="mt-2 flex flex-wrap justify-end gap-1.5">
              <span className="inline-flex items-center gap-1 rounded border border-border bg-panel px-2 py-1 text-[11px] text-ink">
                <Codicon name="file" className="text-xs text-primary-light" />
                service.py
              </span>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center text-ink">
              <Codicon name="copilot" className="text-base" title="GitHub Copilot" />
            </span>
            <div className="min-w-0 flex-1 space-y-2 pt-0.5">
              <p className="text-xs leading-relaxed text-ink sm:text-sm">
                I read your FastAPI service and scaffolded a test for the health and user endpoints.
              </p>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-light px-2.5 py-1.5 text-[11px] text-ink sm:text-xs"
              >
                <Codicon name="beaker" className="text-sm text-[#89d185]" />
                service_test.mmt
                <Codicon name="chevron-right" className="text-[10px] text-muted" />
              </button>
              <p className="text-[11px] text-muted">Validated and ready to run via MCP.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-panel px-3 py-3">
        <div className="rounded-lg border border-border bg-surface-light">
          <div className="min-h-[40px] px-3 pb-1.5 pt-2.5">
            <p className="text-xs leading-relaxed text-muted sm:text-sm">Ask Copilot</p>
          </div>
          <div className="flex items-center justify-between gap-2 px-2 pb-2">
            <div className="flex min-w-0 items-center gap-0.5">
              <span className="flex h-6 w-6 items-center justify-center rounded text-muted">
                <Codicon name="add" className="text-sm" />
              </span>
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink">
                <Codicon name="copilot" className="text-xs" />
                Agent
                <Codicon name="chevron-down" className="text-[9px] text-muted" />
              </span>
            </div>
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-white"
              title="Send"
              aria-hidden
            >
              <Codicon name="arrow-up" className="text-xs" />
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AIIllustration() {
  return (
    <VSCodeDemoFrame minHeightClass="min-h-[480px] sm:min-h-[540px]">
      <VSCodeEditorTabs
        tabs={[
          { id: 'test', label: 'service_test.mmt', icon: 'beaker', active: true },
          { id: 'service', label: 'service.py', icon: 'file', active: false },
        ]}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
        <YamlEditorPane lines={GENERATED_TEST} />
        <CopilotChatPanel />
      </div>
    </VSCodeDemoFrame>
  )
}
