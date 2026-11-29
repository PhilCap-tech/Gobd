"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { normalizePath, type VerweildauerSource } from "@/lib/verweildauer";
import {
  currentScrollDepth,
  flushVerweildauerView,
  isVerweildauerWebdriver,
  noteVerweildauerScroll,
  releaseVerweildauerView,
  resolveTabSource,
  startVerweildauerView,
} from "@/lib/verweildauer-client";

function tabSource(): VerweildauerSource {
  return resolveTabSource({
    search: typeof window === "undefined" ? "" : window.location.search,
    referrer: typeof document === "undefined" ? "" : document.referrer,
  });
}

function noteScroll(): void {
  if (typeof window === "undefined") return;
  noteVerweildauerScroll(currentScrollDepth(window));
}

/**
 * Cookieless page-view beacon. Runs without consent because it uses no
 * cookies, no localStorage and no fingerprint. One beacon per page view
 * on pagehide, a hidden tab, or a client-side route change.
 */
export function VerweildauerBeacon() {
  const pathname = usePathname() || "/";

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isVerweildauerWebdriver(navigator)) return;

    const source = tabSource();
    startVerweildauerView(normalizePath(pathname), currentScrollDepth(window));
    noteScroll();

    const onScroll = () => {
      noteScroll();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        noteScroll();
        flushVerweildauerView({ source });
      }
    };
    const onPageHide = () => {
      noteScroll();
      flushVerweildauerView({ source });
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      startVerweildauerView(normalizePath(pathname), currentScrollDepth(window));
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      releaseVerweildauerView({ source });
    };
  }, [pathname]);

  return null;
}
