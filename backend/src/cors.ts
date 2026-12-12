import type { NextFunction, Request, Response } from 'express';

const LOCAL_DEV_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '*') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const rawList = (process.env.FRONTEND_ORIGIN || '').split(',');
  for (const item of rawList) {
    const normalized = normalizeOrigin(item);
    if (normalized) allowed.add(normalized);
  }

  const appUrlOrigin = normalizeOrigin(process.env.APP_URL || '');
  if (appUrlOrigin) {
    allowed.add(appUrlOrigin);
  }

  return allowed;
}

export function isOriginAllowed(origin: string, reqHost?: string): boolean {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;

  // Always allow same-origin requests matching the current Host header
  if (reqHost) {
    try {
      const parsed = new URL(normalized);
      if (parsed.host.toLowerCase() === reqHost.toLowerCase()) {
        return true;
      }
    } catch {
      return false;
    }
  }

  if (getAllowedOrigins().has(normalized)) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production' && LOCAL_DEV_ORIGIN_REGEX.test(normalized)) {
    return true;
  }

  return false;
}

/**
 * Configurable allowlist CORS middleware for split frontend/backend hosting.
 * Never emits wildcard `*` origins; reflects only explicitly allowlisted origins.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';

  if (!originHeader) {
    next();
    return;
  }

  const reqHost =
    (typeof req.headers['x-forwarded-host'] === 'string' &&
      req.headers['x-forwarded-host'].split(',')[0].trim()) ||
    req.headers.host;

  const allowed = isOriginAllowed(originHeader, reqHost);
  res.setHeader('Vary', 'Origin');

  if (allowed) {
    const canonicalOrigin = normalizeOrigin(originHeader)!;
    res.setHeader('Access-Control-Allow-Origin', canonicalOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    if (allowed) {
      res.status(204).end();
    } else {
      res.status(403).json({ error: 'Cross-origin request blocked by CORS policy.' });
    }
    return;
  }

  next();
}
