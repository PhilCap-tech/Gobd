import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { articleDateModified } from "@/lib/source-date";

export type BlogPost = {
  slug: string;
  title: string;
  h1: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  /** Frontmatter `date` (datePublished). */
  date: string;
  /**
   * Frontmatter `dateModified` when set. Otherwise the file's last commit,
   * or `date` when that commit is older than publication.
   */
  dateModified: string;
  /** Repo-relative markdown path, for lastmod. */
  sourceFile: string;
  ctaSoft: string;
  ctaPrimary: string;
  status: string;
  body: string;
};

const PUBLISHABLE = "ready-for-publish";

export function blogContentDir(): string {
  return path.join(process.cwd(), "content", "blog");
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseFrontmatter(raw: string): {
  fields: Record<string, string>;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { fields: {}, body: raw };
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (/^\s*-\s+/.test(line)) continue;
    const kv = line.match(/^([A-Za-z][A-Za-z0-9_]*)\s*:\s*(.*)$/);
    if (!kv) continue;
    const value = kv[2].trim();
    if (!value) continue;
    fields[kv[1]] = unquote(value);
  }
  return { fields, body: match[2].trim() };
}

function toPost(fileName: string, raw: string): BlogPost {
  const { fields, body } = parseFrontmatter(raw);
  const fallbackSlug = fileName.replace(/\.mdx?$/, "");
  const title = fields.title || fallbackSlug;
  const description = fields.metaDescription || fields.description || "";
  const date = fields.date || "";
  const sourceFile = `content/blog/${fileName}`;
  return {
    slug: fields.slug || fallbackSlug,
    title,
    h1: fields.h1 || title,
    description,
    metaTitle: fields.metaTitle || title,
    metaDescription: description,
    date,
    dateModified: articleDateModified(date, fields.dateModified, sourceFile),
    sourceFile,
    ctaSoft: fields.ctaSoft || "/ampel-check",
    ctaPrimary: fields.ctaPrimary || "/",
    status: fields.status || "",
    body,
  };
}

export function formatBlogDate(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00`));
}

export const listPublishedPosts = cache(async (): Promise<BlogPost[]> => {
  const dir = blogContentDir();
  let files: string[];
  try {
    files = await readdir(dir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return [];
    throw error;
  }

  const posts: BlogPost[] = [];
  for (const file of files) {
    if (!file.endsWith(".md") && !file.endsWith(".mdx")) continue;
    const raw = await readFile(path.join(dir, file), "utf8");
    const post = toPost(file, raw);
    if (post.status === PUBLISHABLE) posts.push(post);
  }
  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return posts;
});

export const getPublishedPost = cache(
  async (slug: string): Promise<BlogPost | null> => {
    const posts = await listPublishedPosts();
    return posts.find((post) => post.slug === slug) ?? null;
  },
);

/** Intro-Hinweis als Blockzitat vor der ersten Zwischenüberschrift. */
const BLOG_INTRO_DISCLAIMER =
  /^> \*\*Keine Steuerberatung\.\*\* [^\n]*(?:\n> [^\n]*)*$/m;

/**
 * Hebt den Disclaimer-Kasten aus dem Artikelanfang, ohne den Wortlaut zu ändern.
 * Fehlt ein solcher Kasten vor der ersten Zwischenüberschrift, bleibt der Text unverändert.
 */
export function splitBlogIntroDisclaimer(body: string): {
  body: string;
  disclaimerMarkdown: string;
} {
  const headingAt = body.search(/\n## /);
  const intro = headingAt < 0 ? body : body.slice(0, headingAt);
  const match = intro.match(BLOG_INTRO_DISCLAIMER);
  if (!match || match.index == null) return { body, disclaimerMarkdown: "" };
  const disclaimerMarkdown = match[0];
  const next =
    `${intro.slice(0, match.index)}${intro.slice(match.index + match[0].length)}${headingAt < 0 ? "" : body.slice(headingAt)}`;
  return {
    body: next.replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "").trimEnd() + "\n",
    disclaimerMarkdown,
  };
}
