/** Neutral color for categories that have none, so they don't read as disabled or misalign. */
export const NEUTRAL_CATEGORY_COLOR = 'var(--neutral-category)';

/**
 * The small color dot shown before a category or group name. Always rendered
 * (neutral grey when the category has no color) so names line up across rows.
 * Server-component safe.
 */
export default function CategoryDot({ color }: { color?: string | null }) {
  return <span className="rules-dot" aria-hidden="true" style={{ background: color || NEUTRAL_CATEGORY_COLOR }} />;
}
