/**
 * A small muted label over its value — the read-only "field" used in detail
 * panels (linked transfer pair, upload details). Server-component safe.
 */
export default function DetailField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="detail-field">
      <div className="detail-field-label">{label}</div>
      <div className="detail-field-value">{children}</div>
    </div>
  );
}
