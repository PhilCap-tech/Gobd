"use client";

import { useEffect, useState, type ReactNode } from "react";
import home from "@/app/home.module.css";
import {
  MV_LOCK,
  MV_NEXT,
  MV_PREV,
  MV_SIDE_TITLE,
  MV_URLBAR,
  mvPageLine,
} from "@/lib/muster-viewer-copy";

export type MusterViewerPage = { id: string; title: string; content: ReactNode };

/**
 * Muster im Browser, Seite für Seite. Alle Seiten stehen im HTML; der Browser zeigt eine.
 * Wasserzeichen als CSS-Overlay über dem Seitenbereich. Kein Download, kein PDF, kein Link auf eine Datei.
 * Ein Anker wie #m02 öffnet die Seite „modul-m02“.
 */
export function MusterViewer({ pages }: { pages: MusterViewerPage[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const wanted = pages.findIndex((page) => page.id === hash || page.id === `modul-${hash}`);
    if (wanted >= 0) setIndex(wanted);
  }, [pages]);

  const last = pages.length - 1;
  return (
    <div className={home.mvViewer}>
      <div className={home.mvBar} aria-hidden="true">
        <i className={home.mvDot} />
        <i className={home.mvDot} />
        <i className={home.mvDot} />
        <span className={home.mvUrl}>{MV_URLBAR}</span>
      </div>
      <div className={home.mvBody}>
        <nav className={home.mvSide} aria-label={MV_SIDE_TITLE}>
          <b>{MV_SIDE_TITLE}</b>
          {pages.map((page, i) => (
            <button
              type="button"
              key={page.id}
              className={i === index ? `${home.mvSideItem} ${home.mvSideOn}` : home.mvSideItem}
              aria-current={i === index ? "page" : undefined}
              onClick={() => setIndex(i)}
            >
              {page.title}
            </button>
          ))}
        </nav>
        <div className={home.mvPageWrap}>
          <div className={home.mvScroll}>
            {pages.map((page, i) => (
              <article key={page.id} className={home.mvPage} hidden={i !== index} aria-label={page.title}>
                {page.content}
              </article>
            ))}
          </div>
          <div className={home.mvMark} aria-hidden="true" />
        </div>
      </div>
      <div className={home.mvNav}>
        <button type="button" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}>
          {MV_PREV}
        </button>
        <span className={home.mvPg}>{mvPageLine(index + 1)}</span>
        <button type="button" onClick={() => setIndex((value) => Math.min(last, value + 1))} disabled={index === last}>
          {MV_NEXT}
        </button>
        <span className={home.mvLock}>{MV_LOCK}</span>
      </div>
    </div>
  );
}
