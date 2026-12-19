// SCHEDULED WORKFLOWS AT THE BUSINESS'S HOUR (#242)
//
// Twenty runs a workflow's cron in UTC, so "Every day at 08:00" was 04:00 in
// Caracas: the sweeps ran before anyone was up, and on a laptop asleep at that
// hour, never. The catalog says the hour in the business's zone (the TIME_ZONE
// variable), and this turns it into the UTC one Twenty needs.
//
// The offset is the zone's when the workflow is built: in a zone with summer
// time the hour moves by one for half of the year, until the next Reinstall.
// Caracas has none.

/** Minutes the zone is ahead of UTC at `at` (Caracas: -240). */
export const utcOffsetMinutes = (timeZone: string, at: Date): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at);
  const value = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const local = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'));
  const utc = Math.floor(at.getTime() / 60_000) * 60_000;

  return Math.round((local - utc) / 60_000);
};

export type UtcTime = {
  hour: number;
  minute: number;
  /** The UTC day against the local one: -1 (the day before), 0 or 1 (the day after). */
  dayShift: number;
};

/** A local time of day, `offsetMinutes` ahead of UTC, in UTC. */
export const toUtc = (hour: number, minute: number, offsetMinutes: number): UtcTime => {
  const total = hour * 60 + minute - offsetMinutes;
  const dayShift = Math.floor(total / 1440);
  const inDay = total - dayShift * 1440;

  return { hour: Math.floor(inDay / 60), minute: inDay % 60, dayShift };
};

/** `08:00`. */
export const clock = (hour: number, minute: number): string => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
