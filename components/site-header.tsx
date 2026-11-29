import Link from "next/link";
import { CampaignLink } from "@/components/campaign-link";
import { Logo } from "@/components/logo";
import { SiteBreadcrumb, type BreadcrumbItem } from "@/components/site-breadcrumb";
import { FRAGEBOGEN_PATH } from "@/lib/fragebogen";

type HeaderLink = {
  href: string;
  label: string;
};

const DEFAULT_LINKS: HeaderLink[] = [
  { href: "#muster", label: "Muster" },
  { href: "#ablauf", label: "Ablauf" },
  { href: "#preise", label: "Preise" },
  { href: "/ampel-check", label: "GoBD-Ampel mit PDF-Bericht" },
];

type SiteHeaderProps = {
  ctaHref?: string;
  ctaLabel?: string;
  /** Full price line for the header primary. Renders on its own row so it is not clipped. */
  ctaNote?: string;
  backHref?: string;
  backLabel?: string;
  crumbs?: BreadcrumbItem[];
  links?: HeaderLink[];
};

export function SiteHeader({
  ctaHref = FRAGEBOGEN_PATH,
  ctaLabel = "Dokumentation erstellen",
  ctaNote,
  backHref,
  backLabel,
  crumbs,
  links = DEFAULT_LINKS,
}: SiteHeaderProps) {
  const showCrumbs = Boolean(crumbs && crumbs.length > 0);
  return (
    <>
      <header className="site-header">
        <div className={`shell header-bar${showCrumbs ? " header-bar-crumbs" : ""}`}>
          <Link className="logo" href="/">
            <Logo />
          </Link>
          <nav className="nav">
            {showCrumbs ? (
              <SiteBreadcrumb items={crumbs!} />
            ) : backHref ? (
              <Link href={backHref}>{backLabel || "Zurück"}</Link>
            ) : (
              <>
                {links.map((item) =>
                  item.href.startsWith("/") ? (
                    <Link key={item.href} className="hide-sm" href={item.href}>
                      {item.label}
                    </Link>
                  ) : (
                    <a key={item.href} className="hide-sm" href={item.href}>
                      {item.label}
                    </a>
                  ),
                )}
                <CampaignLink className="btn hide-sm" cta="header_checkout" href={ctaHref}>
                  {ctaLabel}
                </CampaignLink>
              </>
            )}
            <Link className="hide-sm" href="/blog">Blog</Link>
            <Link className="hide-sm" href="/fragen">Fragen</Link>
            <Link href="/account">Konto</Link>
          </nav>
        </div>
      </header>
      {ctaNote ? <p className="header-price shell">{ctaNote}</p> : null}
    </>
  );
}
