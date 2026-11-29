import Link from "next/link";

export type BreadcrumbItem = {
  name: string;
  href?: string;
};

/** Schmale Pfadzeile zum logischen Parent. Kein history.back(). */
export function SiteBreadcrumb({ items }: { items: BreadcrumbItem[] }) {
  if (items.length === 0) return null;
  return (
    <nav className="nav-breadcrumb" aria-label="Pfad">
      <ol>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.href ?? item.name}-${index}`} className={last ? "nav-breadcrumb-current" : undefined}>
              {index > 0 ? (
                <span className="nav-breadcrumb-sep" aria-hidden="true">
                  ›
                </span>
              ) : null}
              {last || !item.href ? (
                <span className="nav-breadcrumb-label" aria-current={last ? "page" : undefined}>
                  {item.name}
                </span>
              ) : (
                <Link className="nav-breadcrumb-label" href={item.href}>
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
