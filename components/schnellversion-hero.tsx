"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import home from "@/app/home.module.css";
import { onConsentChange, postSvEvent, postSvVisit, syncSvArm } from "@/components/schnellversion-browser";
import type { SvArm } from "@/lib/schnellversion-assign";

/**
 * Button der Schnellversion-Kachel. Unverändert zur bisherigen Logik: Zuteilung und
 * Ereignisse nur nach Einwilligung (kein Cookie, kein Ereignis vorher). Den Button zeigt nur
 * der Testarm; die Seite /schnellversion leitet alle anderen zurück auf die Startseite.
 * Die Buttons der Kacheln „Einmalig“ und „Dauerhaft“ liegen in einem Element mit data-sv-start (bisher: der Fragebogen-Button im Hero).
 */
export function SchnellversionKachelCta({ label, enabled }: { label: string; enabled: boolean }) {
  return enabled ? <KachelCta label={label} /> : null;
}

function KachelCta({ label }: { label: string }) {
  const [arm, setArm] = useState<SvArm | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    function sync() {
      const next = syncSvArm();
      setArm(next);
      if (!next || sent.current) return;
      sent.current = true;
      void postSvEvent({ name: "sv_home_view", arm: next });
      if (next === "test") void postSvEvent({ name: "sv_block_view", arm: next });
    }
    sync();
    void postSvVisit();
    return onConsentChange(sync);
  }, []);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as Element | null;
      if (!target?.closest("a") || !target.closest("[data-sv-start]")) return;
      const current = syncSvArm();
      if (!current) return;
      void postSvEvent({ name: "fragebogen_start", arm: current });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (arm !== "test") return null;
  return (
    <Link
      className={`btn ${home.btnOnDark} ${home.l3TierBtn}`}
      href="/schnellversion"
      onClick={() => {
        void postSvEvent({ name: "sv_click", arm: "test" });
      }}
    >
      {label}
    </Link>
  );
}
