import React, { useEffect, useRef, useState } from "react";
import FieldWithRemove from "../components/FieldWithRemove";
import { safeList } from "mmt-core/util/safer";
import PrimaryButton from "../components/PrimaryButton";
import type { EnvPresets, EnvVariableValue } from "./EnvironmentData";
import {
  boardsToPresets,
  envPresetValueOptions,
  envPresetsSignature,
  presetsToBoards,
  type EnvPresetBinding,
  type EnvPresetBoard,
} from "./envPresetUi";
import PresetValueSelect from "./PresetValueSelect";

interface EnvironmentPresetEditProps {
  presets: EnvPresets;
  variables?: Record<string, EnvVariableValue>;
  onChange: (presets: EnvPresets) => void;
}

const EnvironmentPresetEdit: React.FC<EnvironmentPresetEditProps> = ({
  presets,
  variables,
  onChange,
}) => {
  const [boards, setBoards] = useState<EnvPresetBoard[]>(() =>
    presetsToBoards(presets),
  );
  const syncedSig = useRef(envPresetsSignature(presets));
  const variableNames = Object.keys(variables || {});

  useEffect(() => {
    const sig = envPresetsSignature(presets);
    if (sig === syncedSig.current) {
      return;
    }
    syncedSig.current = sig;
    setBoards(presetsToBoards(presets));
  }, [presets]);

  const publish = (next: EnvPresetBoard[]) => {
    setBoards(next);
    const sanitized = boardsToPresets(next);
    syncedSig.current = envPresetsSignature(sanitized);
    onChange(sanitized);
  };

  const handleBoardChange = (idx: number, patch: Partial<EnvPresetBoard>) => {
    publish(safeList(boards).map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const handleRemoveBoard = (idx: number) => {
    publish(boards.filter((_, i) => i !== idx));
  };

  const handleAddBoard = () => {
    let newName = "preset";
    let i = 1;
    const names = new Set(boards.map(b => b.name));
    while (names.has(newName)) {
      newName = `preset${i++}`;
    }
    publish([...boards, { name: newName, values: [] }]);
  };

  const handleEnvChange = (
    boardIdx: number,
    envIdx: number,
    patch: Partial<{ env: string; bindings: EnvPresetBinding[] }>,
  ) => {
    const board = boards[boardIdx];
    const updatedValues = safeList(board.values).map((v, i) =>
      i === envIdx ? { ...v, ...patch } : v,
    );
    handleBoardChange(boardIdx, { values: updatedValues });
  };

  const handleRemoveEnv = (boardIdx: number, envIdx: number) => {
    const board = boards[boardIdx];
    handleBoardChange(boardIdx, {
      values: board.values.filter((_, i) => i !== envIdx),
    });
  };

  const handleAddEnv = (boardIdx: number) => {
    const board = boards[boardIdx];
    if (!board) {
      return;
    }
    const used = new Set(board.values.map(v => v.env));
    let newEnv = "dev";
    let i = 1;
    while (used.has(newEnv)) {
      newEnv = `tag${i++}`;
    }
    handleBoardChange(boardIdx, {
      values: [...board.values, { env: newEnv, bindings: [] }],
    });
  };

  const handleBindingChange = (
    boardIdx: number,
    envIdx: number,
    bindingIdx: number,
    patch: Partial<EnvPresetBinding>,
  ) => {
    const envBoard = boards[boardIdx]?.values[envIdx];
    if (!envBoard) {
      return;
    }
    const bindings = safeList(envBoard.bindings).map((binding, i) =>
      i === bindingIdx ? { ...binding, ...patch } : binding,
    );
    handleEnvChange(boardIdx, envIdx, { bindings });
  };

  const handleRemoveBinding = (
    boardIdx: number,
    envIdx: number,
    bindingIdx: number,
  ) => {
    const envBoard = boards[boardIdx]?.values[envIdx];
    if (!envBoard) {
      return;
    }
    handleEnvChange(boardIdx, envIdx, {
      bindings: envBoard.bindings.filter((_, i) => i !== bindingIdx),
    });
  };

  const handleTrailingVariable = (
    boardIdx: number,
    envIdx: number,
    variable: string,
  ) => {
    const envBoard = boards[boardIdx]?.values[envIdx];
    if (!envBoard || !variable) {
      return;
    }
    handleEnvChange(boardIdx, envIdx, {
      bindings: [...envBoard.bindings, { variable, value: "" }],
    });
  };

  return (
    <div>
      {safeList(boards).map((board, boardIdx) => (
        <div key={boardIdx} className="inner-box is-preset">
          <span className="label">Preset</span>
          <div className="field-pad">
            <FieldWithRemove
              value={board.name}
              onChange={v => handleBoardChange(boardIdx, { name: v })}
              onRemovePressed={() => handleRemoveBoard(boardIdx)}
              placeholder="Preset name (e.g. runner)"
            />
          </div>
          <div className="horizontal-line is-section" />
          {safeList(board.values).map((v, envIdx) => (
            <div key={envIdx} className="inner-box is-nested">
              <div className="label">Tag</div>
              <div className="field-pad">
                <FieldWithRemove
                  value={v.env}
                  onChange={envName =>
                    handleEnvChange(boardIdx, envIdx, { env: envName })
                  }
                  onRemovePressed={() => handleRemoveEnv(boardIdx, envIdx)}
                  placeholder="Tag (e.g. dev)"
                />
              </div>
              <div className="label">Bindings</div>
              <div className="preset-bindings">
                <div className="preset-binding-head">
                  <span>Variable</span>
                  <span>Value</span>
                  <span />
                </div>
                {safeList(v.bindings).map((binding, bindingIdx) => {
                  const options = envPresetValueOptions(
                    binding.variable,
                    variables?.[binding.variable],
                  );
                  const knownVariable = variableNames.includes(binding.variable);
                  return (
                    <div key={bindingIdx} className="preset-binding-row">
                      <select
                        className={`mmt-fill${knownVariable || !binding.variable ? "" : " is-invalid"}`}
                        value={binding.variable}
                        onChange={e => {
                          handleBindingChange(boardIdx, envIdx, bindingIdx, {
                            variable: e.target.value,
                            value: "",
                          });
                        }}
                      >
                        <option value="">Select variable...</option>
                        {variableNames.map(name => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                        {binding.variable && !knownVariable ? (
                          <option value={binding.variable}>
                            {binding.variable} (missing)
                          </option>
                        ) : null}
                      </select>
                      <PresetValueSelect
                        options={options}
                        value={binding.value}
                        disabled={!binding.variable}
                        onChange={next =>
                          handleBindingChange(boardIdx, envIdx, bindingIdx, {
                            value: next,
                          })
                        }
                      />
                      <button
                        type="button"
                        className="field-button"
                        title="Remove binding"
                        onClick={() =>
                          handleRemoveBinding(boardIdx, envIdx, bindingIdx)
                        }
                      >
                        <span className="codicon codicon-close" />
                      </button>
                    </div>
                  );
                })}
                <div className="preset-binding-row is-draft">
                  <select
                    className="mmt-fill"
                    value=""
                    onChange={e =>
                      handleTrailingVariable(boardIdx, envIdx, e.target.value)
                    }
                  >
                    <option value="">Select variable...</option>
                    {variableNames.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                  <span />
                  <span />
                </div>
              </div>
            </div>
          ))}
          <PrimaryButton icon="add" onClick={() => handleAddEnv(boardIdx)}>
            Add tag
          </PrimaryButton>
        </div>
      ))}
      <PrimaryButton icon="add" onClick={handleAddBoard}>
        Add preset
      </PrimaryButton>
    </div>
  );
};

export default EnvironmentPresetEdit;
