"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { pathGroup, type VerweildauerSource } from "@/lib/verweildauer";
import {
  currentScrollDepth,
  flushVerweildauerView,
  isVerweildauerWebdriver,
  noteVerweildauerScroll,
  releaseVerweildauerView,
  resolvePageSource,
  shouldSkipVerweildauerSend,
  startVerweildauerView,
} from "@/lib/verweildauer-client";

function pageSource(): VerweildauerSource {
  return resolvePageSource({
    search: typeof window === "undefined" ? "" : window.location.search,
    referrer: typeof document === "undefined" ? "" : document.referrer,
  });
}

function noteScroll(): void {
  if (typeof window === "undefined") return;
  noteVerweildauerScroll(currentScrollDepth(window));
}

/**
 * Cookieless page-view measurement. Runs without consent because it uses
 * no cookies, no localStorage, no sessionStorage and no fingerprint.
 * One request per page view on pagehide, a hidden tab, or a client-side
 * route change. Source class lives only in page memory for this load.
 */
export function VerweildauerBeacon() {
  const pathname = usePathname() || "/";

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isVerweildauerWebdriver(navigator)) return;
    if (
      shouldSkipVerweildauerSend({
        search: window.location.search,
        referrer: document.referrer,
      })
    ) {
      return;
    }

    const source = pageSource();
    startVerweildauerView(pathGroup(pathname), currentScrollDepth(window));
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
      startVerweildauerView(pathGroup(pathname), currentScrollDepth(window));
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
