import React, { useCallback, useContext, useEffect, useState } from "react";
import parseYaml from "mmt-core/parse/markupConvertor";
import EnvironmentEnv from "./EnvironmentEnv";
import EnvironmentEdit from "./EnvironmentEdit";
import {
  readEnvironmentVariables,
  mergeEnvVariableLists,
  mergeEnvironmentVariables,
  removeEnvVariablesByNames,
  removeEnvironmentVariablesByNames,
} from "./environmentUtils";
import { ComboTablePair } from "../components/ComboTable";
import { isList, safeList } from "mmt-core/util/safer";
import { JSONValue } from "mmt-core/data/CommonData";
import { EnvCertificates, EnvVariable } from "./EnvironmentData";
import { saveEnvPresets } from "../workspaceStorage";
import { selectFromVariables } from "mmt-core/runner/runConfig";
import { envVariableChoices, pickEnvChoice } from "./envVariableUi";
import { useResolvedYamlContent } from "../useResolvedYamlContent";
import TabBar from "../components/TabBar";
import PrimaryButton from "../components/PrimaryButton";
import PanelRunHeader, { HeaderAction } from "../components/PanelRunHeader";
import PanelEditHeader from "../components/PanelEditHeader";
import { usePanelPage } from "../usePanelPage";
import { FileContext } from "../fileContext";
import { useVisitedPages } from "../useVisitedPages";

const ENV_EDIT_TABS = [
  { id: "overview" as const, label: "Overview", icon: "note" },
  { id: "variables" as const, label: "Variables", icon: "symbol-variable" },
  { id: "presets" as const, label: "Presets", icon: "tasklist" },
  { id: "settings" as const, label: "Settings", icon: "settings-gear" },
  { id: "certificates" as const, label: "Certificates", icon: "shield" },
];

interface EnvironmentPanelProps {
  content: string;
  setContent: (value: string) => void;
}

const EnvironmentPanel: React.FC<EnvironmentPanelProps> = ({ content, setContent }) => {
  const resolvedContent = useResolvedYamlContent(content);
  const [page, setPage] = usePanelPage<'environment' | 'edit'>('environment');
  const [editTab, setEditTab] = useState<'overview' | 'variables' | 'presets' | 'settings' | 'certificates'>('overview');
  const { mmtFilePath } = useContext(FileContext);
  const visited = useVisitedPages(page, mmtFilePath);

  useEffect(() => {
    setEditTab('overview');
  }, [mmtFilePath]);
  const [variables, setVariables] = useState<ComboTablePair[]>([]);
  const [presets, setPresets] = useState<ComboTablePair[]>([]);
  const [presetData, setPresetData] = useState<any>({});
  const [variableDefinitions, setVariableDefinitions] = useState<Record<string, any>>({});
  const [workspaceVars, setWorkspaceVars] = useState<EnvVariable[]>([]);
  const [certificates, setCertificates] = useState<EnvCertificates | undefined>(undefined);
  const loadedVarsRef = React.useRef<{
    name: string;
    value: JSONValue;
    options: Array<{label: string; value: JSONValue}>;
    source?: EnvVariable['source'];
  }[]>([]);

  const refreshWorkspaceVars = useCallback(() => {
    if (window.vscode) {
      window.vscode.postMessage({
        command: 'loadWorkspaceState',
        name: 'multimeter.environment.storage'
      });
    }
  }, []);

  // Add event listener for environment variable refresh messages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const message = event.data;
      if (message.command === 'multimeter.environment.refresh') {
        refreshWorkspaceVars();
      }
    };

    window.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [refreshWorkspaceVars]);

  useEffect(() => {
    refreshWorkspaceVars();
  }, [refreshWorkspaceVars]);

  // Parse resolved YAML so imported ${alias.path} values appear in the UI.
  useEffect(() => {
    const yaml = parseYaml(resolvedContent);
    if (!yaml) return;

    setCertificates(yaml.certificates as EnvCertificates | undefined);

    const variablePairs: ComboTablePair[] = [];
    const variablesObj = (yaml.variables && typeof yaml.variables === "object") ? yaml.variables : {};
    setVariableDefinitions(variablesObj as Record<string, any>);
    Object.entries(variablesObj).forEach(([name, value]) => {
      const options = envVariableChoices(value, name);
      if (options.length === 0) {
        return;
      }
      const found = Array.isArray(loadedVarsRef.current)
        ? loadedVarsRef.current.find((v: any) =>
            v.name === name && v.source !== 'runtime')
          ?? loadedVarsRef.current.find((v: any) => v.name === name)
        : undefined;
      const selected = pickEnvChoice(options, found) ?? options[0];
      variablePairs.push({
        name,
        options,
        value: selected,
      });
    });
    setVariables(variablePairs);

    // Presets
    const presetPairs: ComboTablePair[] = [];
    const presetDataObj: any = {};
    const presetsObj = (yaml.presets && typeof yaml.presets === "object") ? yaml.presets : {};
    Object.entries(presetsObj).forEach(([presetName, presetObj]) => {
      if (typeof presetObj === "object" && presetObj !== null) {
        const envNames = Object.keys(presetObj);
        presetPairs.push({
          name: presetName,
          options: safeList(envNames).map(env => ({ label: env, value: env })),
          value: { label: "", value: "" }
        });
        presetDataObj[presetName] = presetObj;
      }
    });
    setPresets(presetPairs);
    setPresetData(presetDataObj);
  }, [resolvedContent]);

  // Handler for variables
  const handleVariablesChange = (variable: EnvVariable) => {
    setVariables(prev => {
      const updated = safeList(prev).map(pair => {
        if (pair.name === variable.name) {
          // Find the correct ComboTableOption from options
          const selectedOption = pair.options.find(
            (opt: { label: string; value: JSONValue }) => opt.value === variable.value || opt.label === variable.label
          ) || pair.options[0];
          return { ...pair, value: selectedOption, options: pair.options };
        }
        return pair;
      });
      const flatVars: EnvVariable[] = [];
      updated.forEach(pair => {
        flatVars.push({
          name: pair.name,
          label: pair.value.label,
          value: pair.value.value,
          options: pair.options,
          source: 'file'
        });
      });

      mergeEnvironmentVariables(flatVars);
      setWorkspaceVars(ws => mergeEnvVariableLists(ws, flatVars));
      return updated;
    });
  };

  const handlePresetsChange = (presetName: string, envName: string) => {
    setPresets(prev =>
      safeList(prev).map(pair =>
        pair.name === presetName ? { ...pair, value: { label: envName, value: envName } } : pair
      )
    );
    const mapping = presetData?.[presetName]?.[envName];
    if (mapping && typeof mapping === "object") {
      setVariables(prev => {
        const updated = safeList(prev).map(pair => {
          if (!Object.prototype.hasOwnProperty.call(mapping, pair.name)) {
            return pair;
          }
          const choice = mapping[pair.name];
          const resolvedValue =
            safeList(pair.options).find(opt => opt.label === choice)?.value ??
            selectFromVariables(variableDefinitions, pair.name, choice);
          const nextOption = safeList(pair.options).find(opt =>
            opt.label === choice || Object.is(opt.value, resolvedValue)
          );
          if (nextOption) {
            return { ...pair, value: nextOption };
          }
          const fallback = pair.options[0];
          return fallback ? { ...pair, value: fallback } : pair;
        });
        const flatVars = toEnvVariables(updated);
        mergeEnvironmentVariables(flatVars);
        setWorkspaceVars(ws => mergeEnvVariableLists(ws, flatVars));
        return updated;
      });
    }
    if (window.vscode) {
      window.vscode.postMessage({
        type: 'multimeter.environment.applyPreset',
        presetName,
        envName
      });
    }
  };

  const toEnvVariables = (pairs: ComboTablePair[]): EnvVariable[] =>
    safeList(pairs).map(pair => ({
      name: pair.name,
      label: pair.value?.label ?? pair.name,
      value: pair.value?.value ?? "",
      options: Array.isArray(pair.options)
        ? pair.options.filter((opt: any): opt is { label: string; value: JSONValue } => !!opt && typeof opt === "object" && "label" in opt && "value" in opt)
        : [],
      source: 'file' as const
    }));

  // Load selections from VSCode
  useEffect(() => {
    const cleanup = readEnvironmentVariables((loaded) => {
      const safeLoaded = isList(loaded) ? loaded : [];
      loadedVarsRef.current = safeLoaded.map(v => ({
        name: v.name,
        value: v.value,
        options: Array.isArray(v.options) ? v.options : [],
        source: v.source,
      }));
      setWorkspaceVars(safeLoaded.map(v => ({
        name: v.name,
        label: v.label || v.name,
        value: v.value,
        options: v.options || [],
        source: v.source,
      })));
      setVariables(vars =>
        safeList(vars).map(pair => {
          const found = isList(loadedVarsRef.current)
            ? loadedVarsRef.current.find((v: any) =>
                v.name === pair.name && v.source !== 'runtime')
              ?? loadedVarsRef.current.find((v: any) => v.name === pair.name)
            : undefined;
          if (found) {
            const selectedOption = pickEnvChoice(pair.options, found) ?? pair.value;
            return { ...pair, value: selectedOption };
          }
          return pair;
        })
      );
    });
    return cleanup;
  }, []);

  // Clear only keys defined in this env file — keep manual/runtime/other vars.
  const handleClearFileKeys = () => {
    const yaml = parseYaml(resolvedContent);
    const variablesObj =
      yaml?.variables && typeof yaml.variables === "object" ? yaml.variables : {};
    const fileKeys = Object.keys(variablesObj);
    if (fileKeys.length === 0) {
      return;
    }
    removeEnvironmentVariablesByNames(fileKeys);
    setWorkspaceVars(ws => {
      const remaining = removeEnvVariablesByNames(ws, fileKeys);
      loadedVarsRef.current = remaining.map(v => ({
        name: v.name,
        value: v.value,
        options: Array.isArray(v.options) ? v.options : [],
        source: v.source,
      }));
      return remaining;
    });
    if (window.vscode) {
      window.vscode.postMessage({ command: 'multimeter.environment.refresh' });
    }
    refreshWorkspaceVars();
  };

  const handleApplyToPanel = () => {
    const yaml = parseYaml(resolvedContent);
    if (!yaml) {
      return;
    }
    const variablesObj = (yaml.variables && typeof yaml.variables === "object") ? yaml.variables : {};
    setVariableDefinitions(variablesObj as Record<string, any>);
    const rebuiltPairs: ComboTablePair[] = [];
    Object.entries(variablesObj).forEach(([name, value]) => {
      const options = envVariableChoices(value, name);
      if (options.length === 0) {
        return;
      }
      const found = Array.isArray(loadedVarsRef.current)
        ? loadedVarsRef.current.find((v: any) =>
            v.name === name && v.source !== 'runtime')
          ?? loadedVarsRef.current.find((v: any) => v.name === name)
        : undefined;
      rebuiltPairs.push({
        name,
        options,
        value: pickEnvChoice(options, found) ?? options[0],
      });
    });
    let applied = rebuiltPairs;
    safeList(presets).forEach(preset => {
      const selection = preset.value?.value || preset.value?.label;
      if (!selection) {
        return;
      }
      const mapping = presetData?.[preset.name]?.[selection];
      if (!mapping || typeof mapping !== "object") {
        return;
      }
      applied = safeList(applied).map(pair => {
        if (!Object.prototype.hasOwnProperty.call(mapping, pair.name)) {
          return pair;
        }
        const choice = mapping[pair.name];
        const resolvedValue =
          safeList(pair.options).find(opt => opt.label === choice)?.value ??
          selectFromVariables(variablesObj as Record<string, any>, pair.name, choice);
        const nextOption = safeList(pair.options).find(opt =>
          opt.label === choice || Object.is(opt.value, resolvedValue)
        );
        if (nextOption) {
          return { ...pair, value: nextOption };
        }
        const fallback = pair.options[0];
        return fallback ? { ...pair, value: fallback } : pair;
      });
    });
    const flatVars = toEnvVariables(applied);
    // Merge into workspace storage — keep manual / runtime / other vars.
    mergeEnvironmentVariables(flatVars);
    saveEnvPresets(presetData);
    setWorkspaceVars(ws => {
      const merged = mergeEnvVariableLists(ws, flatVars);
      loadedVarsRef.current = merged.map(v => ({
        name: v.name,
        value: v.value,
        options: Array.isArray(v.options) ? v.options : [],
      }));
      return merged;
    });
    setVariables(applied);
    if (window.vscode) {
      window.vscode.postMessage({ command: 'multimeter.environment.refresh' });
    }
    refreshWorkspaceVars();
  };

  return (
    <div className="panel">
      <div className="panel-box is-fill">
        <div className="api-swipe-root">
          <div
            className="api-swipe-track"
            style={{ transform: page === 'environment' ? 'translateX(0%)' : 'translateX(-50%)' }}
          >
            <div className="api-swipe-page api-swipe-page--test">
              <div className="panel-page">
                <PanelRunHeader
                  icon="file-globe"
                  title="Environment"
                  actions={
                      <HeaderAction
                        icon="edit"
                        label="Edit Environment"
                        onClick={() => setPage('edit')}
                      />
                  }
                />
                <div className="run-action-bar">
                  <PrimaryButton icon="check" onClick={handleApplyToPanel}>
                    Apply
                  </PrimaryButton>
                  <PrimaryButton icon="clear-all" onClick={handleClearFileKeys}>
                    Clear
                  </PrimaryButton>
                </div>
                <div className="panel-scroll">
                  <EnvironmentEnv
                    variables={variables}
                    currentVariables={workspaceVars}
                    presets={presets}
                    handleVariablesChange={handleVariablesChange}
                    handlePresetsChange={handlePresetsChange}
                    clients={certificates?.clients}
                  />
                </div>
              </div>
            </div>

            <div className="api-swipe-page api-swipe-page--edit">
              {visited('edit') && (
                <React.Fragment key={mmtFilePath}>
                  <PanelEditHeader
                    title="Edit Environment"
                    onBack={() => setPage('environment')}
                    backTitle="Back to Environment"
                  >
                    <TabBar tabs={ENV_EDIT_TABS} value={editTab} onChange={setEditTab} />
                  </PanelEditHeader>
                  <div className="panel-scroll">
                    <EnvironmentEdit content={content} setContent={setContent} tab={editTab} />
                  </div>
                </React.Fragment>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EnvironmentPanel;