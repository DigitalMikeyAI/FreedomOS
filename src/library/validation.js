/** Shared strict validation primitives for knowledge-integrity records. */

const ISO_DATE_TIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?(Z|[+-]\d{2}:\d{2})$/;

function daysInMonth(year, month) {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Validate a real Gregorian date/time with a real ISO-8601 timezone offset. */
export function isIsoDateTime(value) {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_TIME_RE.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , zone] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (year < 1 || month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (zone !== 'Z') {
    const offsetHour = Number(zone.slice(1, 3));
    const offsetMinute = Number(zone.slice(4, 6));
    if (offsetHour > 23 || offsetMinute > 59) return false;
  }
  return !Number.isNaN(Date.parse(value));
}

export function compareIsoDateTimes(left, right) {
  return normalizedIsoInstant(left) - normalizedIsoInstant(right);
}

/** Return the canonical millisecond instant for an already validated timestamp. */
export function normalizedIsoInstant(value) {
  if (!isIsoDateTime(value)) return Number.NaN;
  return Date.parse(value);
}