/**
 * Sperre für /api/cron/loeschlauf: Zählungs-Löschlauf und SV-Purge laufen
 * nie in zwei Aufrufen gleichzeitig. Beide löschen Sheet-Zeilen nach Index.
 *
 * Ein Zeitfenster (TTL) pro Sperre. Die Sperre ist ein exklusiv angelegter
 * Marker (lib/blob-marker.ts: Blob `allowOverwrite: false`, Datei `wx`).
 * Der Marker des vorigen Fensters zählt mit, solange er jünger als die TTL
 * ist. Ein zweiter Aufruf in dieser Zeit erhält "busy" und löscht nichts.
 * Kein neuer Dienst, keine neue Env. Marker enthalten nur die Startzeit.
 * Checks (npm lifecycle check:/prebuild/build) nutzen eine Sperre im Speicher.
 */
import { createMarker, readMarker } from "@/lib/blob-marker";
import { automatedRunForbidsLiveWrites } from "@/lib/live-write-guard";

/** Cron maxDuration ist 60 s. 10 Minuten lassen viel Abstand. */
export const LOESCHLAUF_LOCK_TTL_MS = 10 * 60 * 1000;
export const LOESCHLAUF_LOCK_PREFIX = "loeschlauf-lock";

export type LoeschlaufLockIo = {
  create(key: string, body: string): Promise<"created" | "exists">;
  read(key: string): Promise<string | null>;
};

let override: LoeschlaufLockIo | null = null;
const memory = new Map<string, string>();

const memoryIo: LoeschlaufLockIo = {
  async create(key, body) {
    if (memory.has(key)) return "exists";
    memory.set(key, body);
    return "created";
  },
  async read(key) {
    return memory.get(key) ?? null;
  },
};

const markerIo: LoeschlaufLockIo = {
  create: (key, body) => createMarker(LOESCHLAUF_LOCK_PREFIX, key, body),
  read: (key) => readMarker(LOESCHLAUF_LOCK_PREFIX, key),
};

/** Checks only. `null` restores the default. */
export function setLoeschlaufLockIoForTest(next: LoeschlaufLockIo | null): void {
  override = next;
  memory.clear();
}

function lockIo(): LoeschlaufLockIo {
  if (override) return override;
  return automatedRunForbidsLiveWrites() ? memoryIo : markerIo;
}

function startedAt(body: string | null): number | null {
  if (!body) return null;
  try {
    const at = Date.parse(String((JSON.parse(body) as { at?: unknown }).at ?? ""));
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
}

/**
 * "acquired": dieser Aufruf darf löschen. "busy": ein anderer Aufruf hält die
 * Sperre. Fehler beim Speicher werfen; der Aufrufer behandelt das wie "busy".
 */
export async function acquireLoeschlaufLock(now: Date = new Date()): Promise<"acquired" | "busy"> {
  const io = lockIo();
  const time = now.getTime();
  const slot = Math.floor(time / LOESCHLAUF_LOCK_TTL_MS);
  if ((await io.create(`slot:${slot}`, JSON.stringify({ at: now.toISOString() }))) === "exists") return "busy";
  const raw = await io.read(`slot:${slot - 1}`);
  if (raw == null) return "acquired";
  const previous = startedAt(raw);
  // Unlesbarer Vorgänger: sicherheitshalber belegt.
  if (previous === null) return "busy";
  return time - previous < LOESCHLAUF_LOCK_TTL_MS ? "busy" : "acquired";
}
