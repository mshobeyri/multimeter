import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import TreeRunButton from './TreeRunButton';
import Presence from './Presence';

export type TreeRowActionsProps = {
  /** Open down to the first failed case (failed rows only). */
  onRevealFailure?: () => void;
  /** Same as Ctrl/Cmd+click on the row label: open the corresponding file. */
  onOpenFile?: () => void;
  openFileTitle?: string;
  onRun?: () => void | Promise<void>;
  onRunInCore?: () => void | Promise<void>;
  runTitle?: string;
  runDisabled?: boolean;
};

type HoverTip = {
  text: string;
  left: number;
  top: number;
};

/** Search glass with an x inside: go to the first failed case. */
function FirstFailIcon() {
  return (
    <svg
      className="tree-first-fail-icon"
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        fill="currentColor"
        d="M10.0195 10.7266C9.06578 11.5217 7.83875 12 6.5 12C3.46243 12 1 9.53757 1 6.5C1 3.46243 3.46243 1 6.5 1C9.53757 1 12 3.46243 12 6.5C12 7.83875 11.5217 9.06578 10.7266 10.0195L13.8535 13.1464C14.0488 13.3417 14.0488 13.6583 13.8535 13.8536C13.6583 14.0488 13.3417 14.0488 13.1464 13.8536L10.0195 10.7266ZM11 6.5C11 4.01472 8.98528 2 6.5 2C4.01472 2 2 4.01472 2 6.5C2 8.98528 4.01472 11 6.5 11C8.98528 11 11 8.98528 11 6.5Z"
      />
      <path
        fill="currentColor"
        transform="translate(6.5 6.5) scale(0.42) translate(-8 -8)"
        d="M8.70701 8.00001L12.353 4.35401C12.548 4.15901 12.548 3.84201 12.353 3.64701C12.158 3.45201 11.841 3.45201 11.646 3.64701L8.00001 7.29301L4.35401 3.64701C4.15901 3.45201 3.84201 3.45201 3.64701 3.64701C3.45201 3.84201 3.45201 4.15901 3.64701 4.35401L7.29301 8.00001L3.64701 11.646C3.45201 11.841 3.45201 12.158 3.64701 12.353C3.74501 12.451 3.87301 12.499 4.00101 12.499C4.12901 12.499 4.25701 12.45 4.35501 12.353L8.00101 8.70701L11.647 12.353C11.745 12.451 11.873 12.499 12.001 12.499C12.129 12.499 12.257 12.45 12.355 12.353C12.55 12.158 12.55 11.841 12.355 11.646L8.70901 8.00001H8.70701Z"
      />
    </svg>
  );
}

/**
 * Suite/test tree row actions, left to right:
 * go to first fail · go to file · run.
 */
export default function TreeRowActions({
  onRevealFailure,
  onOpenFile,
  openFileTitle = 'Go to test case',
  onRun,
  onRunInCore,
  runTitle = 'Run',
  runDisabled = false,
}: TreeRowActionsProps) {
  const [tip, setTip] = useState<HoverTip | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeTipRef = useRef<string | null>(null);
  const lastTipRef = useRef<HoverTip | null>(null);
  if (tip) {
    lastTipRef.current = tip;
  }
  const paintedTip = tip ?? lastTipRef.current;

  const hideTip = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    activeTipRef.current = null;
    setTip(null);
  }, []);

  const showTip = useCallback((text: string, el: HTMLElement) => {
    // Do not restart the delay on every mousemove over the same button.
    if (activeTipRef.current === text) {
      return;
    }
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
    }
    activeTipRef.current = text;
    timerRef.current = window.setTimeout(() => {
      const rect = el.getBoundingClientRect();
      setTip({
        text,
        left: rect.left + rect.width / 2,
        top: rect.bottom + 6,
      });
      timerRef.current = null;
    }, 280);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!onRevealFailure && !onOpenFile && !onRun) {
    return null;
  }

  const tipFromEvent = (event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>) => {
    const host = (event.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
    const text = host?.getAttribute('data-tip');
    if (!host || !text) {
      return;
    }
    showTip(text, host);
  };

  return (
    <div
      className="tree-row-actions"
      onMouseOver={tipFromEvent}
      onMouseMove={tipFromEvent}
      onMouseLeave={hideTip}
      onFocus={tipFromEvent}
      onBlur={hideTip}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {onRevealFailure ? (
        <button
          className="action-button tree-row-action"
          type="button"
          title="Go to first fail"
          aria-label="Go to first fail"
          data-tip="Go to first fail"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            hideTip();
            onRevealFailure();
          }}
        >
          <FirstFailIcon />
        </button>
      ) : null}
      {onOpenFile ? (
        <button
          className="action-button tree-row-action"
          type="button"
          title={openFileTitle}
          aria-label={openFileTitle}
          data-tip={openFileTitle}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            hideTip();
            onOpenFile();
          }}
        >
          <span className="codicon codicon-go-to-file" aria-hidden />
        </button>
      ) : null}
      {onRun ? (
        <span className="tree-row-action-wrap" data-tip={runTitle} title={runTitle}>
          <TreeRunButton
            onRun={onRun}
            onRunInCore={onRunInCore}
            title={runTitle}
            disabled={runDisabled}
          />
        </span>
      ) : null}
      {createPortal(
        <Presence open={Boolean(tip)} rise={false}>
          <div
            className="tree-row-action-tip"
            role="tooltip"
            style={{ left: paintedTip?.left ?? 0, top: paintedTip?.top ?? 0 }}
          >
            {paintedTip?.text ?? ""}
          </div>
        </Presence>,
        document.body,
      )}
    </div>
  );
}
