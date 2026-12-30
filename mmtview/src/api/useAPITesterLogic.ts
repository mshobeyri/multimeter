import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { APIData } from "mmt-core/data/APIData";
import { Request, Response } from "mmt-core/data/NetworkData";
import { JSONRecord, requestFormat, responseFormat } from "mmt-core/data/CommonData";
import { resolveRequestFormat } from "mmt-core/tokens/formatResolve";
import { safeList } from "mmt-core/util/safer";
import {
  fieldForYamlSave,
  reconcileResolvedRequestWithFieldPreview,
  requestForSend,
  seedTokenFieldPreviewFromRequest,
} from "mmt-core/api-edit/apiBodyEdit";
import { loadEnvVariables } from "../workspaceStorage";
import { extractOutputs, extractPathAtPosition, buildBodyExprFromPath } from "mmt-core/extract/outputExtractor";
import { resolveSetenvValues } from "mmt-core/tokens/setenvResolve";
import { setEnvironmentVariables } from "../environment/environmentUtils";
import { useNetwork } from "../components/network/Network";
import { protocolResolver } from "mmt-core";
import { resolveResponseViewType } from "./responseBodyDisplay";
import {
  cacheBodyAutoFormat,
  readCachedBodyAutoFormat,
  requestEditorConfig,
} from "./bodyAutoFormatConfig";
import {
  ApiUiRefreshScope,
  applyScopedRequestData,
  diffApiRefreshScopes,
  isDocOnlyRefresh,
} from "./apiUiRefresh";
import { resolveApiRequest } from "mmt-core/runner/resolveApiRequest";
import { requestGitSnapshot } from "../vsAPI";
import { clearLiveInputs, setLiveInputs } from "../inputs/liveInputsStore";
import {
  buildApiTesterRunMessage,
  prepareApiTesterSend,
  refreshGitSnapshotFor,
  shouldFetchGitSnapshotForUi,
} from "./apiTesterSend";

type OutputPosition = { text?: string; line: number; column: number };

interface UseAPITesterLogicParams {
  api: APIData;
  onUpdateApi?: (patch: Partial<APIData>) => void;
  filePath?: string;
  initialExampleIndex?: number;
  /** Bump TokenFieldInput preview after r:/c: cache seed (open / telescope / Send). */
  onRuntimePreviewSeeded?: () => void;
  /**
   * Sandbox session: Send uses on-screen `requestData` (isolated clone is `api`).
   */
  sandboxMode?: boolean;
}

function clampExampleIndex(examples: unknown[] | undefined, index: number | undefined): number {
  if (typeof index !== "number" || index < 0) {
    return -1;
  }
  const list = safeList(examples);
  if (index >= list.length) {
    return -1;
  }
  return index;
}

export function useAPITesterLogic({
  api,
  onUpdateApi,
  filePath,
  initialExampleIndex,
  onRuntimePreviewSeeded,
  sandboxMode = false,
}: UseAPITesterLogicParams) {
  const [autoFormatBody, setAutoFormatBodyState] = useState<boolean>(() => readCachedBodyAutoFormat());
  const autoFormatBodyRef = useRef(autoFormatBody);
  autoFormatBodyRef.current = autoFormatBody;
  const onRuntimePreviewSeededRef = useRef(onRuntimePreviewSeeded);
  onRuntimePreviewSeededRef.current = onRuntimePreviewSeeded;
  const sandboxModeRef = useRef(sandboxMode);
  sandboxModeRef.current = sandboxMode;
  const network = useNetwork(autoFormatBody);
  const apiRef = useRef<APIData>(api);
  const [requestData, setRequestData] = useState<Request>();
  const requestDataRef = useRef(requestData);
  requestDataRef.current = requestData;
  const [isSending, setIsSending] = useState(false);
  const sendPendingRef = useRef(false);
  const [responseData, setResponseData] = useState<Response>();
  // Bumps when a new response arrives so the Response BodyView remounts even if
  // consecutive Send results share the same body text.
  const [responseRevision, setResponseRevision] = useState(0);
  const [apiTestResults, setApiTestResults] = useState<import("mmt-core/runner/apiTestEval").ApiTestExpectItem[] | null>(null);
  // Touched request fields: keep the user's live edits when a refresh would
  // otherwise overwrite them (e.g. env change). Reset on force-reset / open.
  const [touchedFields, setTouchedFields] = useState<Set<keyof Request>>(new Set());
  const touchedFieldsRef = useRef(touchedFields);
  touchedFieldsRef.current = touchedFields;
  const [selectedExampleIdx, setSelectedExampleIdx] = useState<number>(() =>
    clampExampleIndex(api.examples, initialExampleIndex)
  );
  const [currentInputs, setCurrentInputs] = useState<JSONRecord>({});
  const currentInputsRef = useRef(currentInputs);
  const [envValues, setEnvValues] = useState<JSONRecord>({});
  const [outputs, setOutputs] = useState<JSONRecord>({});
  const [setenvValues, setSetenvValues] = useState<JSONRecord>({});
  const examples = useMemo(() => safeList(api.examples), [api.examples]);
  const prevApiRef = useRef<APIData | null>(null);
  const prevExampleIdxRef = useRef(selectedExampleIdx);
  /** Drop late async prepares so rapid YAML edits cannot apply a stale body. */
  const prepareGenerationRef = useRef(0);

  // Track during render so same-tick prepare/send after flushSync sees the
  // latest session (sandbox reseed must not resolve the previous clone).
  apiRef.current = api;
  currentInputsRef.current = currentInputs;

  // Publish Inputs / resolved request for YAML "Copy trimmed" / "Copy as Curl".
  useEffect(() => {
    setLiveInputs(filePath, currentInputs, {
      exampleIndex: selectedExampleIdx,
      request: requestData as Record<string, unknown> | undefined,
    });
    return () => clearLiveInputs(filePath);
  }, [filePath, currentInputs, selectedExampleIdx, requestData]);

  const markFieldTouched = useCallback((field: keyof Request) => {
    if (!touchedFieldsRef.current.has(field)) {
      touchedFieldsRef.current.add(field);
      setTouchedFields(new Set(touchedFieldsRef.current));
    }
  }, []);

  const resetTouchedFields = useCallback(() => {
    if (touchedFieldsRef.current.size > 0) {
      touchedFieldsRef.current.clear();
      setTouchedFields(new Set());
    }
  }, []);

  /** Drop scratch requestData (e.g. leaving sandbox) before a YAML re-resolve. */
  const discardRequestScratch = useCallback(() => {
    resetTouchedFields();
    setRequestData(undefined);
  }, [resetTouchedFields]);

  /** Pack UI edit buffers into YAML forms and write the file immediately. */
  const writeYamlPatch = useCallback((patch: Partial<Request>) => {
    if (!onUpdateApi || Object.keys(patch).length === 0) {
      return;
    }
    const yamlPatch: Partial<APIData> = {};
    (Object.keys(patch) as (keyof Request)[]).forEach((field) => {
      (yamlPatch as Record<string, unknown>)[field as string] = fieldForYamlSave(
        patch[field],
      );
    });
    onUpdateApi(yamlPatch);
  }, [onUpdateApi]);

  /**
   * Update request fields and peer them through `onUpdateApi`.
   * In sandbox the parent passes a session writer (never the YAML file).
   */
  const updateFields = useCallback((patch: Partial<Request>) => {
    const keys = Object.keys(patch) as (keyof Request)[];
    if (keys.length === 0) {
      return;
    }
    keys.forEach((field) => markFieldTouched(field));
    setRequestData((prev) => ({
      ...(prev ?? {}),
      ...patch,
    } as Request));
    writeYamlPatch(patch);
  }, [markFieldTouched, writeYamlPatch]);

  const updateField = useCallback((field: keyof Request, value: unknown) => {
    updateFields({ [field]: value } as Partial<Request>);
  }, [updateFields]);

  /** Set a field and drop it from touched (e.g. format reverted to YAML baseline). */
  const restoreField = useCallback((field: keyof Request, value: unknown) => {
    if (touchedFieldsRef.current.has(field)) {
      touchedFieldsRef.current.delete(field);
      setTouchedFields(new Set(touchedFieldsRef.current));
    }
    setRequestData(prev => ({
      ...(prev ?? {}),
      [field]: value
    } as Request));
    writeYamlPatch({ [field]: value } as Partial<Request>);
  }, [writeYamlPatch]);

  const handleUrlChange = useCallback((newUrl: string) => {
    if (newUrl !== requestData?.url) {
      updateFields({ url: newUrl });
    }
  }, [requestData?.url, updateFields]);

  const handleQueryChange = useCallback((query: Record<string, string>) => {
    const prevQuery = JSON.stringify(requestData?.query || {});
    const nextQuery = JSON.stringify(query || {});
    if (prevQuery !== nextQuery) {
      updateFields({ query });
    }
  }, [requestData?.query, updateFields]);

  const loadEnvParameters = useCallback(async (): Promise<JSONRecord> => {
    const envVars = await new Promise<any[]>(resolve => {
      const cleanup = loadEnvVariables(vars => {
        cleanup();
        resolve(vars);
      });
    });

    return safeList(envVars).reduce((acc, envVar) => {
      acc[envVar.name] = envVar.value;
      return acc;
    }, {} as JSONRecord);
  }, []);

  const resolveFreshRequestData = useCallback(async (
    inputs?: JSONRecord,
    options?: { refreshRuntimeTokens?: boolean; apiSource?: APIData }
  ): Promise<{ request: Request; refreshRuntimeTokens: boolean }> => {
    const source = options?.apiSource ?? apiRef.current;
    const resolvedInputs = inputs ?? currentInputsRef.current;
    const envParameters = await loadEnvParameters();
    setEnvValues(envParameters);
    // Fetch git only when the API has git `c:` tokens and we have no snapshot
    // yet (typed after open). Files without git tokens never hit the host.
    // First time a git `c:` appears (e.g. typed after open): fetch + remint.
    const refreshRuntimeTokens =
      options?.refreshRuntimeTokens === true ||
      shouldFetchGitSnapshotForUi(source);
    if (refreshRuntimeTokens) {
      await refreshGitSnapshotFor(source, requestGitSnapshot);
    }
    return {
      request: resolveApiRequest(
        source,
        resolvedInputs,
        envParameters,
        {
          refreshRuntimeTokens,
          preserveStructuredBody: true,
          // Keep omit sentinels so telescope can drop them (not show null).
          stripOmit: false,
        }
      ),
      refreshRuntimeTokens,
    };
  }, [loadEnvParameters]);

  const prepareRequestData = useCallback((
    inputs?: JSONRecord,
    options?: {
      forceReset?: boolean;
      respectTouched?: boolean;
      /** Which UI parts to rewrite. Default `['all']`. Prefer narrower scopes (`env` / `url` / `body`) for partial updates. */
      scopes?: ApiUiRefreshScope[];
      /** Fresh r:/c: samples (telescope on / open / explicit refresh). */
      refreshRuntimeTokens?: boolean;
      /** Resolve this model instead of the current session (sandbox reseed/reset). */
      apiSource?: APIData;
    }
  ): Promise<Request | undefined> => {
    const scopes: ApiUiRefreshScope[] = options?.scopes ?? ["all"];
    if (isDocOnlyRefresh(scopes)) {
      return Promise.resolve(undefined);
    }

    if (options?.forceReset) {
      resetTouchedFields();
    }

    const resolvedInputs = inputs ?? currentInputsRef.current;
    const respectTouched = options?.respectTouched ?? true;
    const apiSource = options?.apiSource;
    const generation = ++prepareGenerationRef.current;

    return (async () => {
      const { request: rface, refreshRuntimeTokens } =
        await resolveFreshRequestData(resolvedInputs, {
          refreshRuntimeTokens: options?.refreshRuntimeTokens,
          apiSource,
        });
      if (generation !== prepareGenerationRef.current) {
        return undefined;
      }
      // Open / telescope / git-first-fetch: remint then seed.
      // Live YAML edits: bind reminted resolve to the same preview store
      // hover + TokenFieldInput use (otherwise body telescope remints alone).
      const previewApi = apiSource ?? apiRef.current;
      let request = rface;
      if (refreshRuntimeTokens) {
        seedTokenFieldPreviewFromRequest(previewApi, rface);
        onRuntimePreviewSeededRef.current?.();
      } else {
        request = reconcileResolvedRequestWithFieldPreview(
            previewApi, rface) as Request;
      }
      if (generation !== prepareGenerationRef.current) {
        return undefined;
      }
      setRequestData((prev) =>
        applyScopedRequestData(
            prev, request, scopes, touchedFieldsRef.current, respectTouched)
      );
      return request;
    })();
  }, [resetTouchedFields, resolveFreshRequestData]);

  /**
   * Remint r:/c:, seed the field-preview cache, then return the wire request.
   * Runs on every API Tester Send whether telescope is on or off — so tokens
   * mode still freezes wire values into cache, and core receives the same
   * snapshot via resolvedRequest (no second remint).
   */
  const buildRequestForSend = useCallback(async (): Promise<Request> => {
    const envParameters = await loadEnvParameters();
    setEnvValues(envParameters);

    // Sandbox: send the on-screen request (literals may differ from YAML).
    if (sandboxModeRef.current && requestDataRef.current) {
      const live = requestDataRef.current;
      const reqFormat = resolveRequestFormat(
        requestFormat(live.format ?? apiRef.current.format),
        live.headers as Record<string, string> | undefined,
        live.method ?? apiRef.current.method,
      );
      return requestForSend(live, reqFormat);
    }

    const { resolved, sendRequest } = await prepareApiTesterSend(
      apiRef.current,
      currentInputsRef.current,
      envParameters,
      requestGitSnapshot,
    );
    setRequestData(resolved);
    onRuntimePreviewSeededRef.current?.();
    return sendRequest;
  }, [loadEnvParameters]);

  // Rebuild request UI when YAML/`api` changes. Example dropdown applies inputs
  // itself; input edits only sync the selected index (no reload).
  useEffect(() => {
    const prevApi = prevApiRef.current;
    prevExampleIdxRef.current = selectedExampleIdx;

    let scopes: ApiUiRefreshScope[];
    let forceReset = false;
    let exampleIdx = selectedExampleIdx;

    if (!prevApi) {
      scopes = ["all"];
      forceReset = true;
    } else if (prevApi !== api) {
      scopes = diffApiRefreshScopes(prevApi, api);
      if (scopes.length === 0) {
        prevApiRef.current = api;
        return;
      }

      // Examples / doc-only YAML edits leave the live request alone.
      if (isDocOnlyRefresh(scopes)) {
        prevApiRef.current = api;
        return;
      }

      // Body-only YAML edits (e.g. live token editor): re-resolve body without
      // resetting inputs / example selection.
      if (scopes.length === 1 && scopes[0] === "body") {
        prevApiRef.current = api;
        prepareRequestData(currentInputsRef.current, {
          respectTouched: false,
          scopes: ["body"],
        });
        return;
      }

      // Live tester writes for url/headers/meta (and multi-scope combos of those
      // with body): refresh in place. Keep edit buffers for touched fields so
      // {{…}} display mode survives the YAML echo.
      const liveOnly = scopes.every(
        (s) => s === "url" || s === "body" || s === "headers" || s === "meta" || s === "doc" || s === "examples",
      );
      if (liveOnly && scopes.some((s) => s === "url" || s === "body" || s === "headers" || s === "meta")) {
        prevApiRef.current = api;
        prepareRequestData(currentInputsRef.current, {
          respectTouched: true,
          scopes,
        });
        return;
      }

      // Any other YAML change resets inputs to defaults and clears example
      // selection (Select...), matching preset-style behavior.
      forceReset = true;
      scopes = ["all"];
      exampleIdx = -1;
      if (selectedExampleIdx !== -1) {
        setSelectedExampleIdx(-1);
      }
    } else {
      // Same API: example index sync from inputs must not rewrite inputs.
      return;
    }

    prevApiRef.current = api;

    const baseInputs = exampleIdx === -1
      ? (api.inputs || {})
      : (examples[exampleIdx]?.inputs || {});

    const clonedInputs = cloneInputs(baseInputs);
    setCurrentInputs(clonedInputs);
    // Full resets (open / major YAML change) mint a fresh coherent r:/c: snapshot.
    prepareRequestData(clonedInputs, {
      forceReset,
      scopes,
      refreshRuntimeTokens: forceReset,
    });
  }, [api, examples, selectedExampleIdx, prepareRequestData]);

  useEffect(() => {
    const hasBody = !!(responseData?.body && responseData.body !== "");
    const hasHeaders = !!(responseData?.headers && Object.keys(responseData.headers).length > 0);
    const hasCookies = !!(responseData?.cookies && Object.keys(responseData.cookies).length > 0);
    if (!hasBody && !hasHeaders && !hasCookies &&
        (responseData?.status === null || responseData?.status === undefined)) {
      return;
    }

    const extractSource = {
      type: "auto" as const,
      body: responseData?.body,
      headers: responseData?.headers || {},
      cookies: responseData?.cookies || {},
      status: responseData?.status,
      duration: responseData?.duration,
    };

    const extractRules = api.outputs || {};
    const outputNames = Object.keys(extractRules);
    const finalOutputs: JSONRecord = {};

    if (outputNames.length > 0) {
      const extractedValues = extractOutputs(extractSource, extractRules);
      outputNames.forEach(outputName => {
        if (outputName in extractedValues) {
          finalOutputs[outputName] = extractedValues[outputName];
        } else {
          finalOutputs[outputName] = "";
        }
      });
      setOutputs(finalOutputs);
    } else {
      setOutputs({});
    }

    const resolvedSetenv = resolveSetenvValues({
      response: extractSource,
      setenv: api.setenv,
      outputs: api.outputs,
      extractedOutputs: finalOutputs,
    });
    const nextSetenv: JSONRecord = {};
    for (const item of resolvedSetenv) {
      nextSetenv[item.name] = item.value;
    }
    setSetenvValues(nextSetenv);
    void applyResolvedSetenvVariables(api, resolvedSetenv);
  }, [responseData?.body, responseData?.headers, responseData?.cookies, responseData?.status, responseData?.duration, api.outputs, api.setenv, api]);

  const addOutputEntry = useCallback((suggestedKey: string, expr: string) => {
    const existing = { ...(apiRef.current.outputs || {}) };
    let key = suggestedKey;
    let counter = 1;
    while (Object.prototype.hasOwnProperty.call(existing, key)) {
      key = `${suggestedKey}_${counter++}`;
    }
    existing[key] = expr;
    onUpdateApi?.({ outputs: existing });
  }, [onUpdateApi]);

  const handleAddOutputVariable = useCallback((pos: OutputPosition) => {
    const bodyText = pos.text ?? "";

    const declared = responseFormat(requestData?.format ?? apiRef.current.format);
    const reqFmt = resolveRequestFormat(
      requestFormat(requestData?.format ?? apiRef.current.format),
      requestData?.headers,
      requestData?.method ?? apiRef.current.method,
    );
    const resolved = declared === "auto"
      ? resolveResponseViewType("auto", responseData, reqFmt, requestData?.headers)
      : declared;
    const contentType: "json" | "xml" =
      resolved.includes("xml") || bodyText.trim().startsWith("<")
        ? "xml"
        : "json";
    const path = extractPathAtPosition(bodyText || "", contentType, pos.line, pos.column);
    if (!path || path.length === 0) {
      return;
    }

    const expr = buildBodyExprFromPath(path);
    let suggestedKey = "value";
    for (let i = path.length - 1; i >= 0; i--) {
      const seg = path[i];
      if (typeof seg === "string" && seg.trim()) {
        suggestedKey = seg;
        break;
      }
    }

    addOutputEntry(suggestedKey, expr);
  }, [
    addOutputEntry,
    requestData?.format,
    requestData?.headers,
    requestData?.method,
    responseData,
  ]);

  const handleAddOutputExpression = useCallback((expr: string, suggestedKey: string) => {
    addOutputEntry(suggestedKey, expr);
  }, [addOutputEntry]);

  // HTTP/GraphQL/gRPC: run the live-synced YAML (same as glyph). History comes
  // from core network-* reporter events on the extension. WS still uses the
  // live socket with a resolved request.
  // API Tester Send passes resolvedRequest (reminted snapshot) so core does
  // not mint a second set of r:/c: values.
  const runViaCore = useCallback(async (opts: {
    forSend: boolean;
    resolvedRequest?: Request;
  }) => {
    if (opts.forSend) {
      setIsSending(true);
      sendPendingRef.current = true;
    }
    window.vscode?.postMessage(buildApiTesterRunMessage({
      api: apiRef.current,
      forSend: opts.forSend,
      exampleIndex: selectedExampleIdx,
      manualInputs: currentInputsRef.current,
      resolvedRequest: opts.resolvedRequest,
    }));
  }, [selectedExampleIdx]);

  const handleRunInCore = useCallback(async () => {
    if (sandboxModeRef.current) {
      const req = await buildRequestForSend();
      await runViaCore({ forSend: false, resolvedRequest: req });
    } else {
      void runViaCore({ forSend: false });
    }
    window.vscode?.postMessage({ command: "showLogOutputChannel" });
  }, [runViaCore, buildRequestForSend]);

  const wsSendCancelledRef = useRef(false);
  const wsSendLockRef = useRef(false);

  const handleSend = useCallback(async () => {
    // Keep the previous response visible until the new result arrives so the
    // body pane does not jump to the empty/sending state on every Send.
    setApiTestResults(null);

    try {
      const protocol = protocolResolver.getEffectiveProtocol(
        apiRef.current?.protocol as any, apiRef.current?.url);

      if (protocol === "ws") {
        if (wsSendLockRef.current) {
          return;
        }
        wsSendLockRef.current = true;
        wsSendCancelledRef.current = false;
        setIsSending(true);
      }

      // Remint + cache + wire snapshot (telescope on or off).
      const req = await buildRequestForSend();

      if (protocol === "ws") {
        try {
          if (wsSendCancelledRef.current) {
            return;
          }
          if (!network.connected) {
            const connectRes = await network.connectWs(req.url || "");
            if (wsSendCancelledRef.current) {
              return;
            }
            if (connectRes?.status !== 101) {
              setResponseData(connectRes);
              setResponseRevision(prev => prev + 1);
              return;
            }
          }
          if (wsSendCancelledRef.current) {
            return;
          }
          const res = await network.send(req);
          if (wsSendCancelledRef.current) {
            return;
          }
          setResponseData(res);
          setResponseRevision(prev => prev + 1);
        } finally {
          wsSendLockRef.current = false;
          setIsSending(false);
        }
        return;
      }

      await runViaCore({ forSend: true, resolvedRequest: req });
    } catch (err: any) {
      wsSendLockRef.current = false;
      setIsSending(false);
      sendPendingRef.current = false;
      const message = err?.message || String(err);
      setResponseData({
        status: -1,
        statusText: message,
        body: message,
      } as Response);
      setResponseRevision(prev => prev + 1);
    }
  }, [network, buildRequestForSend, runViaCore]);

  const handleCancel = useCallback(async () => {
    const protocol = protocolResolver.getEffectiveProtocol(
      requestDataRef.current?.protocol as any, requestDataRef.current?.url);

    setIsSending(false);
    sendPendingRef.current = false;
    setResponseData(undefined);

    if (protocol === "ws") {
      wsSendCancelledRef.current = true;
      if (!network.connected) {
        network.closeWs();
      }
      await network.cancel();
      return;
    }
    window.vscode?.postMessage({ command: "stopTestRun" });
  }, [network]);

  const clearResponse = useCallback(() => {
    setResponseData(undefined);
    setResponseRevision(prev => prev + 1);
    setApiTestResults(null);
    setOutputs({});
    setSetenvValues({});
  }, []);

  const handleConnect = useCallback(async () => {
    if (network.connected || network.connecting) {
      return;
    }
    setResponseData(undefined);
    const req = await buildRequestForSend();
    const res = await network.connectWs(req.url || "");
    setResponseData(res);
    setResponseRevision(prev => prev + 1);
  }, [network, buildRequestForSend]);

  const handleDisconnect = useCallback(() => {
    if (!network.connected && !network.connecting) {
      return;
    }
    setResponseData(undefined);
    network.closeWs();
    setResponseRevision(prev => prev + 1);
  }, [network]);

  const setAutoFormatBody = useCallback((next: boolean) => {
    setAutoFormatBodyState(next);
    cacheBodyAutoFormat(next);
  }, []);

  useEffect(() => {
    const handleConfig = (message: any) => {
      if (typeof message.bodyAutoFormat !== "boolean") {
        return;
      }
      cacheBodyAutoFormat(message.bodyAutoFormat);
      // Config is also re-sent on request and after our own toggle, so only a
      // real change should force the request back to the file values.
      if (message.bodyAutoFormat === autoFormatBodyRef.current) {
        return;
      }
      setAutoFormatBodyState(message.bodyAutoFormat);
      prepareRequestData(undefined, { forceReset: true, scopes: ["all"] });
    };

    const handleMessage = (event: MessageEvent) => {
      const message = event.data;
      if (!message) {
        return;
      }
      switch (message.command) {
        case "multimeter.environment.refresh":
          // Env values changed: re-resolve tokens into request text fields only.
          // Do not force-reset the whole tester or clear user edits.
          prepareRequestData(undefined, { scopes: ["env"] });
          break;
        case "config":
          handleConfig(message);
          break;
      }
    };
    const handleConfigEvent = (event: Event) => {
      handleConfig((event as CustomEvent).detail);
    };
    window.addEventListener("message", handleMessage);
    window.addEventListener("multimeter.config", handleConfigEvent);
    return () => {
      window.removeEventListener("message", handleMessage);
      window.removeEventListener("multimeter.config", handleConfigEvent);
    };
  }, [prepareRequestData]);

  // The initial `config` message can be delivered before this hook mounts (its
  // listeners attach one commit after the document content arrives, which loses
  // the race on slower webview startups). Adopt the cached value and ask the
  // extension to resend the config now that the listeners above exist.
  useEffect(() => {
    const cached = readCachedBodyAutoFormat();
    setAutoFormatBodyState(prev => (prev === cached ? prev : cached));
    requestEditorConfig();
  }, []);

  // Response panel is filled only via multimeter.api.run.result from the extension.
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      const message = event.data;
      if (!message || message.command !== "multimeter.api.run.result") {
        return;
      }
      if (message.uri && filePath && message.uri !== filePath) {
        return;
      }
      // Stale Cancel from a previous send that finished after a new Send started.
      if (message.cancelled && sendPendingRef.current) {
        return;
      }
      setIsSending(false);
      sendPendingRef.current = false;
      if (message.cancelled) {
        return;
      }
      if (message.apiTest && Array.isArray(message.apiTest.items)) {
        setApiTestResults(message.apiTest.items);
      } else {
        setApiTestResults(null);
      }
      if (typeof message.response !== "undefined" && message.response !== null) {
        let response = message.response as Response;
        // Keep the body raw here; Response BodyView beautifies on display when
        // auto-format is on so the user can toggle format after the send.
        if (typeof response.duration === "number" && Number.isFinite(response.duration)) {
          response = { ...response, duration: Math.round(response.duration) };
        }
        setResponseData(response);
        setResponseRevision(prev => prev + 1);
      }
    };

    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, [filePath]);

  return {
    requestData,
    touchedFields,
    responseData,
    responseRevision,
    selectedExampleIdx,
    setSelectedExampleIdx,
    currentInputs,
    setCurrentInputs,
    envValues,
    autoFormatBody,
    setAutoFormatBody,
    outputs,
    setenvValues,
    apiTestResults,
    isSending,
    updateField,
    updateFields,
    restoreField,
    handleUrlChange,
    handleQueryChange,
    handleAddOutputVariable,
    handleAddOutputExpression,
    prepareRequestData,
    discardRequestScratch,
    handleSend,
    handleRunInCore,
    handleCancel,
    clearResponse,
    handleConnect,
    handleDisconnect,
    network,
    examples,
  };
}

function cloneInputs(source?: JSONRecord): JSONRecord {
  if (!source) {
    return {};
  }
  try {
    return JSON.parse(JSON.stringify(source));
  } catch {
    return { ...source };
  }
}

async function applyResolvedSetenvVariables(
  api: APIData,
  resolved: Array<{ name: string; value: string | number | boolean }>,
) {
  if (resolved.length === 0) {
    return;
  }

  const label = api.title ? `api - ${api.title}` : "api";
  setEnvironmentVariables(resolved.map(item => ({
    name: item.name,
    value: item.value,
    label,
    source: 'runtime' as const,
  })));
}
