import React, { useEffect, useRef, useState } from "react";
import { safeList } from "mmt-core/util/safer";
import type { JSONValue } from "mmt-core/data/CommonData";
import {
  inputBoxToYamlValue,
  yamlValueToInputBox,
} from "mmt-core/parse/yamlValueConvert";
import type { EnvPresetValueOption } from "./envPresetUi";
import { envValueTypeLabel } from "./envVariableUi";
import { openRelativeFile } from "../vsAPI";

interface PresetValueSelectProps {
  options: EnvPresetValueOption[];
  value: JSONValue | "";
  disabled?: boolean;
  onChange: (value: JSONValue | "") => void;
  onRemove?: () => void;
}

function storedKey(value: JSONValue | ""): string {
  if (value === "") {
    return "";
  }
  return JSON.stringify(value);
}

const PresetValueSelect: React.FC<PresetValueSelectProps> = ({
  options,
  value,
  disabled,
  onChange,
  onRemove,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const matched = options.find(opt => storedKey(opt.stored) === storedKey(value));
  const unmatchedCustom = value !== "" && !matched;
  const [customMode, setCustomMode] = useState(unmatchedCustom);
  const [customText, setCustomText] = useState(
    unmatchedCustom ? yamlValueToInputBox(value) : "",
  );

  useEffect(() => {
    if (unmatchedCustom) {
      setCustomMode(true);
      setCustomText(yamlValueToInputBox(value));
      return;
    }
    if (matched) {
      setCustomMode(false);
    }
  }, [matched, unmatchedCustom, value]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const closedText = customMode ?
    (customText || "Custom") :
    (matched?.label || "");
  const typeSource = customMode ? customText : (matched?.display || "");
  const typeLabel = typeSource && closedText !== "Custom" ?
    envValueTypeLabel(typeSource) :
    undefined;

  const commitCustom = (text: string) => {
    setCustomText(text);
    const typed = inputBoxToYamlValue(text);
    if (typed === "" && text.trim() === "") {
      onChange("");
      return;
    }
    onChange(typed);
  };

  return (
    <div
      ref={rootRef}
      className={`preset-value-select${disabled ? " is-disabled" : ""}${onRemove ? " has-remove" : ""}`}
    >
      {customMode ? (
        <input
          type="text"
          className="mmt-fill"
          value={customText}
          disabled={disabled}
          placeholder="Custom value"
          onChange={e => commitCustom(e.target.value)}
        />
      ) : (
        <button
          type="button"
          className="preset-value-select-closed mmt-fill"
          disabled={disabled}
          onClick={() => setOpen(prev => !prev)}
        >
          <span className="preset-value-select-text">
            {closedText || "Select value..."}
          </span>
        </button>
      )}
      {typeLabel ? (
        typeLabel === "live" ? (
          <button
            type="button"
            className="field-type-affix is-live is-inline"
            title="Open live variable file"
            onClick={() => openRelativeFile(typeSource)}
          >
            ({typeLabel})
          </button>
        ) : (
          <span className="field-type-affix is-inline">({typeLabel})</span>
        )
      ) : null}
      <button
        type="button"
        className="preset-value-select-toggle"
        disabled={disabled}
        aria-label="Choose value"
        onClick={() => setOpen(prev => !prev)}
      >
        <span className="codicon codicon-chevron-down" />
      </button>
      {onRemove ? (
        <button
          type="button"
          tabIndex={-1}
          className="field-button is-remove"
          title="Remove binding"
          onClick={onRemove}
        >
          <span className="action-button codicon codicon-close" />
        </button>
      ) : null}
      {open && !disabled ? (
        <div className="preset-value-menu" role="listbox">
          {safeList(options).map(opt => (
            <button
              key={storedKey(opt.stored)}
              type="button"
              role="option"
              aria-selected={!customMode && storedKey(opt.stored) === storedKey(value)}
              className="preset-value-option"
              onClick={() => {
                setCustomMode(false);
                setOpen(false);
                onChange(opt.stored);
              }}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            role="option"
            aria-selected={customMode}
            className="preset-value-option"
            onClick={() => {
              setCustomMode(true);
              setOpen(false);
              if (!unmatchedCustom) {
                setCustomText("");
                onChange("");
              }
            }}
          >
            Custom
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default PresetValueSelect;
