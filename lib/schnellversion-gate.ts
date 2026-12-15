import { notFound } from "next/navigation";
import { schnellversionOffered } from "@/lib/schnellversion-flag";

/** Flag aus: 404. Der 50/50-Test ist beendet (Philip 15.12.): die Schnellversion ist für alle offen, kein Arm entscheidet mehr. */
export async function requireSchnellversionTest(): Promise<void> {
  if (!schnellversionOffered()) notFound();
}
