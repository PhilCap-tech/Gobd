"use client";

import { useEffect } from "react";

/**
 * Springt nach dem Laden zur Angabe aus dem Link (#check-bargeld, #KA01-system …)
 * und setzt den Fokus dorthin. Ohne passendes Element bleibt die Seite, wie sie ist.
 */
export function AnkerSprung({ aktiv }: { aktiv: unknown }) {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (!id) return;
    const versuch = (rest: number) => {
      const node =
        document.getElementById(id) ??
        document.getElementById("angabe-" + id) ??
        document.getElementById("a01-" + id.replace(/^A01-/, ""));
      if (!node) {
        if (rest > 0) window.setTimeout(() => versuch(rest - 1), 150);
        return;
      }
      node.scrollIntoView({ block: "center" });
      const fokus = node.matches("input, select, textarea, button")
        ? node
        : node.querySelector<HTMLElement>("input, select, textarea, button");
      if (fokus instanceof HTMLElement) fokus.focus({ preventScroll: true });
      else if (node instanceof HTMLElement) {
        if (!node.hasAttribute("tabindex")) node.setAttribute("tabindex", "-1");
        node.focus({ preventScroll: true });
      }
    };
    const timer = window.setTimeout(() => versuch(10), 50);
    return () => window.clearTimeout(timer);
  }, [aktiv]);
  return null;
}
