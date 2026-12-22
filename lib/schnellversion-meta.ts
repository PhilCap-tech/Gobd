import type { Metadata } from "next";
import { schnellversionOffered } from "@/lib/schnellversion-flag";

type FlagEnv = Record<string, string | undefined>;

/** Gleicher Titel wie die 404-Seite, solange die Schnellversion nicht angeboten wird. */
export const SV_HIDDEN_TITLE = "Seite nicht gefunden";

export function schnellversionPageMetadata(
  title: Metadata["title"],
  env: FlagEnv = process.env,
  description?: string,
): Metadata {
  if (!schnellversionOffered(env)) {
    return { title: SV_HIDDEN_TITLE, robots: { index: false, follow: false } };
  }
  return {
    title,
    ...(description ? { description } : {}),
    robots: { index: false, follow: false },
  };
}
