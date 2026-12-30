import React, { useContext } from "react";
import {
  applyExpectUiRowChange,
  createEmptyExpectUiRow,
  expectMapToUiRows,
  type ExpectUiRow,
  uiRowsToExpectMap,
} from "mmt-core/api-edit/expectUi";
import { REQUEST_FORMAT_VALUES, RequestFormat, RESPONSE_FORMAT_VALUES, ResponseFormat, requestFormat, responseFormat, packFormatSpec } from "mmt-core/data/CommonData";
import { resolveRequestFormat } from "mmt-core/tokens/formatResolve";
import { bodyEditTokenTemplate, saveEditorBody } from "mmt-core/api-edit/apiBodyEdit";
import KSVEditor from "../components/KSVEditor";
import FilePickerInput from "../components/FilePickerInput";
import StableTextInput, { StableTextArea } from "../components/StableTextInput";
import FadeIn from "../components/FadeIn";
import MultipartPartsEditor from "../components/MultipartPartsEditor";
import CheckClauseList, {
  newCheckClauseRowId,
  stripCheckClauseRowIds,
  type CheckClauseRow,
} from "../components/CheckClauseList";
import ReportLevelFields from "../components/ReportLevelFields";
import { FileContext } from "../fileContext";
import {
  stringFieldToYamlWithLiveTokens,
  yamlValueToInputBoxWithTokens,
} from "../components/convertor";

interface ExpectRow extends ExpectUiRow {}

interface TestHttpProps {
  value: any;
  onChange: (value: any) => void;
  expanded?: boolean;
}

const methodOptions = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];
const responseFields = ['status', 'body.message', 'body', 'headers', 'cookies', 'duration'];

const parseTimeoutInput = (value: string): number | undefined => {
  if (!value.trim()) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const TestHttp: React.FC<TestHttpProps> = ({ value, onChange, expanded }) => {
  const { mmtFilePath } = useContext(FileContext);
  const step = value && typeof value === 'object' ? value : {};
  const expectIdsRef = React.useRef<string[]>([]);
  const requireIdsRef = React.useRef<string[]>([]);

  const bindRowIds = (
    rows: ExpectRow[],
    idsRef: React.MutableRefObject<string[]>,
  ): CheckClauseRow[] => {
    while (idsRef.current.length < rows.length) {
      idsRef.current.push(newCheckClauseRowId());
    }
    if (idsRef.current.length > rows.length) {
      idsRef.current = idsRef.current.slice(0, rows.length);
    }
    return rows.map((row, i) => ({ ...row, rowId: idsRef.current[i] }));
  };

  const expectList = React.useMemo(
    () => bindRowIds(expectMapToUiRows(step.expect), expectIdsRef),
    [step.expect],
  );
  const requireList = React.useMemo(
    () => bindRowIds(expectMapToUiRows(step.require), requireIdsRef),
    [step.require],
  );
  const callReport = step.report;

  const emit = (
      patch: Record<string, any>,
      nextExpect?: ExpectRow[] | CheckClauseRow[],
      nextRequire?: ExpectRow[] | CheckClauseRow[],
      nextReport?: any,
  ) => {
    const next: any = {
      ...step,
      ...patch,
      http: patch.http !== undefined ? patch.http : (step.http || ''),
      method: patch.method !== undefined ? patch.method : (step.method || 'get'),
      format: patch.format !== undefined ? patch.format : (step.format || 'json'),
    };
    if (next.timeout === undefined || next.timeout === '' ||
        (typeof next.timeout === 'number' && !Number.isFinite(next.timeout))) {
      delete next.timeout;
    }
    if (!next.headers || Object.keys(next.headers).length === 0) {
      delete next.headers;
    }
    if (!next.query || Object.keys(next.query).length === 0) {
      delete next.query;
    }
    if (!next.id || !String(next.id).trim()) {
      delete next.id;
    }
    if (!next.title || !String(next.title).trim()) {
      delete next.title;
    }
    if (next.body === '' || next.body === undefined) {
      delete next.body;
    }
    const expectMap = uiRowsToExpectMap(
      stripCheckClauseRowIds((nextExpect ?? expectList) as CheckClauseRow[]),
    );
    if (expectMap) {
      next.expect = expectMap;
    } else {
      delete next.expect;
    }
    const requireMap = uiRowsToExpectMap(
      stripCheckClauseRowIds((nextRequire ?? requireList) as CheckClauseRow[]),
    );
    if (requireMap) {
      next.require = requireMap;
    } else {
      delete next.require;
    }
    const report = nextReport !== undefined ? nextReport : callReport;
    if (report !== undefined) {
      next.report = report;
    } else {
      delete next.report;
    }
    onChange(next);
  };

  const handleAddExpect = () => {
    const defaultField = expectList.length > 0
      ? expectList[expectList.length - 1].field
      : 'body.message';
    emit({}, [
      ...expectList,
      { ...createEmptyExpectUiRow(defaultField), rowId: newCheckClauseRowId() },
    ]);
  };

  const handleRemoveExpect = (index: number) => {
    emit({}, expectList.filter((_, i) => i !== index));
  };

  const handleExpectPartChange = (index: number, part: 'field' | 'op' | 'expected', val: string) => {
    const updated = expectList.map((row, i) => (
      i === index
        ? { ...applyExpectUiRowChange(row, part, val), rowId: row.rowId }
        : row
    ));
    emit({}, updated);
  };

  const handleAddRequire = () => {
    const defaultField = requireList.length > 0
      ? requireList[requireList.length - 1].field
      : 'status';
    emit({}, undefined, [
      ...requireList,
      { ...createEmptyExpectUiRow(defaultField), rowId: newCheckClauseRowId() },
    ]);
  };

  const handleRemoveRequire = (index: number) => {
    emit({}, undefined, requireList.filter((_, i) => i !== index));
  };

  const handleRequirePartChange = (index: number, part: 'field' | 'op' | 'expected', val: string) => {
    const updated = requireList.map((row, i) => (
      i === index
        ? { ...applyExpectUiRowChange(row, part, val), rowId: row.rowId }
        : row
    ));
    emit({}, undefined, updated);
  };

  const selectedMethod = String(step.method || 'get').toLowerCase();
  const bodyFormat = resolveRequestFormat(
    requestFormat(step.format),
    step.headers,
    selectedMethod,
  );

  return (
    <div className="mmt-fill">
      <div className="field-pad">
        <StableTextInput
          type="text"
          value={yamlValueToInputBoxWithTokens(step.http || "", true, true)}
          onChange={next => emit({ http: stringFieldToYamlWithLiveTokens(next) })}
          placeholder="URL"
        />
      </div>
      {expanded && (
        <FadeIn>
        <>
          <div className="label">Id</div>
          <div className="field-pad">
            <StableTextInput
              type="text"
              value={step.id || ''}
              onChange={next => emit({ id: next })}
              placeholder="Optional id to capture response"
            />
          </div>

          <div className="label">Title</div>
          <div className="field-pad">
            <StableTextInput
              type="text"
              value={step.title || ''}
              onChange={next => emit({ title: next })}
              placeholder="Optional display title"
            />
          </div>

          <div className="label">Method</div>
          <div className="field-pad">
            <select
              value={selectedMethod}
              onChange={e => emit({ method: e.target.value })}
            >
              {methodOptions.map(method => (
                <option key={method} value={method}>{method}</option>
              ))}
            </select>
          </div>

          <div className="label">Timeout (ms)</div>
          <div className="field-pad">
            <StableTextInput
              type="number"
              min={0}
              step={100}
              value={step.timeout == null ? "" : String(step.timeout)}
              onChange={next => emit({ timeout: parseTimeoutInput(next) })}
              placeholder="Default network timeout"
            />
          </div>

          <div className="label">Request format</div>
          <div className="field-pad">
            <select
              value={requestFormat(step.format)}
              onChange={e => emit({
                format: packFormatSpec({
                  request: e.target.value as RequestFormat,
                  response: responseFormat(step.format),
                }),
              })}
            >
              {REQUEST_FORMAT_VALUES.map(format => (
                <option key={format} value={format}>{format}</option>
              ))}
            </select>
          </div>

          <div className="label">Response format</div>
          <div className="field-pad">
            <select
              value={responseFormat(step.format)}
              onChange={e => emit({
                format: packFormatSpec({
                  request: requestFormat(step.format),
                  response: e.target.value as ResponseFormat,
                }),
              })}
            >
              {RESPONSE_FORMAT_VALUES.map(format => (
                <option key={format} value={format}>{format}</option>
              ))}
            </select>
          </div>

          <KSVEditor
            label="Headers"
            value={step.headers || {}}
            onChange={headers => emit({ headers })}
            canContainToken
            typedValues
            liveAngleTokens
          />

          <KSVEditor
            label="Query"
            value={step.query || {}}
            onChange={query => emit({ query })}
            canContainToken
            typedValues
            liveAngleTokens
          />

          {bodyFormat !== 'none' && (
            <>
              <div className="label">Body</div>
              <div className="field-pad">
                {bodyFormat === 'binary' ? (
                  <FilePickerInput
                    value={yamlValueToInputBoxWithTokens(
                      typeof step.body === 'string' ? step.body : '',
                      true,
                      true,
                    )}
                    basePath={mmtFilePath}
                    showFilePicker
                    placeholder="Relative path to binary file"
                    canContainToken
                    onChange={path => emit({ body: stringFieldToYamlWithLiveTokens(path) })}
                    onEnterPressed={path => emit({ body: stringFieldToYamlWithLiveTokens(path) })}
                  />
                ) : bodyFormat === 'multipart' ? (
                  <MultipartPartsEditor
                    value={step.body}
                    onChange={parts => emit({ body: parts })}
                    canContainToken
                  />
                ) : (
                  <StableTextArea
                    value={bodyEditTokenTemplate(step.body ?? '', bodyFormat)}
                    onChange={next => {
                      const saved = saveEditorBody(step.body, next, bodyFormat);
                      if (saved === step.body) {
                        return;
                      }
                      emit({ body: saved });
                    }}
                    placeholder="Request body"
                  />
                )}
              </div>
            </>
          )}

          <CheckClauseList
            kind="expect"
            rows={expectList}
            fieldOptions={responseFields}
            onPartChange={handleExpectPartChange}
            onRemove={handleRemoveExpect}
            onAdd={handleAddExpect}
            canContainToken
          />

          <CheckClauseList
            kind="require"
            rows={requireList}
            fieldOptions={responseFields}
            onPartChange={handleRequirePartChange}
            onRemove={handleRemoveRequire}
            onAdd={handleAddRequire}
            canContainToken
          />

          {(expectList.length > 0 || requireList.length > 0) && (
            <ReportLevelFields
              value={callReport}
              onChange={report => emit({}, undefined, undefined, report)}
            />
          )}
        </>
        </FadeIn>
      )}
    </div>
  );
};

export default TestHttp;
