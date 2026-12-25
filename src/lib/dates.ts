const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const parse = (value?: string): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "2024-12-09" becomes "December 2024". Text such as "Present" passes through. */
export const formatMonth = (value?: string): string => {
  const date = parse(value);
  return date ? monthYear.format(date) : (value ?? "");
};

export const formatDay = (value?: string): string => {
  const date = parse(value);
  return date ? dayMonthYear.format(date) : "";
};

export const formatYear = (value?: string): string =>
  parse(value)?.getUTCFullYear().toString() ?? "";

export const formatPeriod = (start?: string, end?: string): string =>
  `${formatMonth(start)} to ${
    !end || /present/i.test(end) ? "now" : formatMonth(end)
  }`;
