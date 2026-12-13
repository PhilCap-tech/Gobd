"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { CampaignLink } from "@/components/campaign-link";

export type SiteMenuItem = { href: string; label: string };

/**
 * Menü für schmale Bildschirme (bis 800 px). Dort blendet die Kopfzeile ihre
 * Links aus; dieser Knopf öffnet sie als Liste. Am Desktop bleibt er unsichtbar.
 * Schließt bei Klick auf einen Eintrag, bei Escape, beim Seitenwechsel und beim
 * Klick daneben. Der Eintrag zur Erstellung läuft wie in der Kopfzeile über
 * CampaignLink, damit Kampagnenparameter und Zählung gleich bleiben.
 */
export function SiteMenu({
  items,
  cta,
}: {
  items: readonly SiteMenuItem[];
  cta?: SiteMenuItem | null;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onPointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (items.length === 0 && !cta) return null;
  const close = () => setOpen(false);
  return (
    <div className="site-menu" ref={root}>
      <button
        type="button"
        className="site-menu-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="site-menu-icon" aria-hidden="true" />
        Menü
      </button>
      <nav id={panelId} className="site-menu-panel" aria-label="Menü" hidden={!open}>
        <ul>
          {items.map((item) => (
            <li key={item.href + item.label}>
              {item.href.startsWith("/") ? (
                <Link href={item.href} onClick={close}>
                  {item.label}
                </Link>
              ) : (
                <a href={item.href} onClick={close}>
                  {item.label}
                </a>
              )}
            </li>
          ))}
        </ul>
        {cta ? (
          <div onClick={close}>
            <CampaignLink className="btn" cta="header_checkout" href={cta.href}>
              {cta.label}
            </CampaignLink>
          </div>
        ) : null}
      </nav>
    </div>
  );
}
