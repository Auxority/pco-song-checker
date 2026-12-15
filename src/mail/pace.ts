// A response header by name in any case: HTTP/2 sends them lowercase.
export function header(
  headers: Record<string, string>,
  name: string,
): string | undefined {
  const key = Object.keys(headers).find(
    (k) => k.toLowerCase() === name.toLowerCase(),
  );
  return key === undefined ? undefined : headers[key];
}

// PCO says how many calls it allows per period and asks clients not to hard-code it.
// Calls spaced evenly over that period stay under it in a fixed or a rolling window;
// 10% extra room absorbs network delays.
const MARGIN = 1.1;
export function spacingMs(headers: Record<string, string>): number {
  const limit = parseInt(header(headers, "X-PCO-API-Request-Rate-Limit") ?? "");
  const periodSeconds = parseInt(
    header(headers, "X-PCO-API-Request-Rate-Period") ?? "",
  );
  if (!(limit > 0 && periodSeconds > 0)) {
    return 0;
  }
  return Math.round((periodSeconds * 1000 * MARGIN) / limit);
}
