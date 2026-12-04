// How the Atelier writes numbers, durations and dates (French).

export { plural } from '../../shared/format';

const RELATIVE = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const DATE = new Intl.DateTimeFormat('fr', { dateStyle: 'medium', timeStyle: 'short' });
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const KIB = 1024;

export function seconds(value: number, digits = 1): string {
  return `${value.toFixed(digits).replace('.', ',')} s`;
}

/** 0:07.5 style timestamp for the preview. */
export function clock(value: number): string {
  const minutes = Math.floor(value / 60);
  const rest = value - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0').replace('.', ',')}`;
}

export function ago(iso: string, now = Date.now()): string {
  const diff = Date.parse(iso) - now;
  if (!Number.isFinite(diff)) return '';
  if (Math.abs(diff) < MINUTE) return 'à l’instant';
  if (Math.abs(diff) < HOUR) return RELATIVE.format(Math.round(diff / MINUTE), 'minute');
  if (Math.abs(diff) < DAY) return RELATIVE.format(Math.round(diff / HOUR), 'hour');
  return RELATIVE.format(Math.round(diff / DAY), 'day');
}

export function dateTime(iso: string): string {
  return DATE.format(new Date(iso));
}

export function bytes(value: number): string {
  if (value < KIB) return `${value} o`;
  if (value < KIB * KIB) return `${Math.round(value / KIB)} Ko`;
  return `${(value / (KIB * KIB)).toFixed(1).replace('.', ',')} Mo`;
}
