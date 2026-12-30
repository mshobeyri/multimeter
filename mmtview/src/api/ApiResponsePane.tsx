import React from "react";
import {APIData, exampleExpect} from "mmt-core/data/APIData";
import type {Response} from "mmt-core/data/NetworkData";
import KSVEditor from "../components/KSVEditor";
import type {BodyViewToolbarState} from "../components/BodyView";
import ResponseBodyBar from "../components/ResponseBodyBar";
import ResponseBodyContent from "../components/ResponseBodyContent";
import ResponseDuration from "../components/ResponseDuration";
import ResponseStatus from "../components/ResponseStatus";
import VEditor from "../components/VEditor";
import {showHistoryPanel} from "../vsAPI";
import type {ResponseViewMode} from "./responseBodyDisplay";
import SectionEditLabel, {SectionEditDone} from "../components/SectionEditLabel";
import FadePane from "../components/FadePane";
import FadeIn from "../components/FadeIn";
import Presence from "../components/Presence";
import ApiTestsEditor from "./ApiTestsEditor";
import OverflowTabBar, {type OverflowTabItem} from "../components/OverflowTabBar";
import {
  KeptTabPanel,
  NoResponseYet,
  countNamedEntries,
  type RequestResponseLayout,
  type ResponseTab,
} from "./apiTesterChrome";

export function ApiResponsePane(props: {
  responseOverflowTabs: OverflowTabItem<ResponseTab>[];
  responseTab: ResponseTab;
  setResponseTab: (tab: ResponseTab) => void;
  responseData: Response | null | undefined;
  showingExpectedResponse: boolean;
  shouldShowResponse: () => boolean;
  currentResponseFormat: any;
  responseDisplay: any;
  responseBodyToolbar: BodyViewToolbarState | null;
  setBodyFormat: (side: "request" | "response", format: any) => void;
  setResponseViewMode: (view: ResponseViewMode) => void;
  expectedStatus: number | undefined;
  requestData: {protocol?: any; url?: string} | null | undefined;
  canShowExpectedResponse: boolean;
  setExpectedResponseVisible: (visible: boolean) => void;
  canExtractOutput: boolean;
  extractOutput: () => void;
  extractTitle: string;
  clearResponse: () => void;
  requestResponseLayout: RequestResponseLayout;
  toggleRequestResponseLayout: () => void;
  keepResponseTab: (tab: ResponseTab) => boolean;
  editOutputsDecl: boolean;
  setEditOutputsDecl: (editing: boolean) => void;
  isSandbox: boolean;
  api: APIData;
  updateSession: (patch: Partial<APIData>) => void;
  onUpdateApi?: (patch: Partial<APIData>) => void;
  outputKeys: string[];
  outputDisplay: any;
  editExpectDecl: boolean;
  setEditExpectDecl: (editing: boolean) => void;
  selectedExampleIdx: number;
  examples: any[];
  apiTestResults: any;
  outputs: any;
  outputFieldSuggestions: any;
  bodyValueContext: any;
  editSetenvDecl: boolean;
  setEditSetenvDecl: (editing: boolean) => void;
  setenvKeys: string[];
  setenvDisplay: any;
  viewedResponse: any;
  handleAddOutputExpression: (expression: string, key: string) => void;
  responseRevision: number;
  handleAddOutputVariable: (...args: any[]) => void;
  setResponseBodyToolbar: (toolbar: BodyViewToolbarState | null) => void;
  requestInFlight: boolean;
  sendWithResolvedBody: () => void;
  handleCancel: () => void;
}) {
  const {
    responseOverflowTabs,
    responseTab,
    setResponseTab,
    responseData,
    showingExpectedResponse,
    shouldShowResponse,
    currentResponseFormat,
    responseDisplay,
    responseBodyToolbar,
    setBodyFormat,
    setResponseViewMode,
    expectedStatus,
    requestData,
    canShowExpectedResponse,
    setExpectedResponseVisible,
    canExtractOutput,
    extractOutput,
    extractTitle,
    clearResponse,
    requestResponseLayout,
    toggleRequestResponseLayout,
    keepResponseTab,
    editOutputsDecl,
    setEditOutputsDecl,
    isSandbox,
    api,
    updateSession,
    onUpdateApi,
    outputKeys,
    outputDisplay,
    editExpectDecl,
    setEditExpectDecl,
    selectedExampleIdx,
    examples,
    apiTestResults,
    outputs,
    outputFieldSuggestions,
    bodyValueContext,
    editSetenvDecl,
    setEditSetenvDecl,
    setenvKeys,
    setenvDisplay,
    viewedResponse,
    handleAddOutputExpression,
    responseRevision,
    handleAddOutputVariable,
    setResponseBodyToolbar,
    requestInFlight,
    sendWithResolvedBody,
    handleCancel,
  } = props;
  return (
    <>
      <div className="apitest-response-pane">
      <div className="apitest-tabs-row apitest-response-tabs-row">
        <OverflowTabBar
          tabs={responseOverflowTabs}
          value={responseTab}
          onChange={setResponseTab}
          variant="small"
          showRule={false}
          gap
        />
        {(responseData || showingExpectedResponse) ? (
          <>
            <div
              className={`apitest-tabs-tools${shouldShowResponse() ? "" : " is-hidden"}`}
              aria-hidden={!shouldShowResponse()}
            >
              <ResponseBodyBar
                type={currentResponseFormat}
                view={responseDisplay.effectiveView}
                prettyAvailable={responseDisplay.prettyAvailable}
                previewAvailable={responseDisplay.previewAvailable}
                bodyToolbar={responseBodyToolbar}
                onTypeChange={type => setBodyFormat("response", type)}
                onViewChange={setResponseViewMode}
              />
            </div>
            <span
              className={`apitest-tabs-tools-divider${shouldShowResponse() ? "" : " is-hidden"}`}
              aria-hidden
            />
          </>
        ) : null}
        <div className="apitest-response-meta">
          {showingExpectedResponse ? (
            expectedStatus !== undefined ? (
              <span className="apitest-response-expected">
                <ResponseStatus status={expectedStatus} />
              </span>
            ) : null
          ) : (
            <>
              {(responseData?.duration) && (
                <FadeIn>
                  <ResponseDuration duration={responseData.duration} />
                </FadeIn>
              )}
              {(responseData) && (
                <FadeIn>
                  <ResponseStatus
                    protocol={requestData?.protocol}
                    status={responseData.status}
                    errorMessage={responseData.errorMessage}
                    errorCode={responseData.errorCode}
                    warning={responseData.warning}
                    onClick={() => showHistoryPanel({ openLatest: true })}
                  />
                </FadeIn>
              )}
            </>
          )}
          {(showingExpectedResponse
              ? expectedStatus !== undefined
              : Boolean(responseData)) ? (
            <span className="apitest-tabs-tools-divider" aria-hidden />
          ) : null}
          <div className="bodyview-header-actions">
            {canShowExpectedResponse ? (
              <button
                type="button"
                className={`button-icon no-shrink section-edit-toggle${
                  showingExpectedResponse ? " is-active" : ""
                }`}
                onMouseDown={event => event.preventDefault()}
                onClick={() => setExpectedResponseVisible(!showingExpectedResponse)}
                title={showingExpectedResponse
                  ? "Hide expected values"
                  : "Show expected values"}
                aria-label={showingExpectedResponse
                  ? "Hide expected values"
                  : "Show expected values"}
                aria-pressed={showingExpectedResponse}
              >
                <span
                  className={`codicon ${
                    showingExpectedResponse ? "codicon-map-filled" : "codicon-map"
                  }`}
                  aria-hidden
                />
              </button>
            ) : null}
            {responseTab === "body" ? (
            <button
              type="button"
              className="button-icon no-shrink section-edit-toggle"
              disabled={!canExtractOutput}
              onMouseDown={event => event.preventDefault()}
              onClick={extractOutput}
              title={extractTitle}
              aria-label="Extract output"
            >
              <span className="codicon codicon-sign-out" aria-hidden />
            </button>
            ) : null}
            <button
              type="button"
              className="button-icon no-shrink section-edit-toggle"
              onClick={clearResponse}
              disabled={!responseData}
              title="Clear response"
              aria-label="Clear response"
            >
              <span className="codicon codicon-eraser" aria-hidden />
            </button>
            <button
              type="button"
              className="button-icon no-shrink section-edit-toggle"
              onClick={() => showHistoryPanel()}
              title="Show History Panel"
              aria-label="Show History Panel"
            >
              <span className="codicon codicon-history" aria-hidden />
            </button>
            <button
              type="button"
              className="button-icon no-shrink section-edit-toggle"
              onClick={toggleRequestResponseLayout}
              title={requestResponseLayout === "stacked"
                ? "Switch to side-by-side request and response"
                : "Switch to stacked request and response"}
              aria-label={requestResponseLayout === "stacked"
                ? "Switch to side-by-side request and response"
                : "Switch to stacked request and response"}
              aria-pressed={requestResponseLayout === "side-by-side"}
            >
              <span
                className={`codicon ${
                  requestResponseLayout === "stacked"
                    ? "codicon-split-horizontal"
                    : "codicon-split-vertical"
                }`}
                aria-hidden
              />
            </button>
          </div>
        </div>
      </div>
      <div className="apitest-pane-fill">
      <FadePane paneKey={responseTab} className="apitest-pane-fill">
        {keepResponseTab("outputs") && (
          <KeptTabPanel key="outputs" active={responseTab === "outputs"}>
          <div className="apitest-section">
            <SectionEditLabel
              label="Outputs"
              editing={editOutputsDecl}
              onEdit={() => setEditOutputsDecl(true)}
              hideEdit={isSandbox}
            />
            {editOutputsDecl && !isSandbox ? (
              <div>
                <KSVEditor
                  label=""
                  value={api.outputs}
                  onChange={kv => updateSession({ outputs: kv })}
                  keyPlaceholder="name"
                  valuePlaceholder="value"
                  disabled={!onUpdateApi}
                />
                <SectionEditDone onDone={() => setEditOutputsDecl(false)} />
              </div>
            ) : outputKeys.length > 0 ? (
              <VEditor
                label=""
                value={outputDisplay}
                onChange={() => { }}
                keyOptions={outputKeys}
                readOnly
                deletable={false}
                copyable
              />
            ) : (
              <div className="apitest-empty">No outputs defined.</div>
            )}
            <SectionEditLabel
              label="Expect"
              editing={editExpectDecl}
              onEdit={() => setEditExpectDecl(true)}
              hideEdit={isSandbox || selectedExampleIdx < 0 || !examples[selectedExampleIdx]}
            />
            {selectedExampleIdx >= 0 && examples[selectedExampleIdx] ? (
              editExpectDecl && !isSandbox ? (
                <div>
                  <ApiTestsEditor
                    test={{
                      expect: exampleExpect(examples[selectedExampleIdx]),
                    }}
                    results={apiTestResults}
                    runOutputs={outputs}
                    fieldSuggestions={outputFieldSuggestions}
                    canContainToken
                    valueContext={bodyValueContext}
                    editing
                    hideLabel
                    onChange={(next) => {
                      const nextExamples = examples.map((ex, i) => {
                        if (i !== selectedExampleIdx) {
                          return ex;
                        }
                        const updated = { ...ex };
                        // Migrating off deprecated outputs when writing expect.
                        if (updated.outputs !== undefined) {
                          delete updated.outputs;
                        }
                        if (next?.expect) {
                          updated.expect = next.expect;
                        } else {
                          delete updated.expect;
                        }
                        return updated;
                      });
                      updateSession({ examples: nextExamples });
                    }}
                  />
                  <SectionEditDone onDone={() => setEditExpectDecl(false)} />
                </div>
              ) : (
                <ApiTestsEditor
                  test={{
                    expect: exampleExpect(examples[selectedExampleIdx]),
                  }}
                  results={apiTestResults}
                  runOutputs={outputs}
                  fieldSuggestions={outputFieldSuggestions}
                  canContainToken
                  valueContext={bodyValueContext}
                  editing={false}
                  hideLabel
                  onChange={() => { }}
                />
              )
            ) : (
              <div className="apitest-empty">
                Select an example on Inputs to view soft expect checks.
              </div>
            )}
            <SectionEditLabel
              label="Setenv"
              editing={editSetenvDecl}
              onEdit={() => setEditSetenvDecl(true)}
              hideEdit={isSandbox}
            />
            {editSetenvDecl && !isSandbox ? (
              <div>
                <KSVEditor
                  label=""
                  value={api.setenv}
                  onChange={kv => updateSession({ setenv: kv })}
                  keyPlaceholder="name"
                  valuePlaceholder="body.path or regex"
                  disabled={!onUpdateApi}
                />
                <SectionEditDone onDone={() => setEditSetenvDecl(false)} />
              </div>
            ) : setenvKeys.length > 0 ? (
              <VEditor
                label=""
                value={setenvDisplay}
                onChange={() => { }}
                keyOptions={setenvKeys}
                readOnly
                deletable={false}
                copyable
              />
            ) : (
              <div className="apitest-empty">No setenv variables defined.</div>
            )}
          </div>
          </KeptTabPanel>
        )}

        {keepResponseTab("headers") && (
          <KeptTabPanel key="resp-headers" active={responseTab === "headers"}>
          <div className={`apitest-section${showingExpectedResponse ? " apitest-response-expected" : ""}`}>
          {viewedResponse && countNamedEntries(viewedResponse.headers) > 0 ? (
            <KSVEditor
              label=""
              value={viewedResponse.headers || {}}
              onChange={() => { }}
              deactivated={true}
              onExtractRow={showingExpectedResponse
                ? undefined
                : key => handleAddOutputExpression(`headers.${key}`, key)}
            />
          ) : (
            <div className="apitest-empty">
              {showingExpectedResponse ? "No expected headers." : "No response headers."}
            </div>
          )}
          </div>
          </KeptTabPanel>
        )}

        {keepResponseTab("cookies") && (
          <KeptTabPanel key="resp-cookies" active={responseTab === "cookies"}>
          <div className="apitest-section">
          {responseData && countNamedEntries(responseData.cookies) > 0 ? (
            <KSVEditor
              label=""
              value={responseData.cookies || {}}
              onChange={() => { }}
              deactivated={true}
              onExtractRow={key => handleAddOutputExpression(`cookies.${key}`, key)}
            />
          ) : (
            <div className="apitest-empty">No response cookies.</div>
          )}
          </div>
          </KeptTabPanel>
        )}

        {/* Keep BodyView mounted (empty) under the idle/sending overlay so the
            first response does not pay Monaco cold-start; also kept across tab switches. */}
        {keepResponseTab("body") && (
          <KeptTabPanel key="resp-body" active={responseTab === "body"}>
          <div className={`apitest-section${showingExpectedResponse ? " apitest-response-expected" : ""}`}>
          <div className="apitest-body-pane">
            <div className="apitest-body-wrapper">
              <ResponseBodyContent
                display={responseDisplay}
                refreshKey={responseRevision + (showingExpectedResponse ? 1_000_000_000 : 0)}
                requestUrl={requestData?.url}
                onInspectPosition={showingExpectedResponse
                  ? undefined
                  : handleAddOutputVariable}
                onToolbarChange={setResponseBodyToolbar}
              />
            </div>
          </div>
          </div>
          </KeptTabPanel>
        )}
      </FadePane>
      <Presence
        open={Boolean(
          requestInFlight ||
          (!responseData && !showingExpectedResponse && responseTab !== "outputs"),
        )}
        rise={false}
      >
        <NoResponseYet
          onSend={sendWithResolvedBody}
          onCancel={handleCancel}
          sending={requestInFlight}
          dimmed={Boolean(responseData || showingExpectedResponse) && requestInFlight}
        />
      </Presence>
      </div>
      </div>
    </>
  );
}
