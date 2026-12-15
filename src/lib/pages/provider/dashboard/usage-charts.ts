import * as Highcharts from 'highcharts';
import {UsageRange} from '../../../services/resource.service';

/** Usage statistics served by `/stats/{service|provider}/usage`: the views and visits of the pages of services. */

/** One period of a series. Both counts are `null` before this node started tracking views (not zero). */
export interface UsagePeriod {
  period_start: string; // YYYY-MM-DD, UTC
  usage_counts_views: number | null;
  usage_counts_unique_views: number | null;
}

export interface UsageStats {
  usage_counts_views?: number | null;
  usage_counts_unique_views?: number | null;
  series?: UsagePeriod[];
}

export interface ProviderUsage {
  totals: UsageStats;
  services: (UsageStats & { id: string, name: string, type?: 'service' | 'datasource' })[];
}

export type UsageSubject = 'service' | 'datasource' | 'organisation';

/** Captions, and the full descriptions (from the API docs) shown on hover. The API calls visits "unique views". */
export interface UsageTexts {
  viewsCaption: string;
  viewsHelp: string;
  visitsCaption: string;
  visitsHelp: string;
}

const VISITS_DEFINITION = 'A visit that shows the page several times counts once. '
  + 'This counts visits, not people: tracking is cookieless, so one person visiting on two days counts twice.';

export function usageTexts(subject: UsageSubject): UsageTexts {
  if (subject === 'organisation') {
    return {
      viewsCaption: 'Page displays, all services and datasources',
      viewsHelp: 'Displays of the pages of the services and datasources of the organisation, added up.',
      visitsCaption: 'Visits that viewed their pages',
      visitsHelp: 'Visits with at least one view of the page of a service or datasource of the organisation, '
        + 'added up over them: a visit that looks at two of them counts once for each. ' + VISITS_DEFINITION
    };
  }
  return {
    viewsCaption: 'Page displays',
    viewsHelp: `Displays of the page of the ${subject}.`,
    visitsCaption: 'Visits that viewed the page',
    visitsHelp: 'Visits with at least one view of the page. ' + VISITS_DEFINITION
  };
}

export const NOT_TRACKED_HELP = 'This node has no tracked views for the selected range.';

export type UsageInterval = NonNullable<UsageRange['interval']>;
export type UsagePreset = '7d' | '30d' | '90d' | '12m' | 'custom';
export type UsageGranularity = 'auto' | UsageInterval;

/** What the user picked: a range and how coarse the series is. */
export interface UsageSelection {
  preset: UsagePreset;
  start: string; // custom range, YYYY-MM-DD
  end: string;
  granularity: UsageGranularity;
}

export const USAGE_PRESETS: { value: UsagePreset, label: string }[] = [
  {value: '7d', label: 'Last 7 days'},
  {value: '30d', label: 'Last 30 days'},
  {value: '90d', label: 'Last 90 days'},
  {value: '12m', label: 'Last 12 months'},
  {value: 'custom', label: 'Custom range'},
];

export const USAGE_GRANULARITIES: { value: UsageGranularity, label: string }[] = [
  {value: 'auto', label: 'Automatic'},
  {value: 'day', label: 'Daily'},
  {value: 'week', label: 'Weekly'},
  {value: 'month', label: 'Monthly'},
  {value: 'year', label: 'Yearly'},
];

export function defaultUsageSelection(): UsageSelection {
  return {preset: '30d', start: '', end: '', granularity: 'auto'};
}

/** What to ask the API for a selection, and how the series is bucketed. */
export interface ResolvedUsage {
  range: UsageRange & { interval: UsageInterval };
  interval: UsageInterval;
}

const MAX_PERIODS = 366; // the API limit of a series
const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) {
    return null;
  }
  const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  return isoDate(date) === value ? date : null;
}

function utcToday(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Number of periods of a series from `start` to `end`; the first period starts on `start` even mid-period. */
export function periodCount(start: Date, end: Date, interval: UsageInterval): number {
  switch (interval) {
    case 'day':
      return Math.floor((end.getTime() - start.getTime()) / DAY_MS) + 1;
    case 'week': {
      const monday = new Date(start);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      return Math.floor((end.getTime() - monday.getTime()) / (7 * DAY_MS)) + 1;
    }
    case 'month':
      return (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1;
    default:
      return end.getUTCFullYear() - start.getUTCFullYear() + 1;
  }
}

/** Automatic granularity: about a month of days, a few months of weeks, then months, then years. */
export function autoInterval(days: number): UsageInterval {
  if (days <= 31) {
    return 'day';
  }
  if (days <= 183) {
    return 'week';
  }
  return days <= 366 * 3 ? 'month' : 'year';
}

const COARSER: Record<UsageInterval, UsageInterval> = {day: 'week', week: 'month', month: 'year', year: 'year'};

/**
 * The request for a selection, in UTC like the API; `null` while a custom range is incomplete or invalid.
 * A granularity that would give more periods than the API allows is made coarser.
 */
export function resolveUsage(selection: UsageSelection, now: Date = new Date()): ResolvedUsage | null {
  const today = utcToday(now);
  let start: Date;
  let end: Date = today;
  let endParam: string | undefined;
  switch (selection.preset) {
    case '7d':
    case '30d':
    case '90d': {
      start = new Date(today);
      start.setUTCDate(start.getUTCDate() - (parseInt(selection.preset, 10) - 1));
      break;
    }
    case '12m':
      start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
      break;
    default: {
      const customStart = parseDate(selection.start);
      const customEnd = parseDate(selection.end);
      if (!customStart || !customEnd || customEnd < customStart) {
        return null;
      }
      start = customStart;
      end = customEnd < today ? customEnd : today;
      endParam = selection.end;
    }
  }
  const days = Math.floor((end.getTime() - start.getTime()) / DAY_MS) + 1;
  let interval = selection.granularity === 'auto' ? autoInterval(days) : selection.granularity;
  while (interval !== 'year' && periodCount(start, end, interval) > MAX_PERIODS) {
    interval = COARSER[interval];
  }
  const range: ResolvedUsage['range'] = {start_date: isoDate(start), interval};
  if (endParam) {
    range.end_date = endParam;
  }
  return {range, interval};
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Label of a period from its `YYYY-MM-DD` start, without going through a Date (no time zone shifts). */
export function periodLabel(periodStart: string, interval: UsageInterval): string {
  const [year, month, day] = periodStart.split('-').map(Number);
  switch (interval) {
    case 'year': return String(year);
    case 'month': return `${MONTHS[month - 1]} ${year}`;
    default: return `${day} ${MONTHS[month - 1]}`;
  }
}

/** Whether a series has anything to draw: periods, and not only periods before tracking began. */
export function hasSeries(series: UsagePeriod[] | undefined): boolean {
  return !!series?.length && series.some(p => p.usage_counts_views !== null && p.usage_counts_views !== undefined);
}

/** What a bar of the over-time chart covers, so that it is never mistaken for a whole period. */
export interface PeriodSpan {
  start: string;      // first day counted, YYYY-MM-DD
  end: string;        // last day counted
  partial: boolean;   // covers less than the whole calendar period, or is not complete yet
  inProgress: boolean; // includes today, for which views are not synced yet (they are complete up to yesterday)
  note: string;       // why it is partial, empty when it is not
}

const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY_MS);

/** The calendar period (day, Monday-week, month, year) that contains a day, as first and last day. */
function calendarBounds(day: Date, interval: UsageInterval): [Date, Date] {
  switch (interval) {
    case 'day': return [day, day];
    case 'week': {
      const monday = addDays(day, -((day.getUTCDay() + 6) % 7));
      return [monday, addDays(monday, 6)];
    }
    case 'month':
      return [new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1)),
        new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0))];
    default:
      return [new Date(Date.UTC(day.getUTCFullYear(), 0, 1)), new Date(Date.UTC(day.getUTCFullYear(), 11, 31))];
  }
}

/**
 * The days each period of a series really covers. The first period starts on the range start and the last one ends on
 * the range end (or today), so either can be shorter than its calendar period; today is never complete.
 */
export function periodSpans(series: UsagePeriod[], interval: UsageInterval, rangeEnd?: string, now: Date = new Date()): PeriodSpan[] {
  const today = utcToday(now);
  const requestedEnd = (rangeEnd ? parseDate(rangeEnd) : null) ?? today;
  const lastDay = requestedEnd < today ? requestedEnd : today;
  return series.map((period, i) => {
    const start = parseDate(period.period_start);
    const next = i + 1 < series.length ? parseDate(series[i + 1].period_start) : null;
    if (!start) {
      return {start: period.period_start, end: period.period_start, partial: false, inProgress: false, note: ''};
    }
    const end = next ? addDays(next, -1) : lastDay;
    const [naturalStart, naturalEnd] = calendarBounds(start, interval);
    const clippedStart = start > naturalStart;
    const clippedEnd = end < naturalEnd;
    const inProgress = end >= today;
    const notes: string[] = [];
    if (clippedStart) {
      notes.push('the range starts in the middle of this period');
    }
    if (inProgress) {
      notes.push('views are complete up to yesterday');
    } else if (clippedEnd) {
      notes.push('the range ends in the middle of this period');
    }
    return {
      start: isoDate(start), end: isoDate(end),
      partial: clippedStart || clippedEnd || inProgress, inProgress,
      note: notes.join('; ')
    };
  });
}

/** `16–30 Nov 2026`, `30 Nov – 6 Dec 2026`, or a single day. */
export function spanLabel(start: string, end: string): string {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (start === end) {
    return `${sd} ${MONTHS[sm - 1]} ${sy}`;
  }
  if (sy === ey && sm === em) {
    return `${sd}–${ed} ${MONTHS[sm - 1]} ${sy}`;
  }
  return sy === ey
    ? `${sd} ${MONTHS[sm - 1]} – ${ed} ${MONTHS[em - 1]} ${ey}`
    : `${sd} ${MONTHS[sm - 1]} ${sy} – ${ed} ${MONTHS[em - 1]} ${ey}`;
}

/**
 * Views and visits per period. Following common practice of analytics tools:
 * - a period with no tracked views (`null`) is a gap with a "no data" tooltip, never a zero;
 * - a period that covers only part of its calendar period (the range starts or ends inside it, or it includes today)
 *   is drawn lighter and dashed, and its tooltip gives the days it really covers and why it is partial.
 */
export function viewsOverTimeChart(title: string, series: UsagePeriod[], interval: UsageInterval,
                                   rangeEnd?: string, now: Date = new Date()) {
  const spans = periodSpans(series, interval, rangeEnd, now);
  const untracked = series.some(p => p.usage_counts_views === null || p.usage_counts_views === undefined);
  const hasPartial = spans.some(s => s.partial);
  const notes = [
    untracked ? 'Empty periods have no tracked views.' : '',
    hasPartial ? 'Lighter dashed bars cover only part of their period.' : ''
  ].filter(n => n.length > 0).join(' ');
  const bar = (color: string, value: number | null | undefined, span: PeriodSpan) => span.partial
    ? {y: value ?? null, color: Highcharts.color(color).setOpacity(0.4).get('rgba') as string,
      borderColor: color, borderWidth: 1.5, dashStyle: 'Dash'}
    : {y: value ?? null, color};
  return {
    chart: {type: 'column'},
    title: {text: title},
    subtitle: {text: notes || undefined},
    xAxis: {categories: series.map(p => periodLabel(p.period_start, interval)), crosshair: true},
    yAxis: {min: 0, allowDecimals: false, title: {text: 'Count'}},
    tooltip: {
      shared: true,
      useHTML: false,
      formatter: function () {
        const index = this.points?.[0]?.point?.index ?? 0;
        const span = spans[index];
        const lines = [`<b>${span ? spanLabel(span.start, span.end) : ''}</b>`];
        if (span?.partial) {
          lines.push(`<i>Partial period: ${span.note}</i>`);
        }
        for (const point of this.points ?? []) {
          lines.push(`${point.series.name}: <b>${point.y === null || point.y === undefined ? 'no data' : point.y}</b>`);
        }
        return lines.join('<br/>');
      }
    },
    series: [
      {name: 'Views', color: '#036166', data: series.map((p, i) => bar('#036166', p.usage_counts_views, spans[i]))},
      {name: 'Visits', color: '#7720b6', data: series.map((p, i) => bar('#7720b6', p.usage_counts_unique_views, spans[i]))}
    ],
    credits: {enabled: false}
  };
}

/** Horizontal bars with the views and visits of each service and datasource of an organisation, most viewed first. */
export function viewsPerServiceChart(services: ProviderUsage['services']) {
  const sorted = [...services].sort((a, b) => (b.usage_counts_views ?? 0) - (a.usage_counts_views ?? 0));
  return {
    chart: {type: 'bar', height: Math.max(300, sorted.length * 40 + 120)},
    title: {text: 'Views and visits per service and datasource'},
    xAxis: {categories: sorted.map(s => (s.name || s.id) + (s.type === 'datasource' ? ' (datasource)' : ''))},
    yAxis: {min: 0, allowDecimals: false, title: {text: 'Count'}},
    tooltip: {shared: true},
    series: [
      {name: 'Views', color: '#036166', data: sorted.map(s => s.usage_counts_views ?? 0)},
      {name: 'Visits', color: '#7720b6', data: sorted.map(s => s.usage_counts_unique_views ?? 0)}
    ],
    credits: {enabled: false}
  };
}

/** A readable message for a failed usage request, instead of printing the raw error object. */
export function usageErrorMessage(what: string, err: any): string {
  const reason = [err?.error?.detail, err?.error?.message, err?.message]
    .find(r => typeof r === 'string' && r.length > 0);
  return `Usage statistics for this ${what} could not be loaded` + (reason ? ` (${reason}).` : '.');
}
