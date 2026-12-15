import { MusterViewer, type MusterViewerPage } from "@/components/muster-viewer";
import { renderDeliveryDocument } from "@/lib/delivery-templates";
import { BlogMarkdown } from "@/lib/blog-markdown";
import { getGesamtMuster } from "@/lib/module-muster";

/**
 * Das Gesamtmuster einer Vorlage als Seiten im Browser (Kapitel für Kapitel).
 * Quelle ist dieselbe wie beim bisherigen Muster-PDF; es wird kein PDF erzeugt.
 */
export function MusterAnsicht({ vorlage }: { vorlage: string }) {
  const muster = getGesamtMuster(vorlage);
  if (!muster) return null;
  const doc = renderDeliveryDocument({
    identity: muster.identity,
    answers: muster.answers,
    documentId: muster.documentId,
    version: muster.version,
    versionMeta: muster.versionMeta,
    versionHistory: muster.versionHistory,
  });
  const pages: MusterViewerPage[] = doc.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    content: (
      <>
        <h2>{chapter.title}</h2>
        <BlogMarkdown source={chapter.body} />
      </>
    ),
  }));
  return <MusterViewer pages={pages} />;
}
