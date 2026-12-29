import React from 'react';
import type { ReportFormat } from 'mmt-core/data/CommonData';
import PopupMenu, { usePopupMenu } from '../components/PopupMenu';
import PrimaryButton from '../components/PrimaryButton';
import { REPORT_EXPORT_FORMATS } from './reportRunMenu';

export type { ReportFormat };

interface ExportReportButtonProps {
  disabled?: boolean;
  onExport: (format: ReportFormat) => void;
}

const EXPORT_MENU_WIDTH = 200;

const ExportReportButton: React.FC<ExportReportButtonProps> = ({ disabled, onExport }) => {
  const menu = usePopupMenu({ width: EXPORT_MENU_WIDTH });

  return (
    <div
      className={`export-report-button${disabled ? ' is-disabled' : ''}`}
      style={{ position: 'relative', display: 'inline-flex' }}
    >
      <PrimaryButton
        ref={menu.triggerRef}
        icon="export"
        disabled={disabled}
        title="Export test report"
        aria-label="Export test report"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => {
          if (disabled) {
            return;
          }
          menu.toggle();
        }}
      >
        Export
      </PrimaryButton>
      {menu.open && menu.position ? (
        <PopupMenu
          position={menu.position}
          items={REPORT_EXPORT_FORMATS.map(({ value, label }) => ({
            label,
            onClick: () => onExport(value),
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

export default ExportReportButton;
