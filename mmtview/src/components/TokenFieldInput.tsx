import {
  useEditFromTelescope,
  useTokenMode,
  useTokenPreviewEpoch,
} from "./TokenModeContext";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  enterEditStringBuffer,
  findDisplayTokenCharRanges,
  projectTokenFieldPreview,
  stringContainsFieldToken,
  wrapTypedTokenAtCursor,
  type RuntimeTokenValueContext,
  type TokenFieldSpan,
  type TokenPreviewCacheScope,
} from "mmt-core/api-edit/apiBodyEdit";
import { shouldAdoptFieldValue } from "./fieldValueSync";

type TokenFieldInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "onBlur" | "defaultValue"
> & {
  value: string;
  /**
   * When true, fields that actually contain tokens use resolved preview +
   * first-keystroke token edit + blur back to preview. Fields without tokens
   * stay normal inputs.
   */
  canContainToken?: boolean;
  /** Active inputs/env for resolving `{{i:}}` / `{{e:}}` in preview. */
  valueContext?: RuntimeTokenValueContext;
  /**
   * Disambiguates this field in the Send/telescope preview cache
   * (headers/query/cookies rows, or a URL-bar key function).
   */
  tokenCacheScope?: TokenPreviewCacheScope;
  onCommit: (value: string) => void;
  /** Live keystroke callback (optional; blur/Enter still commit). */
  onDraftChange?: (value: string) => void;
};

type HoverTip = {
  text: string;
  left: number;
  top: number;
};

function renderHighlighted(
  text: string,
  spans: TokenFieldSpan[],
  onSpanEnter: (span: TokenFieldSpan, el: HTMLElement) => void,
  onSpanLeave: () => void,
  onSpanClick: () => void,
): React.ReactNode {
  if (!text) {
    return null;
  }
  if (spans.length === 0) {
    return text;
  }
  const parts: React.ReactNode[] = [];
  let last = 0;
  spans.forEach((span, i) => {
    if (span.start < last || span.end <= span.start) {
      return;
    }
    if (span.start > last) {
      parts.push(text.slice(last, span.start));
    }
    const tip = span.tooltip?.trim();
    parts.push(
      <span
        key={`${span.kind}-${span.start}-${i}`}
        className={[
          span.kind === "resolved" ? "token-field-span is-resolved" : "token-field-span is-token",
          tip ? "has-tooltip" : "",
        ].filter(Boolean).join(" ")}
        onMouseEnter={tip ? (e) => onSpanEnter(span, e.currentTarget) : undefined}
        onMouseLeave={tip ? onSpanLeave : undefined}
        onMouseDown={tip ? (e) => {
          // Keep focus transfer to the input without selecting the mirror.
          e.preventDefault();
          onSpanClick();
        } : undefined}
      >
        {text.slice(span.start, span.end)}
      </span>,
    );
    last = span.end;
  });
  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return parts;
}

/**
 * Single-line field with optional token dual-mode (see `canContainToken`).
 * Commits on blur or Enter like BlurCommitInput.
 */
const TokenFieldInput: React.FC<TokenFieldInputProps> = ({
  value,
  canContainToken = false,
  valueContext,
  tokenCacheScope,
  onCommit,
  onDraftChange,
  onFocus,
  onKeyDown,
  className,
  style,
  ...rest
}) => {
  const tokenMode = useTokenMode();
  const previewEpoch = useTokenPreviewEpoch();
  const onEditFromTelescope = useEditFromTelescope();
  const hasTokens = canContainToken && stringContainsFieldToken(value);
  const [draft, setDraft] = useState(value);
  const [tokenEdit, setTokenEdit] = useState(false);
  const [focused, setFocused] = useState(false);
  const [mirrorStyle, setMirrorStyle] = useState<React.CSSProperties>({});
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);
  const focusedRef = useRef(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingCaretRef = useRef<number | null>(null);

  useEffect(() => {
    if (!shouldAdoptFieldValue(draftRef.current, value, focusedRef.current)) {
      return;
    }
    setDraft(value);
    setTokenEdit(false);
  }, [value]);

  const preview = useMemo(() => {
    // Read previewEpoch so Send/telescope cache re-seeds rebuild the projection.
    void previewEpoch;
    return hasTokens
      ? projectTokenFieldPreview(value, valueContext, tokenCacheScope)
      : null;
  }, [hasTokens, value, valueContext, tokenCacheScope, previewEpoch]);

  const showPreview =
    hasTokens && !tokenEdit && (tokenMode === "resolved" || tokenMode === "sandbox");
  const displayValue = showPreview ? (preview?.text ?? "") : draft;
  const highlightSpans = showPreview
    ? (preview?.spans ?? [])
    : tokenMode === "sandbox"
      ? []
      : findDisplayTokenCharRanges(draft, valueContext, tokenCacheScope);

  // Underline layer only when blurred — while focused the native input keeps a
  // visible caret / selection like a normal field.
  const useHighlightLayer = hasTokens && !focused;

  useEffect(() => {
    if (!useHighlightLayer) {
      setHoverTip(null);
    }
  }, [useHighlightLayer]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || !useHighlightLayer) {
      return;
    }
    const cs = getComputedStyle(el);
    // Inputs often report line-height as "normal". Use the content-box
    // height (clientHeight minus vertical padding), not the full control
    // height — padding is also copied onto the mirror, so using
    // clientHeight double-counts and pushes token text too high on
    // normal padded fields (URL bar sets an explicit line-height).
    const padTop = Number.parseFloat(cs.paddingTop) || 0;
    const padBottom = Number.parseFloat(cs.paddingBottom) || 0;
    const lineHeight =
      !cs.lineHeight || cs.lineHeight === "normal"
        ? `${Math.max(el.clientHeight - padTop - padBottom, 1)}px`
        : cs.lineHeight;
    setMirrorStyle({
      paddingTop: cs.paddingTop,
      paddingRight: cs.paddingRight,
      paddingBottom: cs.paddingBottom,
      paddingLeft: cs.paddingLeft,
      borderTopWidth: cs.borderTopWidth,
      borderRightWidth: cs.borderRightWidth,
      borderBottomWidth: cs.borderBottomWidth,
      borderLeftWidth: cs.borderLeftWidth,
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      letterSpacing: cs.letterSpacing,
      lineHeight,
      boxSizing: cs.boxSizing as React.CSSProperties["boxSizing"],
      ...(style?.paddingRight !== undefined
        ? { clipPath: `inset(0 ${cs.paddingRight} 0 0)` }
        : {}),
    });
  }, [useHighlightLayer, displayValue, className, style]);

  // After `i:x` → `{{i:x}}`, put the caret back after `x` (before `}}`).
  useLayoutEffect(() => {
    const pos = pendingCaretRef.current;
    const el = inputRef.current;
    if (pos == null || !el || document.activeElement !== el) {
      return;
    }
    pendingCaretRef.current = null;
    el.setSelectionRange(pos, pos);
  }, [displayValue]);

  const commit = (next: string) => {
    onCommit(next);
  };

  const beginTokenEdit = (nextDraft: string) => {
    setTokenEdit(true);
    setDraft(nextDraft);
    onDraftChange?.(nextDraft);
  };

  const showSpanTip = (span: TokenFieldSpan, el: HTMLElement) => {
    const tip = span.tooltip?.trim();
    if (!tip) {
      return;
    }
    const spanRect = el.getBoundingClientRect();
    setHoverTip({
      text: tip,
      left: spanRect.left,
      top: spanRect.bottom + 4,
    });
  };

  return (
    <div
      ref={rootRef}
      className={`token-field${showPreview ? " is-preview" : ""}${
        tokenEdit ? " is-token-edit" : ""
      }${useHighlightLayer ? " has-highlights" : ""}`}
    >
      {useHighlightLayer ? (
        <div className="token-field-backdrop" style={mirrorStyle} aria-hidden>
          {renderHighlighted(
            displayValue,
            highlightSpans,
            showSpanTip,
            () => setHoverTip(null),
            () => inputRef.current?.focus(),
          )}
        </div>
      ) : null}
      {hoverTip ? createPortal(
        <div
          className="token-hover-tip"
          style={{ left: hoverTip.left, top: hoverTip.top }}
          role="tooltip"
        >
          {hoverTip.text}
        </div>,
        document.body,
      ) : null}
      <input
        {...rest}
        ref={inputRef}
        style={style}
        className={[
          className,
          "token-field-input",
          showPreview ? "is-token-preview" : "",
          useHighlightLayer ? "is-highlight-overlay" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        value={displayValue}
        onChange={e => {
          const next = e.target.value;
          if (tokenMode === "resolved") {
            // Any edit in telescope leaves resolved mirror for token edit mode.
            onEditFromTelescope?.();
          }
          if (showPreview) {
            if (tokenMode === "sandbox") {
              // Sandbox edits the resolved literal; YAML tokens stay untouched.
              beginTokenEdit(next);
              return;
            }
            // First keystroke/paste: swap to token template (key consumed).
            const template = enterEditStringBuffer(
              preview?.text ?? "",
              next,
              value,
            );
            beginTokenEdit(template);
            return;
          }
          if (tokenMode === "sandbox") {
            setDraft(next);
            onDraftChange?.(next);
            return;
          }
          const caret = e.target.selectionStart ?? next.length;
          const wrapped = wrapTypedTokenAtCursor(next, caret);
          if (wrapped.text !== next) {
            // Stay on the {{…}} template. Resolved preview waits until blur,
            // so finishing `r:uuid` does not swap in the generated value.
            pendingCaretRef.current = wrapped.cursor;
            setTokenEdit(true);
          }
          setDraft(wrapped.text);
          onDraftChange?.(wrapped.text);
        }}
        onFocus={e => {
          focusedRef.current = true;
          setFocused(true);
          setHoverTip(null);
          onFocus?.(e);
        }}
        onBlur={() => {
          focusedRef.current = false;
          setFocused(false);
          if (showPreview) {
            // No edits — keep stored token template.
            setTokenEdit(false);
            return;
          }
          commit(draft);
          setTokenEdit(false);
        }}
        onKeyDown={e => {
          onKeyDown?.(e);
          if (e.defaultPrevented) {
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            if (!showPreview) {
              commit(draft);
            }
            e.currentTarget.blur();
          }
        }}
      />
    </div>
  );
};

export default TokenFieldInput;
