"use client";

import type { ReactNode } from "react";
import { trackFirstPdfDownload, type FunnelProduct } from "@/lib/tracking";

export function FunnelPdfLink({
  href,
  className,
  docKey,
  product = "unbekannt",
  context,
  children,
}: {
  href: string;
  className?: string;
  docKey: string;
  product?: FunnelProduct;
  context?: string;
  children: ReactNode;
}) {
  return (
    <a
      className={className}
      href={href}
      onClick={() => {
        trackFirstPdfDownload({ docKey, product, context });
      }}
    >
      {children}
    </a>
  );
}
