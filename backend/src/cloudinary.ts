import crypto from 'node:crypto';

export interface CloudinaryConfigStatus {
  configured: boolean;
  cloudName: string;
}

const CLOUD_NAME_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function getCloudinaryCredentials(): {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
} {
  const rawCloud = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const rawKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const rawSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

  const cloudName =
    rawCloud && !rawCloud.includes('REPLACE_WITH') && CLOUD_NAME_REGEX.test(rawCloud)
      ? rawCloud
      : '';
  const apiKey = rawKey && !rawKey.includes('REPLACE_WITH') ? rawKey : '';
  const apiSecret = rawSecret && !rawSecret.includes('REPLACE_WITH') ? rawSecret : '';

  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured(): boolean {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

export function getCloudinaryPublicStatus(): CloudinaryConfigStatus {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return {
    configured: Boolean(cloudName && apiKey && apiSecret),
    cloudName: cloudName && apiKey && apiSecret ? cloudName : '',
  };
}

/**
 * Generates an official Cloudinary signed REST API SHA-1 signature.
 * Parameters must be sorted alphabetically, joined with '&', followed directly by apiSecret.
 */
export function buildCloudinarySignature(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const sorted = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
}

export async function uploadCarPhotoToCloudinary(params: {
  dataUrl: string;
  folder?: string;
}): Promise<{ secureUrl: string; publicId: string; bytes: number; format: string }> {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials are not configured on the server.');
  }

  const folder = params.folder || 'guna-fleet';
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = buildCloudinarySignature({ folder, timestamp }, apiSecret);

  const formData = new FormData();
  formData.append('file', params.dataUrl);
  formData.append('api_key', apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('folder', folder);
  formData.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    secure_url?: string;
    public_id?: string;
    bytes?: number;
    format?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.secure_url || !payload.secure_url.startsWith('https://')) {
    throw new Error(
      payload.error?.message || `Cloudinary rejected photo upload (${response.status}).`,
    );
  }

  // Insert automatic format & quality delivery optimization on Cloudinary URLs
  const optimizedUrl = payload.secure_url.replace(
    '/image/upload/',
    '/image/upload/f_auto,q_auto/',
  );

  return {
    secureUrl: optimizedUrl.length <= 500 ? optimizedUrl : payload.secure_url,
    publicId: payload.public_id || '',
    bytes: Number(payload.bytes) || 0,
    format: payload.format || 'webp',
  };
}
