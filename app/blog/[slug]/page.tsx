import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CrumbJsonLd, JsonLd } from "@/components/json-ld";
import { AmpelBruecke } from "@/components/ampel-bruecke";
import { CalmDisclaimer } from "@/components/calm-disclaimer";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ampelBrueckeArt } from "@/lib/a1-copy";
import { BlogMarkdown } from "@/lib/blog-markdown";
import {
  formatBlogDate,
  getPublishedPost,
  listPublishedPosts,
  splitBlogIntroDisclaimer,
} from "@/lib/blog";
import { articleJsonLd } from "@/lib/jsonld";
import { canonicalUrl } from "@/lib/seo";

export async function generateStaticParams() {
  const posts = await listPublishedPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) {
    return { title: "Artikel" };
  }
  return {
    title: { absolute: post.metaTitle },
    description: post.metaDescription,
    alternates: { canonical: canonicalUrl(`/blog/${post.slug}`) },
  };
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  const { body, disclaimerMarkdown } = splitBlogIntroDisclaimer(post.body);
  const brueckeArt = ampelBrueckeArt(post.slug);

  return (
    <>
      <CrumbJsonLd
        items={[
          { name: "Startseite", path: "/" },
          { name: "Blog", path: "/blog" },
          { name: post.h1, path: `/blog/${post.slug}` },
        ]}
      />
      <JsonLd
        data={articleJsonLd({
          headline: post.h1,
          description: post.metaDescription,
          datePublished: post.date,
          dateModified: post.dateModified,
          url: canonicalUrl(`/blog/${post.slug}`),
        })}
      />
      <SiteHeader
        crumbs={[
          { name: "Startseite", href: "/" },
          { name: "Blog", href: "/blog" },
          { name: post.h1 },
        ]}
       menu
      />
      <main className="wrap page blog">
        <p className="kicker">Blog</p>
        <h1>{post.h1}</h1>
        {post.date ? (
          <p className="doc-meta">{formatBlogDate(post.date)}</p>
        ) : null}
        {brueckeArt ? <AmpelBruecke art={brueckeArt} /> : null}
        <BlogMarkdown source={body} />
        {disclaimerMarkdown ? <CalmDisclaimer markdown={disclaimerMarkdown} /> : null}
        <p className="hint back-links">
          <Link href="/blog">Alle Artikel</Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
