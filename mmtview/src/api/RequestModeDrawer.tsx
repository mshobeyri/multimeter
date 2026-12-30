import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import SandboxIcon from "../icons/SandboxIcon";
import { shouldUseCompactRequestModes } from "./requestModeLayout";
import Presence from "../components/Presence";

export type RequestViewMode = "edit" | "telescope" | "sandbox";

const MODE_OPTIONS: Array<{
  mode: RequestViewMode;
  icon?: string;
  label: string;
  /** Short line for the group hover tip. */
  blurb: string;
  /** Native title for compact trigger / menu options. */
  title: string;
  customIcon?: "sandbox";
}> = [
  {
    mode: "sandbox",
    customIcon: "sandbox",
    label: "Sandbox",
    blurb: "Edit resolved values; YAML is not changed",
    title: "Sandbox — edit resolved values; YAML is not changed",
  },
  {
    mode: "telescope",
    icon: "codicon-telescope",
    label: "Telescope",
    blurb: "Show resolved values; editing switches to Edit",
    title: "Telescope — show resolved values; editing switches to Edit",
  },
  {
    mode: "edit",
    icon: "codicon-edit-code",
    label: "Edit",
    blurb: "Edit tokens; changes write to YAML",
    title: "Edit — edit tokens; changes write to YAML",
  },
];

function ModeGlyph({
  option,
  iconClassName,
}: {
  option: (typeof MODE_OPTIONS)[number];
  iconClassName?: string;
}) {
  if (option.customIcon === "sandbox") {
    return (
      <SandboxIcon
        className={iconClassName ?? "apitest-mode-custom-icon"}
      />
    );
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
  const [tipOpen, setTipOpen] = useState(false);
  const [tipPos, setTipPos] = useState({ top: 0, right: 0 });
  /** Which tip row to accent — follows the hovered button, else the active mode. */
  const [tipHighlight, setTipHighlight] = useState<RequestViewMode | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);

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

  const showGroupTip = () => {
    const el = groupRef.current;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    setTipPos({
      top: rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
    setTipOpen(true);
  };

  const hideGroupTip = () => {
    setTipOpen(false);
    setTipHighlight(null);
  };

  const current = MODE_OPTIONS.find((item) => item.mode === mode) ?? MODE_OPTIONS[0];
  const tipSelectedMode = tipHighlight ?? mode;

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
          <Presence open={open}>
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
          </Presence>
        </>
      ) : (
        <div
          ref={groupRef}
          role="radiogroup"
          aria-label="Request mode"
          className="apitest-mode-inline-group"
          onMouseEnter={showGroupTip}
          onMouseLeave={hideGroupTip}
          onFocus={showGroupTip}
          onBlur={(event) => {
            if (!groupRef.current?.contains(event.relatedTarget as Node)) {
              hideGroupTip();
            }
          }}
        >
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
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setTipHighlight(item.mode)}
                onMouseLeave={() => setTipHighlight(null)}
                onFocus={() => setTipHighlight(item.mode)}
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
          {createPortal(
                <Presence open={tipOpen} rise={false}>
                <div
                  className="apitest-mode-group-tip"
                  role="tooltip"
                  style={{ top: tipPos.top, right: tipPos.right }}
                >
                  {MODE_OPTIONS.map((item) => {
                    const selected = item.mode === tipSelectedMode;
                    return (
                      <div
                        key={item.mode}
                        className={`apitest-mode-group-tip-row${
                          selected ? " is-selected" : ""
                        }`}
                      >
                        <span className="apitest-mode-group-tip-icon" aria-hidden>
                          <ModeGlyph
                            option={item}
                            iconClassName="apitest-mode-group-tip-custom-icon"
                          />
                        </span>
                        <span className="apitest-mode-group-tip-text">
                          <span className="apitest-mode-group-tip-label">{item.label}</span>
                          <span className="apitest-mode-group-tip-blurb">{item.blurb}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
                </Presence>,
                document.body,
              )}
        </div>
      )}
    </div>
  );
};

export default RequestModeDrawer;
