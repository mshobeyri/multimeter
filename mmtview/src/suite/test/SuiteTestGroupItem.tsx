import React from 'react';
import { TreeItem } from 'react-complex-tree';
import { StepStatus } from '../../shared/types';
import TreeRowActions from '../../components/TreeRowActions';
import { areSuiteTreeRowPropsEqual } from './suiteTreeRowMemo';
import { StatusGlyph, SuiteKindIcon } from '../../components/StatusGlyph';
import { TreeDepthContainer } from '../../components/TreeChevron';
import { isTreeRowChromeTarget } from './suiteTreeLabelClick';

export type SuiteTestGroupItemData = {
  type: 'group' | 'root' | 'import-group';
  label: string;
  childrenRangeLabel?: string;
};

interface SuiteTestGroupItemProps {
  item: TreeItem<any>;
  context: any;
  depth: number;
  arrow: React.ReactNode;
  children: React.ReactNode;
  status: StepStatus;
  statusIconFor: (status: StepStatus | 'running') => { icon: string; color: string; title: string };
  canShowStatusIcon?: boolean;
  showRunButton?: boolean;
  onRun?: () => void;
  /** Logs-only run (opens output channel via menu helper). */
  onRunInCore?: () => void;
  runButtonTitle?: string;
  runDisabled?: boolean;
  /** Included for tree-row memo when pause toggles running → pause icons. */
  paused?: boolean;
  /** Open down to the first failed case (hover action). */
  onRevealFailure?: () => void;
}

const SuiteTestGroupItem: React.FC<SuiteTestGroupItemProps> = ({
  item,
  context,
  depth,
  arrow,
  children,
  status,
  statusIconFor,
  canShowStatusIcon = true,
  showRunButton = false,
  onRun,
  onRunInCore,
  runButtonTitle = 'Run',
  runDisabled = false,
  paused: _paused = false,
  onRevealFailure,
}) => {
  const data = item.data as SuiteTestGroupItemData;
  if (data.type !== 'group' && data.type !== 'root' && data.type !== 'import-group') {
    return null;
  }

  const isRoot = data.type === 'root';
  const statusIcon = isRoot
    ? { icon: 'codicon-files', color: 'var(--vscode-editor-foreground, #c5c5c5)', title: 'Suite' }
    : canShowStatusIcon
      ? statusIconFor(status)
      : null;

  const containerProps = context?.itemContainerWithoutChildrenProps || {};
  const activateRow = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.preventDefault();
    event.stopPropagation();
    context?.toggleExpandedState?.();
  };

  return (
    <TreeDepthContainer context={context} depth={depth} baseDepth={0}>
      <div
        className="tree-view-box tree-view-box-row is-clickable"
        {...containerProps}
        title="Click to expand"
        onClick={(event) => {
          containerProps.onClick?.(event);
          if (isTreeRowChromeTarget(event.target)) {
            return;
          }
          activateRow(event);
        }}
      >
        <div className="tree-view-box-row-arrow">{arrow}</div>
        <div className="tree-view-box-row-main">
          <div
            className="tree-view-box-row-label tree-view-box-row-label-link"
            title="Click to expand"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                activateRow(e);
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
            <SuiteKindIcon kind={data.type === 'group' || data.type === 'import-group' ? 'group' : 'root'} />
            <span className="tree-group-label">{data.label}</span>
            {data.type === 'group' && data.childrenRangeLabel ? (
              <span className="tree-group-children-range" title={data.childrenRangeLabel}>
                {data.childrenRangeLabel}
              </span>
            ) : null}
          </div>
          {showRunButton && (
            <TreeRowActions
              onRevealFailure={status === 'failed' && !isRoot ? onRevealFailure : undefined}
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

export default React.memo(SuiteTestGroupItem, areSuiteTreeRowPropsEqual);
