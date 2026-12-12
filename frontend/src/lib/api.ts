/**
 * Centralized API & backend-hosted asset URL builder.
 * - When VITE_API_BASE_URL is configured to a real remote backend origin (e.g. Render/Railway),
 *   requests target that external backend origin cleanly.
 * - When left blank OR accidentally pointed at localhost while running on a public HTTPS host
 *   (such as AI Studio preview or a deployed domain), requests safely stay same-origin.
 */
function resolveEffectiveApiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '';

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }

    const isTargetLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0';

    if (typeof window !== 'undefined') {
      const pageHost = window.location.hostname;
      const isPageLocal = pageHost === 'localhost' || pageHost === '127.0.0.1';

      // Never attempt to call http://localhost from a hosted HTTPS site (causes "Failed to fetch")
      if (isTargetLocal && !isPageLocal) {
        return '';
      }

      // Same-origin target can use clean relative URLs
      if (parsed.origin === window.location.origin) {
        return '';
      }
    }

    return parsed.origin;
  } catch {
    return '';
  }
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = resolveEffectiveApiBase();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function resolveBackendAssetUrl(url: string): string {
  if (!url) return url;
  const base = resolveEffectiveApiBase();
  if (url.startsWith('/assets/uploads/') && base) {
    return `${base}${url}`;
  }
  return url;
}
