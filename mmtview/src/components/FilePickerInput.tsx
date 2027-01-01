import React, { useMemo } from 'react';
import { openOsFilePicker } from '../vsAPI';
import fileHelper from 'mmt-core/util/fileHelper';
import type { RuntimeTokenValueContext } from 'mmt-core/api-edit/apiBodyEdit';
import StableTextInput from './StableTextInput';
import TokenFieldInput from './TokenFieldInput';
import { KV_FIELD_ATTR } from './kvFieldNav';
import { fieldTrailingLayout } from './FieldWithRemove';

type FileFilter = { name?: string; extensions?: string[] };

interface FilePickerInputProps {
  ref?: any;
  value?: string;
  basePath?: string;
  filters?: FileFilter[];
  onChange?: (file: string) => void;
  onEnterPressed?: (file: string) => void;
  onRemovePressed?: () => void;
  allowFolders?: boolean;
  disabled?: boolean;
  /** Show the folder-open picker button (default false) */
  showFilePicker?: boolean;
  /** Show the remove/clear button (default false) */
  removable?: boolean;
  placeholder?: string;
  /** Wavy red underline for a line-level validation error. */
  invalid?: boolean;
  canContainToken?: boolean;
  valueContext?: RuntimeTokenValueContext;
  kvField?: string;
  /** YAML / env value type chip drawn inside the input on the right. */
  typeLabel?: string;
  onTypeLabelClick?: () => void;
}

const FilePickerInput: React.FC<FilePickerInputProps> = ({
  ref,
  value = '',
  basePath,
  filters = [],
  onChange,
  onEnterPressed,
  onRemovePressed,
  allowFolders = false,
  disabled = false,
  showFilePicker = false,
  removable = false,
  placeholder,
  invalid = false,
  canContainToken = false,
  valueContext,
  kvField,
  typeLabel,
  onTypeLabelClick,
}) => {
  const filterPayload = useMemo(() => {
    if (!filters || filters.length === 0) { return undefined; }
    const map: Record<string, string[]> = {};
    for (let i = 0; i < filters.length; i++) {
      const f = filters[i];
      const name = f.name && f.name.length ? f.name : `Files ${i + 1}`;
      if (f.extensions && f.extensions.length) {
        map[name] = f.extensions.map(e => (e.startsWith('.') ? e.slice(1) : e));
      }
    }
    return Object.keys(map).length ? map : undefined;
  }, [filters]);

  const handleOpenPicker = async () => {
    try {
      const res = await openOsFilePicker({
        filters: filterPayload,
        defaultPath: basePath,
        canSelectMany: false,
        canSelectFolders: !!allowFolders
      });
      if (!res) { return; }
      if (res.cancelled) { return; }
      if (res.error) {
        console.warn('OS file picker error', res.error);
        return;
      }
      const abs = res.filePath || (Array.isArray(res.filePaths) && res.filePaths[0]);
      if (!abs) { return; }
      const rel = (fileHelper as any).computeRelative(basePath, abs);
      onChange && onChange(rel);
      onEnterPressed && onEnterPressed(rel);
    } catch (err) {
      console.warn('Failed to open OS file picker', err);
    }
  };

  const handleRemove = () => {
    if (onRemovePressed) {
      onRemovePressed();
    } else {
      onChange && onChange('');
    }
  };

  const inputClassName = ['file-picker-input', invalid ? 'mmt-line-error' : ''].filter(Boolean).join(' ');
  const kvAttr = kvField ? { [KV_FIELD_ATTR]: kvField } as Record<string, string> : undefined;
  const buttonCount = (showFilePicker ? 1 : 0) + (removable ? 1 : 0);
  const { paddingRight, typeRight, typeText } = fieldTrailingLayout({
    typeLabel,
    buttonCount,
  });
  const wrapClass = [
    'field-with-remove',
    disabled ? 'is-disabled' : '',
    showFilePicker ? 'has-picker' : '',
    removable ? 'has-remove' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={wrapClass}>
      {canContainToken && !disabled ? (
        <TokenFieldInput
          value={value}
          canContainToken
          valueContext={valueContext}
          placeholder={placeholder}
          className={inputClassName}
          title={value}
          style={typeText ? { paddingRight } : undefined}
          {...kvAttr}
          onCommit={next => {
            onChange?.(next);
            onEnterPressed?.(next);
          }}
          onDraftChange={next => onChange?.(next)}
        />
      ) : (
        <StableTextInput
          ref={ref}
          type="text"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={next => {
            onChange && onChange(next);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
              onEnterPressed && onEnterPressed((e.target as HTMLInputElement).value);
            }
          }}
          className={inputClassName}
          title={value}
          style={typeText ? { paddingRight } : undefined}
          {...kvAttr}
        />
      )}
      {typeText ? (
        onTypeLabelClick ? (
          <button
            type="button"
            className="field-type-affix is-live"
            style={{ right: typeRight }}
            title="Open live variable file"
            aria-label="Open live variable file"
            onClick={onTypeLabelClick}
          >
            {typeText}
          </button>
        ) : (
          <span className="field-type-affix" style={{ right: typeRight }} title="Value type">
            {typeText}
          </span>
        )
      ) : null}
      {showFilePicker && (
        <button
          type="button"
          tabIndex={-1}
          onClick={handleOpenPicker}
          disabled={disabled}
          title={
            filters && filters.length
              ? `Open file picker (${filters.map(f => f.name || f.extensions?.join(',')).join(';')})`
              : 'Open file picker'
          }
          aria-label="Open file picker"
          className="field-button is-picker"
        >
          <span className="action-button codicon codicon-folder-opened" />
        </button>
      )}
      {removable && (
        <button
          type="button"
          tabIndex={-1}
          onClick={handleRemove}
          disabled={disabled}
          title="Remove"
          aria-label="Remove"
          className="field-button is-remove"
        >
          <span className="action-button codicon codicon-close" />
        </button>
      )}
    </div>
  );
};

export default FilePickerInput;
