import React, { useEffect, useState } from "react";
import { useReduceMotion } from "../shared/reduceMotion";

const EXIT_MS = 120;

type PresenceProps = {
  open: boolean;
  rise?: boolean;
  className?: string;
  children: React.ReactElement<{ className?: string }>;
};

/**
 * Keep a node mounted through a short exit fade.
 * Clones the child so portal menus keep their own positioning.
 */
const Presence: React.FC<PresenceProps> = ({
  open,
  rise = true,
  className,
  children,
}) => {
  const reduce = useReduceMotion();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      if (reduce) {
        setVisible(true);
        return;
      }
      setVisible(false);
      const frame = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    setVisible(false);
    if (reduce) {
      setMounted(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, reduce]);

  if (!mounted) {
    return null;
  }

  const childClass = typeof children.props.className === "string" ? children.props.className : "";
  return React.cloneElement(children, {
    className: [
      childClass,
      rise ? "mmt-popup" : "mmt-fade-pane",
      visible ? "is-in" : "is-out",
      className,
    ].filter(Boolean).join(" "),
  });
};

export default Presence;
