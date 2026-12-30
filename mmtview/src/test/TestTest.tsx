import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { TestData } from 'mmt-core/data/TestData';
import { JSONRecord, formatDuration } from 'mmt-core/data/CommonData';
import { formatReportRelativeTime } from 'mmt-core/report/reportFormat';
import { extractInputConstraintsFromDescription } from 'mmt-core/api-edit/paramConstraints';
import { FileContext } from '../fileContext';
import { setEnvironmentVariables } from '../environment/environmentUtils';
import TestStepReportPanel, { StepReportItem } from '../shared/TestStepReportPanel';
import { StepStatus } from '../shared/types';
import type { ReportFormat } from '../shared/ExportReportButton';
import { buildReportRunMenuEntries } from '../shared/reportRunMenu';
import OverviewBoxes, { OverviewStats } from '../shared/OverviewBoxes';
import FadeIn from '../components/FadeIn';
import VEditor from '../components/VEditor';
import SendButton from '../components/SendButton';
import { loadEnvVariables } from '../workspaceStorage';
import { keepEditor } from '../vsAPI';
import { usePrimaryAction } from '../primaryAction';
import { clearLiveInputs, setLiveInputs } from '../inputs/liveInputsStore';
import {
    applyEnvRefreshToInputs,
    applyYamlInputsRefresh,
    computeDirtyInputKeys,
    envVarsToParameters,
    resolveInputDefaults,
    restoreInputKeyFromBaseline,
    stableEqual,
} from './testUiRefresh';

interface TestTestProps {
    testData: TestData;
    /** YAML sent to the runner; avoids re-serializing large tests on every Run click. */
    runYaml: string;
}

const TestTest: React.FC<TestTestProps> = ({ testData, runYaml }) => {
    const { mmtFilePath } = useContext(FileContext);
    const [stepReports, setStepReports] = useState<StepReportItem[]>([]);
    const [runState, setRunState] = useState<StepStatus>('default');
    const [isPaused, setIsPaused] = useState(false);
    const latestRunIdRef = useRef<string | null>(null);
    const ignoredRunIdsRef = useRef<Set<string>>(new Set());
    const runStoppedRef = useRef(false);
    const stepCountRef = useRef(0);

    // Inputs/outputs state
    const [currentInputs, setCurrentInputs] = useState<JSONRecord>({});
    const currentInputsRef = useRef<JSONRecord>({});
    const dirtyKeysRef = useRef<Set<string>>(new Set());
    const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
    const yamlInputsRef = useRef<JSONRecord | undefined>(testData.inputs);
    const resolvedBaselineRef = useRef<JSONRecord>({});
    const [outputs, setOutputs] = useState<JSONRecord>({});
    const runStartTimeRef = useRef<number | null>(null);
    const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
    const [runDurationMs, setRunDurationMs] = useState<number | null>(null);
    const testDataRef = useRef(testData);
    testDataRef.current = testData;
    const runYamlRef = useRef(runYaml);
    runYamlRef.current = runYaml;

    /** Right-panel runs always prefer UI test data; glyphs omit rawFile. */
    const postRunCurrentDocument = useCallback((opts?: { reportLifecycle?: boolean }) => {
        window.vscode?.postMessage({
            command: 'runCurrentDocument',
            ...(opts?.reportLifecycle ? { report: { type: 'lifecycle' } } : {}),
            rawFile: runYamlRef.current,
            inputs: {
                manualInputs: currentInputsRef.current,
            },
        });
    }, []);

    const inputKeys = useMemo(() => {
        const raw = testData.inputs;
        if (!raw || typeof raw !== 'object') {
            return [];
        }
        return Object.keys(raw);
    }, [testData.inputs]);

    const outputKeys = useMemo(() => {
        const raw = testData.outputs;
        if (!raw || typeof raw !== 'object') {
            return [];
        }
        return Object.keys(raw);
    }, [testData.outputs]);

    const hasInputs = inputKeys.length > 0;
    const hasOutputs = outputKeys.length > 0;

    const inputConstraints = useMemo(
        () => extractInputConstraintsFromDescription(testData.description || ''),
        [testData.description]
    );

    const clearDirtyKeys = useCallback(() => {
        if (dirtyKeysRef.current.size === 0) {
            return;
        }
        dirtyKeysRef.current = new Set();
        setDirtyKeys(new Set());
    }, []);

    const setDirtyKeysState = useCallback((nextDirty: Set<string>) => {
        const wasClean = dirtyKeysRef.current.size === 0;
        dirtyKeysRef.current = nextDirty;
        setDirtyKeys(new Set(nextDirty));
        if (wasClean && nextDirty.size > 0) {
            keepEditor();
        }
    }, []);

    const markDirtyKeysFromEdit = useCallback((next: JSONRecord) => {
        setDirtyKeysState(computeDirtyInputKeys(next, resolvedBaselineRef.current));
    }, [setDirtyKeysState]);

    const applyInputs = useCallback((next: JSONRecord) => {
        currentInputsRef.current = next;
        setCurrentInputs(next);
    }, []);

    // YAML inputs changed (from applied panel content): rebuild, preserving dirty keys.
    useEffect(() => {
        const nextYamlInputs = testData.inputs;
        const prevYamlInputs = yamlInputsRef.current;
        yamlInputsRef.current = nextYamlInputs;

        if (stableEqual(prevYamlInputs, nextYamlInputs) && Object.keys(currentInputsRef.current).length > 0) {
            return;
        }

        const cleanup = loadEnvVariables((envVars) => {
            cleanup();
            const envParameters = envVarsToParameters(envVars);
            const forceReset = dirtyKeysRef.current.size === 0;
            const resolvedBaseline = resolveInputDefaults(nextYamlInputs, envParameters);
            const next = applyYamlInputsRefresh(
                currentInputsRef.current,
                nextYamlInputs,
                envParameters,
                dirtyKeysRef.current,
                forceReset,
            );
            resolvedBaselineRef.current = resolvedBaseline;
            if (forceReset) {
                clearDirtyKeys();
            } else {
                setDirtyKeysState(computeDirtyInputKeys(next, resolvedBaseline));
            }
            applyInputs(next);
        });
        return cleanup;
    }, [testData.inputs, applyInputs, clearDirtyKeys, setDirtyKeysState]);

    // Env values changed: re-resolve e: tokens for non-dirty keys only (like API scopes:["env"]).
    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;
            if (!message || message.command !== 'multimeter.environment.refresh') {
                return;
            }
            const cleanup = loadEnvVariables((envVars) => {
                cleanup();
                const envParameters = envVarsToParameters(envVars);
                const resolvedBaseline = resolveInputDefaults(
                    yamlInputsRef.current,
                    envParameters,
                );
                resolvedBaselineRef.current = resolvedBaseline;
                const next = applyEnvRefreshToInputs(
                    currentInputsRef.current,
                    yamlInputsRef.current,
                    envParameters,
                    dirtyKeysRef.current,
                );
                setDirtyKeysState(computeDirtyInputKeys(next, resolvedBaseline));
                applyInputs(next);
            });
        };
        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [applyInputs, setDirtyKeysState]);

    useEffect(() => {
        currentInputsRef.current = currentInputs;
    }, [currentInputs]);

    // Publish Inputs panel values for YAML "Copy trimmed".
    useEffect(() => {
        setLiveInputs(mmtFilePath, currentInputs);
        return () => clearLiveInputs(mmtFilePath);
    }, [mmtFilePath, currentInputs]);

    useEffect(() => {
        stepCountRef.current = stepReports.length;
    }, [stepReports.length]);

    const trimIgnoredRuns = useCallback(() => {
        if (ignoredRunIdsRef.current.size <= 10) {
            return;
        }
        const first = ignoredRunIdsRef.current.values().next();
        if (!first.done) {
            ignoredRunIdsRef.current.delete(first.value);
        }
    }, []);

    const handleRun = useCallback(() => {
        if (runState === 'pending' || runState === 'running') {
            return;
        }
        if (latestRunIdRef.current) {
            ignoredRunIdsRef.current.add(latestRunIdRef.current);
            trimIgnoredRuns();
        }
        latestRunIdRef.current = null;
        const startedAt = Date.now();
        runStartTimeRef.current = startedAt;
        runStoppedRef.current = false;
        flushSync(() => {
            setStepReports([]);
            setOutputs({});
            setRunStartedAt(startedAt);
            setRunDurationMs(null);
            setIsPaused(false);
            setRunState('running');
        });
        postRunCurrentDocument();
    }, [runState, trimIgnoredRuns, postRunCurrentDocument]);

    usePrimaryAction(handleRun);

    const handleStop = useCallback(() => {
        setIsPaused(false);
        window.vscode?.postMessage({
            command: 'stopTestRun',
        });
    }, []);

    const handlePause = useCallback(() => {
        window.vscode?.postMessage({ command: 'pauseTestRun' });
        setIsPaused(true);
    }, []);

    const handleResume = useCallback(() => {
        window.vscode?.postMessage({ command: 'resumeTestRun' });
        setIsPaused(false);
    }, []);

    const appendReport = useCallback((report: StepReportItem) => {
        setStepReports(prev => [...prev, report]);
    }, []);

    const acceptRunEvent = useCallback((runId: string): boolean => {
        if (ignoredRunIdsRef.current.has(runId)) {
            return false;
        }
        const current = latestRunIdRef.current;
        if (!current || current !== runId) {
            latestRunIdRef.current = runId;
            setStepReports([]);
            setRunState('running');
        }
        return true;
    }, [setRunState, setStepReports]);

    useEffect(() => {
        const handler = (event: MessageEvent) => {
            const message = event.data;
            if (!message || typeof message !== 'object') {
                return;
            }
            if (message.command !== 'runFileReport') {
                return;
            }
            if (message.filePath && mmtFilePath && message.filePath !== mmtFilePath) {
                return;
            }
            const scope = typeof message.scope === 'string' ? message.scope : undefined;
            if (scope !== 'test-step' && scope !== 'test-step-run' && scope !== 'test-finished' && scope !== 'setenv' && scope !== 'test-outputs') {
                return;
            }
            if (runStoppedRef.current &&
                (scope === 'test-step' || scope === 'test-step-run' ||
                 scope === 'test-outputs' || scope === 'test-finished')) {
                return;
            }
            const runId = typeof message.runId === 'string' ? message.runId : null;
            if (runId && !acceptRunEvent(runId)) {
                return;
            }
            if (!runId && scope !== 'test-finished' && scope !== 'setenv' && scope !== 'test-outputs' && latestRunIdRef.current) {
                return;
            }

            if (scope === 'setenv') {
                const variables = (message as any).variables;
                const testTitle = typeof (message as any).testTitle === 'string' ? (message as any).testTitle : undefined;
                const label = testTitle ? `test - ${testTitle}` : 'test';
                if (variables && typeof variables === 'object') {
                    const updates = Object.entries(variables)
                        .filter(([name, value]) => typeof name === 'string' && name && value != null && value !== '')
                        .map(([name, value]) => ({
                            name,
                            value: value as string | number | boolean,
                            label,
                            source: 'runtime' as const,
                        }));
                    if (updates.length > 0) {
                        setEnvironmentVariables(updates);
                    }
                }
                return;
            }

            if (scope === 'test-outputs') {
                const receivedOutputs = message.outputs;
                if (receivedOutputs && typeof receivedOutputs === 'object') {
                    setOutputs(receivedOutputs);
                }
                return;
            }

            if (scope === 'test-step') {
                const normalized: StepReportItem = {
                    stepIndex: Number(message.stepIndex) || stepCountRef.current + 1,
                    stepType: message.stepType === 'assert' ? 'assert' : message.stepType === 'debug' ? 'debug' : 'check',
                    status: message.status === 'failed' ? 'failed' : 'passed',
                    title: typeof (message as any).title === 'string' ? (message as any).title : undefined,
                    details: typeof (message as any).details === 'string' ? (message as any).details : undefined,
                    expects: Array.isArray((message as any).expects) ? (message as any).expects : [],
                    timestamp: typeof message.timestamp === 'number' ? message.timestamp : Date.now(),
                    cached: (message as any).cached === true ? true : undefined,
                };
                appendReport(normalized);
                // Update running duration on every step so it's never stale.
                // Do not end runState here — checks can fail and still continue.
                if (runStartTimeRef.current) {
                    setRunDurationMs(Date.now() - runStartTimeRef.current);
                }
                return;
            }

            if (scope === 'test-step-run') {
                setIsPaused(false);
                setRunState(
                    message.result === 'passed' ? 'passed' :
                    message.result === 'cancelled' ? 'cancelled' :
                    'failed');
                if (runStartTimeRef.current) {
                    setRunDurationMs(Date.now() - runStartTimeRef.current);
                    runStartTimeRef.current = null;
                }
                return;
            }

            if (scope === 'test-finished') {
                setIsPaused(false);
                setRunState(message.success ? 'passed' : 'failed');
                if (runStartTimeRef.current) {
                    setRunDurationMs(Date.now() - runStartTimeRef.current);
                    runStartTimeRef.current = null;
                }
                return;
            }
        };

        const stopHandler = (event: MessageEvent) => {
            const message = event.data;
            if (!message || typeof message !== 'object') {
                return;
            }
            if (message.command === 'testRunStopped') {
                runStoppedRef.current = true;
                setIsPaused(false);
                if (runStartTimeRef.current) {
                    setRunDurationMs(Date.now() - runStartTimeRef.current);
                    runStartTimeRef.current = null;
                }
                setRunState('cancelled');
            }
            if (message.command === 'testRunPaused') {
                setIsPaused(true);
            }
            if (message.command === 'testRunResumed') {
                setIsPaused(false);
            }
        };

        window.addEventListener('message', handler);
        window.addEventListener('message', stopHandler);
        return () => {
            window.removeEventListener('message', handler);
            window.removeEventListener('message', stopHandler);
        };
    }, [acceptRunEvent, appendReport, mmtFilePath]);

    const handleExportReport = useCallback((format: ReportFormat) => {
        window.vscode?.postMessage({
            command: 'exportReport',
            format,
            data: {
                type: 'test',
                stepReports,
                runState,
                outputs,
                filePath: mmtFilePath,
                durationMs: runDurationMs,
                startedAt: runStartedAt,
                testTitle: testData.title,
            },
        });
    }, [stepReports, runState, outputs, mmtFilePath, runStartedAt, runDurationMs, testData.title]);

    const handleClearReport = useCallback(() => {
        if (runState === 'pending' || runState === 'running') {
            return;
        }
        if (latestRunIdRef.current) {
            ignoredRunIdsRef.current.add(latestRunIdRef.current);
            trimIgnoredRuns();
        }
        latestRunIdRef.current = null;
        runStoppedRef.current = false;
        setIsPaused(false);
        setStepReports([]);
        setOutputs({});
        setRunState('default');
        setRunStartedAt(null);
        setRunDurationMs(null);
        runStartTimeRef.current = null;
    }, [runState, trimIgnoredRuns]);

    const exportDisabled =
        runState === 'pending' || runState === 'running' || stepReports.length === 0;
    const clearDisabled =
        runState === 'pending' || runState === 'running' ||
        (stepReports.length === 0 &&
            (runState === 'default' || runState === 'cancelled'));

    const isPreparing = runState === 'pending';
    const isRunning = runState === 'running';

    const runMenuItems = useMemo(
        () => buildReportRunMenuEntries({
            onPause: handlePause,
            onStop: handleStop,
            stopLabel: 'Stop test',
            paused: isPaused,
            canPause: isPreparing || isRunning,
            onRunInCore: () => {
                postRunCurrentDocument({ reportLifecycle: true });
            },
            onClear: handleClearReport,
            clearDisabled,
            onExport: handleExportReport,
            exportDisabled,
        }),
        [
            handlePause,
            handleStop,
            isPaused,
            isPreparing,
            isRunning,
            postRunCurrentDocument,
            handleClearReport,
            clearDisabled,
            handleExportReport,
            exportDisabled,
        ],
    );

    const overviewStats = useMemo((): OverviewStats | null => {
        if (stepReports.length === 0 &&
            (runState === 'default' || runState === 'pending' || runState === 'cancelled')) {
            return null;
        }
        const passed = stepReports.filter(r => r.status === 'passed').length;
        const failed = stepReports.filter(r => r.status === 'failed').length;
        const total = stepReports.length;
        const duration = runDurationMs != null ? formatDuration(runDurationMs) : undefined;
        const date = runStartedAt != null ? formatReportRelativeTime(runStartedAt) : undefined;
        return {
            passed,
            failed,
            total,
            duration,
            totalSub: `${total} check${total !== 1 ? 's' : ''}`,
            durationSub: date,
        };
    }, [stepReports, runState, runStartedAt, runDurationMs]);

    return (
        <div className="panel-page">
            <div className="run-action-bar">
                <SendButton
                    mode="run"
                    onClick={handleRun}
                    onCancel={handleStop}
                    loading={isPreparing || isRunning}
                    paused={isPaused}
                    onResume={handleResume}
                    actionTitle="Run test"
                    cancelTitle="Stop test"
                    resumeTitle="Resume"
                    contextMenuItems={runMenuItems}
                />
            </div>
            <div className="panel-view-stack">
                <div className="panel-view-fixed">
                    {hasInputs && (
                        <div className="field-control">
                            <VEditor
                                label="Inputs"
                                value={currentInputs}
                                onChange={(data) => {
                                    markDirtyKeysFromEdit(data);
                                    applyInputs(data);
                                }}
                                keyOptions={inputKeys}
                                inputConstraints={inputConstraints}
                                deletable={false}
                                dirtyKeys={dirtyKeys}
                                onResetKey={(key) => {
                                    const next = restoreInputKeyFromBaseline(
                                        currentInputsRef.current,
                                        resolvedBaselineRef.current,
                                        key,
                                    );
                                    setDirtyKeysState(
                                        computeDirtyInputKeys(next, resolvedBaselineRef.current),
                                    );
                                    applyInputs(next);
                                }}
                            />
                        </div>
                    )}
                    {hasOutputs && (
                        <div className="field-control">
                            <VEditor
                                label="Outputs"
                                value={outputs}
                                onChange={() => {}}
                                keyOptions={outputKeys}
                                deletable={false}
                                copyable={true}
                            />
                        </div>
                    )}
                    {overviewStats && (
                        <FadeIn clip>
                            <OverviewBoxes stats={overviewStats} />
                        </FadeIn>
                    )}
                </div>
                <TestStepReportPanel
                    isExpanded={true}
                    scrollBody
                    stepReports={stepReports}
                    runState={
                        runState === 'pending' || runState === 'running' ||
                        runState === 'passed' || runState === 'failed' ||
                        runState === 'cancelled'
                            ? runState
                            : 'default'
                    }
                    paused={isPaused}
                    onRun={handleRun}
                    runButtonLabel="Run test"
                    showHeader={Boolean(hasInputs || hasOutputs || overviewStats || stepReports.length > 0)}
                />
            </div>
        </div>
    );
};

export default TestTest;
