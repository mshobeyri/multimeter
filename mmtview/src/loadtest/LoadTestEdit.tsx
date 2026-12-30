import React, { useCallback, useContext, useEffect, useState } from 'react';
import { parseYaml } from 'mmt-core/parse/markupConvertor';
import { loadtestToYaml, yamlToLoadTest } from 'mmt-core/parse/loadtestParsePack';
import { LoadTestData } from 'mmt-core/data/LoadTestData';
import FileOverview from '../shared/FileOverview';
import FilePickerInput from '../components/FilePickerInput';
import StableTextInput from '../components/StableTextInput';
import KSVEditor from '../components/KSVEditor';
import { FileContext } from '../fileContext';
import TabBar from '../components/TabBar';
import PrimaryButton from '../components/PrimaryButton';
import FadePane from '../components/FadePane';

type LoadTestEditTab = 'overview' | 'imports' | 'test' | 'load' | 'environment' | 'exports';

const LOADTEST_EDIT_TABS = [
  { id: 'overview' as const, label: 'Overview', icon: 'note' },
  { id: 'imports' as const, label: 'Imports', icon: 'references' },
  { id: 'test' as const, label: 'Test', icon: 'beaker' },
  { id: 'load' as const, label: 'Load', icon: 'dashboard' },
  { id: 'environment' as const, label: 'Environment', icon: 'file-globe' },
  { id: 'exports' as const, label: 'Exports', icon: 'export' },
];

interface LoadTestEnvironmentConfig {
  preset?: string;
  file?: string;
  variables?: Record<string, unknown>;
}

interface LoadTestEditProps {
  content: string;
  setContent: (value: string) => void;
}

interface LoadConfig {
  threads?: number;
  repeat?: string | number;
  rampup?: string;
}

interface LoadTestOverviewConfig {
  title?: string;
  description?: string;
  tags?: string[];
}

const rewriteLoadTestYaml = (
    content: string, patch: (loadtest: LoadTestData) => void): string | null => {
  try {
    const loadtest = yamlToLoadTest(content);
    patch(loadtest);
    return loadtestToYaml(loadtest, content);
  } catch {
    return null;
  }
};

const buildTestFromContent = (content: string): string => {
  const parsed = parseYaml(content);
  return typeof parsed?.test === 'string' ? parsed.test : '';
};

const buildLoadConfigFromContent = (content: string): LoadConfig => {
  const parsed = parseYaml(content);
  return {
    threads: typeof parsed?.threads === 'number' ? parsed.threads : 1,
    repeat: typeof parsed?.repeat === 'number' || typeof parsed?.repeat === 'string' ? parsed.repeat : undefined,
    rampup: typeof parsed?.rampup === 'string' ? parsed.rampup : '0s',
  };
};

const buildOverviewFromContent = (content: string): LoadTestOverviewConfig => {
  const parsed = parseYaml(content);
  return {
    title: typeof parsed?.title === 'string' ? parsed.title : undefined,
    description: typeof parsed?.description === 'string' ? parsed.description : undefined,
    tags: Array.isArray(parsed?.tags)
      ? parsed.tags.filter((tag: unknown) => typeof tag === 'string').map((tag: string) => tag.trim()).filter(Boolean)
      : undefined,
  };
};

const buildImportsFromContent = (content: string): Record<string, string> => {
  const parsed = parseYaml(content);
  if (!parsed?.import || typeof parsed.import !== 'object' || Array.isArray(parsed.import)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(parsed.import)
      .filter(([key, value]) => typeof key === 'string' && typeof value === 'string')
      .map(([key, value]) => [key, value as string])
  );
};

const buildEnvironmentFromContent = (content: string): LoadTestEnvironmentConfig | null => {
  const parsed = parseYaml(content);
  if (!parsed?.environment || typeof parsed.environment !== 'object') {
    return null;
  }
  const env = parsed.environment;
  const result: LoadTestEnvironmentConfig = {};
  if (typeof env.preset === 'string') {
    result.preset = env.preset;
  }
  if (typeof env.file === 'string') {
    result.file = env.file;
  }
  if (env.variables && typeof env.variables === 'object') {
    result.variables = env.variables;
  }
  return Object.keys(result).length > 0 ? result : null;
};

const buildExportsFromContent = (content: string): string[] => {
  const parsed = parseYaml(content);
  if (!Array.isArray(parsed?.export)) {
    return [];
  }
  return parsed.export
    .map((v: any) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
};

const LoadTestEdit: React.FC<LoadTestEditProps> = ({ content, setContent }) => {
  const fileContext = useContext(FileContext);
  const [activeTab, setActiveTab] = useState<LoadTestEditTab>('overview');
  const [overview, setOverview] = useState<LoadTestOverviewConfig>(() => buildOverviewFromContent(content));
  const [imports, setImports] = useState<Record<string, string>>(() => buildImportsFromContent(content));
  const [test, setTest] = useState<string>(() => buildTestFromContent(content));
  const [load, setLoad] = useState<LoadConfig>(() => buildLoadConfigFromContent(content));
  const [environment, setEnvironment] = useState<LoadTestEnvironmentConfig | null>(() => buildEnvironmentFromContent(content));
  const [exports, setExports] = useState<string[]>(() => buildExportsFromContent(content));
  const [missingFiles, setMissingFiles] = useState<Set<string>>(new Set());

  useEffect(() => {
    setOverview(buildOverviewFromContent(content));
    setImports(buildImportsFromContent(content));
    setTest(buildTestFromContent(content));
    setLoad(buildLoadConfigFromContent(content));
    setEnvironment(buildEnvironmentFromContent(content));
    setExports(buildExportsFromContent(content));
  }, [content]);

  const persistOverview = useCallback((patch: LoadTestOverviewConfig) => {
    const nextOverview = { ...overview, ...patch };
    setOverview(nextOverview);
    const updated = rewriteLoadTestYaml(content, (loadtest) => {
      loadtest.title = nextOverview.title;
      loadtest.description = nextOverview.description;
      loadtest.tags = nextOverview.tags && nextOverview.tags.length > 0 ?
        nextOverview.tags : undefined;
    });
    if (updated) {
      setContent(updated);
    }
  }, [content, overview, setContent]);

  const persistImports = useCallback((nextImports: Record<string, string>) => {
    setImports(nextImports);
    const updated = rewriteLoadTestYaml(content, (loadtest) => {
      loadtest.import = Object.keys(nextImports).length > 0 ? nextImports : undefined;
    });
    if (updated) {
      setContent(updated);
    }
  }, [content, setContent]);

  useEffect(() => {
    if (test) {
      window.vscode?.postMessage({ command: 'validateFilesExist', files: [test] });
    } else {
      setMissingFiles(new Set());
    }
  }, [test]);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      if (!message || typeof message !== 'object') {
        return;
      }
      if (message.command === 'validateFilesExistResult') {
        setMissingFiles(new Set(message.missing || []));
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const persistTest = useCallback((nextTest: string) => {
    setTest(nextTest);
    const updated = rewriteLoadTestYaml(content, (loadtest) => {
      loadtest.test = nextTest;
    });
    if (updated) {
      setContent(updated);
    }
  }, [content, setContent]);

  const persistLoad = useCallback((nextLoad: LoadConfig) => {
    setLoad(nextLoad);
    const updated = rewriteLoadTestYaml(content, (loadtest) => {
      loadtest.threads = nextLoad.threads;
      loadtest.repeat = nextLoad.repeat as LoadTestData['repeat'];
      loadtest.rampup = nextLoad.rampup as LoadTestData['rampup'];
    });
    if (updated) {
      setContent(updated);
    }
  }, [content, setContent]);

  const persistEnvironment = useCallback((nextEnv: LoadTestEnvironmentConfig | null) => {
    setEnvironment(nextEnv);
    const updated = rewriteLoadTestYaml(content, (loadtest) => {
      if (!nextEnv || (nextEnv.preset === undefined && nextEnv.file === undefined &&
          (!nextEnv.variables || Object.keys(nextEnv.variables).length === 0))) {
        loadtest.environment = undefined;
        return;
      }
      const envObj: LoadTestData['environment'] = {};
      if (nextEnv.preset) {
        envObj.preset = nextEnv.preset;
      }
      if (nextEnv.file) {
        envObj.file = nextEnv.file;
      }
      if (nextEnv.variables && Object.keys(nextEnv.variables).length > 0) {
        envObj.variables = nextEnv.variables;
      }
      loadtest.environment = envObj;
    });
    if (updated) {
      setContent(updated);
    }
  }, [content, setContent]);

  const persistExports = useCallback((nextExports: string[]) => {
    setExports(nextExports);
    const updated = rewriteLoadTestYaml(content, (loadtest) => {
      loadtest.export = nextExports.length > 0 ? nextExports : undefined;
    });
    if (updated) {
      setContent(updated);
    }
  }, [content, setContent]);

  const handleThreadsChange = useCallback((value: string) => {
    const trimmed = value.trim();
    const threads = trimmed ? Number(trimmed) : 1;
    persistLoad({ ...load, threads: Number.isFinite(threads) ? threads : 1 });
  }, [load, persistLoad]);

  const handleRepeatChange = useCallback((value: string) => {
    const trimmed = value.trim();
    const numeric = trimmed !== '' && /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
    persistLoad({ ...load, repeat: numeric || undefined });
  }, [load, persistLoad]);

  const handleRampupChange = useCallback((value: string) => {
    persistLoad({ ...load, rampup: value.trim() || '0s' });
  }, [load, persistLoad]);

  const handleEnvPresetChange = useCallback((value: string) => {
    const next = { ...environment, preset: value || undefined };
    if (!next.preset && !next.file && (!next.variables || Object.keys(next.variables).length === 0)) {
      persistEnvironment(null);
    } else {
      persistEnvironment(next);
    }
  }, [environment, persistEnvironment]);

  const handleEnvFileChange = useCallback((value: string) => {
    const next = { ...environment, file: value || undefined };
    if (!next.preset && !next.file && (!next.variables || Object.keys(next.variables).length === 0)) {
      persistEnvironment(null);
    } else {
      persistEnvironment(next);
    }
  }, [environment, persistEnvironment]);

  const handleEnvVariablesChange = useCallback((value: Record<string, string>) => {
    const vars = Object.keys(value).length > 0 ? value : undefined;
    const next = { ...environment, variables: vars };
    if (!next.preset && !next.file && (!next.variables || Object.keys(next.variables).length === 0)) {
      persistEnvironment(null);
    } else {
      persistEnvironment(next);
    }
  }, [environment, persistEnvironment]);

  const handleAddExport = useCallback(() => {
    persistExports([...exports, 'reports/load-report.html']);
  }, [exports, persistExports]);

  const handleRemoveExport = useCallback((index: number) => {
    persistExports(exports.filter((_, i) => i !== index));
  }, [exports, persistExports]);

  const handleChangeExport = useCallback((index: number, value: string) => {
    persistExports(exports.map((s, i) => i === index ? value : s));
  }, [exports, persistExports]);

  const testTabContent = (
    <div className="edit-section">
      <div className="label is-field">Test File</div>
      <FilePickerInput
        value={test}
        onChange={persistTest}
        basePath={fileContext.mmtFilePath}
        filters={[{ name: 'MMT files', extensions: ['mmt'] }]}
        showFilePicker
        placeholder="path to one test.mmt file"
      />
      {missingFiles.has(test) && (
        <div className="import-missing field-block">
          Referenced file was not found.
        </div>
      )}
      <div className="hint-text is-block">
        Load tests run exactly one <code>type: test</code> file.
      </div>
    </div>
  );

  const overviewTabContent = (
    <FileOverview
      title={overview.title}
      description={overview.description}
      tags={overview.tags}
      onChange={persistOverview}
      tagSuggestions={['loadtest', 'performance', 'regression', 'user', 'admin']}
    />
  );

  const importsTabContent = (
    <div className="edit-section">
      <KSVEditor
        label="Import"
        value={imports}
        onChange={persistImports}
        keyPlaceholder="alias"
        valuePlaceholder="path"
        filePicker={true}
        filePickerFilters={[
          { name: 'Data files', extensions: ['json', 'yaml', 'yml', 'csv'] },
        ]}
      />
    </div>
  );

  const loadTabContent = (
    <div className="edit-section">
      <div className="label is-field">Threads</div>
      <StableTextInput
        type="number"
        min={1}
        className="vscode-input field-control"
        value={load.threads == null ? '' : String(load.threads)}
        onChange={(next) => handleThreadsChange(next)}
        placeholder="1"
      />
      <div className="label is-field">Repeat</div>
      <StableTextInput
        type="text"
        required
        className="vscode-input field-control"
        value={load.repeat == null ? '' : String(load.repeat)}
        onChange={(next) => handleRepeatChange(next)}
        placeholder="1m or 1000"
      />
      <div className="label is-field">Ramp-up</div>
      <StableTextInput
        type="text"
        className="vscode-input field-control"
        value={load.rampup == null ? '' : String(load.rampup)}
        onChange={(next) => handleRampupChange(next)}
        placeholder="0s"
      />
      <div className="hint-text">
        Threads defaults to 1. Repeat is required and can be a duration or total iteration count. Ramp-up defaults to 0s.
      </div>
    </div>
  );

  const environmentTabContent = (
    <div className="edit-section">
      <div className="label is-field">Preset</div>
      <div className="field-inset">
        <StableTextInput
          type="text"
          className="vscode-input mmt-fill"
          value={environment?.preset || ''}
          onChange={(next) => handleEnvPresetChange(next)}
          placeholder="preset name (from multimeter.mmt or env file)"
        />
      </div>
      <div className="label is-field">Environment File</div>
      <div className="field-inset">
        <FilePickerInput
          value={environment?.file || ''}
          onChange={handleEnvFileChange}
          basePath={fileContext.mmtFilePath}
          filters={[{ name: 'MMT files', extensions: ['mmt'] }]}
          showFilePicker
          placeholder="path to env.mmt file"
        />
      </div>
      <div className="label is-field">Variables</div>
      <div className="field-inset">
        <KSVEditor
          label=""
          value={environment?.variables as Record<string, string> || {}}
          onChange={handleEnvVariablesChange}
          keyPlaceholder="variable name"
          valuePlaceholder="value"
        />
      </div>
    </div>
  );

  const exportsTabContent = (
    <div className="edit-section">
      <div className="actions-end">
        <PrimaryButton icon="add" onClick={handleAddExport} title="Add export path">
          Add export
        </PrimaryButton>
      </div>
      {exports.length === 0 ? (
        <div className="muted">No exports configured. Add paths to generate reports after load test completion.</div>
      ) : (
        <div className="field-stack">
          {exports.map((ex, i) => (
            <FilePickerInput
              key={i}
              value={ex}
              onChange={(v) => handleChangeExport(i, v)}
              onRemovePressed={() => handleRemoveExport(i)}
              basePath={fileContext.mmtFilePath}
              placeholder="e.g., reports/load.html or +/reports/load.mmt"
              showFilePicker
              removable
            />
          ))}
        </div>
      )}
      <div className="hint-text is-block">
        <div>Supported formats: <code>.html</code>, <code>.xml</code> (JUnit), <code>.md</code>, <code>.mmt</code></div>
        <div className="field-block is-tight">Paths are relative to the loadtest file. Use <code>+/</code> prefix for project root.</div>
      </div>
    </div>
  );

  return (
    <div className="panel-page is-clip">
      <TabBar
        tabs={LOADTEST_EDIT_TABS}
        value={activeTab}
        onChange={setActiveTab}
        className="no-shrink"
      />
      <div className="test-flow-tree panel-scroll">
        <FadePane paneKey={activeTab}>
          {activeTab === 'overview' && overviewTabContent}
          {activeTab === 'imports' && importsTabContent}
          {activeTab === 'test' && testTabContent}
          {activeTab === 'load' && loadTabContent}
          {activeTab === 'environment' && environmentTabContent}
          {activeTab === 'exports' && exportsTabContent}
        </FadePane>
      </div>
    </div>
  );
};

export default LoadTestEdit;
