import Link from 'next/link';

/**
 * Standard page header: title (with optional muted count), optional one-line
 * subtitle, and a right-aligned actions slot. Detail pages may pass a
 * `breadcrumb` (a small link back to their list) shown above the title.
 * Server-component safe.
 */
export default function PageHeader({
  title,
  count,
  subtitle,
  actions,
  breadcrumb,
}: {
  title: React.ReactNode;
  count?: number;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: { href: string; label: string };
}) {
  return (
    <div className="page-header">
      <div className="page-header-text">
        {breadcrumb && (
          <Link href={breadcrumb.href} className="page-header-breadcrumb">← {breadcrumb.label}</Link>
        )}
        <h1>
          {title}
          {count != null && <span className="page-header-count">({count.toLocaleString()})</span>}
        </h1>
        {subtitle && <p className="page-header-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </div>
  );
}
