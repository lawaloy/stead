const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export const utcDate = (date: Date) => date.toISOString().slice(0, 10);

export const parseUtcDate = (value: string) => {
  const day = value.slice(0, 10);
  if (!DATE_ONLY.test(day)) return null;
  const parsed = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || utcDate(parsed) !== day) return null;
  return parsed;
};

export const addUtcDays = (day: string, days: number) => {
  const date = parseUtcDate(day);
  if (!date) throw new Error(`Invalid UTC date: ${day}`);
  date.setUTCDate(date.getUTCDate() + days);
  return utcDate(date);
};

export const daysInUtcMonth = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

export const addUtcMonthsClamped = (day: string, months: number) => {
  const date = parseUtcDate(day);
  if (!date) throw new Error(`Invalid UTC date: ${day}`);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const lastDay = daysInUtcMonth(targetYear, targetMonth);
  const clampedDay = Math.min(date.getUTCDate(), lastDay);
  return utcDate(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
};
