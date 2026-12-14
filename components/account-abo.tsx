import Link from "next/link";
import { MAX_ENTITIES_PER_ACCOUNT } from "@/lib/entities";
import type { LifecycleNotice } from "@/lib/kuendigung";
import { ACCOUNT_PAID_CTA_LABEL, GELD_ZURUECK_MICRO } from "@/lib/offer-copy";
import {
  MONTHLY_EUR,
  MONTHLY_GROSS_LABEL,
  SETUP_EUR,
  SETUP_GROSS_LABEL,
} from "@/lib/pricing";
import { accountBillingPath } from "@/lib/stripe";

export { ACCOUNT_PAID_CTA_LABEL };

export function AccountPaidActions() {
  return (
    <div className="actions" style={{ marginTop: 12 }}>
      <Link className="btn" href="/checkout">
        {ACCOUNT_PAID_CTA_LABEL}
      </Link>
      <Link className="btn ghost" href="/readiness">
        Readiness-Ergebnis erneut ansehen
      </Link>
    </div>
  );
}

export function AccountUpgradeCard({
  compact = false,
  headingId = "upgrade-heading",
}: {
  compact?: boolean;
  headingId?: string;
}) {
  return (
    <section className="card account-panel" aria-labelledby={headingId}>
      <h2 id={headingId}>
        {compact
          ? "Volle Verfahrensdokumentation"
          : "Ihr Readiness-Ergebnis ist da — die volle Verfahrensdokumentation fehlt noch"}
      </h2>
      {compact ? (
        <p className="prose">
          Der Leitfaden bleibt die kostenlose Arbeitshilfe. Die bezahlte Version
          ist der geführte Entwurf nach Checkout.
        </p>
      ) : (
        <>
          <p className="prose">
            Der Leitfaden zeigt Lücken. Die bezahlte Version liefert geführtes
            PDF plus Offene-Punkte-Liste und Login zum Nachpflegen ({SETUP_EUR}{" "}
            € netto / {SETUP_GROSS_LABEL} € brutto Einrichtung + {MONTHLY_EUR} €
            netto / {MONTHLY_GROSS_LABEL} € brutto pro Monat, inkl. 19 % USt).
          </p>
          <div className="price-grid" style={{ marginTop: 16 }}>
            <div>
              <h3>Readiness (gratis)</h3>
              <ul className="prose-list">
                <li>PDF-Arbeitshilfe zu den GoBD-Grundlagen</li>
                <li>Lücken und nächste Schritte sichtbar machen</li>
              </ul>
            </div>
            <div>
              <h3>Volle Verfahrensdokumentation</h3>
              <ul className="prose-list">
                <li>Geführtes PDF plus Offene-Punkte-Liste</li>
                <li>Login zum Nachpflegen nach Bestellung und Fragebogen</li>
              </ul>
            </div>
          </div>
        </>
      )}
      {compact ? (
        <p className="hint">
          <Link href="/checkout">Checkout öffnen</Link>
          {" · "}
          {SETUP_EUR} € netto ({SETUP_GROSS_LABEL} € brutto) Einrichtung +{" "}
          {MONTHLY_EUR} € netto ({MONTHLY_GROSS_LABEL} € brutto) pro Monat, inkl.
          19 % USt
        </p>
      ) : (
        <>
          <AccountPaidActions />
          <p className="trust-line">
            {GELD_ZURUECK_MICRO} · Keine Steuerberatung · Entwurf für Ihren
            Steuerberater
          </p>
        </>
      )}
    </section>
  );
}

/**
 * Der Abo-Block auf /account erst nach der Buchung (Stripe-Kunde) oder bei Zugang ohne Zahlung
 * (Comp, Digistore24), nie davor. Vor der Buchung führt die Buchungskarte zur Paketwahl.
 */
export function aboBlockSichtbar(input: {
  showAbo: boolean;
  planView: boolean;
  compAccess: boolean;
  ds24Access: boolean;
  stripeBound: boolean;
}): boolean {
  return input.showAbo && !input.planView && (input.compAccess || input.ds24Access || input.stripeBound);
}

export function AccountAboCard({
  stripeBound,
  notice = null,
  compAccess = false,
  ds24Access = false,
  hatVersion = false,
}: {
  stripeBound: boolean;
  notice?: LifecycleNotice | null;
  /** Allowlist mailbox: full product, no Stripe customer. */
  compAccess?: boolean;
  /** Active Digistore24 purchase: full product, billed by Digistore24. */
  ds24Access?: boolean;
  /** E1: „ZIP aller PDF-Versionen herunterladen“ nur, wenn mindestens eine Version existiert. */
  hatVersion?: boolean;
}) {
  const ended = notice?.phase === "restore" || notice?.phase === "purged";
  if (ds24Access && !stripeBound && !ended) {
    return (
      <section className="card account-panel" aria-labelledby="abo-heading">
        <h2 id="abo-heading">Zugang</h2>
        <p className="prose">
          <strong>Zugang über Digistore24.</strong> Sie können die Verfahrensdokumentation
          ausfüllen, als PDF erzeugen und herunterladen. Rechnung und Kündigung finden Sie in
          Ihrer Bestellbestätigung von Digistore24.
        </p>
        {notice?.downloadsOpen && hatVersion ? (
          <div className="actions">
            <a className="btn ghost" href="/api/account/export">
              ZIP aller PDF-Versionen herunterladen
            </a>
          </div>
        ) : null}
      </section>
    );
  }
  if (compAccess && !stripeBound && !ended) {
    return (
      <section className="card account-panel" aria-labelledby="abo-heading">
        <h2 id="abo-heading">Zugang</h2>
        <p className="prose">
          <strong>Kostenfreier Zugang.</strong> Sie können die Verfahrensdokumentation
          ausfüllen, als PDF erzeugen und herunterladen. Eine Zahlung ist dafür nicht
          erforderlich.
        </p>
        {notice?.downloadsOpen && hatVersion ? (
          <div className="actions">
            <a className="btn ghost" href="/api/account/export">
              ZIP aller PDF-Versionen herunterladen
            </a>
          </div>
        ) : null}
      </section>
    );
  }
  if (!stripeBound && !ended) {
    return (
      <section className="card account-panel" aria-labelledby="abo-heading">
        <h2 id="abo-heading">Abo</h2>
        <p className="prose">
          Der Leitfaden bleibt die kostenlose Arbeitshilfe. Die bezahlte Version
          ist der geführte Entwurf nach Checkout ({SETUP_EUR} € netto /{" "}
          {SETUP_GROSS_LABEL} € brutto Einrichtung + {MONTHLY_EUR} € netto /{" "}
          {MONTHLY_GROSS_LABEL} € brutto pro Monat, inkl. 19 % USt).
        </p>
        <div className="actions">
          <Link className="btn" href="/checkout">
            {ACCOUNT_PAID_CTA_LABEL}
          </Link>
        </div>
        <p className="hint">
          14 Tage Zufriedenheitsgarantie — volle Erstattung, solange noch kein
          PDF erzeugt wurde · Keine Steuerberatung · Entwurf für Ihren
          Steuerberater
        </p>
      </section>
    );
  }

  const cancellable = stripeBound && !ended;

  return (
    <section className="card account-panel" aria-labelledby="abo-heading">
      <h2 id="abo-heading">Abo</h2>
      {ds24Access ? (
        <p className="prose">
          <strong>Zusätzlich Zugang über Digistore24.</strong> Rechnung und Kündigung dazu finden
          Sie in Ihrer Bestellbestätigung von Digistore24.
        </p>
      ) : null}
      {notice?.label || notice?.downloadsLabel ? (
        <p className="billing-status warn">
          {notice.label ? <span className="billing-status-label">{notice.label}</span> : null}
          {notice.downloadsLabel ? (
            <span className="billing-status-label">{notice.downloadsLabel}</span>
          ) : null}
          {notice.detail ? <span>{notice.detail}</span> : null}
        </p>
      ) : notice?.detail ? (
        <p className="prose">{notice.detail}</p>
      ) : (
        <p className="prose">
          Ein Abo gilt für bis zu {MAX_ENTITIES_PER_ACCOUNT} Firmen. Status,
          Rechnungen und Zahlungsmittel finden Sie unter Abo verwalten.
        </p>
      )}
      <div className="actions">
        {stripeBound && (
          <Link className="btn ghost" href={accountBillingPath()}>
            Abo verwalten
          </Link>
        )}
        {cancellable && (
          <Link className="btn" href="/account/kuendigung">
            Kündigen
          </Link>
        )}
        {notice?.downloadsOpen && stripeBound && hatVersion && (
          <a className="btn ghost" href="/api/account/export">
            ZIP aller PDF-Versionen herunterladen
          </a>
        )}
        {notice?.showRestoreCheckout && (
          <Link className="btn" href="/checkout">
            Abonnement wiederherstellen
          </Link>
        )}
      </div>
    </section>
  );
}
