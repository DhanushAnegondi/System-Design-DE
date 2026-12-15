// The arithmetic of the platform question (content/claims/g15.md, claims 19 to 25). Nothing is run: every credit, dollar, TB and
// clock comes from the stated assumptions below, and every price is an assumed input.

export const CREDIT_PRICE = 3;
export const TB_PRICE = 23;
export const MONTH_DAYS = 30;
export const WORK_DAYS = 22;
/** Airflow environment, a month, assumed. */
export const AIRFLOW_MONTH = 400;
/** Assumed year one: 2.0 TB of warehouse tables, 1.2 TB of them bronze, and 3 TB of raw files. */
export const TABLES_TB = 2.0;
export const BRONZE_TB = 1.2;
export const RAW_TB = 3;
/** Share of bronze that changes in a day (assumed), and the days of Time Travel and Fail-safe kept on bronze. */
export const CHANGE_RATE = 0.01;
export const TIME_TRAVEL_DAYS = 14;
export const FAIL_SAFE_DAYS = 7;
/** All standard warehouses in the estimate are created with GENERATION = '1'. Hourly rates: X-Small 1, Small 2. */
export const XSMALL = 1;
export const SMALL = 2;
/** The feed warehouse bills the 30 s merge, 60 s of idle and up to 30 s more: 90 to 120 s a wake. */
export const WAKE_LOW = 90;
export const WAKE_HIGH = 120;

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

export const wakesADay = (everyMinutes: number) => 1440 / everyMinutes;
/** Credits a month of a feed that wakes `wakes` times a day and bills `seconds` each time. */
export const feedCredits = (wakes: number, seconds: number, rate = XSMALL) => Math.round(((wakes * seconds) / 3600) * MONTH_DAYS * rate);
/** A feed that never suspends bills every hour. */
export const alwaysOn = (rate = XSMALL) => 24 * MONTH_DAYS * rate;
export const warehouseCredits = (hours: number, rate: number, days: number) => hours * rate * days;

export const TRANSFORM_HOURS = 4;
export const transform = (hours = TRANSFORM_HOURS) => warehouseCredits(hours, SMALL, MONTH_DAYS);
export const DASHBOARDS = warehouseCredits(10, XSMALL, WORK_DAYS);
export const AD_HOC = warehouseCredits(3, XSMALL, WORK_DAYS);
export const DEV = warehouseCredits(2, XSMALL, WORK_DAYS);
/** Everything but the change feed. */
export const OTHERS = transform() + DASHBOARDS + AD_HOC + DEV;
export const monthlyCredits = (feed: number) => feed + OTHERS;
export const dollars = (credits: number) => credits * CREDIT_PRICE;

/** TB billed: the tables plus the history and the Fail-safe kept on bronze. */
export const billedTb = (tables: number, bronze: number) => round(tables + bronze * CHANGE_RATE * (TIME_TRAVEL_DAYS + FAIL_SAFE_DAYS), 3);
export const storageDollars = (tb: number) => round(tb * TB_PRICE, 2);
/** Raw files and the same again in the second region. */
export const rawDollars = (tb: number) => storageDollars(tb * 2);
/** The month: credits at the assumed price, storage, raw files in two regions and the Airflow environment. */
export const wholeMonth = (credits: number) => round(dollars(credits) + storageDollars(billedTb(TABLES_TB, BRONZE_TB)) + rawDollars(RAW_TB) + AIRFLOW_MONTH, 2);

export const SCALE = 10;
export const nightHours = (hours: number, times: number) => hours * times;

/** "6 h 50 min" between two times of one night. */
export const clock = (fromH: number, fromM: number, toH: number, toM: number) => {
  const minutes = toH * 60 + toM - (fromH * 60 + fromM);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
};
