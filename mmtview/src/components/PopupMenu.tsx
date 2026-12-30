import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom";
import Presence from "./Presence";

export type PopupMenuItem = {
  label: string;
  icon?: string;
  iconClass?: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  /** Marks the current choice in a radio-style picker. */
  selected?: boolean;
};

export type PopupMenuPosition = { left: number; top: number };

type PopupMenuProps = {
  position: PopupMenuPosition;
  items: PopupMenuItem[];
  onClose?: () => void;
  className?: string;
  itemClassName?: string;
  portal?: boolean;
  menuRef?: React.Ref<HTMLDivElement>;
  stopWheel?: boolean;
};

const PopupMenu: React.FC<PopupMenuProps> = ({
  position,
  items,
  onClose,
  className = "popup-menu",
  itemClassName,
  portal = false,
  menuRef,
  stopWheel,
}) => {
  const menu = (
    <div
      ref={menuRef}
      className={className}
      role="menu"
      style={{ left: position.left, top: position.top }}
      onPointerDown={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
      onWheel={stopWheel ? e => e.stopPropagation() : undefined}
    >
      {items.map(item => (
        <button
          key={item.label}
          type="button"
          role={item.selected !== undefined ? "menuitemradio" : "menuitem"}
          className={["action-button", itemClassName, item.selected ? "is-selected" : ""]
            .filter(Boolean)
            .join(" ")}
          disabled={item.disabled}
          title={item.title}
          aria-checked={item.selected !== undefined ? item.selected : undefined}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => {
            e.stopPropagation();
            if (item.disabled) {
              return;
            }
            onClose?.();
            item.onClick();
          }}
          onKeyDown={e => {
            if ((e.key === "Enter" || e.key === " ") && !item.disabled) {
              e.preventDefault();
              onClose?.();
              item.onClick();
            }
          }}
        >
          {item.selected !== undefined ? (
            <span className="popup-menu-leading" aria-hidden>
              {item.selected ? <span className="codicon codicon-check" /> : null}
            </span>
          ) : item.icon ? (
            <span
              className={["codicon", item.icon, item.iconClass].filter(Boolean).join(" ")}
              aria-hidden
            />
          ) : null}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );

  if (portal && typeof document !== "undefined") {
    return ReactDOM.createPortal(menu, document.body);
  }
  return menu;
};

type UsePopupMenuOptions = {
  width?: number;
  offsetY?: number;
};

export function usePopupMenu(options?: UsePopupMenuOptions) {
  const width = options?.width ?? 160;
  const offsetY = options?.offsetY ?? 4;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PopupMenuPosition | null>(null);

  const placeAtTrigger = useCallback(() => {
    const el = triggerRef.current;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const maxLeft = typeof window !== "undefined"
      ? window.innerWidth - width - margin
      : margin;
    const left = Math.max(margin, Math.min(maxLeft, rect.right - width));
    const top = typeof window !== "undefined"
      ? Math.min(rect.bottom + offsetY, window.innerHeight - margin)
      : rect.bottom + offsetY;
    setPosition({ left, top });
  }, [offsetY, width]);

  const close = useCallback(() => {
    setOpen(false);
    setPosition(null);
  }, []);

  const toggle = useCallback(() => {
    setOpen(prev => {
      if (prev) {
        setPosition(null);
        return false;
      }
      placeAtTrigger();
      return true;
    });
  }, [placeAtTrigger]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (triggerRef.current?.contains(target)) {
        return;
      }
      if (menuRef.current?.contains(target)) {
        return;
      }
      close();
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target)) {
        return;
      }
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [close, open]);

  return { open, position, triggerRef, menuRef, toggle, close, placeAtTrigger };
}

type KebabMenuProps = {
  items: PopupMenuItem[];
  className?: string;
  menuClassName?: string;
  itemClassName?: string;
  icon?: string;
};

export const KebabMenu: React.FC<KebabMenuProps> = ({
  items,
  className,
  menuClassName = "popup-menu",
  itemClassName,
  icon = "codicon-kebab-vertical",
}) => {
  const menu = usePopupMenu({ width: 160 });
  const trigger = (
    <button
      ref={menu.triggerRef}
      className="action-button"
      type="button"
      onPointerDown={e => e.stopPropagation()}
      onPointerUp={e => {
        e.stopPropagation();
        menu.toggle();
      }}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          menu.toggle();
        }
      }}
      draggable={false}
      tabIndex={0}
      aria-haspopup="menu"
      aria-expanded={menu.open}
      title="More actions"
    >
      <span className={`codicon ${icon}`} />
    </button>
  );
  const popup = (
    <PopupMenuPresence
      open={menu.open}
      position={menu.position}
      items={items}
      menuRef={menu.menuRef}
      portal
      onClose={menu.close}
      className={menuClassName}
      itemClassName={itemClassName}
    />
  );
  if (className) {
    return (
      <div className={className}>
        {trigger}
        {popup}
      </div>
    );
  }
  return (
    <>
      {trigger}
      {popup}
    </>
  );
};

export const PopupMenuPresence: React.FC<Omit<PopupMenuProps, "position"> & { open: boolean; position: PopupMenuPosition | null }> = ({
  open,
  position,
  ...menuProps
}) => {
  const lastPositionRef = useRef<PopupMenuPosition | null>(position);
  if (position) {
    lastPositionRef.current = position;
  }
  if (!lastPositionRef.current) {
    return null;
  }
  return (
    <Presence open={open}>
      <PopupMenu {...menuProps} position={lastPositionRef.current} />
    </Presence>
  );
};

export default PopupMenu;
