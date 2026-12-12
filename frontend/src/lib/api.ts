/**
 * Centralized API & backend-hosted asset URL builder.
 * - When VITE_API_BASE_URL is configured (split hosting: Vercel frontend -> Render/Railway backend),
 *   requests target the external backend origin cleanly.
 * - When left blank (AI Studio preview or single-server full-stack deploy), requests stay same-origin.
 */
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return RAW_API_BASE ? `${RAW_API_BASE}${normalizedPath}` : normalizedPath;
}

export function resolveBackendAssetUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/assets/uploads/') && RAW_API_BASE) {
    return `${RAW_API_BASE}${url}`;
  }
  return url;
}
