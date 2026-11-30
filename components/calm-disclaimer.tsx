/**
 * Ruhige Hinweiszeile aus einem Markdown-Blockzitat.
 * Der sichtbare Wortlaut bleibt unverändert; nur die Kastenform entfällt.
 */
export function CalmDisclaimer({ markdown }: { markdown: string }) {
  const text = markdown
    .replace(/^>\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  const marked = text.match(/^\*\*(.+?)\*\*\s*([\s\S]*)$/);
  if (marked) {
    return (
      <p className="content-disclaimer">
        <strong>{marked[1]}</strong>
        {marked[2] ? ` ${marked[2]}` : ""}
      </p>
    );
  }
  return <p className="content-disclaimer">{text}</p>;
}
