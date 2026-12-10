"use client";

import { useEffect, useState } from "react";

/**
 * Countdown der 60-s-Mailsperre. `start(seconds)` beginnt; `seconds` zählt
 * sekündlich herunter und ist 0, wenn wieder gesendet werden darf.
 */
export function useLoginCooldown(): {
  seconds: number;
  start: (seconds: number) => void;
} {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) {
        clearInterval(timer);
        setEndsAt(null);
      }
    };
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const seconds = endsAt === null ? 0 : Math.min(60, Math.max(0, Math.ceil((endsAt - now) / 1000)));
  return {
    seconds,
    start: (value: number) => {
      const clamped = Math.min(60, Math.max(1, Math.floor(value)));
      setNow(Date.now());
      setEndsAt(Date.now() + clamped * 1000);
    },
  };
}
