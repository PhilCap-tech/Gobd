"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * Kopfzeile der Startseite (Philip 15.12.): „Anmelden“ für Besucher ohne Sitzung, „Mein Konto“ mit Sitzung.
 * Die Seite bleibt statisch und für alle gleich zwischengespeichert: Server und erster Aufruf zeigen „Anmelden“,
 * danach fragt der Browser /api/auth/session (no-store, nur „ja/nein“, keine Adresse) und wechselt bei Sitzung.
 * Beide Ziele sind /account; ohne Sitzung leitet die Kontoseite wie bisher zur Anmeldung.
 */
export const KONTO_NAV_LOGGED_OUT = "Anmelden";
export const KONTO_NAV_LOGGED_IN = "Mein Konto";

export function KontoNavLink() {
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { ok?: boolean } | null) => {
        if (active && data?.ok === true) setLoggedIn(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return <Link href="/account">{loggedIn ? KONTO_NAV_LOGGED_IN : KONTO_NAV_LOGGED_OUT}</Link>;
}
