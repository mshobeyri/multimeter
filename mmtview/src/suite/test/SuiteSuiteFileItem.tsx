import React, { useEffect, useRef } from 'react';
import { TreeItem } from 'react-complex-tree';
import { StepStatus } from '../../shared/types';
import { openRelativeFile } from '../../vsAPI';
import TreeRowActions from '../../components/TreeRowActions';
import {
    handleSuiteFileLabelActivate,
    isOpenFileModifier,
    suiteFileLabelTitle,
} from './suiteTreeLabelClick';
import { areSuiteTreeRowPropsEqual } from './suiteTreeRowMemo';
import { HIERARCHY_LOADING_META, StatusGlyph, SuiteKindIcon } from '../../components/StatusGlyph';
import { TreeDepthContainer } from '../../components/TreeChevron';

export type SuiteSuiteFileItemData = { type: 'suite'; path: string; id: string };

interface SuiteSuiteFileItemProps {
    item: TreeItem<any>;
    context: any;
    depth: number;
    arrow: React.ReactNode;
    children: React.ReactNode;
    missingFiles: Set<string>;
    statusIconFor: (status: StepStatus) => { icon: string; color: string; title: string };
    status: StepStatus;
    /** Replace the default circle with the spinning loading glyph. */
    hierarchyLoading?: boolean;

    onRun?: () => void;
    onRunInCore?: () => void;
    runButtonTitle?: string;
    runDisabled?: boolean;

    displayPath?: string;
    /** Included for tree-row memo when pause toggles running → pause icons. */
    paused?: boolean;
    /** Open down to the first failed case (hover action). */
    onRevealFailure?: () => void;
    /** Non-zero when this row is the revealed case. */
    revealToken?: number;
}

const SuiteSuiteFileItem: React.FC<SuiteSuiteFileItemProps> = ({
    item,
    context,
    depth,
    arrow,
    children,
    missingFiles,
    statusIconFor,
    status,
    hierarchyLoading = false,
    onRun,
    onRunInCore,
    runButtonTitle = 'Run',
    runDisabled = false,
    displayPath,
    paused: _paused = false,
    onRevealFailure,
    revealToken = 0,
}) => {
    const data = item.data as SuiteSuiteFileItemData;
    const isMissing = missingFiles.has(data.path);

    const statusIcon = isMissing
        ? {
            icon: 'codicon-warning',
            color: 'var(--vscode-editorWarning-foreground, #f8b449)',
            title: 'File not found',
        }
        : hierarchyLoading
            ? HIERARCHY_LOADING_META
            : status === 'cancelled'
                ? {
                    icon: 'codicon-stop-circle',
                    color: ' #f88349',
                    title: 'Cancelled',
                }
                : status === 'default'
                    ? {
                        icon: 'codicon-circle-large',
                        color: 'var(--vscode-editor-foreground, #c5c5c5)',
                        title: 'Suite',
                    }
                    : statusIconFor(status as any);

    const labelPath = (displayPath && displayPath.trim()) ? displayPath : data.path;
    const rowRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!revealToken) {
            return;
        }
        rowRef.current?.scrollIntoView({ block: 'nearest' });
    }, [revealToken]);

    const activateLabel = (event: React.MouseEvent | React.KeyboardEvent, openFile: boolean) => {
        handleSuiteFileLabelActivate({
            event,
            isMissing,
            path: data.path,
            openFile,
            toggleExpanded: context?.toggleExpandedState,
            openRelativeFile,
        });
    };

    return (
        <TreeDepthContainer context={context} depth={depth} baseDepth={0}>
            <div className="tree-view-box tree-view-box-row" {...context.itemContainerWithoutChildrenProps} ref={rowRef}>
                <div className="tree-view-box-row-arrow">{arrow}</div>
                <div className="tree-view-box-row-main">
                    <div
                        className={`tree-view-box-row-label${isMissing ? '' : ' tree-view-box-row-label-link'}`}
                        title={isMissing ? data.path : suiteFileLabelTitle(data.path)}
                        role={isMissing ? undefined : 'button'}
                        tabIndex={isMissing ? undefined : 0}
                        onClick={(e) => activateLabel(e, isOpenFileModifier(e))}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                activateLabel(e, isOpenFileModifier(e));
                            }
                        }}
                    >
                        <StatusGlyph
                            icon={statusIcon.icon}
                            color={statusIcon.color}
                            title={statusIcon.title}
                            spin={hierarchyLoading && !isMissing}
                        />
                        <SuiteKindIcon kind="suite" />
                        {labelPath}
                    </div>
                    {!isMissing && (
                        <TreeRowActions
                            onRevealFailure={status === 'failed' && !hierarchyLoading ? onRevealFailure : undefined}
                            onOpenFile={() => openRelativeFile(data.path)}
                            openFileTitle="Go to suite"
                            onRun={onRun}
                            onRunInCore={onRunInCore}
                            runTitle={runButtonTitle}
                            runDisabled={runDisabled}
                        />
                    )}
                </div>
            </div>
            {children}
        </TreeDepthContainer>
    );
};

export default React.memo(SuiteSuiteFileItem, areSuiteTreeRowPropsEqual);
