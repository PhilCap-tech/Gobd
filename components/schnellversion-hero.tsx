"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import home from "@/app/home.module.css";
import type { SvArm } from "@/lib/schnellversion-assign";
import { onConsentChange, postSvEvent, postSvVisit, syncSvArm } from "@/components/schnellversion-browser";

/**
 * Button der Schnellversion-Kachel. Unverändert zur bisherigen Logik: Zuteilung und
 * Ereignisse nur nach Einwilligung (kein Cookie, kein Ereignis vorher). Der 50/50-Test ist beendet
 * (Philip 15.12.): der Button steht immer da, sobald das Angebot eingeschaltet ist, unabhängig vom Arm.
 * Die Buttons der Kacheln „Einmalig“ und „Dauerhaft“ liegen in einem Element mit data-sv-start (bisher: der Fragebogen-Button im Hero).
 */
export function SchnellversionKachelCta({ label, enabled }: { label: string; enabled: boolean }) {
  return enabled ? <KachelCta label={label} /> : null;
}

function KachelCta({ label }: { label: string }) {
  const armRef = useRef<SvArm | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    function sync() {
      const next = syncSvArm();
      armRef.current = next;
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

  return (
    <Link
      className={`btn ${home.btnOnDark} ${home.l3TierBtn}`}
      href="/schnellversion"
      onClick={() => {
        if (armRef.current) void postSvEvent({ name: "sv_click", arm: armRef.current });
      }}
    >
      {label}
    </Link>
  );
}
