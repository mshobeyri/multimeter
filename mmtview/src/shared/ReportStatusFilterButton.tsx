import React from 'react';
import PopupMenu, { usePopupMenu } from '../components/PopupMenu';
import {
  REPORT_STATUS_FILTER_OPTIONS,
  ReportStatusFilter,
} from './reportStatusFilter';

interface ReportStatusFilterButtonProps {
  value: ReportStatusFilter;
  onChange: (next: ReportStatusFilter) => void;
  disabled?: boolean;
}

const FILTER_MENU_WIDTH = 180;

/** Ghost filter icon with a themed popup — not a native `<select>` list. */
const ReportStatusFilterButton: React.FC<ReportStatusFilterButtonProps> = ({
  value,
  onChange,
  disabled,
}) => {
  const menu = usePopupMenu({ width: FILTER_MENU_WIDTH });
  const active = value !== 'all';
  const label = REPORT_STATUS_FILTER_OPTIONS.find((opt) => opt.value === value)?.label || 'All';

  return (
    <div
      className="report-status-filter"
      title={`Filter: ${label}`}
    >
      <button
        ref={menu.triggerRef}
        type="button"
        className="action-button report-status-filter-btn"
        disabled={disabled}
        title={`Filter: ${label}`}
        aria-label="Filter by status"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => {
          event.stopPropagation();
          if (disabled) {
            return;
          }
          menu.toggle();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (disabled) {
            return;
          }
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            menu.toggle();
          }
        }}
      >
        <span
          className={`codicon ${active ? 'codicon-filter-filled' : 'codicon-filter'} report-status-filter-icon${active ? ' is-active' : ''}${disabled ? ' is-disabled' : ''}`}
          aria-hidden
        />
      </button>
      {menu.open && menu.position ? (
        <PopupMenu
          position={menu.position}
          items={REPORT_STATUS_FILTER_OPTIONS.map((opt) => ({
            label: opt.label,
            selected: opt.value === value,
            onClick: () => onChange(opt.value),
          }))}
          menuRef={menu.menuRef}
          portal
          onClose={menu.close}
          className="popup-menu report-status-filter-menu"
          itemClassName="menu-item"
        />
      ) : null}
    </div>
  );
};

export default ReportStatusFilterButton;
