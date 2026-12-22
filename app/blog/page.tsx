import type { Metadata } from "next";
import Link from "next/link";
import { CrumbJsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { formatBlogDate, listPublishedPosts } from "@/lib/blog";
import { canonicalUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: "GoBD-Verfahrensdokumentation Blog: Ratgeber für KMU" },
  description:
    "GoBD-Verfahrensdokumentation Blog: Praxis-Ratgeber zu Belegablage, Kasse, DATEV und Betriebsprüfung für KMU. Keine Steuerberatung. Jetzt lesen.",
  alternates: { canonical: canonicalUrl("/blog") },
};

export default async function BlogIndexPage() {
  const posts = await listPublishedPosts();

  return (
    <>
      <CrumbJsonLd
        items={[
          { name: "Startseite", path: "/" },
          { name: "Blog", path: "/blog" },
        ]}
      />
      <SiteHeader
        crumbs={[
          { name: "Startseite", href: "/" },
          { name: "Blog" },
        ]}
       menu
      />
      <main className="wrap page blog">
        <p className="kicker">Ratgeber</p>
        <h1>Blog</h1>
        <p className="lead">
          Kurze Texte zur GoBD-Verfahrensdokumentation — als Arbeitshilfe, nicht
          als Steuerberatung.
        </p>
        {posts.length === 0 ? (
          <p className="prose">Noch keine Artikel.</p>
        ) : (
          <ul className="blog-index">
            {posts.map((post) => (
              <li key={post.slug}>
                <article>
                  <h2>
                    <Link href={`/blog/${post.slug}`}>{post.title}</Link>
                  </h2>
                  {post.date ? (
                    <p className="doc-meta">{formatBlogDate(post.date)}</p>
                  ) : null}
                  {post.description ? (
                    <p className="prose">{post.description}</p>
                  ) : null}
                  <p className="hint">
                    <Link href={`/blog/${post.slug}`}>Artikel lesen</Link>
                  </p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
