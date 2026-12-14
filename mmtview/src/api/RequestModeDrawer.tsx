import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import SandboxIcon from "../icons/SandboxIcon";
import { shouldUseCompactRequestModes } from "./requestModeLayout";

export type RequestViewMode = "edit" | "telescope" | "sandbox";

const MODE_OPTIONS: Array<{
  mode: RequestViewMode;
  icon?: string;
  label: string;
  title: string;
  customIcon?: "sandbox";
}> = [
  {
    mode: "sandbox",
    customIcon: "sandbox",
    label: "Sandbox",
    title: "Sandbox — edit resolved values for Send; YAML is not changed",
  },
  {
    mode: "telescope",
    icon: "codicon-telescope",
    label: "Telescope",
    title: "Telescope — show resolved values; edits write tokens to YAML",
  },
  {
    mode: "edit",
    icon: "codicon-edit-code",
    label: "Edit",
    title: "Edit mode — edit tokens; changes write to YAML",
  },
];

function ModeGlyph({
  option,
}: {
  option: (typeof MODE_OPTIONS)[number];
}) {
  if (option.customIcon === "sandbox") {
    return <SandboxIcon className="apitest-mode-custom-icon" />;
  }
  return <span className={`codicon ${option.icon}`} aria-hidden />;
}

export function requestViewModeLabel(mode: RequestViewMode): string {
  return MODE_OPTIONS.find((item) => item.mode === mode)?.label ?? mode;
}

interface RequestModeDrawerProps {
  mode: RequestViewMode;
  onChange: (mode: RequestViewMode) => void;
}

/**
 * Wide header: show Edit / Telescope / Sandbox as icon buttons.
 * Narrow header: single-icon trigger + dropdown (icon + label).
 */
const RequestModeDrawer: React.FC<RequestModeDrawerProps> = ({
  mode,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  // Prefer expanded; only compact after measure says the row is tight.
  const [compact, setCompact] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const row = root?.closest(".apitest-tabs-row") as HTMLElement | null;
    if (!root || !row) {
      return;
    }

    const updateLayout = () => {
      const liveRoot = rootRef.current;
      if (!liveRoot) {
        return;
      }
      const rowWidth = row.getBoundingClientRect().width;
      let reserved = 0;
      Array.from(row.children).forEach((child) => {
        const el = child as HTMLElement;
        if (el === liveRoot || liveRoot.contains(el) || el.contains(liveRoot)) {
          return;
        }
        if (
          el.classList.contains("overflow-tab-bar")
          || el.classList.contains("tab-bar")
        ) {
          return;
        }
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") {
          return;
        }
        reserved += el.getBoundingClientRect().width;
      });
      const nextCompact = shouldUseCompactRequestModes(rowWidth, reserved);
      setCompact((prev) => {
        if (prev === nextCompact) {
          return prev;
        }
        if (!nextCompact) {
          setOpen(false);
        }
        return nextCompact;
      });
    };

    updateLayout();
    const observer = new ResizeObserver(updateLayout);
    observer.observe(row);
    Array.from(row.children).forEach((child) => {
      observer.observe(child);
    });
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = MODE_OPTIONS.find((item) => item.mode === mode) ?? MODE_OPTIONS[0];

  return (
    <div
      ref={rootRef}
      className={`apitest-mode-menu${compact ? "" : " is-expanded"}${open ? " is-open" : ""}`}
    >
      {compact ? (
        <>
          <button
            type="button"
            className={`button-icon no-shrink section-edit-toggle apitest-header-tool-btn apitest-mode-menu-trigger${
              mode !== "edit" ? " is-active" : ""
            }`}
            aria-label={current.label}
            aria-expanded={open}
            aria-haspopup="listbox"
            title={open ? "Choose request mode" : current.title}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setOpen((prev) => !prev)}
          >
            <ModeGlyph option={current} />
          </button>
          {open ? (
            <div
              className="apitest-mode-menu-panel"
              role="listbox"
              aria-label="Request mode"
            >
              {MODE_OPTIONS.map((item) => {
                const selected = item.mode === mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`apitest-mode-menu-option${selected ? " is-selected" : ""}`}
                    title={item.title}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setOpen(false);
                      if (item.mode !== mode) {
                        onChange(item.mode);
                      }
                    }}
                  >
                    <span className="apitest-mode-menu-option-icon" aria-hidden>
                      <ModeGlyph option={item} />
                    </span>
                    <span className="apitest-mode-menu-option-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </>
      ) : (
        <div role="radiogroup" aria-label="Request mode" className="apitest-mode-inline-group">
          {MODE_OPTIONS.map((item) => {
            const selected = item.mode === mode;
            return (
              <button
                key={item.mode}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`button-icon no-shrink section-edit-toggle apitest-header-tool-btn apitest-mode-inline-btn${
                  selected ? " is-active" : ""
                }`}
                aria-label={item.label}
                title={item.title}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (item.mode !== mode) {
                    onChange(item.mode);
                  }
                }}
              >
                <ModeGlyph option={item} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default RequestModeDrawer;
