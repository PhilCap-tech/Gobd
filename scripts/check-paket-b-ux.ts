/**
 * Wächter für Live-Test Paket B (P1):
 * 1) Einheitlicher Zahlungszeitpunkt (keine veralteten „erst nach der letzten Frage“-Behauptungen)
 * 2) Tatsächlicher Stripe-Bestellwert auf /success (inkl. 0,00 € für GoBD100, Rabatte, historischer Fallback)
 * 3) Klarer PDF-Button („Meine Verfahrensdokumentation als PDF erstellen“) + Generierungshinweis
 * 4) Wortliste & Sie-Ansprache
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SuccessAccessNote } from "../app/success/page";
import {
  PDF_ERSTELLEN_LABEL,
  PDF_ERSTELLEN_PENDING_LABEL,
  PDF_ERSTELLEN_STATUS_TEXT,
} from "../lib/abschluss-schritt";
import { AMPEL_V2_PRODUCT_OFFER } from "../lib/ampel-v2-copy";
import { PLAN_FACT_LINE } from "../lib/plan-copy";
import { SV_HERO_NOTE, SV_KAUF_WECHSEL } from "../lib/schnellversion-copy";
import { checkoutOrderAmountsFromSession } from "../lib/stripe";
import {
  formatSuccessOrderNote,
  resolveOrderSessionId,
  resolveSuccessOrderAmounts,
} from "../lib/success-order";

let passed = 0;
function ok(cond: unknown, label: string) {
  assert.ok(cond, label);
  passed += 1;
}

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|md)$/.test(entry)) out.push(full);
  }
  return out;
}

// 1) Zahlungszeitpunkt: keine veralteten Aussagen in kunden-sichtbaren Dateien (außer content/legal/* und faq-v3.md gaststart-off-Block).
const STALE_PAYMENT_RE =
  /erst nach der letzten Frage|Bezahlt wird erst,s*wenn Sie die Dokumentation erstellen|Zahlung erst vor der Erstellung|99 € erst vor der Erstellung|Sie zahlen erst nach der letzten Frage/i;

const scanRoots = ["app", "components", "lib", "content"];
for (const base of scanRoots) {
  for (const full of walk(path.join(ROOT, base))) {
    const rel = path.relative(ROOT, full);
    if (rel.startsWith("content/legal/")) continue;
    let src = readFileSync(full, "utf8");
    // In content/faq-v3.md steht der alte Text nur hinter <!-- if:gaststart-off --> (Flag-Aus-Zustand, von check-gast-kauf geprüft).
    if (rel === "content/faq-v3.md") {
      src = src.replace(/<!-- if:gaststart-off -->[\s\S]*?<!-- endif -->/g, "");
    }
    ok(!STALE_PAYMENT_RE.test(src), `kein veralteter Zahlungszeitpunkt in ${rel}`);
  }
}

ok(
  AMPEL_V2_PRODUCT_OFFER.intro.includes("Grunddaten") &&
    AMPEL_V2_PRODUCT_OFFER.intro.includes("Paket"),
  "Ampel-Ergebnisseite kommuniziert Grunddaten + Paketwahl",
);
ok(
  SV_HERO_NOTE.includes("nach Grunddaten und Paketwahl") &&
    SV_KAUF_WECHSEL.includes("Grunddaten") &&
    SV_KAUF_WECHSEL.includes("Paket"),
  "Schnellversion kommuniziert Grunddaten + Paketwahl",
);
ok(
  PLAN_FACT_LINE.includes("Grunddaten kostenlos") &&
    PLAN_FACT_LINE.includes("Zahlung nach Paketwahl"),
  "PLAN_FACT_LINE kommuniziert Zahlung nach Paketwahl",
);

// 2) Bestellwert-Synchronisierung auf /success (inkl. 0,00 €, Rabatt & historischer Fallback)
{
  // 2a) 100-%-Gutschein (GoBD100): amount_total === 0 darf nie als falsy durchfallen
  const zeroAmounts = checkoutOrderAmountsFromSession({
    amount_total: 0,
    amount_subtotal: 11781,
    total_details: { amount_tax: 0, amount_discount: 11781 },
  });
  ok(zeroAmounts?.amountTotalCents === 0 && zeroAmounts.discountCents === 11781, "GoBD100: 0 Cent + Rabatt erkannt");
  const zeroHtml = renderToStaticMarkup(
    createElement(SuccessAccessNote, { compAccess: false, memberPlan: false, orderAmounts: zeroAmounts }),
  );
  ok(zeroHtml.includes("0,00 €"), "SuccessAccessNote zeigt 0,00 € bei 100-%-Gutschein");
  ok(!zeroHtml.includes("Paket „Einmalig“ 99 €"), "SuccessAccessNote überschreibt 0 € nicht mit festem 99-€-Tariftext");
  ok(zeroHtml.includes("117,81 €") && zeroHtml.includes("Gutschein/Rabatt"), "SuccessAccessNote weist den Rabatt transparent aus");

  // 2b) 0 € ohne discount-Detail
  const zeroPlain = checkoutOrderAmountsFromSession({ amount_total: 0 });
  ok(
    zeroPlain && formatSuccessOrderNote(zeroPlain).includes("0,00 €") && !formatSuccessOrderNote(zeroPlain).includes("117,81"),
    "0 € ohne Rabatt-Detail zeigt 0,00 € ohne 117,81 €",
  );

  // 2c) Rabattierter Kauf (z. B. 49->99 € Upgrade: 50 € netto / 59,50 € brutto)
  const discounted = checkoutOrderAmountsFromSession({
    amount_total: 5950,
    amount_subtotal: 11781,
    total_details: { amount_tax: 950, amount_discount: 5831 },
  });
  ok(discounted?.amountTotalCents === 5950 && discounted.netCents === 5000, "Rabattierter Kauf: Netto + Brutto korrekt");
  const discHtml = renderToStaticMarkup(
    createElement(SuccessAccessNote, { compAccess: false, memberPlan: false, orderAmounts: discounted }),
  );
  ok(discHtml.includes("50,00 € netto") && discHtml.includes("59,50 € brutto"), "SuccessAccessNote zeigt echten rabattierten Betrag");
  ok(!discHtml.includes("117,81"), "SuccessAccessNote zeigt beim rabattierten Kauf keine pauschalen 117,81 €");

  // 2d) Normaler Kauf (99 € netto / 117,81 € brutto)
  const full = checkoutOrderAmountsFromSession({
    amount_total: 11781,
    total_details: { amount_tax: 1881 },
  });
  ok(full && formatSuccessOrderNote(full).includes("99,00 € netto (117,81 € brutto inkl. 18,81 € USt)"), "Normaler Kauf zeigt Netto, Brutto, USt");

  // 2e) Historische Kunden ohne amount_total (null / undefined): Fallback auf Tariftext bleibt erhalten
  ok(checkoutOrderAmountsFromSession({ amount_total: null }) === undefined, "null -> undefined (Fallback)");
  ok(checkoutOrderAmountsFromSession({}) === undefined, "missing -> undefined (Fallback)");
  const fallbackUndefined = renderToStaticMarkup(
    createElement(SuccessAccessNote, { compAccess: false, memberPlan: false, orderAmounts: undefined }),
  );
  const fallbackNull = renderToStaticMarkup(
    createElement(SuccessAccessNote, { compAccess: false, memberPlan: false, orderAmounts: null }),
  );
  ok(fallbackUndefined.includes("Die Rechnung weist die Nettopreise zuzüglich 19"), "Fallback bei undefined bewahrt historische Anzeige");
  ok(fallbackNull.includes("Die Rechnung weist die Nettopreise zuzüglich 19"), "Fallback bei null bewahrt historische Anzeige");

  // 2f) Session-Auflösung: Query -> Dokumentzeile -> processedSessions -> ""
  ok(
    resolveOrderSessionId({ sessionId: "cs_live_q", rowStripeSessionId: "cs_live_r", processedSessions: "cs_live_p" }) === "cs_live_q",
    "resolveOrderSessionId bevorzugt URL/Cookie",
  );
  ok(
    resolveOrderSessionId({ sessionId: "", rowStripeSessionId: "cs_live_r", processedSessions: "cs_live_p" }) === "cs_live_r",
    "resolveOrderSessionId nutzt Dokumentzeile als 2. Quelle",
  );
  ok(
    resolveOrderSessionId({ sessionId: "", rowStripeSessionId: "", processedSessions: "cs_live_old,cs_live_latest" }) === "cs_live_latest",
    "resolveOrderSessionId nutzt letzte processedSession als 3. Quelle",
  );
  ok(
    resolveOrderSessionId({ sessionId: "", rowStripeSessionId: "", processedSessions: "" }) === "",
    "resolveOrderSessionId gibt bei historischen Kunden ohne Session leer zurück",
  );

  // 2g) Wiederverwendung von purchaseLookup ohne doppelten Stripe-Aufruf
  void (async () => {
    let calls = 0;
    const reused = await resolveSuccessOrderAmounts({
      orderSessionId: "cs_live_zero",
      purchaseLookupSessionId: "cs_live_zero",
      purchaseLookup: {
        email: "kunde@example.com",
        company: "Muster GmbH",
        stripeSessionId: "cs_live_zero",
        stripeCustomerId: "cus_1",
        stub: false,
        orderAmounts: { amountTotalCents: 0, taxCents: 0, netCents: 0, discountCents: 11781 },
      },
      resolve: async () => {
        calls += 1;
        return { error: "invalid" };
      },
    });
    ok(calls === 0 && reused?.amountTotalCents === 0, "resolveSuccessOrderAmounts nutzt vorhandenes purchaseLookup ohne zweiten Aufruf");

    const fromPlan = await resolveSuccessOrderAmounts({
      orderSessionId: "cs_live_plan",
      purchaseLookupSessionId: "",
      purchaseLookup: null,
      resolve: async () => {
        calls += 1;
        return {
          email: "kunde@example.com",
          company: "Muster GmbH",
          stripeSessionId: "cs_live_plan",
          stripeCustomerId: "cus_1",
          stub: false,
          orderAmounts: { amountTotalCents: 0, taxCents: 0, netCents: 0 },
        };
      },
    });
    ok(calls === 1 && fromPlan?.amountTotalCents === 0, "resolveSuccessOrderAmounts lädt Betrag über Plan-Session wenn URL-Session fehlt");
    console.log(`check-paket-b-ux: ${passed} checks passed`);
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

// 3) PDF-Button & eindeutiger Generierungshinweis
ok(
  PDF_ERSTELLEN_LABEL === "Meine Verfahrensdokumentation als PDF erstellen",
  "Button-Beschriftung exakt wie gefordert",
);
ok(
  PDF_ERSTELLEN_PENDING_LABEL.includes("PDF") && PDF_ERSTELLEN_PENDING_LABEL.includes("erstellt"),
  "Pending-Button nennt PDF-Erstellung",
);
ok(
  PDF_ERSTELLEN_STATUS_TEXT.includes("Ihre Verfahrensdokumentation wird jetzt als PDF erstellt"),
  "Statushinweis kommuniziert klar die laufende PDF-Erstellung",
);
const intakeFormSrc = readFileSync(path.join(ROOT, "app/intake/intake-form.tsx"), "utf8");
ok(intakeFormSrc.includes(": PDF_ERSTELLEN_LABEL}"), "intake-form nutzt PDF_ERSTELLEN_LABEL am Abschluss-Button");
ok(intakeFormSrc.includes(": PDF_ERSTELLEN_PENDING_LABEL"), "intake-form nutzt PDF_ERSTELLEN_PENDING_LABEL während Generierung");
ok(
  intakeFormSrc.includes('data-pdf-generating="true"') && intakeFormSrc.includes("{PDF_ERSTELLEN_STATUS_TEXT}"),
  "intake-form zeigt sichtbaren PDF-Generierungs-Banner während Erstellung",
);

// 4) Wortliste & Sie-Ansprache auf allen neuen/geänderten Texten
const FORBIDDEN_RE =
  /\b(fertig|fertige|fertigen|reicht|Minute|Minuten|garantiert|Garantie|rechtssicher|GoBD-konform|prüfungssicher|prüfsicher|Intake|Bestseller|Readiness)\b|≠/i;
const DU_RE = /\b(du|dich|dir|dein|deine|deinen|deinem|deiner)\b/i;

const textsToCheck = [
  AMPEL_V2_PRODUCT_OFFER.intro,
  ...AMPEL_V2_PRODUCT_OFFER.bullets,
  SV_HERO_NOTE,
  SV_KAUF_WECHSEL,
  PLAN_FACT_LINE,
  PDF_ERSTELLEN_LABEL,
  PDF_ERSTELLEN_PENDING_LABEL,
  PDF_ERSTELLEN_STATUS_TEXT,
  formatSuccessOrderNote({ amountTotalCents: 0, discountCents: 11781 }),
  formatSuccessOrderNote({ amountTotalCents: 0 }),
  formatSuccessOrderNote({ amountTotalCents: 5950, netCents: 5000, taxCents: 950, discountCents: 5831 }),
  formatSuccessOrderNote({ amountTotalCents: 11781, netCents: 9900, taxCents: 1881 }),
];

for (const t of textsToCheck) {
  ok(!FORBIDDEN_RE.test(t), `keine verbotenen Wörter in: ${t.slice(0, 60)}`);
  ok(!DU_RE.test(t), `formelles Sie (kein Du) in: ${t.slice(0, 60)}`);
}
