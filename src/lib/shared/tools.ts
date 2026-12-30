declare let UIkit: any;

export function isNullOrUndefined(value: any) {
  return value === null || value === undefined;
}

/**
 * Builds a user-facing message from an HttpErrorResponse.
 * 5xx: shows the backend trace id when available (a proxy/gateway error page has none).
 * Otherwise: shows the backend `detail` when available, with a generic fallback.
 */
export function buildHttpErrorMessage(err: any, prefix: string = 'Something went bad, server responded'): string {
  if (err?.status >= 500 && err?.status < 600) {
    const traceId = err?.error?.traceId;
    return traceId
      ? `Something went wrong. If the issue persists, please contact support and provide the following error code: ${traceId}`
      : 'Something went wrong. Please try again later. If the issue persists, please contact support.';
  }
  const detail = err?.error?.detail;
  return detail ? `${prefix}: ${detail}` : 'Something went bad. Please check your input and try again.';
}

/**
 * Destroys the UIkit modals with the given ids and removes them from the DOM. Call it from ngOnDestroy.
 *
 * UIkit moves a modal to <body> the first time it is shown, out of reach of Angular's view teardown. A modal
 * left behind shares its id with the one of the next form, which then opens the dead one (its buttons do nothing).
 */
export function destroyModals(...ids: string[]): void {
  ids.forEach(id => document.querySelectorAll(`[id="${id}"]`).forEach(el => UIkit.modal(el)?.$destroy(true)));
}
