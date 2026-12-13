import type { ReactNode } from "react";
import { CrumbJsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type LegalPageProps = {
  title: string;
  children: ReactNode;
  crumbPath?: string;
  /** Menü am Handy mit Blog und Fragen (Philip 13.12.), für /faq. */
  menu?: boolean;
};

export function LegalPage({ title, children, crumbPath, menu = false }: LegalPageProps) {
  return (
    <>
      {crumbPath ? (
        <CrumbJsonLd
          items={[
            { name: "Startseite", path: "/" },
            { name: title, path: crumbPath },
          ]}
        />
      ) : null}
      <SiteHeader crumbs={[{ name: "Startseite", href: "/" }, { name: title }]} menu={menu} />
      <main className="wrap page legal">
        <h1>{title}</h1>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
