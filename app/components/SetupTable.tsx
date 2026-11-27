export type SetupColumn = {
  label?: React.ReactNode;
  /** CSS width (e.g. `7rem`, `40%`); unset columns share the remaining space. */
  width?: string;
  align?: 'left' | 'right' | 'center';
  /** Hide the label visually (e.g. the actions column) but keep it for screen readers. */
  srOnly?: boolean;
  /** Makes the header a click-to-sort control. */
  onSort?: () => void;
};

/**
 * The shared list table for the setup pages (Accounts, Categories, Tags,
 * Automation, Activities): fixed layout, one header row, aligned right-hand
 * `.row-actions`. Children are the `<tbody>` element(s). Server-component safe.
 */
export default function SetupTable({
  columns,
  minWidth,
  children,
}: {
  columns: SetupColumn[];
  /** Wider tables (e.g. Automation) scroll horizontally below this width; defaults to the CSS 560px. */
  minWidth?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="table-container setup-table-wrap">
      <table className="table setup-table" style={minWidth ? { minWidth } : undefined}>
        <colgroup>
          {columns.map((c, i) => (
            <col key={i} style={c.width ? { width: c.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={i}
                className={[c.onSort && 'sortable', c.align === 'right' && 'num'].filter(Boolean).join(' ') || undefined}
                style={c.align && c.align !== 'right' ? { textAlign: c.align } : undefined}
              >
                {c.srOnly ? (
                  <span className="sr-only">{c.label}</span>
                ) : c.onSort ? (
                  // A real button so sorting works from the keyboard too.
                  <button type="button" className="th-sort-btn" onClick={c.onSort}>{c.label}</button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}
