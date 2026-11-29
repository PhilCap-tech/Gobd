import { NextResponse } from "next/server";
import { acquireLoeschlaufLock } from "@/lib/loeschlauf-lock";
import { logError } from "@/lib/log-error";
import { measureRetentionMode } from "@/lib/measure-retention";
import { logMeasureRetention } from "@/lib/measure-retention-run";
import { handleRetentionCron, RETENTION_HEADERS } from "@/lib/retention-http";
import { runScheduledSvPurge, schnellversionPurgeEnabled } from "@/lib/schnellversion-purge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Löschlauf v3 (täglich per Vercel Cron). Bearer CRON_SECRET. `?modus=trockenlauf` zählt nur,
 * auch für die Zählung und die Schnellversion.
 * Zählungs-Löschlauf und SV-Purge laufen nur mit der Löschlauf-Sperre (lib/loeschlauf-lock.ts).
 * Ein zweiter Aufruf innerhalb der Sperrzeit schreibt eine Logzeile und löscht dort nichts.
 */
export async function GET(request: Request) {
  const result = await handleRetentionCron(request);
  if (result.status === 401) {
    return NextResponse.json(result.body, { status: result.status, headers: RETENTION_HEADERS });
  }
  const dryRun = new URL(request.url).searchParams.get("modus") === "trockenlauf";
  // Ein Trockenlauf löscht nie und braucht deshalb keine Sperre.
  let lock: "acquired" | "busy" | "dry" = "dry";
  if (!dryRun) {
    try {
      lock = await acquireLoeschlaufLock();
    } catch (error) {
      logError("[loeschlauf] Sperre", error);
      lock = "busy";
    }
  }
  if (lock === "busy") {
    console.info("[loeschlauf] Sperre aktiv: Zählung und Schnellversion übersprungen, nichts gelöscht");
    return NextResponse.json(result.body, { status: result.status, headers: RETENTION_HEADERS });
  }
  if (result.status === 200) {
    const envMode = measureRetentionMode();
    await logMeasureRetention(new Date(), dryRun && envMode !== "off" ? "dry-run" : envMode);
  }
  if (schnellversionPurgeEnabled()) {
    // Trockenlauf löscht auch bei SCHNELLVERSION_49_PURGE=1 nichts, nur Zähler ins Log.
    try {
      const sv = await runScheduledSvPurge(new Date(), process.env, undefined, { dryRun });
      // Zähler und Datumsgrenzen, keine IDs. Trockenlauf setzt visitsDeleted/deleted immer auf 0.
      if (sv) console.info("[loeschlauf] Schnellversion", JSON.stringify(sv));
    } catch (error) {
      logError("[loeschlauf] Schnellversion", error);
    }
  }
  return NextResponse.json(result.body, { status: result.status, headers: RETENTION_HEADERS });
}
