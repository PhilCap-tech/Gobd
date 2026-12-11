"use client";

import { useEffect, useState } from "react";

/** Sichtbarer Hinweis in der befristeten Nur-Lese-Ansicht (Marker-Cookie `gobd_preview_ro`). */
export function PreviewBanner() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    setActive(document.cookie.split(";").some((part) => part.trim() === "gobd_preview_ro=1"));
  }, []);
  if (!active) return null;
  return (
    <div
      role="status"
      style={{ position: "sticky", top: 0, zIndex: 1000, background: "#7a1f1f", color: "#fff", padding: "8px 16px", textAlign: "center", fontSize: 14 }}
    >
      Testansicht – nur lesen.{" "}
      <a href="/api/preview/ende" style={{ color: "#fff", textDecoration: "underline" }}>
        Ansicht beenden
      </a>
    </div>
  );
}
