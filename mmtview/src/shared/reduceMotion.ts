import { useEffect, useState } from "react";

const REDUCE_CLASS = "mmt-reduce-motion";
const VSCODE_REDUCE_CLASS = "vscode-reduce-motion";

export function reduceMotionFromSignals(
  bodyHasVscodeReduce: boolean,
  mediaMatches: boolean,
): boolean {
  return bodyHasVscodeReduce || mediaMatches;
}

function mediaPrefersReduce(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function bodyPrefersReduce(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return document.body?.classList.contains(VSCODE_REDUCE_CLASS) === true;
}

export function prefersReduceMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.classList.contains(REDUCE_CLASS)) {
    return true;
  }
  return reduceMotionFromSignals(bodyPrefersReduce(), mediaPrefersReduce());
}

export function syncReduceMotionClass(): boolean {
  const reduce = reduceMotionFromSignals(bodyPrefersReduce(), mediaPrefersReduce());
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle(REDUCE_CLASS, reduce);
  }
  return reduce;
}

export function initReduceMotion(): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }
  syncReduceMotionClass();
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const onMedia = () => {
    syncReduceMotionClass();
  };
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", onMedia);
  } else {
    media.addListener(onMedia);
  }
  if (document.body) {
    const observer = new MutationObserver(() => {
      syncReduceMotionClass();
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }
}

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(() => prefersReduceMotion());

  useEffect(() => {
    const update = () => {
      setReduce(syncReduceMotionClass());
    };
    update();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", update);
    } else {
      media.addListener(update);
    }
    const observer = new MutationObserver(update);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      if (typeof media.removeEventListener === "function") {
        media.removeEventListener("change", update);
      } else {
        media.removeListener(update);
      }
      observer.disconnect();
    };
  }, []);

  return reduce;
}
