// The arithmetic of content/claims/d5.md (claims 18 and 19). One run row per load; a retry adds a row.

export const FEEDS = 500;
export const DAYS_A_YEAR = 365;
export const ALARM_ONE_IN = 100;

export const runRowsAYear = (feeds: number, loadsPerDay: number) => feeds * loadsPerDay * DAYS_A_YEAR;
export const falseAlarmsADay = (feeds: number, loadsPerDay: number) => (feeds * loadsPerDay) / ALARM_ONE_IN;
