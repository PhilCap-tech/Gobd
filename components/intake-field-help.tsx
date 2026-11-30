/** Short muted help under a free-text field. Associated via aria-describedby. */
export function IntakeFieldHelp({ id, text }: { id: string; text: string }) {
  if (!text) return null;
  return (
    <p id={id} className="hint">
      {text}
    </p>
  );
}
