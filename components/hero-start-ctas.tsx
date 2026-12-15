import home from "@/app/home.module.css";
import { HomeCtaLink } from "@/components/home-cta-link";
import { L3_HERO_AMPEL_BUTTON, L3_HERO_MUSTER_BUTTON } from "@/lib/landing-3stufen-copy";

/**
 * Hero-Buttons der Startseite (Mockup v1). Reihenfolge: GoBD-Ampel (erster Button),
 * Muster im Browser (zweiter, Outline). Der Fragebogen startet über die Paketkacheln.
 */
export function HeroStartCtas() {
  return (
    <div className={home.l3HeroBtns}>
      <HomeCtaLink className="btn" cta="hero_ampel" href="/ampel-check">
        {L3_HERO_AMPEL_BUTTON}
      </HomeCtaLink>
      <HomeCtaLink className={`btn ${home.btnSec}`} cta="hero_muster" href="#muster">
        {L3_HERO_MUSTER_BUTTON}
      </HomeCtaLink>
    </div>
  );
}
