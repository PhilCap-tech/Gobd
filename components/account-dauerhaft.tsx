import Link from "next/link";
import {
  aktivVonGesamt,
  DAUERHAFT_KARTE,
  MITWIRKENDE_KARTE,
  type MitwirkendeKarteItem,
} from "@/lib/dauerhaft-karte";
import { firmaEditPath } from "@/lib/documents";
import { moduleSummary } from "@/lib/membership-summary";

/** Buchungskarte oben im Konto. Nur mit Flag, nur für die Inhaber:in (siehe lib/dauerhaft-karte.ts). */
export function AccountDauerhaftCard({ checkoutHref }: { checkoutHref: string }) {
  return (
    <section className="pay-card" id="zahlung" aria-labelledby="zahlung-heading">
      <div className="pay-grid">
        <div>
          <p className="pay-kicker">{DAUERHAFT_KARTE.kicker}</p>
          <h2 id="zahlung-heading">{DAUERHAFT_KARTE.title}</h2>
          <p className="prose pay-intro">{DAUERHAFT_KARTE.intro}</p>
          <ul className="pay-list">
            {DAUERHAFT_KARTE.list.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="pay-note">{DAUERHAFT_KARTE.note}</p>
        </div>
        <div className="pay-box">
          <p className="pay-name">{DAUERHAFT_KARTE.packageName}</p>
          <p className="pay-price">{DAUERHAFT_KARTE.price}</p>
          <p className="pay-price-sub">{DAUERHAFT_KARTE.priceSub}</p>
          <Link className="btn" href={checkoutHref} data-dauerhaft-checkout>
            {DAUERHAFT_KARTE.button}
          </Link>
          <p className="pay-secure">{DAUERHAFT_KARTE.secure}</p>
        </div>
      </div>
    </section>
  );
}

/** Mitwirkende der Firma: echte Mitgliedschaften (aktiv und eingeladen), Verwaltung wie bisher unter /account/firma/<id>. */
export function AccountMitwirkendeCard({
  entityId,
  members,
}: {
  entityId: string;
  /** null: Liste nicht lesbar. */
  members: readonly MitwirkendeKarteItem[] | null;
}) {
  const allActive = members !== null && members.length > 0 && members.every((m) => m.status === "active");
  return (
    <section className="card account-mitwirkende" aria-labelledby="mitwirkende-konto-heading">
      <div className="pay-head">
        <h2 id="mitwirkende-konto-heading">{MITWIRKENDE_KARTE.title}</h2>
        {members && members.length > 0 ? (
          <span className={allActive ? "pay-status ok" : "pay-status"}>{aktivVonGesamt(members)}</span>
        ) : null}
      </div>
      <p className="prose">{MITWIRKENDE_KARTE.intro}</p>
      {members === null ? (
        <p className="error">{MITWIRKENDE_KARTE.unavailable}</p>
      ) : members.length === 0 ? null : (
        <ul className="member-list">
          {members.map((item) => (
            <li key={item.membershipId}>
              <span>
                {item.memberEmail} <span className="meta">· {moduleSummary(item.moduleIds)}</span>
              </span>
              <span className={item.status === "active" ? "pay-status ok" : "pay-status"}>
                {item.status === "active" ? MITWIRKENDE_KARTE.statusActive : MITWIRKENDE_KARTE.statusInvited}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <Link className="btn ghost" href={`${firmaEditPath(entityId)}#mitwirkende-heading`}>
          {MITWIRKENDE_KARTE.manage}
        </Link>
      </div>
    </section>
  );
}
