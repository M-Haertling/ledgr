import { activityStatusClass } from '@/lib/utils/activityStatus';

/**
 * An activity's status as a tinted badge (colors in `globals.css`, light and
 * dark). `prefix` is prepended to the text, e.g. `→` for a status change on
 * an update. Server-component safe.
 */
export default function StatusBadge({ status, prefix }: { status: string; prefix?: string }) {
  return (
    <span className={`badge status-badge ${activityStatusClass(status)}`}>
      {prefix && <>{prefix} </>}
      {status}
    </span>
  );
}
