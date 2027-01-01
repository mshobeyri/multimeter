import React, { useMemo, useContext, useState, useEffect, useRef } from "react";
import FieldWithRemove from "./FieldWithRemove";
import SelectWithRemove from "./SelectWithRemove";
import { safeList } from "mmt-core/util/safer";
import { JSONRecord, JSONValue } from "mmt-core/data/CommonData";
import FilePickerInput from "./FilePickerInput";
import { FileContext } from '../fileContext';
import {
  inputBoxToYamlString,
  inputBoxToYamlValueWithTokens,
  yamlValueToInputBoxWithTokens,
} from "./convertor";
import {
  leafResolvesToOmit,
  tokenFieldPreviewScope,
  type RuntimeTokenValueContext,
} from "mmt-core/api-edit/apiBodyEdit";
import { isIncompleteJsonLiteral } from "mmt-core/parse/yamlValueConvert";
import {
  entriesToUniqueRecord,
  findDuplicateKeyIndexes,
  resolveKvDraftSync,
  withTrailingEmptyRow,
  type KvEntry,
} from "./kvEntryDraft";
import StableTextInput from "./StableTextInput";
import {
  handleKvEditorTab,
  KV_FIELD_ATTR,
  kvFieldId,
} from "./kvFieldNav";
import { useTokenMode } from "./TokenModeContext";

type KSVEditorBaseProps = {
  label: string;
  value?: string | Record<string, string> | JSONRecord;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  options?: string[];
  disabled?: boolean;
  /** Non-editable but visually normal (unlike disabled). */
  readOnly?: boolean;
  deactivated?: boolean;
  /** Per-row extract-as-output control on the value field. */
  onExtractRow?: (key: string) => void;
  keysDisabled?: boolean;
  deletable?: boolean;
  expandable?: boolean;
  /** Show copy buttons on value fields (useful for read-only outputs). */
  copyable?: boolean;
  filePicker?: boolean;
  filePickerFilters?: Array<{ name?: string; extensions?: string[] }>;
  /** Value fields: resolved/token dual-mode when a value contains tokens. */
  canContainToken?: boolean;
  valueContext?: RuntimeTokenValueContext;
  /** Prefix for Send/telescope cache (`headers` / `query` / `cookies`). */
  tokenCacheNamespace?: string;
  /**
   * When token mode is resolved, hide rows whose value is / resolves to omit
   * (API tester headers/query/cookies — matches Send / body omit behavior).
   */
  hideOmittedWhenResolved?: boolean;
  /**
   * Whole `<<c:city>>` shows as `{{c:city}}` and saves as `c:city`.
   * Quoted `i:username` stays a literal.
   */
  liveAngleTokens?: boolean;
  /** Optional type chip for each value field (`str`, `live`, `os`, …). */
  valueTypeLabel?: (display: string) => string | undefined;
  onValueTypeClick?: (display: string) => void;
};

type KSVEditorProps = KSVEditorBaseProps & (
  | {
    /** Keep YAML types (number / bool / null) in values. */
    typedValues: true;
    onChange: (v: JSONRecord) => void;
  }
  | {
    typedValues?: false;
    onChange: (v: Record<string, string>) => void;
  }
);

function withTrailingEmptyKey(
  obj: string | Record<string, string> | JSONRecord | undefined,
  tokens: boolean,
  addEmpty: boolean = true,
  liveAngleTokens: boolean = false,
): KvEntry[] {
  if (!obj) {
    return addEmpty ? [["", ""]] : [];
  }

  if (typeof obj === "string") {
    return addEmpty ? [["", ""]] : [];
  }

  const entries = Object.entries(obj).map(([key, value]): KvEntry => [
    key,
    yamlValueToInputBoxWithTokens(value as JSONValue, tokens, liveAngleTokens),
  ]);

  if (addEmpty && (entries.length === 0 || entries[entries.length - 1][0] !== "")) {
    return [...entries, ["", ""]];
  }
  return entries;
}

const KSVEditor: React.FC<KSVEditorProps> = ({
  label,
  value,
  onChange,
  keyPlaceholder = "key",
  valuePlaceholder = "value",
  options,
  disabled,
  readOnly = false,
  deactivated = false,
  onExtractRow,
  keysDisabled = false,
  deletable = true,
  expandable = true,
  copyable = false,
  filePicker = false,
  filePickerFilters,
  canContainToken = false,
  valueContext,
  tokenCacheNamespace,
  hideOmittedWhenResolved = false,
  typedValues = false,
  liveAngleTokens = false,
  valueTypeLabel,
  onValueTypeClick,
}) => {
  const tableRef = useRef<HTMLTableElement>(null);
  const tokenMode = useTokenMode();
  const propEntries = useMemo(
    () => withTrailingEmptyKey(value, canContainToken, expandable, liveAngleTokens),
    [value, canContainToken, expandable, liveAngleTokens],
  );
  const [draft, setDraft] = useState<KvEntry[] | null>(null);
  const entries = draft ?? propEntries;
  const hideResolvedOmit =
    hideOmittedWhenResolved &&
    canContainToken &&
    (tokenMode === "resolved" || tokenMode === "sandbox");
  const duplicateIndexes = useMemo(() => findDuplicateKeyIndexes(entries), [entries]);

  const rowHiddenInResolved = (key: string, display: string): boolean => {
    if (!hideResolvedOmit || !key.trim()) {
      return false;
    }
    if (value && typeof value === "object" && !Array.isArray(value) &&
        Object.prototype.hasOwnProperty.call(value, key)) {
      return leafResolvesToOmit(
        (value as Record<string, unknown>)[key],
        valueContext,
      );
    }
    // Draft-only row: bare `omit` is the keyword; `"omit"` stays visible.
    if (display.trim() === "omit") {
      return true;
    }
    return leafResolvesToOmit(display, valueContext);
  };
  const publishedRef = useRef<KvEntry[] | null>(null);
  const prevPropEntriesRef = useRef(propEntries);

  // Drop local draft once keys are unique and the echoed text matches.
  // Keep the draft while a value is mid-edit incomplete JSON, or while we are
  // waiting for our own YAML round-trip. If props change to something else
  // (left YAML editor), drop the draft so the UI follows the file.
  useEffect(() => {
    const prevProps = prevPropEntriesRef.current;

    if (!draft) {
      prevPropEntriesRef.current = propEntries;
      return;
    }

    const action = resolveKvDraftSync({
      draft,
      propEntries,
      prevPropEntries: prevProps,
      published: publishedRef.current,
      expandable,
      blockWhileIncomplete: typedValues &&
        draft.some(([k, v]) => k.trim() !== "" && isIncompleteJsonLiteral(v)),
    });

    if (action.type === 'keep') {
      prevPropEntriesRef.current = propEntries;
      return;
    }
    if (action.type === 'normalizeTrailing') {
      publishedRef.current = action.entries;
      setDraft(action.entries);
      prevPropEntriesRef.current = propEntries;
      return;
    }
    publishedRef.current = null;
    setDraft(null);
    prevPropEntriesRef.current = propEntries;
  }, [propEntries, draft, typedValues, expandable]);

  const safeOptions = Array.isArray(options) ? options : [];

  const fileCtx = useContext(FileContext);
  const effectiveFilePickerFilters = filePickerFilters || [{
    name: 'MMT, data, HTTP, Bruno, and JS files',
    extensions: ['mmt', 'csv', 'json', 'yaml', 'yml', 'http', 'https', 'bru', 'bruno', 'js', 'cjs', 'mjs'],
  }];

  const publish = (next: KvEntry[]) => {
    const shown = withTrailingEmptyRow(next, expandable);
    publishedRef.current = shown;
    setDraft(shown);
    if (typedValues &&
        next.some(([k, v]) => k.trim() !== "" && isIncompleteJsonLiteral(v))) {
      // Draft only — do not overwrite structured YAML with "{".
      return;
    }
    if (typedValues) {
      const typedOnChange = onChange as (v: JSONRecord) => void;
      typedOnChange(entriesToUniqueRecord(
        next,
        (display) => inputBoxToYamlValueWithTokens(display, canContainToken, liveAngleTokens),
      ));
      return;
    }
    const stringOnChange = onChange as (v: Record<string, string>) => void;
    stringOnChange(entriesToUniqueRecord(
      next,
      (display) => inputBoxToYamlString(display, canContainToken),
    ));
  };

  const handleKeyChange = (idx: number, newKey: string) => {
    const newEntries = safeList(entries).map(([k, v], i): KvEntry =>
      i === idx ? [newKey, v] : [k, v]
    );
    publish(newEntries);
  };

  const handleValueChange = (idx: number, newVal: string) => {
    const newEntries = safeList(entries).map(([k, v], i): KvEntry =>
      i === idx ? [k, newVal] : [k, v]
    );
    publish(newEntries);
  };

  const handleRemove = (idx: number) => {
    const newEntries = safeList(entries).filter((_, i) => i !== idx);
    publish(newEntries);
  };

  return (
    <div className={`mmt-fill${deactivated ? " is-deactivated" : ""}`}>
      {label ? (
        <div
          className={disabled ? "label label-disabled" : "label"}
        >
          {label}
        </div>
      ) : null}
      <table
        ref={tableRef}
        className="field-table"
        onKeyDown={e => {
          handleKvEditorTab(e, tableRef.current);
        }}
      >
        <tbody>
          {safeList(entries)
            .map((entry, i) => ({ entry, i }))
            .filter(({ entry: [k, v], i }) =>
              !(deactivated && k === "" && i === entries.length - 1) &&
              !rowHiddenInResolved(k, v ?? ""))
            .map(({ entry: [k, v], i }) => (
              <tr key={i}>
                <td>
                  <StableTextInput
                    value={k}
                    onChange={next => handleKeyChange(i, next)}
                    placeholder={keyPlaceholder}
                    disabled={disabled || keysDisabled}
                    readOnly={readOnly || deactivated}
                    className={duplicateIndexes.has(i) ? "is-invalid" : undefined}
                    title={duplicateIndexes.has(i) ? "Duplicate key" : undefined}
                    aria-invalid={duplicateIndexes.has(i)}
                    {...{ [KV_FIELD_ATTR]: kvFieldId(i, "key") }}
                  />
                </td>
                <td>
                  {k.trim() !== "" && (
                    filePicker ? (
                      <FilePickerInput
                        value={v}
                        onChange={newVal => handleValueChange(i, newVal)}
                        onRemovePressed={() => handleRemove(i)}
                        basePath={fileCtx?.mmtFilePath}
                        filters={effectiveFilePickerFilters}
                        showFilePicker={true}
                        removable={deletable && !deactivated && !readOnly}
                        kvField={kvFieldId(i, "value")}
                      />
                    ) : safeOptions.length > 0 ? (
                      <SelectWithRemove
                        value={v}
                        onChange={newVal => {
                          const newEntries = safeList(entries).map(([key, val], idx): KvEntry =>
                            idx === i ? [key, newVal] : [key, val]
                          );
                          publish(newEntries);
                        }}
                        onRemovePressed={() => handleRemove(i)}
                        options={safeOptions}
                        placeholder={valuePlaceholder}
                        disabled={disabled || readOnly || deactivated}
                        removable={deletable && !deactivated && !readOnly}
                        kvField={kvFieldId(i, "value")}
                      />
                    ) : (
                      <FieldWithRemove
                        value={v}
                        onChange={newVal => handleValueChange(i, newVal)}
                        onRemovePressed={() => handleRemove(i)}
                        placeholder={valuePlaceholder}
                        disabled={disabled}
                        readOnly={readOnly || deactivated}
                        removable={deletable && !deactivated && !readOnly}
                        copyable={copyable}
                        onExtractPressed={
                          onExtractRow
                            ? () => onExtractRow(k)
                            : undefined
                        }
                        canContainToken={canContainToken}
                        valueContext={valueContext}
                        tokenCacheScope={
                          tokenCacheNamespace && k
                            ? tokenFieldPreviewScope(tokenCacheNamespace, k)
                            : undefined
                        }
                        typeLabel={valueTypeLabel?.(v ?? "")}
                        onTypeLabelClick={
                          onValueTypeClick && valueTypeLabel?.(v ?? "") === "live"
                            ? () => onValueTypeClick(v ?? "")
                            : undefined
                        }
                        kvField={kvFieldId(i, "value")}
                      />
                    )
                  )}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
};

export default KSVEditor;
