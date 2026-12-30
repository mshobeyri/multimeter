import React from "react";
import {APIData} from "mmt-core/data/APIData";
import {JSONRecord, JSONValue} from "mmt-core/data/CommonData";
import {
  inputBoxToYamlValueWithTokens,
  yamlValueToInputBoxWithTokens,
} from "../components/convertor";
import {sendShortcutLabel} from "../primaryAction";
import type {RequestViewMode} from "./RequestModeDrawer";

export type EditorTab =
  | "settings"
  | "auth"
  | "body"
  | "params"
  | "headers"
  | "cookies"
  | "doc"
  | "graphql"
  | "grpc"
  | "inputs";

export type ResponseTab = "body" | "headers" | "cookies" | "outputs";
export type RequestResponseLayout = "stacked" | "side-by-side";

export function KeptTabPanel({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={["apitest-tab-panel", active ? "is-active" : undefined].filter(Boolean).join(" ")}
      aria-hidden={!active}
    >
      {children}
    </div>
  );
}

export function isStructuredYamlBody(body: unknown): boolean {
  return body != null && body !== "" && typeof body === "object";
}


export function countNamedEntries(record?: Record<string, unknown> | null): number {
  if (!record) {
    return 0;
  }
  return Object.keys(record).filter(key => key.trim().length > 0).length;
}

/** Empty / in-flight overlay for the response pane. */
export const NoResponseYet: React.FC<{
  onSend: () => void;
  onCancel?: () => void;
  sending?: boolean;
  /** Dim previous response; opaque when there is nothing underneath. */
  dimmed?: boolean;
  className?: string;
}> = ({
  onSend,
  onCancel,
  sending = false,
  dimmed = false,
  className,
}) => (
  <div
    className={[
      "apitest-body-none",
      "apitest-no-response",
      "apitest-response-overlay",
      sending ? "is-sending" : "",
      dimmed ? "is-dimmed" : "is-opaque",
      className,
    ].filter(Boolean).join(" ")}
    role="status"
    aria-live="polite"
  >
    <span
      className={`codicon apitest-body-none-icon${
        sending ? " codicon-loading codicon-modifier-spin" : " codicon-send"
      }`}
      aria-hidden
    />
    <div className="apitest-body-none-message">
      {sending ? (
        <>
          <div className="apitest-body-none-title">Sending request…</div>
          <div className="apitest-body-none-hint">
            <div>
              Click{" "}
              <button
                type="button"
                className="apitest-empty-ui-btn"
                onClick={onCancel}
                title="Cancel (Esc)"
              >
                <span className="codicon codicon-close" aria-hidden />
                <span className="apitest-empty-ui-btn-label">Cancel</span>
              </button>
              {" "}or press Esc
            </div>
            <div>to cancel.</div>
          </div>
        </>
      ) : (
        <>
          <div className="apitest-body-none-title">No response yet.</div>
          <div className="apitest-body-none-hint">
            <div>
              Click{" "}
              <button
                type="button"
                className="apitest-empty-ui-btn"
                onClick={onSend}
                title={`Send (${sendShortcutLabel()})`}
              >
                <span className="codicon codicon-send" aria-hidden />
                <span className="apitest-empty-ui-btn-label">Send</span>
              </button>
              {" "}or press {sendShortcutLabel()}
            </div>
            <div>to run the request.</div>
          </div>
        </>
      )}
    </div>
  </div>
);

export const TAB_OPTIONS: Array<{
  key: EditorTab;
  label: string;
  protocol?: string;
  /** When set, tab shows only this codicon (no text label). */
  iconOnly?: string;
}> = [
  { key: "auth", label: "Auth" },
  { key: "graphql", label: "GraphQL", protocol: "graphql" },
  { key: "grpc", label: "gRPC", protocol: "grpc" },
  { key: "params", label: "Params" },
  { key: "headers", label: "Headers" },
  { key: "body", label: "Body" },
  { key: "cookies", label: "Cookies" },
  { key: "inputs", label: "Inputs" },
  { key: "doc", label: "Doc" },
  { key: "settings", label: "Settings", iconOnly: "settings-gear" },
];

export const RESPONSE_TAB_OPTIONS: Array<{ key: ResponseTab; label: string }> = [
  { key: "body", label: "Body" },
  { key: "headers", label: "Headers" },
  { key: "cookies", label: "Cookies" },
  { key: "outputs", label: "Outputs" },
];

export function statusFromExpectSnapshot(
    status: number | string | undefined,
): number | undefined {
  if (typeof status === "number" && Number.isFinite(status)) {
    return status;
  }
  if (typeof status === "string" && /^-?\d+$/.test(status.trim())) {
    return Number(status.trim());
  }
  return undefined;
}

export const REQUEST_PANE_RATIO_KEY = "apitest-request-pane-ratio";
export const REQUEST_RESPONSE_LAYOUT_KEY = "apitest-request-response-layout";
export const SIDE_BY_SIDE_PANE_RATIO_KEY = "apitest-side-by-side-pane-ratio";
export const RESPONSE_TAB_KEY = "apitest-response-tab";
export const REQUEST_VIEW_MODE_KEY = "apitest-request-view-mode";
/** @deprecated migrated to REQUEST_VIEW_MODE_KEY */
const BODY_TOKEN_MODE_KEY = "apitest-body-token-mode";
export const DEFAULT_REQUEST_PANE_RATIO = 0.5;

export function readStoredRequestViewMode(): RequestViewMode {
  const saved = localStorage.getItem(REQUEST_VIEW_MODE_KEY);
  if (saved === "edit" || saved === "telescope" || saved === "sandbox") {
    return saved;
  }
  const legacy = localStorage.getItem(BODY_TOKEN_MODE_KEY);
  if (legacy === "resolved") {
    return "telescope";
  }
  if (legacy === "tokens") {
    return "edit";
  }
  return "edit";
}

export function tokenDisplayModeFor(viewMode: RequestViewMode): "tokens" | "resolved" | "sandbox" {
  if (viewMode === "edit") {
    return "tokens";
  }
  if (viewMode === "sandbox") {
    return "sandbox";
  }
  return "resolved";
}

export function cloneApiData(source: APIData): APIData {
  try {
    return JSON.parse(JSON.stringify(source)) as APIData;
  } catch {
    return { ...source };
  }
}

export const MIN_REQUEST_PANE_RATIO = 0.15;
export const MAX_REQUEST_PANE_RATIO = 0.85;

/** URL bar text for a typed query map. Same spelling as a header value. */
export function queryForUrlBar(query?: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    out[key] = yamlValueToInputBoxWithTokens(value as JSONValue, true, true);
  }
  return out;
}

/** URL bar writes strings. Coerce them with the header / input-box rules. */
export function queryFromUrlBar(query: Record<string, string>): JSONRecord {
  const out: JSONRecord = {};
  for (const [key, value] of Object.entries(query)) {
    out[key] = inputBoxToYamlValueWithTokens(value, true, true);
  }
  return out;
}

export function cloneInputs(source?: JSONRecord): JSONRecord {
  if (!source) {
    return {};
  }
  try {
    return JSON.parse(JSON.stringify(source));
  } catch {
    return { ...source };
  }
}
