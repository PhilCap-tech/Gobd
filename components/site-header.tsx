import Link from "next/link";
import { CampaignLink } from "@/components/campaign-link";
import { KontoNavLink } from "@/components/konto-nav-link";
import { Logo } from "@/components/logo";
import { SiteBreadcrumb, type BreadcrumbItem } from "@/components/site-breadcrumb";
import { SiteMenu } from "@/components/site-menu";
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
  /**
   * Menü am Handy auch mit Pfadzeile oder Zurück-Link (Philip 13.12.): /faq, /fragen, /muster,
   * /steuerberater/muster, /blog. Enthält dann Blog und Fragen, die am Handy sonst fehlen.
   */
  menu?: boolean;
  /** Startseite: „Anmelden“ oder „Mein Konto“ (Client-Check, Seite bleibt statisch). Sonst bleibt es bei „Konto“. */
  kontoNav?: boolean;
  /** GB-78 (Philip 17.12.): Startseite ohne CTA-Knopf in der Kopfzeile, auch im Handy-Menü. */
  showCta?: boolean;
};

export function SiteHeader({
  ctaHref = FRAGEBOGEN_PATH,
  ctaLabel = "Dokumentation erstellen",
  ctaNote,
  backHref,
  backLabel,
  crumbs,
  links = DEFAULT_LINKS,
  menu = false,
  // CoS 16.12. 14:38: überall wie auf der Startseite „Anmelden“ ohne Sitzung, „Mein Konto“ mit Sitzung.
  kontoNav = true,
  showCta = true,
}: SiteHeaderProps) {
  const showCrumbs = Boolean(crumbs && crumbs.length > 0);
  // Am Handy blendet die Kopfzeile diese Links aus (hide-sm); das Menü zeigt sie als Liste.
  const defaultNav = !showCrumbs && !backHref;
  // Nur auf den Werbeseiten mit Standard-Links. Seiten mit Zurück-Link oder Pfad (Anmeldung, Konto,
  // Fragebogen) haben dafür keinen Platz in der Kopfzeile und bleiben wie sie waren.
  const BLOG_FRAGEN: HeaderLink[] = [
    { href: "/blog", label: "Blog" },
    { href: "/fragen", label: "Fragen" },
  ];
  const menuItems: HeaderLink[] = defaultNav ? [...links, ...BLOG_FRAGEN] : menu ? BLOG_FRAGEN : [];
  return (
    <>
      <header className="site-header">
        <div className={`shell header-bar${showCrumbs ? " header-bar-crumbs" : backHref ? " header-bar-back" : ""}`}>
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
                {showCta ? (
                  <CampaignLink className="btn hide-sm" cta="header_checkout" href={ctaHref}>
                    {ctaLabel}
                  </CampaignLink>
                ) : null}
              </>
            )}
            <Link className="hide-sm" href="/blog">Blog</Link>
            <Link className="hide-sm" href="/fragen">Fragen</Link>
            {defaultNav || menu ? <SiteMenu items={menuItems} cta={defaultNav && showCta ? { href: ctaHref, label: ctaLabel } : null} /> : null}
            {kontoNav ? <KontoNavLink /> : <Link href="/account">Konto</Link>}
          </nav>
        </div>
      </header>
      {ctaNote ? <p className="header-price shell">{ctaNote}</p> : null}
    </>
  );
}
