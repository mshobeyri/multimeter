import React from "react";
import { safeList } from "mmt-core/util/safer";

export type ValidatableSelectOption = string | { label: string; value: string };

interface ValidatableSelectProps {
  value: string;
  options: ValidatableSelectOption[];
  onChange: (value: string) => void;
  showPlaceholder?: boolean;
  placeholder?: string;
}

function optionValue(opt: ValidatableSelectOption): string {
  return typeof opt === "string" ? opt : opt.value;
}

function optionLabel(opt: ValidatableSelectOption): string {
  return typeof opt === "string" ? opt : opt.label;
}

const ValidatableSelect: React.FC<ValidatableSelectProps> = ({
  value,
  options,
  onChange,
  showPlaceholder,
  placeholder = "Select..."
}) => {
  const values = safeList(options).map(optionValue);
  const isValid = values.includes(value);

  return (
    <select
      value={showPlaceholder && !value ? "" : value}
      onChange={e => onChange(e.target.value)}
      className={`mmt-fill${isValid ? "" : " is-invalid"}`}
    >
      {showPlaceholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {!isValid && value && (
        <option value={value} disabled className="is-invalid">
          {value} (invalid)
        </option>
      )}
      {safeList(options).map(opt => {
        const optValue = optionValue(opt);
        return (
          <option key={optValue} value={optValue}>{optionLabel(opt)}</option>
        );
      })}
    </select>
  );
};

export default ValidatableSelect;
