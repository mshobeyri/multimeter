import { resolveYamlText } from "mmt-core/tokens/resolveYamlText";
import type { APIData } from "mmt-core/data/APIData";
import type { JSONRecord } from "mmt-core/data/CommonData";
import type { Request } from "mmt-core/data/NetworkData";
import { buildYamlRawFile } from "./apiTesterSend";
import { getTokenHoverEnvMap } from "../text/tokenValueHover";
import { showVSCodeMessage } from "../vsAPI";
import {
  getLiveInputs,
  getLiveRequest,
  getLiveRunInputs,
} from "../inputs/liveInputsStore";

export type CurlCopyShell = "posix" | "powershell" | "cmd";

export type CopyAsOption = {
  id: string;
  /** Context-menu label, e.g. "Copy as Curl (Bash)". */
  label: string;
  /** Curl shell, or undefined for trimmed YAML. */
  shell?: CurlCopyShell;
};

/**
 * YAML right-click "Copy as" section for API files only (before Command Palette).
 * Always lists every curl shell — no OS filter.
 */
export function copyAsContextMenuOptions(): CopyAsOption[] {
  return [
    { id: "trimmed", label: "Copy as Trimmed" },
    { id: "curl-posix", label: "Copy as Curl (Bash)", shell: "posix" },
    {
      id: "curl-powershell",
      label: "Copy as Curl (PowerShell)",
      shell: "powershell",
    },
    { id: "curl-cmd", label: "Copy as Curl (CMD)", shell: "cmd" },
  ];
}

export async function copyTrimmedRequestYaml(opts: {
  yamlText?: string;
  api?: APIData;
  filePath?: string;
  inputs?: JSONRecord;
}): Promise<void> {
  const yamlText = opts.yamlText ??
    (opts.api ? buildYamlRawFile(opts.api) : "");
  if (!yamlText.trim()) {
    showVSCodeMessage("warn", "No YAML to copy.");
    return;
  }
  try {
    const resolved = resolveYamlText({
      yamlText,
      inputs: (opts.inputs ?? getLiveInputs(opts.filePath)) as Record<string, any>,
      env: getTokenHoverEnvMap() as Record<string, any>,
      resolveRuntimeTokens: false,
      requestOnly: true,
    });
    await navigator.clipboard.writeText(resolved);
    showVSCodeMessage("info", "Copied trimmed request YAML.");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to resolve YAML.";
    showVSCodeMessage("warn", message);
  }
}

export function copyCurlCommand(opts: {
  shell: CurlCopyShell;
  yamlText?: string;
  filePath?: string;
  request?: Request | Record<string, unknown>;
  inputs?: {
    exampleIndex?: number;
    manualInputs: Record<string, unknown>;
  };
}): void {
  window.vscode?.postMessage({
    command: "copyCurlCommand",
    shell: opts.shell,
    rawFile: opts.yamlText,
    request: opts.request ?? getLiveRequest(opts.filePath),
    inputs: opts.inputs ?? getLiveRunInputs(opts.filePath),
  });
}
