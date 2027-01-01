import type {JSONValue} from 'mmt-core/data/CommonData';
import type {EnvPresetMapping, EnvPresets, EnvPresetValue, EnvVariableValue} from 'mmt-core/data/EnvData';
import {selectFromVariables} from 'mmt-core/runner/runConfig';
import {yamlValueToInputBox} from 'mmt-core/parse/yamlValueConvert';
import {
  coerceEnvScalar,
  envVariableChoices,
  isEnvScalar,
} from './envVariableUi';

export type EnvPresetBinding = {
  variable: string;
  /** Choice tag for maps, or the scalar itself for lists / literals. */
  value: JSONValue | '';
};

export type EnvPresetEnvBoard = {
  env: string;
  bindings: EnvPresetBinding[];
};

export type EnvPresetBoard = {
  name: string;
  values: EnvPresetEnvBoard[];
};

export type EnvPresetValueOption = {
  /** What YAML `presets` stores for this choice. */
  stored: EnvPresetValue;
  /** Select text: tag — value for maps, the value itself for lists and scalars. */
  label: string;
  /** Resolved value text, used for type chips and live-file opening. */
  display: string;
  /** Resolved runtime value. */
  resolved: JSONValue;
};

export function envPresetsSignature(presets: EnvPresets | undefined): string {
  return JSON.stringify(presets ?? {});
}

export function presetsToBoards(presets: EnvPresets | undefined): EnvPresetBoard[] {
  return Object.entries(presets || {}).map(([name, envs]) => ({
    name,
    values: Object.entries(envs || {}).map(([env, kv]) => {
      const bindings: EnvPresetBinding[] = [];
      for (const [variable, val] of Object.entries(kv || {})) {
        if (isEnvScalar(val)) {
          bindings.push({variable, value: val});
        }
      }
      return {env, bindings};
    }),
  }));
}

/**
 * Boards → YAML `presets` map.
 * - Drops unnamed preset / env boards.
 * - Drops empty env mappings (`dev: {}`).
 * - Keeps typed scalars only; object/list values are ignored.
 */
export function boardsToPresets(boards: EnvPresetBoard[]): EnvPresets {
  const out: EnvPresets = {};
  for (const board of boards) {
    const name = (board.name ?? '').trim();
    if (!name) {
      continue;
    }
    const group: Record<string, EnvPresetMapping> = {};
    for (const entry of board.values) {
      const env = (entry.env ?? '').trim();
      if (!env) {
        continue;
      }
      const kv: EnvPresetMapping = {};
      for (const binding of entry.bindings || []) {
        const key = (binding.variable ?? '').trim();
        if (!key) {
          continue;
        }
        if (binding.value === undefined || binding.value === '') {
          continue;
        }
        const scalar = coerceEnvScalar(binding.value as JSONValue);
        if (scalar === undefined) {
          continue;
        }
        kv[key] = scalar as EnvPresetValue;
      }
      if (Object.keys(kv).length === 0) {
        continue;
      }
      group[env] = kv;
    }
    if (Object.keys(group).length === 0) {
      continue;
    }
    out[name] = group;
  }
  return out;
}

function storedPresetValue(
    variableValue: EnvVariableValue | undefined,
    choiceLabel: string,
    choiceValue: JSONValue,
): EnvPresetValue {
  if (variableValue && typeof variableValue === 'object' && !Array.isArray(variableValue)) {
    return choiceLabel;
  }
  if (isEnvScalar(choiceValue)) {
    return choiceValue;
  }
  return choiceLabel;
}

/** Dropdown options for the value a preset tag binds on one variable. */
export function envPresetValueOptions(
    variableName: string,
    variableValue: EnvVariableValue | undefined,
): EnvPresetValueOption[] {
  const isTagValue = Boolean(
      variableValue &&
      typeof variableValue === 'object' &&
      !Array.isArray(variableValue),
  );
  return envVariableChoices(variableValue, variableName).map((choice) => {
    const stored = storedPresetValue(variableValue, choice.label, choice.value);
    const resolved = (choice.value ?? stored) as JSONValue;
    const preview = yamlValueToInputBox(resolved);
    const valueText = preview || choice.label;
    const label = isTagValue && preview && preview !== choice.label ?
      `${choice.label} — ${preview}` :
      valueText;
    return {stored, label, display: valueText, resolved};
  });
}

export function envPresetResolvedPreview(
    variables: Record<string, EnvVariableValue> | undefined,
    variableName: string,
    stored: JSONValue | '',
): JSONValue | undefined {
  if (!variableName || stored === '') {
    return undefined;
  }
  return selectFromVariables(variables, variableName, stored) as JSONValue;
}

export function unusedPresetVariables(
    variables: Record<string, EnvVariableValue> | undefined,
    bindings: EnvPresetBinding[],
): string[] {
  const used = new Set(
      bindings.map((binding) => binding.variable.trim()).filter(Boolean),
  );
  return Object.keys(variables || {}).filter((name) => !used.has(name));
}
