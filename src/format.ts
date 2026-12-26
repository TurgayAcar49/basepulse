import { createContext, useContext } from 'react';
import { DAY_SECONDS } from './analytics.ts';

export type Language = 'en' | 'tr';
export const LanguageContext = createContext<Language>('en');

function createFormat(language: Language) {
  const locale = language === 'en' ? 'en-GB' : 'tr-TR';
  const date = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const fullDate = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const countFormat = new Intl.NumberFormat(locale);
  const decimalFormat = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const updatedFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  });
  const t = (english: string, turkish: string) => language === 'en' ? english : turkish;
  const unavailable = 'N/A';

  return {
    t, unavailable,
    dayLabel: (day: number) => date.format(day * DAY_SECONDS * 1000),
    dayRange(start: number, end: number) {
      const startMs = start * DAY_SECONDS * 1000;
      const endMs = (end - 1) * DAY_SECONDS * 1000;
      if (start === end - 1) return fullDate.format(endMs);
      const sameYear = new Date(startMs).getUTCFullYear() === new Date(endMs).getUTCFullYear();
      return `${(sameYear ? date : fullDate).format(startMs)} – ${fullDate.format(endMs)}`;
    },
    updatedLabel: (value: string) => `${updatedFormat.format(new Date(value))} UTC`,
    count: (value: number | null | undefined) => value == null ? unavailable : countFormat.format(value),
    percent: (value: number | null | undefined) => value == null ? unavailable : percentFormat.format(value),
    decimal: (value: number | null | undefined) => value == null ? unavailable : decimalFormat.format(value),
  };
}

const formats = { en: createFormat('en'), tr: createFormat('tr') };
export const useFormat = () => formats[useContext(LanguageContext)];
