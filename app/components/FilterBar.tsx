/**
 * The one filter row every list page uses (Transactions, Reports, Activities,
 * Automation): a search box, then filter buttons (`PeriodPicker`, `MultiSelect`,
 * chips) passed as children, then "Clear filters" while anything is set. Filters
 * apply as they change; there is no Apply button.
 */
export default function FilterBar({
  search,
  hasFilters,
  onClear,
  children,
  end,
}: {
  /** The search box, if the page has one: value, change handler and placeholder. */
  search?: { value: string; onChange: (value: string) => void; placeholder: string; label: string };
  hasFilters: boolean;
  onClear: () => void;
  children?: React.ReactNode;
  /** Controls pinned to the right end of the row (e.g. a view toggle), not cleared. */
  end?: React.ReactNode;
}) {
  return (
    <div className="filter-bar" role="search">
      {search && (
        <input
          type="search"
          className="form-input filter-search"
          placeholder={search.placeholder}
          value={search.value}
          onChange={(e) => search.onChange(e.target.value)}
          aria-label={search.label}
        />
      )}
      {children}
      {hasFilters && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClear}>
          Clear filters
        </button>
      )}
      {end && <div className="filter-bar-end">{end}</div>}
    </div>
  );
}
