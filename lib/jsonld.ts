import type { FaqEntry } from "@/lib/faq-entries";
import { LEGAL_OPERATOR } from "@/lib/legal";
import {
  MONTHLY_EUR,
  SETUP_EUR,
  TODAY_EUR,
  VAT_PERCENT,
  grossCents,
  grossEuroLabel,
  netWithGross,
  SV_ENTRY_CENTS,
  SV_ENTRY_LABEL,
  V3_ENTRY_CENTS,
  V3_ENTRY_LABEL,
  V3_ENTRY_WITH_YEAR_CENTS,
  V3_ENTRY_WITH_YEAR_LABEL,
  V3_YEAR_CENTS,
  V3_YEAR_LABEL,
} from "@/lib/pricing";
import { isPricingV2 } from "@/lib/pricing-model";
import { SITE_ORIGIN, canonicalUrl } from "@/lib/seo";

export type JsonLdNode = Record<string, unknown>;

export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const PRODUCT_ID = `${SITE_ORIGIN}/#gobd-verfahrensdokumentation`;

type ImpressumAddress = {
  streetAddress: string;
  postalCode: string;
  addressLocality: string;
  addressCountry: string;
};

/** Postal fields as printed on the Impressum page (`LEGAL_OPERATOR`). */
export function impressumAddress(
  operator: typeof LEGAL_OPERATOR = LEGAL_OPERATOR,
): ImpressumAddress {
  const match = /^(\d{5})\s+(.+)$/.exec(operator.zipCity);
  if (!match) {
    throw new Error("Impressum: PLZ und Ort müssen als „40789 Monheim am Rhein“ vorliegen.");
  }
  return {
    streetAddress: operator.street,
    postalCode: match[1],
    addressLocality: match[2],
    addressCountry: operator.country,
  };
}

export function organizationJsonLd(): JsonLdNode {
  const address = impressumAddress();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: LEGAL_OPERATOR.name,
    legalName: LEGAL_OPERATOR.name,
    url: SITE_ORIGIN,
    logo: canonicalUrl("/brand/logo-lockup.png"),
    email: LEGAL_OPERATOR.email,
    telephone: LEGAL_OPERATOR.phone,
    vatID: LEGAL_OPERATOR.vatId,
    address: {
      "@type": "PostalAddress",
      streetAddress: address.streetAddress,
      postalCode: address.postalCode,
      addressLocality: address.addressLocality,
      addressCountry: address.addressCountry,
    },
  };
}

function schemaPriceFromCents(cents: number): string {
  const euros = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${euros}.${frac}`;
}

function netSchemaPrice(netEur: number): string {
  return schemaPriceFromCents(Math.round(netEur * 100));
}

function grossSchemaPrice(netEur: number): string {
  return schemaPriceFromCents(grossCents(netEur));
}

function priceSpecifications(
  netEur: number,
  extra: JsonLdNode,
): JsonLdNode[] {
  return [
    {
      "@type": "UnitPriceSpecification",
      price: netSchemaPrice(netEur),
      priceCurrency: "EUR",
      valueAddedTaxIncluded: false,
      ...extra,
    },
    {
      "@type": "UnitPriceSpecification",
      price: grossSchemaPrice(netEur),
      priceCurrency: "EUR",
      valueAddedTaxIncluded: true,
      description: `${grossEuroLabel(netEur)} € brutto inkl. ${VAT_PERCENT} % USt`,
      ...extra,
    },
  ];
}

function offer(
  name: string,
  netEur: number,
  extra: JsonLdNode,
  url: string = canonicalUrl("/checkout"),
): JsonLdNode {
  return {
    "@type": "Offer",
    name,
    url,
    price: netSchemaPrice(netEur),
    priceCurrency: "EUR",
    availability: "https://schema.org/InStock",
    description: `${netWithGross(netEur)}. Der Wert in price ist der Nettopreis, zzgl. ${VAT_PERCENT} % USt.`,
    seller: {
      "@id": ORGANIZATION_ID,
      "@type": "Organization",
      name: LEGAL_OPERATOR.name,
    },
    priceSpecification: priceSpecifications(netEur, extra),
  };
}

/** Product with net EUR offers. Gross amounts are the 19 % specifications. */
export function productOfferJsonLd(): JsonLdNode {
  if (isPricingV2()) return productOfferJsonLdV2();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": PRODUCT_ID,
    name: "GoBD-Verfahrensdokumentation",
    url: canonicalUrl("/"),
    description: [
      "Strukturierte GoBD-Verfahrensdokumentation als PDF aus einem Fragebogen mit 24 Modulen.",
      `Einrichtung ${SETUP_EUR} € netto, Nutzungsentgelt ${MONTHLY_EUR} € netto pro Monat.`,
      `${TODAY_EUR} € zum Start (Einrichtung + 1. Monat), danach ${MONTHLY_EUR} €/Monat, zzgl. USt.`,
      "Nur für Unternehmen. Hinweis: keine Steuerberatung.",
    ].join(" "),
    brand: {
      "@type": "Organization",
      name: LEGAL_OPERATOR.name,
    },
    audience: {
      "@type": "BusinessAudience",
      audienceType: "Unternehmen (§ 14 BGB)",
    },
    offers: [
      offer("Einrichtung (Setup)", SETUP_EUR, { unitText: "Einrichtung" }),
      offer("Nutzungsentgelt pro Monat", MONTHLY_EUR, {
        unitText: "Monat",
        unitCode: "MON",
        billingDuration: 1,
      }),
      offer("Start (Einrichtung + 1. Monat)", TODAY_EUR, {
        unitText: "Start",
      }),
    ],
  };
}

/** Preismodell v3: Schnellversion (49 €), Einmalig (99 €), Dauerhaft (99 € + 49 €/Jahr = 148 € im 1. Jahr), netto. */
function productOfferJsonLdV2(): JsonLdNode {
  const sv = SV_ENTRY_CENTS / 100;
  const entry = V3_ENTRY_CENTS / 100;
  const firstYear = V3_ENTRY_WITH_YEAR_CENTS / 100;
  const member = V3_YEAR_CENTS / 100;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": PRODUCT_ID,
    name: "GoBD-Verfahrensdokumentation",
    url: canonicalUrl("/"),
    description: [
      "Strukturierte GoBD-Verfahrensdokumentation als PDF.",
      `Drei Pakete je Firma (netto zzgl. ${VAT_PERCENT} % USt): Schnellversion (Standardfassung) ${SV_ENTRY_LABEL} € einmalig, Paket „Einmalig“ ${V3_ENTRY_LABEL} € einmalig (alle 24 Module, 30 Tage Zugang) oder Paket „Dauerhaft“ ${V3_ENTRY_LABEL} € einmalig + ${V3_YEAR_LABEL} €/Jahr (${V3_ENTRY_WITH_YEAR_LABEL} € im ersten Jahr).`,
      "Nur für Unternehmen. Hinweis: keine Steuerberatung.",
    ].join(" "),
    brand: { "@type": "Organization", name: LEGAL_OPERATOR.name },
    audience: { "@type": "BusinessAudience", audienceType: "Unternehmen (§ 14 BGB)" },
    offers: [
      offer("Schnellversion (Standardfassung)", sv, { unitText: "Einmalig" }, canonicalUrl("/schnellversion")),
      offer("Einmalig", entry, { unitText: "Einmalig" }),
      offer("Dauerhaft (1. Jahr: Einmalig + Jahrespaket)", firstYear, {
        unitText: "1. Jahr",
        unitCode: "ANN",
        billingDuration: 1,
      }),
      offer("Dauerhaft – Jahrespaket (ab 2. Jahr)", member, {
        unitText: "Jahr",
        unitCode: "ANN",
        billingDuration: 1,
      }),
    ],
  };
}

export function faqPageJsonLd(entries: FaqEntry[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    })),
  };
}

export type Crumb = { name: string; path: string };

export type ArticleJsonLdInput = {
  headline: string;
  description: string;
  datePublished: string;
  dateModified: string;
  url: string;
};

/** Blog article. Author and publisher are the site organization. */
export function articleJsonLd(article: ArticleJsonLdInput): JsonLdNode {
  const org = {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: LEGAL_OPERATOR.name,
  };
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.headline,
    description: article.description,
    datePublished: article.datePublished,
    dateModified: article.dateModified,
    mainEntityOfPage: article.url,
    author: org,
    publisher: {
      ...org,
      url: SITE_ORIGIN,
      logo: canonicalUrl("/brand/logo-lockup.png"),
    },
  };
}

/** One question page under /fragen. The answer is the plain kurzantwort. */
export function fragenFaqJsonLd(input: {
  frage: string;
  antwort: string;
  dateModified: string;
  url: string;
}): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    dateModified: input.dateModified,
    url: input.url,
    publisher: {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: LEGAL_OPERATOR.name,
    },
    mainEntity: [
      {
        "@type": "Question",
        name: input.frage,
        acceptedAnswer: {
          "@type": "Answer",
          text: input.antwort,
        },
      },
    ],
  };
}

/** Index under /fragen. ItemList of the question URLs, not a second FAQPage. */
export function fragenCollectionJsonLd(input: {
  name: string;
  dateModified: string;
  url: string;
  items: { name: string; path: string }[];
}): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    dateModified: input.dateModified,
    url: input.url,
    publisher: {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: LEGAL_OPERATOR.name,
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: input.items.length,
      itemListElement: input.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: canonicalUrl(item.path),
      })),
    },
  };
}

export function breadcrumbJsonLd(items: Crumb[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: canonicalUrl(item.path),
    })),
  };
}
