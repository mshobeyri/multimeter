import type { HTMLAttributes, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';

/** True when the user intends to open the file (Ctrl on Win/Linux, Cmd or Ctrl on Mac). */
export function isOpenFileModifier(event: {
  ctrlKey: boolean;
  metaKey: boolean;
}): boolean {
  return event.ctrlKey || event.metaKey;
}

const TREE_ROW_CHROME_SELECTOR = [
  '.tree-row-actions',
  '.tree-arrow',
  '.tree-grip',
  '.test-flow-box-actions',
  '.test-flow-root-actions',
  'button',
  'input',
  'textarea',
  'select',
  'a',
  '[contenteditable="true"]',
].join(', ');

export const TREE_VIEW_BOX_ROW_CLASS = 'tree-view-box tree-view-box-row';

/** Right-side actions, chevron, grip, and form controls must not toggle the box. */
export function isTreeRowChromeTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest(TREE_ROW_CHROME_SELECTOR));
}

export function shouldIgnoreTreeBoxClick(opts: {
  clickable: boolean;
  target: EventTarget | null;
}): boolean {
  return !opts.clickable || isTreeRowChromeTarget(opts.target);
}

export type TreeBoxActivateEvent = {
  preventDefault: () => void;
  stopPropagation: () => void;
  ctrlKey: boolean;
  metaKey: boolean;
};

/**
 * One wiring for “click the whole box to expand”, used by suite rows and
 * test flow steps. Right-side buttons / chevron / inputs stay independent.
 */
export function bindTreeBoxClick(opts: {
  hostProps?: HTMLAttributes<HTMLElement> | null;
  className: string;
  clickable: boolean;
  title?: string;
  onActivate: (event: TreeBoxActivateEvent, openFile: boolean) => void;
}): {
  boxProps: HTMLAttributes<HTMLDivElement>;
  labelProps: HTMLAttributes<HTMLDivElement>;
} {
  const host = { ...(opts.hostProps || {}) } as HTMLAttributes<HTMLDivElement>;
  const hostOnClick = host.onClick;
  delete host.onClick;
  const hostClass = typeof host.className === 'string' ? host.className : '';
  delete host.className;
  if (opts.title !== undefined) {
    delete host.title;
  }

  const className = [opts.className, hostClass, opts.clickable ? 'is-clickable' : '']
    .filter(Boolean)
    .join(' ');

  const onBoxClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    hostOnClick?.(event);
    if (shouldIgnoreTreeBoxClick({ clickable: opts.clickable, target: event.target })) {
      return;
    }
    opts.onActivate(event, isOpenFileModifier(event));
  };

  const labelProps: HTMLAttributes<HTMLDivElement> = {
    className: ['tree-view-box-row-label', opts.clickable ? 'tree-view-box-row-label-link' : '']
      .filter(Boolean)
      .join(' '),
  };
  if (opts.title !== undefined) {
    labelProps.title = opts.title;
  }
  if (opts.clickable) {
    labelProps.role = 'button';
    labelProps.tabIndex = 0;
    labelProps.onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') {
        return;
      }
      opts.onActivate(event, isOpenFileModifier(event));
    };
  }

  const boxProps: HTMLAttributes<HTMLDivElement> = {
    ...(host as HTMLAttributes<HTMLDivElement>),
    className,
    onClick: onBoxClick,
  };
  if (opts.title !== undefined) {
    boxProps.title = opts.title;
  }

  return { boxProps, labelProps };
}

export function fileLabelTitle(path: string): string {
  return `${path}\nClick to expand · Ctrl/Cmd+click to open`;
}

/** @deprecated Use fileLabelTitle */
export const suiteFileLabelTitle = fileLabelTitle;

/**
 * Tree label behavior shared by suite and report panels:
 * - plain click / Enter → expand/collapse the box
 * - Ctrl/Cmd+click / Ctrl/Cmd+Enter → open the corresponding file
 */
export function handleFileLabelActivate(opts: {
  event: { preventDefault: () => void; stopPropagation: () => void };
  isMissing?: boolean;
  path: string;
  openFile: boolean;
  toggleExpanded: (() => void) | undefined;
  openRelativeFile: (path: string) => void;
}): void {
  if (opts.isMissing) {
    return;
  }
  opts.event.preventDefault();
  opts.event.stopPropagation();
  if (opts.openFile) {
    if (opts.path) {
      opts.openRelativeFile(opts.path);
    }
    return;
  }
  opts.toggleExpanded?.();
}

/** @deprecated Use handleFileLabelActivate */
export const handleSuiteFileLabelActivate = handleFileLabelActivate;
