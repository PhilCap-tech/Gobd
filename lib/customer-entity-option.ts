import { firstQueryValue } from "@/lib/query";

/** Query `entity_id` als Option für resolveStripeCustomerForEmail. Leer = ohne Angabe. */
export function entityOptions(value: string | string[] | undefined): { entityId?: string } {
  const entityId = firstQueryValue(value)?.trim() ?? "";
  return entityId ? { entityId } : {};
}
