"use client";

import Link from "next/link";
import { useEffect } from "react";
import home from "@/app/home.module.css";
import { clearLegacySvArmCookie, postSvVisit } from "@/components/schnellversion-browser";

/**
 * Button der Schnellversion-Kachel. Der 50/50-A/B-Test (sv49_arm) ist beendet:
 * der Button steht immer da, sobald das Angebot eingeschaltet ist. Ein eventuell
 * noch vorhandenes Alt-Cookie sv49_arm wird beim Aufruf entfernt.
 */
export function SchnellversionKachelCta({ label, enabled }: { label: string; enabled: boolean }) {
  return enabled ? <KachelCta label={label} /> : null;
}

function KachelCta({ label }: { label: string }) {
  useEffect(() => {
    clearLegacySvArmCookie();
    void postSvVisit();
  }, []);

  return (
    <Link className={`btn ${home.btnOnDark} ${home.l3TierBtn}`} href="/schnellversion">
      {label}
    </Link>
  );
}
