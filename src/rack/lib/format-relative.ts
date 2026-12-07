import { formatDistanceToNow } from 'date-fns';

/** "5 minutes ago". Falls back to the raw string when parsing fails. */
export function formatRelative(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return iso;
  }
}
