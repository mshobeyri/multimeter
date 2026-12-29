import {
  bindTreeBoxClick,
  handleFileLabelActivate,
  isOpenFileModifier,
  isTreeRowChromeTarget,
  shouldIgnoreTreeBoxClick,
  TREE_VIEW_BOX_ROW_CLASS,
} from './treeLabelClick';

function pointerEvent(overrides: Partial<{
  ctrlKey: boolean;
  metaKey: boolean;
  target: EventTarget | null;
}> = {}) {
  return {
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    ctrlKey: false,
    metaKey: false,
    target: null,
    ...overrides,
  };
}

function keyEvent(key: string, overrides: Partial<{ ctrlKey: boolean; metaKey: boolean }> = {}) {
  return {
    key,
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    ctrlKey: false,
    metaKey: false,
    ...overrides,
  };
}

describe('bindTreeBoxClick', () => {
  it('keeps host class and marks clickable boxes', () => {
    const { boxProps, labelProps } = bindTreeBoxClick({
      hostProps: { className: 'host-class' },
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: true,
      title: 'Open',
      onActivate: jest.fn(),
    });
    expect(boxProps.className).toBe('tree-view-box tree-view-box-row host-class is-clickable');
    expect(boxProps.title).toBe('Open');
    expect(labelProps.className).toBe('tree-view-box-row-label tree-view-box-row-label-link');
    expect(labelProps.role).toBe('button');
    expect(labelProps.tabIndex).toBe(0);
  });

  it('does not mark missing/disabled rows as clickable', () => {
    const { boxProps, labelProps } = bindTreeBoxClick({
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: false,
      onActivate: jest.fn(),
    });
    expect(boxProps.className).toBe(TREE_VIEW_BOX_ROW_CLASS);
    expect(labelProps.role).toBeUndefined();
    expect(labelProps.tabIndex).toBeUndefined();
    expect(labelProps.onKeyDown).toBeUndefined();
  });

  it('calls the tree host click then activates on a plain box click', () => {
    const hostOnClick = jest.fn();
    const onActivate = jest.fn();
    const { boxProps } = bindTreeBoxClick({
      hostProps: { onClick: hostOnClick },
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: true,
      onActivate,
    });
    const event = pointerEvent();
    boxProps.onClick?.(event as any);
    expect(hostOnClick).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledWith(event, false);
  });

  it('still runs host click but does not activate when not clickable', () => {
    const hostOnClick = jest.fn();
    const onActivate = jest.fn();
    const { boxProps } = bindTreeBoxClick({
      hostProps: { onClick: hostOnClick },
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: false,
      onActivate,
    });
    boxProps.onClick?.(pointerEvent() as any);
    expect(hostOnClick).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('passes open-file when the click has a modifier', () => {
    const onActivate = jest.fn();
    const { boxProps } = bindTreeBoxClick({
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: true,
      onActivate,
    });
    boxProps.onClick?.(pointerEvent({ ctrlKey: true }) as any);
    expect(onActivate).toHaveBeenCalledWith(expect.anything(), true);
  });

  it('activates from Enter/Space on the label only when clickable', () => {
    const onActivate = jest.fn();
    const clickable = bindTreeBoxClick({
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: true,
      onActivate,
    });
    clickable.labelProps.onKeyDown?.(keyEvent('Enter') as any);
    clickable.labelProps.onKeyDown?.(keyEvent(' ') as any);
    clickable.labelProps.onKeyDown?.(keyEvent('Tab') as any);
    expect(onActivate).toHaveBeenCalledTimes(2);

    const disabled = bindTreeBoxClick({
      className: TREE_VIEW_BOX_ROW_CLASS,
      clickable: false,
      onActivate,
    });
    expect(disabled.labelProps.onKeyDown).toBeUndefined();
  });
});

describe('shouldIgnoreTreeBoxClick', () => {
  it('ignores disabled rows and unknown targets without a DOM', () => {
    expect(shouldIgnoreTreeBoxClick({ clickable: false, target: null })).toBe(true);
    expect(shouldIgnoreTreeBoxClick({ clickable: true, target: null })).toBe(false);
    expect(isTreeRowChromeTarget(null)).toBe(false);
  });
});

describe('handleFileLabelActivate', () => {
  it('expands on plain activate and opens on modifier', () => {
    const toggleExpanded = jest.fn();
    const openRelativeFile = jest.fn();
    const event = { preventDefault: jest.fn(), stopPropagation: jest.fn() };

    handleFileLabelActivate({
      event,
      path: 'a.mmt',
      openFile: false,
      toggleExpanded,
      openRelativeFile,
    });
    expect(toggleExpanded).toHaveBeenCalledTimes(1);

    handleFileLabelActivate({
      event,
      path: 'a.mmt',
      openFile: true,
      toggleExpanded,
      openRelativeFile,
    });
    expect(openRelativeFile).toHaveBeenCalledWith('a.mmt');
    expect(isOpenFileModifier({ ctrlKey: true, metaKey: false })).toBe(true);
  });
});
