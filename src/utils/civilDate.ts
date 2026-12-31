/**
 * Content collection dates represent calendar days, not the viewer's local
 * instant. Astro normalises YYYY-MM-DD to UTC midnight; keep that civil date
 * stable across CI, local development and deployment time zones.
 */
const day = new Intl.DateTimeFormat('en', {
  year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
});
const month = new Intl.DateTimeFormat('en', {
  year: 'numeric', month: 'short', timeZone: 'UTC',
});

export function formatCivilDate(date: Date, precision: 'day' | 'month' = 'day'): string {
  return (precision === 'month' ? month : day).format(date);
}
