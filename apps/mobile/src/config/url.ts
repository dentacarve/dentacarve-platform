/** api-client paths already include /v1, so the base URL is the origin only. */
export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
}
