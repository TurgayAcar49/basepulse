import { DAY_SECONDS } from './analytics.ts';

const date = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const countFormat = new Intl.NumberFormat('en');
const percentFormat = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });
const updatedFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
});

export const dayLabel = (day: number) => date.format(day * DAY_SECONDS * 1000);
export function dayRange(start: number, end: number) {
  const startMs = start * DAY_SECONDS * 1000;
  const endMs = (end - 1) * DAY_SECONDS * 1000;
  if (start === end - 1) return fullDate.format(endMs);
  const sameYear = new Date(startMs).getUTCFullYear() === new Date(endMs).getUTCFullYear();
  return `${(sameYear ? date : fullDate).format(startMs)} – ${fullDate.format(endMs)}`;
}
export const updatedLabel = (value: string) => `${updatedFormat.format(new Date(value))} UTC`;
export const count = (value: number | null | undefined) => value == null ? 'N/A' : countFormat.format(value);
export const percent = (value: number | null | undefined) => value == null ? 'N/A' : percentFormat.format(value);
export const decimal = (value: number | null | undefined) => value == null ? 'N/A' : value.toFixed(1);
