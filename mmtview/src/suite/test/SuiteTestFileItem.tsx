import React, { useEffect, useRef } from 'react';
import { TreeItem } from 'react-complex-tree';
import { StepStatus } from '../../shared/types';
import TestStepReportPanel, { StepReportItem } from '../../shared/TestStepReportPanel';
import { openRelativeFile } from '../../vsAPI';
import TreeRowActions from '../../components/TreeRowActions';
import {
    handleSuiteFileLabelActivate,
    isOpenFileModifier,
    isTreeRowChromeTarget,
    suiteFileLabelTitle,
} from './suiteTreeLabelClick';
import { areSuiteTreeRowPropsEqual } from './suiteTreeRowMemo';
import { StatusGlyph, SuiteKindIcon } from '../../components/StatusGlyph';
import { TreeDepthContainer } from '../../components/TreeChevron';

export type SuiteTestFileItemData = { type: 'test' | 'api' | 'server'; path: string; id: string }

interface SuiteTestFileItemProps {
    item: TreeItem<any>;
    context: any;
    depth: number;
    arrow: React.ReactNode;
    children: React.ReactNode;
    missingFiles: Set<string>;
    statusIconFor: (status: StepStatus) => { icon: string; color: string; title: string };
    status: StepStatus;
    stepReports: StepReportItem[];
    reportSpilled?: boolean;
    reportLoading?: boolean;
    onRequestReports?: () => void;

    onRun?: () => void;
    onRunInCore?: () => void;
    runButtonTitle?: string;
    runDisabled?: boolean;

    displayPath?: string;
    duplicateServer?: boolean;
    paused?: boolean;
    /** Open down to the first failed case (hover action). */
    onRevealFailure?: () => void;
    /** Non-zero when this row is the revealed case. Scrolls it into view and opens the failed step. */
    revealToken?: number;
}

const SuiteTestFileItem: React.FC<SuiteTestFileItemProps> = ({
    item,
    context,
    depth,
    arrow,
    children,
    missingFiles,
    statusIconFor,
    status,
    stepReports,
    reportSpilled = false,
    reportLoading = false,
    onRequestReports,
    onRun,
    onRunInCore,
    runButtonTitle = 'Run',
    runDisabled = false,
    displayPath,
    duplicateServer = false,
    paused = false,
    onRevealFailure,
    revealToken = 0,
}) => {
    const data = item.data as SuiteTestFileItemData;
    const isServer = data.type === 'server';
    const isMissing = missingFiles.has(data.path);
    const statusIcon = isMissing
        ? {
            icon: 'codicon-warning',
            color: 'var(--vscode-editorWarning-foreground, #f8b449)',
            title: 'File not found',
        }
        : isServer
            ? null
            : statusIconFor(status);

    const runState = status;

    const labelPath = (displayPath && displayPath.trim()) ? displayPath : data.path;
    const rowRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!revealToken) {
            return;
        }
        rowRef.current?.scrollIntoView({ block: 'nearest' });
    }, [revealToken]);

    // Show reports when the node is expanded (chevron or label click).
    const shouldShowReports = !isServer && context?.isExpanded;

    useEffect(() => {
        if (
            shouldShowReports &&
            reportSpilled &&
            !reportLoading &&
            stepReports.length === 0 &&
            onRequestReports
        ) {
            onRequestReports();
        }
    }, [shouldShowReports, reportSpilled, reportLoading, stepReports.length, onRequestReports]);

    const activateRow = (event: React.MouseEvent | React.KeyboardEvent, openFile: boolean) => {
        handleSuiteFileLabelActivate({
            event,
            isMissing,
            path: data.path,
            openFile,
            toggleExpanded: context?.toggleExpandedState,
            openRelativeFile,
        });
    };

    const containerProps = context?.itemContainerWithoutChildrenProps || {};
    const clickable = !isMissing;

    return (
        <TreeDepthContainer context={context} depth={depth} baseDepth={0}>
            <div
                className={`tree-view-box tree-view-box-row${clickable ? ' is-clickable' : ''}`}
                {...containerProps}
                ref={rowRef}
                title={isMissing ? data.path : suiteFileLabelTitle(data.path)}
                onClick={(event) => {
                    containerProps.onClick?.(event);
                    if (!clickable || isTreeRowChromeTarget(event.target)) {
                        return;
                    }
                    activateRow(event, isOpenFileModifier(event));
                }}
            >
                <div className="tree-view-box-row-arrow">{arrow}</div>
                <div className="tree-view-box-row-main">
                    <div
                        className={`tree-view-box-row-label${clickable ? ' tree-view-box-row-label-link' : ''}`}
                        title={isMissing ? data.path : suiteFileLabelTitle(data.path)}
                        role={clickable ? 'button' : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                activateRow(e, isOpenFileModifier(e));
                            }
                        }}
                    >
                        {statusIcon && (
                          <StatusGlyph
                            icon={statusIcon.icon}
                            color={statusIcon.color}
                            title={statusIcon.title}
                          />
                        )}
                        <SuiteKindIcon kind={isServer ? 'server' : 'test'} />
                        <span
                            className={duplicateServer ? 'mmt-line-error' : undefined}
                            title={duplicateServer ? 'This mock server is listed more than once in this suite' : undefined}
                        >
                            {labelPath}
                        </span>
                    </div>
                    {!isMissing && !isServer && (
                        <TreeRowActions
                            onRevealFailure={status === 'failed' ? onRevealFailure : undefined}
                            onOpenFile={() => openRelativeFile(data.path)}
                            openFileTitle="Go to test case"
                            onRun={onRun}
                            onRunInCore={onRunInCore}
                            runTitle={runButtonTitle}
                            runDisabled={runDisabled}
                        />
                    )}
                </div>
            </div>
            {shouldShowReports && (
                <div
                    className="report-selectable pad-b-8"
                    // Capture mousedown/pointer so the suite tree does not steal focus/selection,
                    // but do NOT stop click in capture — that blocks the details circle button
                    // (same pitfall as TestFlow's NoTreeInterference).
                    onMouseDownCapture={(e) => e.stopPropagation()}
                    onPointerDownCapture={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                >
                    {reportLoading ? (
                        <div className="meta-row pad-l-8" style={{ opacity: 0.7 }}>
                            Loading report…
                        </div>
                    ) : (
                        <TestStepReportPanel
                            isExpanded={true}
                            stepReports={stepReports}
                            runState={
                                runState === 'running' || runState === 'passed' || runState === 'failed' ||
                                runState === 'invalid'
                                    ? runState
                                    : 'failed'
                            }
                            paused={paused}
                            showHeader={false}
                            expandFailedStepToken={revealToken}
                        />
                    )}
                </div>
            )}
        </TreeDepthContainer>
    );
};

export default React.memo(SuiteTestFileItem, areSuiteTreeRowPropsEqual);
