import React, { useEffect, useRef, useState } from "react";
import { useReduceMotion } from "../shared/reduceMotion";

type FadePaneProps = {
  /** When this changes, current content fades out, then the new content fades in. */
  paneKey: string;
  className?: string;
  children: React.ReactNode;
  /** Fade-out / fade-in duration (ms) each. Defaults to the shared base token (120). */
  durationMs?: number;
};

const DEFAULT_FADE_MS = 120;

/**
 * Fade-out → swap → fade-in for tab panels.
 * Previous content stays mounted through fade-out; parent `.apitest-pane-fill`
 * pins height so swaps do not jump.
 *
 * Interruptions (Strict Mode remount, rapid key changes) restore opacity so the
 * pane never stays stuck invisible after a cancelled fade-in.
 */
const FadePane: React.FC<FadePaneProps> = ({
  paneKey,
  className,
  children,
  durationMs = DEFAULT_FADE_MS,
}) => {
  const reduce = useReduceMotion();
  const fadeMs = reduce ? 0 : durationMs;
  const childrenRef = useRef(children);
  childrenRef.current = children;

  const renderedKeyRef = useRef(paneKey);
  const [rendered, setRendered] = useState(children);
  const [visible, setVisible] = useState(true);

  // Same-key updates stay live; do not overwrite mid-fade.
  useEffect(() => {
    if (paneKey !== renderedKeyRef.current) {
      return;
    }
    setRendered(children);
  }, [children, paneKey]);

  useEffect(() => {
    if (paneKey === renderedKeyRef.current) {
      return;
    }

    if (fadeMs <= 0) {
      renderedKeyRef.current = paneKey;
      setRendered(childrenRef.current);
      setVisible(true);
      return;
    }

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    setVisible(false);

    const fadeOutTimer = window.setTimeout(() => {
      if (cancelled) {
        return;
      }
      renderedKeyRef.current = paneKey;
      setRendered(childrenRef.current);
      // Paint opacity 0 before fading in.
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          // Always reveal after swap. If a newer transition owns the pane it
          // will hide again; never leave opacity 0 after content was replaced.
          setVisible(true);
        });
      });
    }, fadeMs);

    return () => {
      cancelled = true;
      window.clearTimeout(fadeOutTimer);
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      // Interrupted mid-fade: restore opacity (old or already-swapped content).
      setVisible(true);
    };
  }, [paneKey, fadeMs]);

  return (
    <div
      className={[
        "mmt-fade-pane",
        "apitest-fade-pane",
        visible ? "is-in" : "is-out",
        className,
      ].filter(Boolean).join(" ")}
    >
      {rendered}
    </div>
  );
};

export default FadePane;
