/**
 * Owner fast path of the draft routes: the logged-in email owns the company,
 * checked against the company's owner field (userEmail), never against the draft key.
 * Only a confirmed "yes" is kept, for 30 s (same bound as the membership cache).
 * "No" and "company unknown" are never kept. Every write of a company row on this
 * instance clears it (clearEntityOwnerCache in lib/store.ts).
 */
import { entityOwnedByEmail, type Entity } from "@/lib/entities";

export const ENTITY_OWNER_TTL_MS = 30_000;
const MAX_ENTRIES = 500;
const confirmed = new Map<string, number>();
/** Raised on every clear, so a read that started before a write cannot store its old answer. */
let generation = 0;

function key(entityId: string, email: string): string {
  return entityId.trim() + "\n" + email.trim().toLowerCase();
}

export function clearEntityOwnerCache(): void {
  confirmed.clear();
  generation += 1;
}

export function entityOwnerCacheSize(): number {
  return confirmed.size;
}

/**
 * True only when the stored company names this email as owner.
 * load: reads the company (may throw a Sheets outage; the caller answers 503).
 */
export async function sessionOwnsEntity(
  entityId: string,
  email: string,
  load: (entityId: string) => Promise<Entity | null>,
): Promise<boolean> {
  const id = entityId.trim();
  if (!id || !email.trim()) return false;
  const k = key(id, email);
  const at = confirmed.get(k);
  if (at !== undefined && Date.now() - at < ENTITY_OWNER_TTL_MS) return true;
  const started = generation;
  const entity = await load(id);
  const owns = Boolean(entity && entityOwnedByEmail(entity, email));
  if (started === generation) {
    if (owns) {
      if (confirmed.size >= MAX_ENTRIES) confirmed.clear();
      confirmed.set(k, Date.now());
    } else {
      confirmed.delete(k);
    }
  }
  return owns;
}
