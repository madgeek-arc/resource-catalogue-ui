/** Chart options for the usage statistics served by `/stats/{service|trainingResource|provider}/usage`. */

export interface UsageStats {
  usage_counts_views?: number;
}

export interface ProviderUsage {
  totals: UsageStats;
  services: (UsageStats & { id: string, name: string })[];
}

// Userspace also returns offers, opinions, project items and orders. They are not shown for now.
const METRICS: { key: keyof UsageStats, label: string, color: string }[] = [
  {key: 'usage_counts_views', label: 'Views', color: '#036166'},
];

/** Usage statistics are returned as `{}` when unavailable (no PID, not configured, API unreachable). */
export function hasUsage(usage: any): boolean {
  return !!usage && METRICS.some(m => usage[m.key] !== undefined);
}

/** One column per metric (currently views only). */
export function usageTotalsChart(title: string, usage: UsageStats) {
  return {
    chart: {type: 'column'},
    title: {text: title},
    xAxis: {categories: METRICS.map(m => m.label)},
    yAxis: {min: 0, allowDecimals: false, title: {text: 'Count'}},
    legend: {enabled: false},
    series: [{
      name: 'Count',
      colorByPoint: true,
      colors: METRICS.map(m => m.color),
      data: METRICS.map(m => usage[m.key] ?? 0)
    }],
    credits: {enabled: false}
  };
}

/** Horizontal bars with the views of each service of a provider, most viewed first. */
export function viewsPerServiceChart(services: ProviderUsage['services']) {
  const sorted = [...services].sort((a, b) => (b.usage_counts_views ?? 0) - (a.usage_counts_views ?? 0));
  return {
    chart: {type: 'bar', height: Math.max(300, sorted.length * 28 + 120)},
    title: {text: 'Views per service'},
    xAxis: {categories: sorted.map(s => s.name || s.id)},
    yAxis: {min: 0, allowDecimals: false, title: {text: 'Number of views'}},
    legend: {enabled: false},
    series: [{name: 'Views', color: '#036166', data: sorted.map(s => s.usage_counts_views ?? 0)}],
    credits: {enabled: false}
  };
}

/** A readable message for a failed usage request, instead of printing the raw error object. */
export function usageErrorMessage(what: string, err: any): string {
  const reason = [err?.error?.detail, err?.error?.message, err?.message]
    .find(r => typeof r === 'string' && r.length > 0);
  return `Usage statistics for this ${what} could not be loaded` + (reason ? ` (${reason}).` : '.');
}
