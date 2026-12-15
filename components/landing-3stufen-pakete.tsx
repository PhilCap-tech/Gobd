import type { ReactNode } from "react";
import home from "@/app/home.module.css";
import { CampaignLink } from "@/components/campaign-link";
import { SchnellversionKachelCta } from "@/components/schnellversion-hero";
import {
  L3_BADGE_SELECTED,
  L3_PAKETE_EYEBROW,
  L3_PAKETE_HEADING,
  L3_PAKETE_LEAD,
  L3_TIERS,
  type L3Tier,
} from "@/lib/landing-3stufen-copy";

/**
 * Kachel-Ziele (Zwischenstand): Einmalig → /fragebogen ohne paket=. Dauerhaft → /fragebogen mit
 * paket=mitglied (CoS 15.12., Punkt 4: bewusste Wahl des Kunden). Vorausgewählt ist nur Einmalig.
 * Die Schnellversion-Kachel zeigt ihren Button nur im Testarm und führt auf /schnellversion.
 */
const TIER_HREF: Record<"einmalig" | "dauerhaft", string> = {
  einmalig: "/fragebogen",
  dauerhaft: "/fragebogen?paket=mitglied",
};

function Tier({ tier, svEnabled }: { tier: L3Tier; svEnabled: boolean }) {
  const selected = tier.id === "einmalig";
  return (
    <article className={`${home.l3Tier} ${selected ? home.l3TierSel : ""}`} data-tier={tier.id}>
      {selected ? <span className={home.l3Pill}>{L3_BADGE_SELECTED}</span> : null}
      <p className={home.l3TierName}>{tier.name}</p>
      <p className={home.l3TierSub}>{tier.sub}</p>
      <p className={home.l3TierPrice}>
        {tier.price} <small>{tier.priceSmall}</small>
      </p>
      {tier.price2 ? (
        <p className={home.l3TierPrice}>
          {tier.price2.price} <small>{tier.price2.small}</small>
        </p>
      ) : null}
      <p className={home.l3TierBrutto}>{tier.brutto}</p>
      <ul className={home.l3TierList}>
        {tier.bullets.map((bullet) => (
          <li key={bullet}>{bullet}</li>
        ))}
      </ul>
      {tier.id === "schnell" ? (
        <SchnellversionKachelCta label={tier.button} enabled={svEnabled} />
      ) : (
        <div data-sv-start="">
          <CampaignLink
            className={`btn ${home.btnOnDark} ${home.l3TierBtn}`}
            cta="price_checkout"
            href={TIER_HREF[tier.id]}
          >
            {tier.button}
          </CampaignLink>
        </div>
      )}
    </article>
  );
}

export function Landing3Pakete({ children, svEnabled }: { children?: ReactNode; svEnabled: boolean }) {
  return (
    <section className={`${home.section} ${home.l3Pakete}`} id="preise">
      <div className="shell">
        <div className={home.l3Center}>
          <p className={home.eyebrow}>{L3_PAKETE_EYEBROW}</p>
          <h2>{L3_PAKETE_HEADING}</h2>
          <p className={home.l3Lead}>{L3_PAKETE_LEAD}</p>
        </div>
        <div className={home.l3Tiers}>
          {L3_TIERS.map((tier) => (
            <Tier key={tier.id} tier={tier} svEnabled={svEnabled} />
          ))}
        </div>
        {children}
      </div>
    </section>
  );
}
